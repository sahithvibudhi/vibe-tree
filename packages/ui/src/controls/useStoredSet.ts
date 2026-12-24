import { useCallback, useState } from 'react';

function read(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** A set of names that is still there after a restart */
export function useStoredSet(key: string): [ReadonlySet<string>, (item: string) => void] {
  const [items, setItems] = useState<ReadonlySet<string>>(() => new Set(read(key)));

  const toggle = useCallback(
    (item: string) => {
      const next = new Set(items);
      if (!next.delete(item)) next.add(item);
      localStorage.setItem(key, JSON.stringify([...next]));
      setItems(next);
    },
    [items, key]
  );

  return [items, toggle];
}
