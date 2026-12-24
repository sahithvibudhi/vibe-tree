import { net } from 'electron';
import type { UsageReport } from '@vibetree/core';

/** Write-only, and public by design */
const POSTHOG_TOKEN = 'phc_ANFxAaPLss6hZZdDANm3YyBhmDTjLyzRsgzz78AJoxib';
const CAPTURE_URL = 'https://us.i.posthog.com/i/v0/e/';
const TIMEOUT_MS = 3000;

export interface AppInfo {
  version: string;
  os: string;
  arch: string;
}

interface CaptureEvent {
  event: string;
  uuid?: string;
  timestamp?: string;
  properties?: Record<string, number>;
}

/** Everything that leaves the machine. Keep apps/site/docs/telemetry.html in step */
async function capture(
  installId: string,
  app: AppInfo,
  { properties, ...event }: CaptureEvent
): Promise<void> {
  const body = {
    api_key: POSTHOG_TOKEN,
    distinct_id: installId,
    ...event,
    properties: {
      $process_person_profile: false,
      $geoip_disable: true,
      app_version: app.version,
      os: app.os,
      arch: app.arch,
      ...properties
    }
  };
  const response = await net.fetch(CAPTURE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`PostHog answered ${response.status}`);
}

export function sendUsage(installId: string, report: UsageReport, app: AppInfo): Promise<void> {
  return capture(installId, app, {
    event: 'usage',
    // A retry repeats the ID and time, so PostHog can drop the duplicate
    uuid: report.id,
    timestamp: `${report.day}T12:00:00Z`,
    properties: {
      active_minutes: report.activeMinutes,
      max_parallel_terminals: report.maxParallelTerminals
    }
  });
}

export function sendOptOut(installId: string, app: AppInfo): Promise<void> {
  return capture(installId, app, { event: 'telemetry_off' });
}
