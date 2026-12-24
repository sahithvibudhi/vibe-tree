import type { TelemetryStatus } from '@vibetree/core';
import { useLive } from './useLive';

export const TELEMETRY_DOCS = 'https://sahithvibudhi.github.io/vibe-tree/docs/telemetry.html';

const source = {
  load: () => window.electronAPI.telemetry.get(),
  subscribe: (callback: (status: TelemetryStatus) => void) =>
    window.electronAPI.telemetry.onChanged(callback)
};

const UNKNOWN: TelemetryStatus = { available: false, consent: 'unset' };

export function useTelemetry(): TelemetryStatus {
  return useLive(source, UNKNOWN);
}
