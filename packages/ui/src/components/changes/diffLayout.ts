import { useCallback, useSyncExternalStore } from 'react';
import type { DiffLayout } from './FileDiff';

/** Auto puts the sides next to each other when there is room */
export type DiffLayoutPreference = 'auto' | DiffLayout;

const KEY = 'vibetree:diff-layout';
const SIDE_BY_SIDE_MIN_WIDTH = 800;

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readPreference(): DiffLayoutPreference {
  const value = localStorage.getItem(KEY);
  return value === 'unified' || value === 'split' ? value : 'auto';
}

/** The user's choice of diff layout, the same everywhere it is shown */
export function useDiffLayoutPreference() {
  const preference = useSyncExternalStore(subscribe, readPreference);
  const setPreference = useCallback((next: DiffLayoutPreference) => {
    if (next === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
    listeners.forEach((listener) => listener());
  }, []);
  return [preference, setPreference] as const;
}

export const isWide = (width: number): boolean => width >= SIDE_BY_SIDE_MIN_WIDTH;

export function resolveDiffLayout(preference: DiffLayoutPreference, width: number): DiffLayout {
  if (preference !== 'auto') return preference;
  return isWide(width) ? 'split' : 'unified';
}
