import React from 'react';
import type { KnownAgent } from '@vibetree/core';
import { Spinner } from '../controls/Spinner';
import { field, plainButton, primaryButton } from '../controls/styles';
import { baseName } from '../tasks/describe';
import type { TasksActions, TasksData } from '../tasks/types';
import { useAction } from '../controls/useAction';
import { StepHeading } from './StepHeading';

interface TaskStepProps {
  projectPath: string;
  agents: TasksData['agents'];
  /** The installed agent that gets the task, if there is one */
  agent?: KnownAgent;
  create: TasksActions['create'];
  title: string;
  onTitleChange: (title: string) => void;
  onDone: () => void;
}

export const TaskStep: React.FC<TaskStepProps> = ({
  projectPath,
  agents,
  agent,
  create,
  title,
  onTitleChange,
  onDone
}) => {
  const { busy, error, run } = useAction();
  const kind = agent?.kind ?? agents[0]?.kind;
  const canStart = title.trim().length > 0 && !!kind && !busy;

  const start = () =>
    run(async () => {
      if (!canStart) return;
      await create([{ title: title.trim(), projectPath, agent: kind, start: !!agent }]);
      onDone();
    });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void start();
      }}
    >
      <StepHeading title="What should get done first?">
        {agent
          ? `${agent.name} starts on it in ${baseName(projectPath)}, on its own branch.`
          : `It waits in ${baseName(projectPath)} until you install an agent.`}
      </StepHeading>
      <label htmlFor="first-task" className="mb-1.5 block text-sm font-semibold">
        First task
      </label>
      <input
        id="first-task"
        autoFocus
        value={title}
        onChange={(event) => onTitleChange(event.target.value)}
        placeholder="Fix the flaky upload test"
        className={`${field} h-9 w-full px-3`}
      />
      {error && (
        <p role="alert" className="pt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2 pt-6">
        <button type="submit" disabled={!canStart} className={primaryButton}>
          {busy && <Spinner />}
          {agent ? 'Start task' : 'Save task'}
        </button>
        <button type="button" onClick={onDone} className={plainButton}>
          Not now
        </button>
      </div>
    </form>
  );
};
