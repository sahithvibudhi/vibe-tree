import React, { useEffect, useState } from 'react';
import type { KnownAgent } from '@vibetree/core';
import { shortenHome } from './describe';
import { plainButton } from '../controls/styles';
import type { TasksActions, TasksData } from './types';
import { useAction } from '../controls/useAction';

interface ConnectAgentProps
  extends Pick<TasksData, 'connections'>, Pick<TasksActions, 'connectAgent'> {
  agent: KnownAgent;
}

/** Offers to connect an agent that cannot report to VibeTree yet */
export const ConnectAgent: React.FC<ConnectAgentProps> = ({ agent, connections, connectAgent }) => {
  const [justConnected, setJustConnected] = useState(false);
  const { busy, error, run } = useAction();
  const connection = connections.find((candidate) => candidate.agent === agent.kind);

  useEffect(() => setJustConnected(false), [agent.kind]);

  if (!connection) return null;
  if (connection.connected) {
    if (!justConnected) return null;
    return (
      <p role="status" className="mt-6 text-sm text-muted-foreground">
        {agent.name} is connected.
        {agent.kind === 'codex' && ' The next time it starts, it will ask you to trust the hooks.'}
      </p>
    );
  }

  return (
    <section className="mt-6 flex items-center gap-4 rounded-lg border bg-sidebar px-4 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">Answer {agent.name} from here</h2>
        <p className="text-xs text-muted-foreground">
          Adds a VibeTree hook, tools and a skill to its settings, starting with{' '}
          <code className="break-all font-mono text-[11px]">
            {shortenHome(connection.configPath)}
          </code>
          . Without it, questions only show in the terminal.
        </p>
        {error && (
          <p role="alert" className="mt-1 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void run(() => connectAgent(agent.kind)).then((connected) => setJustConnected(connected))
        }
        className={plainButton}
      >
        Connect
      </button>
    </section>
  );
};
