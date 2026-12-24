import { useEffect, useState } from 'react';

interface LiveSource<T> {
  load: () => Promise<T>;
  subscribe: (callback: (value: T) => void) => () => void;
}

/** A server value that stays current. An update always beats a slower first load */
export function useLive<T>({ load, subscribe }: LiveSource<T>, initial: T): T {
  const [value, setValue] = useState(initial);

  useEffect(() => {
    let updated = false;
    let disposed = false;
    const unsubscribe = subscribe((next) => {
      updated = true;
      setValue(next);
    });
    load()
      .then((loaded) => {
        if (!updated && !disposed) setValue(loaded);
      })
      .catch((error) => console.error('Could not load from the server:', error));
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [load, subscribe]);

  return value;
}
