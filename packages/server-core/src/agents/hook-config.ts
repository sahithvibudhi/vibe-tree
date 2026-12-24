import { escapeShellPath, type AgentKind } from '@vibetree/core';
import type { ConfigPart } from './AgentConnector';
import { readJsonConfig, writeJsonConfig } from './config-file';
import { reporterScript } from './reporter';
import { isAtLeast } from './version';

export interface HookOptions {
  /** In seconds */
  timeout?: number;
  async?: boolean;
  statusMessage?: string;
}

export interface HookEvent extends HookOptions {
  /** First agent version that knows the event. Older ones warn about it at every start */
  since?: string;
}

interface HookGroup {
  matcher?: string;
  hooks?: Array<{ type: string; command?: string } & HookOptions>;
}

type Settings = Record<string, unknown> & { hooks?: Record<string, HookGroup[]> };

/** Adds VibeTree's hooks to an agent's JSON settings, and takes them out again */
export class HookConfig implements ConfigPart {
  constructor(
    private readonly agent: AgentKind,
    private readonly homeDir: string,
    private readonly configPath: string,
    private readonly events: Record<string, HookEvent>,
    private readonly agentVersion: () => Promise<string | null> = async () => null
  ) {}

  async isInstalled(): Promise<boolean> {
    const { hooks = {} } = await this.read();
    return Object.entries(this.events)
      .filter(([, { since }]) => !since)
      .every(([event]) => hooks[event]?.some((group) => this.isOurs(group)));
  }

  async install(): Promise<void> {
    const version = await this.agentVersion();
    const settings = this.withoutOurHooks(await this.read());

    const hooks = { ...settings.hooks };
    for (const [event, { since, ...options }] of Object.entries(this.events)) {
      if (since && !(version && isAtLeast(version, since))) continue;
      hooks[event] = [
        ...(hooks[event] ?? []),
        { hooks: [{ type: 'command', command: this.command, ...options }] }
      ];
    }
    await writeJsonConfig(this.configPath, { ...settings, hooks });
  }

  async remove(): Promise<void> {
    const settings = await this.read();
    if (settings.hooks) await writeJsonConfig(this.configPath, this.withoutOurHooks(settings));
  }

  private get command(): string {
    return `sh ${escapeShellPath(reporterScript(this.homeDir))} ${this.agent}`;
  }

  private isOurs(group: HookGroup): boolean {
    return group.hooks?.some(({ command }) => command === this.command) ?? false;
  }

  private withoutOurHooks(settings: Settings): Settings {
    const { hooks, ...rest } = settings;
    const remaining = Object.entries(hooks ?? {})
      .map(([event, groups]) => [event, groups.filter((group) => !this.isOurs(group))] as const)
      .filter(([, groups]) => groups.length > 0);
    return remaining.length > 0 ? { ...rest, hooks: Object.fromEntries(remaining) } : rest;
  }

  private read(): Promise<Settings> {
    return readJsonConfig(this.configPath);
  }
}
