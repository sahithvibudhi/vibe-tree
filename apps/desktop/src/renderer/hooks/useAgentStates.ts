import { useEffect, useState } from 'react';
import { agentStatesByWorktree, type AgentState, type AgentStates } from '@vibetree/core';
import { backend } from '../services/backend';

/** Live agent state for each worktree path that has a terminal session */
export function useAgentStates(): Record<string, AgentState> {
  const [sessions, setSessions] = useState<AgentStates>({});

  useEffect(() => {
    let current = true;
    const unsubscribe = backend.shell.onAgentStatesChanged((states) => {
      if (current) setSessions(states);
    });
    backend.shell
      .getAgentStates()
      .then((states) => {
        if (current) setSessions(states);
      })
      .catch(() => {
        // The next change event corrects the state
      });

    return () => {
      current = false;
      unsubscribe();
    };
  }, []);

  return agentStatesByWorktree(sessions);
}
