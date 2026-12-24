import React, { useState } from 'react';
import type { AgentConnection, AgentKind, KnownAgent } from '@vibetree/core';
import { Spinner } from '../controls/Spinner';
import { plainButton } from '../controls/styles';
import { useAction } from '../controls/useAction';
import { shortenHome } from '../tasks/describe';
import { ConnectionStatus, type ConnectionTone } from './ConnectionStatus';
import { SettingGroup, SettingRow } from './SettingRow';

export interface AgentConnectionsProps {
  agents: KnownAgent[];
  connections: AgentConnection[];
  /** Also repairs an agent that is set up but does not work */
  connect: (agent: AgentKind) => Promise<unknown>;
  disconnect: (agent: AgentKind) => Promise<unknown>;
  openUrl: (url: string) => void;
}

interface AgentView {
  tone: ConnectionTone;
  status: string;
  detail: string;
  action: 'Connect' | 'Disconnect' | 'Repair' | 'Install';
}

function viewAgent({ installed }: KnownAgent, connection?: AgentConnection): AgentView {
  if (connection?.connected) {
    const detail = shortenHome(connection.configPath);
    return { tone: 'on', status: 'Connected', detail, action: 'Disconnect' };
  }
  if (!installed) {
    const detail = 'Not found on this computer';
    return { tone: 'off', status: 'Not installed', detail, action: 'Install' };
  }
  if (connection?.problem) {
    const { problem } = connection;
    return { tone: 'problem', status: 'Needs repair', detail: problem, action: 'Repair' };
  }
  const detail = 'Its questions only show in the terminal';
  return { tone: 'off', status: 'Not connected', detail, action: 'Connect' };
}

interface AgentRowProps extends Pick<AgentConnectionsProps, 'connect' | 'disconnect' | 'openUrl'> {
  agent: KnownAgent;
  connection?: AgentConnection;
}

const AgentRow: React.FC<AgentRowProps> = ({ agent, connection, connect, disconnect, openUrl }) => {
  const { busy, error, run } = useAction();
  const [justConnected, setJustConnected] = useState(false);
  const { tone, status, detail, action } = viewAgent(agent, connection);

  const act = async () => {
    if (action === 'Install') return openUrl(agent.installUrl);
    if (action === 'Disconnect') {
      setJustConnected(false);
      await run(() => disconnect(agent.kind));
    } else {
      setJustConnected(await run(() => connect(agent.kind)));
    }
  };

  const trustNote = justConnected && agent.kind === 'codex' && action === 'Disconnect';

  return (
    <SettingRow
      label={agent.name}
      detail={trustNote ? 'It will ask you to trust the hooks the next time it starts' : detail}
      error={error}
    >
      <ConnectionStatus tone={tone}>{status}</ConnectionStatus>
      <button
        type="button"
        disabled={busy}
        aria-label={`${action} ${agent.name}`}
        onClick={() => void act()}
        className={`${plainButton} min-w-[92px]`}
      >
        {busy && <Spinner />}
        {action}
      </button>
    </SettingRow>
  );
};

/** Every agent VibeTree knows, whether it works, and the one thing to do about it */
export const AgentConnections: React.FC<AgentConnectionsProps> = ({
  agents,
  connections,
  ...actions
}) => (
  <SettingGroup
    title="Agents"
    note="Connecting adds a VibeTree hook, tools and a skill to the agent's own settings. Disconnecting removes them."
  >
    {agents.map((agent) => (
      <AgentRow
        key={agent.kind}
        agent={agent}
        connection={connections.find((candidate) => candidate.agent === agent.kind)}
        {...actions}
      />
    ))}
  </SettingGroup>
);
