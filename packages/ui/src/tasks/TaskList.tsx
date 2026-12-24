import React from 'react';
import { formatAge, GROUP_NAMES, groupTasks, type TaskView } from './describe';
import { StatusIcon } from './StatusIcon';
import { plainButton } from '../controls/styles';

interface TaskListProps {
  views: TaskView[];
  selectedId: string | null;
  now: number;
  onSelect: (id: string | null) => void;
  onStart: (id: string) => void;
}

export const TaskList: React.FC<TaskListProps> = ({
  views,
  selectedId,
  now,
  onSelect,
  onStart
}) => (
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
      {groupTasks(views).map(({ group, views: rows }) => (
        <section key={group} aria-label={GROUP_NAMES[group]}>
          <h2
            className={`px-2.5 pb-1 pt-4 text-xs font-semibold ${
              group === 'needs-you' ? 'text-attention' : 'text-muted-foreground'
            }`}
          >
            {GROUP_NAMES[group]}
          </h2>
          {rows.map((view) => (
            <TaskRow
              key={view.task.id}
              view={view}
              now={now}
              selected={view.task.id === selectedId}
              onSelect={onSelect}
              onStart={onStart}
            />
          ))}
        </section>
      ))}
    </div>
  </nav>
);

interface TaskRowProps extends Pick<TaskListProps, 'now' | 'onSelect' | 'onStart'> {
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
          <span className="block truncate text-sm font-semibold">{task.title}</span>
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
