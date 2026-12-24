import React from 'react';
import { Chevron } from '../controls/Chevron';
import { plainButton } from '../controls/styles';
import { useStoredSet } from '../controls/useStoredSet';
import {
  formatAge,
  GROUP_NAMES,
  groupByProject,
  type ProjectTasks,
  type TaskView
} from './describe';
import { StatusIcon } from './StatusIcon';
import type { TaskProject } from './types';

interface TaskListProps {
  views: TaskView[];
  projects: TaskProject[];
  selectedId: string | null;
  now: number;
  onSelect: (id: string | null) => void;
  onStart: (id: string) => void;
}

export const TaskList: React.FC<TaskListProps> = ({ views, projects, selectedId, ...rows }) => {
  const [folded, toggleFolded] = useStoredSet('vibetree:folded-projects');
  const [doneShown, toggleDone] = useStoredSet('vibetree:projects-showing-done');
  const { onSelect } = rows;

  return (
    <nav aria-label="Tasks" className="flex h-full w-80 flex-none flex-col border-r bg-sidebar">
      <div className="px-2.5 pb-0.5 pt-2.5">
        <button
          type="button"
          aria-pressed={selectedId === null}
          onClick={() => onSelect(null)}
          className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-sm font-semibold hover:border-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <svg
            aria-hidden="true"
            width={14}
            height={14}
            viewBox="0 0 14 14"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path d="M7 2.5V11.5M2.5 7H11.5" />
          </svg>
          New task
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3.5">
        {groupByProject(views, projects).map((project) => (
          <ProjectSection
            key={project.path}
            {...rows}
            project={project}
            selectedId={selectedId}
            expanded={!folded.has(project.path)}
            onToggle={() => toggleFolded(project.path)}
            doneExpanded={doneShown.has(project.path)}
            onToggleDone={() => toggleDone(project.path)}
          />
        ))}
      </div>
    </nav>
  );
};

type RowProps = Pick<TaskListProps, 'selectedId' | 'now' | 'onSelect' | 'onStart'>;

interface ProjectSectionProps extends RowProps {
  project: ProjectTasks;
  expanded: boolean;
  onToggle: () => void;
  doneExpanded: boolean;
  onToggleDone: () => void;
}

const foldButton =
  'flex w-full items-center gap-2.5 rounded-lg px-2.5 text-left hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const ProjectSection: React.FC<ProjectSectionProps> = ({
  project: { path, name, open, done, needsYou },
  expanded,
  onToggle,
  doneExpanded,
  onToggleDone,
  selectedId,
  ...rowProps
}) => {
  // The open task keeps its row, so it never disappears from under the user
  const visible = (views: TaskView[], all: boolean) =>
    all ? views : views.filter(({ task }) => task.id === selectedId);
  const rows = (views: TaskView[]) =>
    views.map((view) => (
      <TaskRow
        key={view.task.id}
        view={view}
        selected={view.task.id === selectedId}
        {...rowProps}
      />
    ));

  return (
    <section aria-label={name} className="pt-3">
      <h2>
        <button
          type="button"
          title={path}
          aria-expanded={expanded}
          onClick={onToggle}
          className={`${foldButton} h-8`}
        >
          <Chevron open={expanded} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>{' '}
          {needsYou > 0 && (
            <span className="flex-none text-xs font-semibold text-attention">
              {needsYou} {needsYou === 1 ? 'needs' : 'need'} you
            </span>
          )}
        </button>
      </h2>
      {rows(visible(open, expanded))}
      {expanded && done.length > 0 && (
        <button
          type="button"
          aria-expanded={doneExpanded}
          onClick={onToggleDone}
          className={`${foldButton} h-8 text-xs text-muted-foreground`}
        >
          <Chevron open={doneExpanded} />
          {done.length} done
        </button>
      )}
      {rows(visible(done, expanded && doneExpanded))}
    </section>
  );
};

interface TaskRowProps extends Omit<RowProps, 'selectedId'> {
  view: TaskView;
  selected: boolean;
}

const TaskRow: React.FC<TaskRowProps> = ({ view, selected, now, onSelect, onStart }) => {
  const { task, group, summary, changedAt } = view;
  return (
    <div
      className={`flex h-12 items-center rounded-lg ${selected ? 'bg-accent' : 'hover:bg-accent/50'}`}
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(task.id)}
        className="flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <StatusIcon group={group} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{task.title}</span>{' '}
          <span className="sr-only">{GROUP_NAMES[group]}</span>{' '}
          <span className="block truncate text-xs text-muted-foreground">{summary}</span>
        </span>
        {group !== 'later' && (
          <span className="flex-none text-xs tabular-nums text-muted-foreground">
            {formatAge(changedAt, now)}
          </span>
        )}
      </button>
      {group === 'later' && (
        <button
          type="button"
          aria-label={`Start ${task.title}`}
          onClick={() => onStart(task.id)}
          className={`${plainButton} mr-2`}
        >
          Start
        </button>
      )}
    </div>
  );
};
