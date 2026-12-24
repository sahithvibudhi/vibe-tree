import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import type { ElectronAPI } from '../renderer/types/electron';

const { exposed } = vi.hoisted(() => ({ exposed: {} as Record<string, unknown> }));

vi.mock('electron', async () => {
  const { EventEmitter } = await import('events');
  return {
    contextBridge: {
      exposeInMainWorld: (name: string, api: unknown) => {
        exposed[name] = api;
      }
    },
    ipcRenderer: new EventEmitter(),
    webUtils: {}
  };
});

describe('preload bridge', () => {
  it('stops delivering theme changes after unsubscribing', async () => {
    const { ipcRenderer } = await import('electron');
    await import('./index');
    const api = exposed.electronAPI as ElectronAPI;
    const ipc = ipcRenderer as unknown as EventEmitter;
    const onTheme = vi.fn();

    const unsubscribe = api.theme.onChange(onTheme);
    ipc.emit('theme:changed', {}, 'dark');
    unsubscribe();
    ipc.emit('theme:changed', {}, 'light');

    expect(onTheme.mock.calls).toEqual([['dark']]);
  });
});
