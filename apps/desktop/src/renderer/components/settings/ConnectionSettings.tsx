import { useEffect } from 'react';
import { AgentConnections } from '@vibetree/ui';
import type { Theme } from '@vibetree/core';
import { useTasks } from '../../contexts/TasksContext';
import { GitHubSettings } from './GitHubSettings';

export function ConnectionSettings({ theme }: { theme: Theme }) {
  const { data, actions, disconnectAgent, refreshAgents } = useTasks();

  // Agents are installed and signed in outside VibeTree, so look again on return
  useEffect(() => {
    const refresh = () =>
      void refreshAgents().catch((error) => console.error('Could not check agents:', error));
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refreshAgents]);

  return (
    <>
      <AgentConnections
        agents={data.agents}
        connections={data.connections}
        connect={actions.connectAgent}
        disconnect={disconnectAgent}
        openUrl={actions.openUrl}
      />
      <GitHubSettings theme={theme} />
    </>
  );
}
