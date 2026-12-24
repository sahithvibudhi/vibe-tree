import React, { useState } from 'react';
import type { AgentKind } from '@vibetree/core';
import { Spinner } from '../controls/Spinner';
import { baseName, shortenHome } from '../tasks/describe';
import { field, plainButton, primaryButton } from '../controls/styles';
import type { TasksActions, TasksData } from '../tasks/types';
import { useAction } from '../tasks/useAction';
import { Scene } from './Scene';

export interface OnboardingProps {
  data: Pick<TasksData, 'agents' | 'connections' | 'projects'>;
  actions: Pick<TasksActions, 'connectAgent' | 'create'>;
  pickFolder: () => Promise<string | undefined>;
  /** The user chose a project. Called before the first task is created */
  onProject: (path: string) => void;
  onDone: () => void;
}

const STEPS = ['agents', 'project', 'task'] as const;
type Step = (typeof STEPS)[number];

const TREE_HEIGHT: Record<Step, number> = { agents: 130, project: 180, task: 225 };
const MAX_PROJECTS = 4;

/** First run: connect agents, pick a project, start a task. A tree grows with each choice */
export const Onboarding: React.FC<OnboardingProps> = ({
  data,
  actions,
  pickFolder,
  onProject,
  onDone
}) => {
  const [step, setStep] = useState<Step>('agents');
  const [declined, setDeclined] = useState<AgentKind[]>([]);
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const { busy, error, run } = useAction();

  const installed = data.agents.filter((agent) => agent.installed);
  const chosen = installed.filter(({ kind }) => !declined.includes(kind));
  const agent = chosen[0] ?? installed[0];
  const connectionOf = (kind: AgentKind) =>
    data.connections.find((connection) => connection.agent === kind);

  const unconnected = chosen.filter(({ kind }) => connectionOf(kind)?.connected === false);

  const connect = () =>
    run(async () => {
      for (const { kind } of unconnected) await actions.connectAgent(kind);
      setStep('project');
    });

  const choose = (path: string) => {
    setProjectPath(path);
    onProject(path);
    setStep('task');
  };

  const chooseFolder = () =>
    run(async () => {
      const path = await pickFolder();
      if (path) choose(path);
    });

  const startTask = () =>
    run(async () => {
      const kind = agent?.kind ?? data.agents[0]?.kind;
      if (!projectPath || !kind) return;
      await actions.create([{ title: title.trim(), projectPath, agent: kind, start: !!agent }]);
      onDone();
    });

  const hasTask = step === 'task' && title.trim().length > 0;

  return (
    <div className="grid h-[440px] grid-cols-2">
      <Scene
        height={TREE_HEIGHT[step]}
        branches={chosen.length + STEPS.indexOf(step)}
        fruits={hasTask ? 1 : 0}
        mood={hasTask ? 'working' : 'idle'}
      />
      <form
        className="flex min-w-0 flex-col px-7 pb-6 pt-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (step === 'agents') void connect();
          if (step === 'task' && hasTask) void startTask();
        }}
      >
        {step === 'agents' && (
          <>
            <Heading title="Give every agent its own branch">
              VibeTree runs them side by side and tells you when one needs you.
            </Heading>
            <div className="-mx-2 min-h-0 flex-1 overflow-y-auto">
              {installed.map(({ kind, name }) => {
                const connection = connectionOf(kind);
                return (
                  <AgentSwitch
                    key={kind}
                    name={name}
                    detail={connection && shortenHome(connection.configPath)}
                    on={!declined.includes(kind)}
                    onToggle={() =>
                      setDeclined((current) =>
                        current.includes(kind)
                          ? current.filter((other) => other !== kind)
                          : [...current, kind]
                      )
                    }
                  />
                );
              })}
              <p className="px-2 pt-3 text-xs text-muted-foreground">
                {installed.length > 0
                  ? 'Connecting adds a VibeTree hook, tools and a skill to the settings of each agent you leave on.'
                  : 'VibeTree found no agents on this computer. You can carry on, and install Claude Code, Codex, OpenCode or Pi later.'}
                {unconnected.some(({ kind }) => kind === 'codex') &&
                  ' Codex will ask you to trust the hooks the next time it starts.'}
              </p>
            </div>
          </>
        )}

        {step === 'project' && (
          <>
            <Heading title="Where do you want to start?">Pick a git repository.</Heading>
            <div className="-mx-2 min-h-0 flex-1 overflow-y-auto">
              {data.projects.slice(0, MAX_PROJECTS).map(({ path, name }) => (
                <button key={path} type="button" onClick={() => choose(path)} className={row}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {shortenHome(path)}
                    </span>
                  </span>
                </button>
              ))}
              <button
                type="button"
                autoFocus
                disabled={busy}
                onClick={() => void chooseFolder()}
                className={`${data.projects.length > 0 ? plainButton : primaryButton} mx-2 mt-3`}
              >
                Choose a folder
              </button>
            </div>
          </>
        )}

        {step === 'task' && projectPath && (
          <>
            <Heading title="What should get done first?">
              {agent
                ? `${agent.name} starts on it in ${baseName(projectPath)}, on its own branch.`
                : `It waits in ${baseName(projectPath)} until you install an agent.`}
            </Heading>
            <div className="flex-1">
              <label htmlFor="first-task" className="mb-1.5 block text-sm font-semibold">
                First task
              </label>
              <input
                id="first-task"
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Fix the flaky upload test"
                className={`${field} h-9 w-full px-3`}
              />
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2 pt-4">
          {step !== 'project' && (
            <button
              type="submit"
              disabled={busy || (step === 'task' && !hasTask)}
              className={primaryButton}
            >
              {busy && <Spinner />}
              {step === 'agents' && (unconnected.length > 0 ? 'Connect' : 'Continue')}
              {step === 'task' && (agent ? 'Start task' : 'Save task')}
            </button>
          )}
          <button
            type="button"
            onClick={() => (step === 'agents' ? setStep('project') : onDone())}
            className={plainButton}
          >
            Not now
          </button>
          <span className="flex-1" />
          <span className="text-xs text-muted-foreground">
            {STEPS.indexOf(step) + 1} of {STEPS.length}
          </span>
        </div>
      </form>
    </div>
  );
};

const row =
  'flex min-h-[46px] w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

const Heading: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <header className="mb-4">
    <h2 className="font-display text-[24px] font-semibold leading-7">{title}</h2>
    <p className="mt-1.5 text-sm text-muted-foreground">{children}</p>
  </header>
);

interface AgentSwitchProps {
  name: string;
  detail?: string;
  on: boolean;
  onToggle: () => void;
}

const AgentSwitch: React.FC<AgentSwitchProps> = ({ name, detail, on, onToggle }) => (
  <button type="button" role="switch" aria-checked={on} onClick={onToggle} className={row}>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold">{name}</span>
      {detail && (
        <span className="block truncate font-mono text-[11px] text-muted-foreground">{detail}</span>
      )}
    </span>
    <span
      aria-hidden="true"
      className={`h-5 w-[34px] flex-none rounded-full p-0.5 transition-colors ${on ? 'bg-working' : 'bg-input'}`}
    >
      <span
        className={`block h-4 w-4 rounded-full bg-card transition-transform duration-200 ease-spring motion-reduce:transition-none ${on ? 'translate-x-3.5' : ''}`}
      />
    </span>
  </button>
);
