import type { AgentSession, AgentState, AgentStates, Task } from '../types';

export type TaskStatus =
  'needs-input' | 'failed' | 'finished' | 'working' | 'starting' | 'paused' | 'later' | 'done';

export type TaskGroup = 'needs-you' | 'working' | 'paused' | 'later' | 'done';

const GROUP_OF: Record<TaskStatus, TaskGroup> = {
  'needs-input': 'needs-you',
  failed: 'needs-you',
  finished: 'needs-you',
  working: 'working',
  starting: 'working',
  paused: 'paused',
  later: 'later',
  done: 'done'
};

const STATUS_OF: Record<AgentState, TaskStatus> = {
  'needs-input': 'needs-input',
  working: 'working',
  done: 'finished',
  idle: 'paused'
};

export const TASK_GROUPS: TaskGroup[] = ['needs-you', 'working', 'paused', 'later', 'done'];

export function taskStatus(task: Task, states: AgentStates): TaskStatus {
  if (task.doneAt) return 'done';
  if (task.error) return 'failed';
  if (!task.startedAt) return 'later';
  if (!task.sessionId) return 'starting';
  const live = states[task.sessionId];
  return live ? STATUS_OF[live.state] : 'paused';
}

export function groupOf(status: TaskStatus): TaskGroup {
  return GROUP_OF[status];
}

/** The terminal a task's agent runs in, wherever it is opened from */
export function taskTerminalId({ id }: Pick<Task, 'id'>): string {
  return `task-${id}`;
}

/** What the task's agent last reported about itself, if it reports at all */
export function sessionForTask(task: Task, sessions: AgentSession[]): AgentSession | undefined {
  if (!task.sessionId) return undefined;
  return sessions
    .filter(({ terminalId }) => terminalId === task.sessionId)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

/** One task per line. List markers go, so a pasted list works */
export function parseTaskTitles(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])(?:\s+\[[ xX]?\])?\s+/, '').trim())
    .filter(Boolean);
}
