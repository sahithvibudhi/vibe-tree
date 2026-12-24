import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaskGroup } from '@vibetree/core';
import { playSound } from '../services/sounds';
import { soundFor, useTaskSounds } from './useTaskSounds';

vi.mock('../services/sounds', () => ({ playSound: vi.fn() }));

const groups = (entries: Record<string, TaskGroup>) => new Map(Object.entries(entries));

describe('soundFor', () => {
  it.each([
    [
      'a task that needs the user first',
      { a: 'working', b: 'working' },
      { a: 'needs-you', b: 'done' },
      'needs-you'
    ],
    ['a finished task', { a: 'needs-you' }, { a: 'done' }, 'done'],
    ['a started task', { a: 'later' }, { a: 'working' }, 'started'],
    ['a new task that starts', { a: 'later' }, { a: 'later', b: 'working' }, 'started'],
    ['nothing new', { a: 'needs-you' }, { a: 'needs-you' }, null],
    ['a removed task', { a: 'done' }, {}, null]
  ] as const)('announces %s', (_, before, after, sound) => {
    expect(soundFor(groups(before), groups(after))).toBe(sound);
  });
});

describe('useTaskSounds', () => {
  const setSounds = (sounds: boolean) =>
    vi
      .mocked(window.electronAPI.notification.getSettings)
      .mockResolvedValue({ enabled: true, sounds });

  beforeEach(() => {
    vi.clearAllMocks();
    window.electronAPI = {
      ...window.electronAPI,
      notification: { ...window.electronAPI?.notification, getSettings: vi.fn() }
    };
  });

  const finishATask = () => {
    const hook = renderHook(({ value }) => useTaskSounds(value), {
      initialProps: { value: groups({}) }
    });
    hook.rerender({ value: groups({ a: 'needs-you' }) });
    expect(window.electronAPI.notification.getSettings).not.toHaveBeenCalled();
    hook.rerender({ value: groups({ a: 'done' }) });
  };

  it('plays once tasks have loaded', async () => {
    setSounds(true);
    finishATask();
    await waitFor(() => expect(playSound).toHaveBeenCalledWith('done'));
    expect(playSound).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when sounds are off', async () => {
    setSounds(false);
    finishATask();
    await waitFor(() =>
      expect(window.electronAPI.notification.getSettings).toHaveBeenCalledTimes(1)
    );
    expect(playSound).not.toHaveBeenCalled();
  });
});
