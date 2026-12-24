import React, { useState } from 'react';
import type { AgentKind } from '@vibetree/core';
import { Spinner } from '../controls/Spinner';
import { plainButton, primaryButton } from '../controls/styles';
import { shortenHome } from '../tasks/describe';
import type { TasksActions, TasksData } from '../tasks/types';
import { useAction } from '../controls/useAction';
import { AgentSwitch } from './AgentSwitch';
import { StepHeading } from './StepHeading';

interface AgentsStepProps {
  installed: TasksData['agents'];
  connections: TasksData['connections'];
  connectAgent: TasksActions['connectAgent'];
  declined: AgentKind[];
  onDeclinedChange: (declined: AgentKind[]) => void;
  onNext: () => void;
}

export const AgentsStep: React.FC<AgentsStepProps> = ({
  installed,
  connections,
  connectAgent,
  declined,
  onDeclinedChange,
  onNext
}) => {
  const { busy, error, run } = useAction();
  const [connected, setConnected] = useState<AgentKind[]>([]);
  const connectionOf = (kind: AgentKind) => connections.find(({ agent }) => agent === kind);

  const unconnected = installed.filter(
    ({ kind }) =>
      !declined.includes(kind) &&
      !connected.includes(kind) &&
      connectionOf(kind)?.connected === false
  );

  const connect = () =>
    run(async () => {
      for (const { kind } of unconnected) {
        await connectAgent(kind);
        setConnected((current) => [...current, kind]);
      }
      onNext();
    });

  const toggle = (kind: AgentKind) =>
    onDeclinedChange(
      declined.includes(kind) ? declined.filter((other) => other !== kind) : [...declined, kind]
    );

  return (
    <>
      <StepHeading title="Give every agent its own branch">
        VibeTree runs them side by side and tells you when one needs you.
      </StepHeading>
      <div className="-mx-2.5">
        {installed.map(({ kind, name }) => {
          const connection = connectionOf(kind);
          return (
            <AgentSwitch
              key={kind}
              name={name}
              detail={connection && shortenHome(connection.configPath)}
              on={!declined.includes(kind)}
              onToggle={() => toggle(kind)}
            />
          );
        })}
      </div>
      <p className="pt-3 text-xs text-muted-foreground">
        {installed.length > 0
          ? 'Connecting adds a VibeTree hook, tools and a skill to the settings of each agent you leave on.'
          : 'VibeTree found no agents on this computer. You can carry on, and install Claude Code, Codex, OpenCode or Pi later.'}
        {unconnected.some(({ kind }) => kind === 'codex') &&
          ' Codex will ask you to trust the hooks the next time it starts.'}
      </p>
      {error && (
        <p role="alert" className="pt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2 pt-6">
        <button
          type="button"
          disabled={busy}
          onClick={() => void connect()}
          className={primaryButton}
        >
          {busy && <Spinner />}
          {unconnected.length > 0 ? 'Connect' : 'Continue'}
        </button>
        {unconnected.length > 0 && (
          <button type="button" disabled={busy} onClick={onNext} className={plainButton}>
            Not now
          </button>
        )}
      </div>
    </>
  );
};
