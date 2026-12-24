import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsStore } from './settings-store';

const electron = vi.hoisted(() => ({ userData: '' }));
vi.mock('electron', () => ({ app: { getPath: () => electron.userData } }));

const defaults = { size: 14, name: 'mono' };

describe('SettingsStore', () => {
  let root: string;
  let file: string;

  const openStore = () => {
    const store = new SettingsStore('test-settings.json', defaults);
    store.initialize();
    return store;
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'settings-store-'));
    electron.userData = path.join(root, 'profile');
    file = path.join(electron.userData, 'test-settings.json');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('persists updates across instances, creating the directory', () => {
    expect(openStore().updateSettings({ size: 18 })).toEqual({ size: 18, name: 'mono' });
    expect(openStore().getSettings()).toEqual({ size: 18, name: 'mono' });
  });

  it('fills in settings missing from an older file', () => {
    fs.mkdirSync(electron.userData);
    fs.writeFileSync(file, '{"name":"serif"}');
    expect(openStore().getSettings()).toEqual({ size: 14, name: 'serif' });
  });

  it('falls back to defaults when the file is corrupt', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fs.mkdirSync(electron.userData);
    fs.writeFileSync(file, '{nope');
    expect(openStore().getSettings()).toEqual(defaults);
  });

  it('resets the saved file to defaults', () => {
    const store = openStore();
    store.updateSettings({ size: 18 });
    store.resetToDefaults();
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(defaults);
  });

  it('hands out copies', () => {
    const store = openStore();
    store.getSettings().size = 99;
    expect(store.getSettings().size).toBe(14);
  });

  it('does not write before it is initialized', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = new SettingsStore('test-settings.json', defaults);
    store.updateSettings({ size: 18 });
    expect(fs.existsSync(file)).toBe(false);
  });
});
