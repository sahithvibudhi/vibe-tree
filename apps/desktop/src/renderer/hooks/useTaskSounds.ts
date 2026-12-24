import { useEffect, useRef } from 'react';
import type { TaskGroup } from '@vibetree/core';
import { playSound, type Sound } from '../services/sounds';

type Groups = ReadonlyMap<string, TaskGroup>;

/** The one sound worth making when tasks move between groups, the most urgent first */
export function soundFor(before: Groups, after: Groups): Sound | null {
  const entered = (group: TaskGroup) =>
    [...after].some(([id, now]) => now === group && before.get(id) !== group);
  if (entered('needs-you')) return 'needs-you';
  if (entered('done')) return 'done';
  if (entered('working')) return 'started';
  return null;
}

/** Plays a sound when a task starts, needs the user or is done, if sounds are on */
export function useTaskSounds(groups: Groups): void {
  const previous = useRef<Groups>();

  useEffect(() => {
    const before = previous.current;
    previous.current = groups;
    // The first tasks to load were there before, so they are not news
    const sound = before && before.size > 0 ? soundFor(before, groups) : null;
    if (!sound) return;
    window.electronAPI.notification
      .getSettings()
      .then(({ sounds }) => {
        if (sounds) playSound(sound);
      })
      .catch(() => {});
  }, [groups]);
}
