import { beforeEach, expect, it, vi } from 'vitest';
import { sendOptOut, sendUsage } from './posthog';

const electron = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('electron', () => ({ net: { fetch: electron.fetch } }));

const report = { id: 'report', day: '2026-01-05', activeMinutes: 90, maxParallelTerminals: 4 };
const app = { version: '0.4.0', os: 'darwin', arch: 'arm64' };

beforeEach(() => {
  electron.fetch.mockReset().mockResolvedValue({ ok: true });
});

it('sends exactly the documented fields', async () => {
  await sendUsage('install', report, app);
  const [url, request] = electron.fetch.mock.calls[0];
  expect(url).toBe('https://us.i.posthog.com/i/v0/e/');
  expect(JSON.parse(request.body)).toEqual({
    api_key: expect.any(String),
    event: 'usage',
    distinct_id: 'install',
    uuid: 'report',
    timestamp: '2026-01-05T12:00:00Z',
    properties: {
      $process_person_profile: false,
      $geoip_disable: true,
      app_version: '0.4.0',
      os: 'darwin',
      arch: 'arm64',
      active_minutes: 90,
      max_parallel_terminals: 4
    }
  });
});

it('says only that sharing was turned off', async () => {
  await sendOptOut('install', app);
  expect(JSON.parse(electron.fetch.mock.calls[0][1].body)).toEqual({
    api_key: expect.any(String),
    event: 'telemetry_off',
    distinct_id: 'install',
    properties: {
      $process_person_profile: false,
      $geoip_disable: true,
      app_version: '0.4.0',
      os: 'darwin',
      arch: 'arm64'
    }
  });
});

it('fails when PostHog refuses the report', async () => {
  electron.fetch.mockResolvedValue({ ok: false, status: 500 });
  await expect(sendUsage('install', report, app)).rejects.toThrow('500');
});
