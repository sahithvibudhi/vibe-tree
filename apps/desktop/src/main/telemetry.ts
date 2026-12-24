import { randomUUID } from 'crypto';
import type { TelemetryConsent, TelemetryStatus, UsageReport } from '@vibetree/core';
import type { SettingsStore } from './settings-store';

export interface TelemetryState {
  consent: TelemetryConsent;
  /** Random, and only present while consent is granted */
  installId: string | null;
  unsent: UsageReport[];
}

export interface TelemetryOptions {
  store: Pick<SettingsStore<TelemetryState>, 'getSettings' | 'updateSettings'>;
  available: boolean;
  /** Whether the user is at the computer with VibeTree in front */
  isActive: () => boolean;
  countTerminals: () => number;
  /** Rejects when the report did not arrive */
  send: (installId: string, report: UsageReport) => Promise<void>;
  sendOptOut: (installId: string) => Promise<void>;
  onChange?: (status: TelemetryStatus) => void;
}

const TICK_MS = 60_000;
const MAX_UNSENT = 14;

export function isDisabledByEnv(env: NodeJS.ProcessEnv): boolean {
  const isOff = (value: string) => ['', '0', 'false', 'off', 'no'].includes(value.toLowerCase());
  const { VIBETREE_TELEMETRY, DO_NOT_TRACK = '', CI = '' } = env;
  if (VIBETREE_TELEMETRY !== undefined && isOff(VIBETREE_TELEMETRY)) return true;
  return !isOff(DO_NOT_TRACK) || !isOff(CI);
}

function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Adds up usage on this machine and sends the totals once the user has agreed */
export class Telemetry {
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly options: TelemetryOptions) {}

  start(): void {
    if (this.timer || !this.options.available) return;
    void this.sendUnsent();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** Sends what is left, so people who open the app only once are counted */
  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.sendUnsent();
  }

  getStatus(): TelemetryStatus {
    return {
      available: this.options.available,
      consent: this.options.store.getSettings().consent
    };
  }

  /** Opting out after sharing sends one last event. It is not retried, as the ID is gone */
  setConsent(granted: boolean): TelemetryStatus {
    const { store, sendOptOut, onChange } = this.options;
    const { installId } = store.getSettings();
    if (!granted && installId && this.canSend()) void sendOptOut(installId).catch(() => {});
    store.updateSettings(
      granted
        ? { consent: 'granted', installId: installId ?? randomUUID() }
        : { consent: 'denied', installId: null, unsent: [] }
    );
    const status = this.getStatus();
    onChange?.(status);
    return status;
  }

  /** Counts the past minute if the user was active */
  tick(): void {
    const { store, isActive, countTerminals } = this.options;
    if (!this.canSend()) return;

    const day = localDay(new Date());
    void this.sendUnsent((report) => report.day !== day);
    if (!isActive()) return;

    const { unsent } = store.getSettings();
    const today = unsent.find((report) => report.day === day) ?? {
      id: randomUUID(),
      day,
      activeMinutes: 0,
      maxParallelTerminals: 0
    };
    const updated: UsageReport = {
      ...today,
      activeMinutes: today.activeMinutes + 1,
      maxParallelTerminals: Math.max(today.maxParallelTerminals, countTerminals())
    };
    store.updateSettings({
      unsent: [...unsent.filter((report) => report.id !== today.id), updated].slice(-MAX_UNSENT)
    });
  }

  private canSend(): boolean {
    return this.options.available && this.options.store.getSettings().consent === 'granted';
  }

  private async sendUnsent(include: (report: UsageReport) => boolean = () => true): Promise<void> {
    const { store, send } = this.options;
    for (const report of store.getSettings().unsent.filter(include)) {
      const { installId } = store.getSettings();
      if (!this.canSend() || !installId) return;
      try {
        await send(installId, report);
      } catch {
        return;
      }
      const { unsent } = store.getSettings();
      store.updateSettings({ unsent: unsent.filter(({ id }) => id !== report.id) });
    }
  }
}
