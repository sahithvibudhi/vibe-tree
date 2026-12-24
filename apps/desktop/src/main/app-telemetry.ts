import { app, BrowserWindow, powerMonitor } from 'electron';
import { ShellSessionManager } from '@vibetree/core';
import { POSTHOG_TOKEN, sendUsage } from './posthog';
import { SettingsStore } from './settings-store';
import { isDisabledByEnv, Telemetry, type TelemetryState } from './telemetry';

const IDLE_AFTER_SECONDS = 5 * 60;

const store = new SettingsStore<TelemetryState>('telemetry.json', {
  consent: 'unset',
  installId: null,
  unsent: []
});

/** Must run after app is ready */
export function createAppTelemetry(): Telemetry {
  store.initialize();
  return new Telemetry({
    store,
    available: app.isPackaged && POSTHOG_TOKEN !== '' && !isDisabledByEnv(process.env),
    isActive: () =>
      BrowserWindow.getFocusedWindow() !== null &&
      powerMonitor.getSystemIdleTime() < IDLE_AFTER_SECONDS,
    countTerminals: () => ShellSessionManager.getInstance().getAllSessions().length,
    send: (installId, report) =>
      sendUsage(installId, report, {
        version: app.getVersion(),
        os: process.platform,
        arch: process.arch
      }),
    onChange: (status) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send('telemetry:changed', status);
      }
    }
  });
}
