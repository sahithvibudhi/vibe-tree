import React, { useEffect, useMemo, useState } from 'react';
import type { AgentKind } from '@vibetree/core';
import { Coconut } from '../character/Coconut';
import { overallMood } from '../character/mood';
import { PalmShade } from '../character/PalmShade';
import { DayCard } from '../daycard/DayCard';
import { finishedToday } from '../daycard/finishedToday';
import { viewTasks } from './describe';
import { NewTaskForm } from './NewTaskForm';
import { TaskList } from './TaskList';
import { TaskPane } from './TaskPane';
import type { TasksActions, TasksData } from './types';
import { useAction } from '../controls/useAction';

export interface TasksScreenProps {
  data: TasksData;
  actions: TasksActions;
  defaultProjectPath?: string;
  /** Picked first for a new task. The last agent used when not set */
  defaultAgent?: AgentKind;
}

const MINUTE = 60_000;

/** Everything the user has going on, across projects: what needs them, what runs, what waits */
export const TasksScreen: React.FC<TasksScreenProps> = ({
  data,
  actions,
  defaultProjectPath,
  defaultAgent
}) => {
  const views = useMemo(() => viewTasks(data), [data]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lastAgent, setLastAgent] = useState<AgentKind | undefined>(data.tasks.at(-1)?.agent);
  const [now, setNow] = useState(Date.now);
  const { error, run } = useAction();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);

  const { mood, line } = overallMood(views);
  const finished = finishedToday(views, now);
  const selected = views.find(({ task }) => task.id === selectedId);

  return (
    <div className="flex h-full select-none bg-background">
      <TaskList
        views={views}
        projects={data.projects}
        selectedId={selected?.task.id ?? null}
        now={now}
        onSelect={setSelectedId}
        onStart={(id) => {
          setSelectedId(id);
          void run(() => actions.start(id));
        }}
      />
      <main className="relative min-w-0 flex-1">
        {error && (
          <p role="alert" className="px-8 pt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        {selected ? (
          <TaskPane key={selected.task.id} view={selected} now={now} actions={actions} />
        ) : (
          <div className="h-full overflow-y-auto px-8 py-6">
            <PalmShade />
            <div className="relative mb-6 flex items-center gap-4">
              <Coconut mood={mood} size={88} />
              <p className="max-w-sm font-display text-[21px] font-semibold leading-[26px]">
                {line}
              </p>
            </div>
            <NewTaskForm
              projects={data.projects}
              agents={data.agents}
              connections={data.connections}
              create={actions.create}
              connectAgent={actions.connectAgent}
              defaultProjectPath={defaultProjectPath}
              defaultAgent={defaultAgent ?? lastAgent}
              onCreated={(tasks, started) => {
                setLastAgent(tasks[0]?.agent);
                if (started && tasks.length === 1) setSelectedId(tasks[0].id);
              }}
            />
            {finished > 0 && (
              <div className="relative mt-8">
                <DayCard key={finished} finished={finished} />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
