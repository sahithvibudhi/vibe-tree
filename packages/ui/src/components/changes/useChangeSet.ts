import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangedFile, ChangeSet, DiffScope } from '@vibetree/core';

export interface ChangesSource {
  getChangeSet(scope: DiffScope): Promise<ChangeSet>;
  getFileDiff(scope: DiffScope, file: ChangedFile): Promise<string>;
}

const REFRESH_INTERVAL_MS = 5000;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Could not load changes';

/**
 * Keeps the change set of a scope current while the page is visible, since
 * agents edit files in the background. `revision` grows with every refresh.
 */
export function useChangeSet(source: ChangesSource, scope: DiffScope) {
  const [changeSet, setChangeSet] = useState<ChangeSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const latestRequest = useRef(0);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    inFlight.current = true;
    setRefreshing(true);
    try {
      const next = await source.getChangeSet(scope);
      if (request !== latestRequest.current) return;
      setChangeSet(next);
      setError(null);
      setRevision((n) => n + 1);
    } catch (err) {
      if (request === latestRequest.current) setError(errorMessage(err));
    } finally {
      if (request === latestRequest.current) {
        inFlight.current = false;
        setRefreshing(false);
      }
    }
  }, [source, scope]);

  useEffect(() => {
    refresh();
    const refreshIfIdle = () => {
      if (document.visibilityState === 'visible' && !inFlight.current) refresh();
    };
    const timer = setInterval(refreshIfIdle, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshIfIdle);
    return () => {
      latestRequest.current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfIdle);
    };
  }, [refresh]);

  // The previous scope's files stay in state until the new ones arrive
  const current = changeSet?.scope === scope ? changeSet : null;
  return { changeSet: current, error, refreshing, revision, refresh };
}

interface LoadedDiff {
  key: string;
  text: string;
}

/** Loads the diff of one file and reloads it on every new `revision` unless `frozen`. */
export function useFileDiff(
  source: ChangesSource,
  scope: DiffScope,
  file: ChangedFile | undefined,
  revision: number,
  frozen: boolean
) {
  const [loaded, setLoaded] = useState<LoadedDiff | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const key = file ? JSON.stringify([scope, file.kind, file.oldPath, file.path]) : null;
  const fileRef = useRef(file);
  fileRef.current = file;

  useEffect(() => {
    const target = fileRef.current;
    if (!key || !target || frozen) return;
    let cancelled = false;
    source.getFileDiff(scope, target).then(
      (text) => {
        if (cancelled) return;
        setFailed(null);
        setLoaded((prev) => (prev?.key === key && prev.text === text ? prev : { key, text }));
      },
      (err) => {
        if (!cancelled) setFailed({ key, message: errorMessage(err) });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [source, scope, key, revision, frozen]);

  return {
    text: loaded?.key === key ? loaded.text : null,
    error: failed?.key === key ? failed.message : null
  };
}
