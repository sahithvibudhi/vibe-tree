import React, { useState } from 'react';
import { parseTaskTitles, type AgentKind, type Task } from '@vibetree/core';
import { Spinner } from '../controls/Spinner';
import { ConnectAgent } from './ConnectAgent';
import { Select } from '../controls/Select';
import { card, plainButton, primaryButton } from '../controls/styles';
import type { TasksActions, TasksData } from './types';
import { useAction } from '../controls/useAction';

interface NewTaskFormProps
  extends
    Pick<TasksData, 'projects' | 'agents' | 'connections'>,
    Pick<TasksActions, 'create' | 'connectAgent'> {
  defaultProjectPath?: string;
  defaultAgent?: AgentKind;
  onCreated: (tasks: Task[], started: boolean) => void;
}

export const NewTaskForm: React.FC<NewTaskFormProps> = ({
  projects,
  agents,
  connections,
  create,
  connectAgent,
  defaultProjectPath,
  defaultAgent,
  onCreated
}) => {
  const [draft, setDraft] = useState('');
  const [pickedProject, setPickedProject] = useState(defaultProjectPath);
  const [pickedAgent, setPickedAgent] = useState<AgentKind>();
  const { busy, error, run } = useAction();

  const project = projects.find(({ path }) => path === pickedProject) ?? projects[0];
  const installed = agents.filter((candidate) => candidate.installed);
  const agent =
    installed.find(({ kind }) => kind === (pickedAgent ?? defaultAgent)) ?? installed[0];
  const titles = parseTaskTitles(draft);
  const canSave = titles.length > 0 && !!project && agents.length > 0 && !busy;

  const submit = (start: boolean) => {
    const kind = agent?.kind ?? agents[0]?.kind;
    if (!canSave || !kind || (start && !agent)) return;
    void run(async () => {
      const tasks = titles.map((title) => ({
        title,
        projectPath: project.path,
        agent: kind,
        start
      }));
      onCreated(await create(tasks), start);
      setDraft('');
    });
  };

  return (
    <div className="relative max-w-[660px]">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(true);
        }}
      >
        <label htmlFor="new-task" className="mb-2 block text-sm font-semibold">
          What should get done?
        </label>
        <div className={`${card} border-input focus-within:ring-2 focus-within:ring-ring`}>
          <textarea
            id="new-task"
            autoFocus
            rows={4}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                submit(true);
              }
            }}
            placeholder="One task per line. Each gets its own worktree and agent."
            className="block w-full resize-none bg-transparent px-3.5 py-3 text-[14.5px] leading-relaxed outline-none placeholder:text-muted-foreground"
          />
          <div className="flex flex-wrap items-center gap-2 border-t p-2">
            <Select
              aria-label="Project"
              value={project?.path}
              onChange={(event) => setPickedProject(event.target.value)}
            >
              {projects.map(({ path, name }) => (
                <option key={path} value={path}>
                  {name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Agent"
              value={agent?.kind}
              onChange={(event) => setPickedAgent(event.target.value as AgentKind)}
            >
              {agents.map(({ kind, name, installed: available }) => (
                <option key={kind} value={kind} disabled={!available}>
                  {available ? name : `${name} (not installed)`}
                </option>
              ))}
            </Select>
            <span className="flex-1" />
            <button
              type="button"
              disabled={!canSave}
              onClick={() => submit(false)}
              className={plainButton}
            >
              Save for later
            </button>
            <button type="submit" disabled={!canSave || !agent} className={primaryButton}>
              {busy && <Spinner />}
              {titles.length > 1 ? `Start ${titles.length} tasks` : 'Start task'}
            </button>
          </div>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {agents.length > 0 && installed.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          VibeTree found none of these agents on this computer. Install one to start tasks. You can
          still save them for later.
        </p>
      )}
      {agent && (
        <ConnectAgent agent={agent} connections={connections} connectAgent={connectAgent} />
      )}
    </div>
  );
};
