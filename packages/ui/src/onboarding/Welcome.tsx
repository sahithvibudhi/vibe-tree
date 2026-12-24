import React, { useState } from 'react';
import type { AgentKind, RecentProject } from '@vibetree/core';
import type { TasksActions, TasksData } from '../tasks/types';
import { AgentsStep } from './AgentsStep';
import { ProjectStep } from './ProjectStep';
import { Scene } from './Scene';
import { TaskStep } from './TaskStep';

export interface WelcomeProps {
  /** Also asks which agents to connect, and for a first task */
  firstRun: boolean;
  data: Pick<TasksData, 'agents' | 'connections'>;
  actions: Pick<TasksActions, 'connectAgent' | 'create'>;
  /** Folder of the open project, if there is one */
  projectPath?: string;
  recentProjects: RecentProject[];
  pickFolder: () => Promise<string | undefined>;
  /** Rejects with the reason when the folder cannot be opened */
  openProject: (path: string) => Promise<unknown>;
  forgetProject: (path: string) => void;
  /** The first run is over */
  onDone: () => void;
}

const STEPS = ['agents', 'project', 'task'] as const;
type Step = (typeof STEPS)[number];

const TREE_HEIGHT: Record<Step, number> = { agents: 130, project: 180, task: 225 };

/** The starting page. A tree grows with each choice */
export const Welcome: React.FC<WelcomeProps> = ({
  firstRun,
  data: { agents, connections },
  actions,
  projectPath,
  recentProjects,
  pickFolder,
  openProject,
  forgetProject,
  onDone
}) => {
  const [agentsChosen, setAgentsChosen] = useState(!firstRun);
  const [declined, setDeclined] = useState<AgentKind[]>([]);
  const [title, setTitle] = useState('');

  const installed = agents.filter((agent) => agent.installed);
  const chosen = installed.filter(({ kind }) => !declined.includes(kind));

  let step: Step = 'agents';
  if (agentsChosen) step = firstRun && projectPath ? 'task' : 'project';
  const hasTask = step === 'task' && title.trim().length > 0;

  return (
    <div
      className="grid h-full min-h-0 grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
      data-testid="welcome"
    >
      <Scene
        height={TREE_HEIGHT[step]}
        branches={chosen.length + STEPS.indexOf(step)}
        fruits={hasTask ? 1 : 0}
        mood={hasTask ? 'working' : 'idle'}
      />
      <div className="flex min-h-0 min-w-0 flex-col px-10 py-8">
        <div className="m-auto flex min-h-0 w-full max-w-[400px] flex-col">
          {step === 'agents' && (
            <AgentsStep
              installed={installed}
              connections={connections}
              connectAgent={actions.connectAgent}
              declined={declined}
              onDeclinedChange={setDeclined}
              onNext={() => setAgentsChosen(true)}
            />
          )}
          {step === 'project' && (
            <ProjectStep
              recentProjects={recentProjects}
              pickFolder={pickFolder}
              openProject={openProject}
              forgetProject={forgetProject}
            />
          )}
          {step === 'task' && projectPath && (
            <TaskStep
              projectPath={projectPath}
              agents={agents}
              agent={chosen[0] ?? installed[0]}
              create={actions.create}
              title={title}
              onTitleChange={setTitle}
              onDone={onDone}
            />
          )}
        </div>
        {firstRun && (
          <p className="mx-auto w-full max-w-[400px] flex-none text-xs text-muted-foreground">
            {STEPS.indexOf(step) + 1} of {STEPS.length}
          </p>
        )}
      </div>
    </div>
  );
};
