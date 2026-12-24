import { net } from 'electron';
import type { UsageReport } from '@vibetree/core';

/** Write-only and public by design. While it is empty, telemetry is unavailable */
export const POSTHOG_TOKEN = '';
const CAPTURE_URL = 'https://eu.i.posthog.com/i/v0/e/';
const TIMEOUT_MS = 3000;

export interface AppInfo {
  version: string;
  os: string;
  arch: string;
}

/** Everything that leaves the machine. Keep apps/site/docs/telemetry.html in step */
export function usageEvent(installId: string, report: UsageReport, app: AppInfo) {
  return {
    api_key: POSTHOG_TOKEN,
    event: 'usage',
    distinct_id: installId,
    // A retry repeats the ID and time, so PostHog can drop the duplicate
    uuid: report.id,
    timestamp: `${report.day}T12:00:00Z`,
    properties: {
      $process_person_profile: false,
      $geoip_disable: true,
      app_version: app.version,
      os: app.os,
      arch: app.arch,
      active_minutes: report.activeMinutes,
      max_parallel_terminals: report.maxParallelTerminals
    }
  };
}

export async function sendUsage(
  installId: string,
  report: UsageReport,
  app: AppInfo
): Promise<void> {
  const response = await net.fetch(CAPTURE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(usageEvent(installId, report, app)),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`PostHog answered ${response.status}`);
}
