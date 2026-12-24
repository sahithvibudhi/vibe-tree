import { app, BrowserWindow, nativeTheme } from 'electron';
import path from 'path';
import fs from 'fs';
import { ShellSessionManager } from '@vibetree/core';
import { embeddedServer } from './embedded-server';
import { terminalSettingsManager } from './terminal-settings';
import { appSettingsManager } from './app-settings';
import './ide-detector';
import { registerIpcHandlers } from './ipc-handlers';
import { createAppTelemetry } from './app-telemetry';
import { createMenu } from './menu';
import { quitManager } from './quit-manager';
import { titleBarOptions } from './title-bar';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    ...titleBarOptions(nativeTheme.shouldUseDarkColors ? 'dark' : 'light'),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#000000' : '#ffffff',
    icon: path.join(__dirname, '../../assets/icons/VibeTree.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // Prevent timer throttling when app is in background (needed for scheduler)
      backgroundThrottling: false
    }
  });

  // For testing, always load the built files
  const rendererPath = path.join(__dirname, '../renderer/index.html');
  console.log('Loading renderer from:', rendererPath);
  console.log('Renderer file exists:', fs.existsSync(rendererPath));

  mainWindow.loadFile(rendererPath);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  terminalSettingsManager.initialize();
  appSettingsManager.initialize();
  // Specs start past the first run. Those sharing a profile also start with
  // no projects, so one spec's tabs do not reopen in the next
  appSettingsManager.updateSettings({ hasSeenOnboarding: true });
  if (!app.commandLine.hasSwitch('user-data-dir')) {
    appSettingsManager.updateSettings({ openProjects: [], frontProject: null });
  }
  await embeddedServer.start();

  // Failure-injection seam for e2e: shell/git traffic runs over WebSocket
  // now, so specs cannot mock IPC handlers; they patch the session manager
  // through this global instead
  (global as { __vibetreeSessionManager?: ShellSessionManager }).__vibetreeSessionManager =
    ShellSessionManager.getInstance();

  createWindow();
  createMenu(mainWindow);
  registerIpcHandlers(mainWindow, createAppTelemetry());

  quitManager.initialize(mainWindow);
  quitManager.options.onQuitConfirmed = () => embeddedServer.cleanup();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
