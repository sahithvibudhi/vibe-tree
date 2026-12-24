import { app, BrowserWindow, powerMonitor } from 'electron';
import { ShellSessionManager } from '@vibetree/core';
import { sendOptOut, sendUsage, type AppInfo } from './posthog';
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
  const appInfo: AppInfo = {
    version: app.getVersion(),
    os: process.platform,
    arch: process.arch
  };
  return new Telemetry({
    store,
    available: app.isPackaged && !isDisabledByEnv(process.env),
    isActive: () =>
      BrowserWindow.getFocusedWindow() !== null &&
      powerMonitor.getSystemIdleTime() < IDLE_AFTER_SECONDS,
    countTerminals: () => ShellSessionManager.getInstance().getAllSessions().length,
    send: (installId, report) => sendUsage(installId, report, appInfo),
    sendOptOut: (installId) => sendOptOut(installId, appInfo),
    onChange: (status) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send('telemetry:changed', status);
      }
    }
  });
}
