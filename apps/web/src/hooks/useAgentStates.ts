import { useEffect, useState } from 'react';
import { agentStatesByWorktree, countAgentStates, type AgentStates } from '@vibetree/core';
import { useWebSocket } from './useWebSocket';
import { useAppStore } from '../store';

/**
 * Live per-session agent states from the server, keyed by session ID.
 * Also exposes a per-worktree rollup for sidebar chips and counts.
 */
export function useAgentStates() {
  const { getAdapter } = useWebSocket();
  const { connected } = useAppStore();
  const [sessionStates, setSessionStates] = useState<AgentStates>({});

  useEffect(() => {
    const adapter = getAdapter();
    if (!adapter || !connected) return;

    let cancelled = false;

    adapter
      .getAgentStates()
      .then((states) => {
        if (!cancelled) setSessionStates(states);
      })
      .catch(() => {
        // The change broadcast below still corrects the state
      });

    const unsubscribe = adapter.onAgentStatesChanged((states) => {
      if (!cancelled) setSessionStates(states);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [getAdapter, connected]);

  const byWorktree = agentStatesByWorktree(sessionStates);
  const counts = countAgentStates(Object.values(byWorktree));

  return { sessionStates, byWorktree, counts };
}
