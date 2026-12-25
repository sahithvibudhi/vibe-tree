import {
  groupOf,
  sessionForTask,
  taskStatus,
  TASK_GROUPS,
  type AgentKind,
  type AgentSession,
  type Handoff,
  type KnownAgent,
  type Task,
  type TaskGroup,
  type TaskStatus
} from '@vibetree/core';
import { firstMarkdownLine } from '../markdown/firstLine';
import { stepProgress } from './turns';
import type { TaskProject, TasksData } from './types';

export const GROUP_NAMES: Record<TaskGroup, string> = {
  'needs-you': 'Needs you',
  working: 'Working',
  paused: 'Paused',
  later: 'Later',
  done: 'Done'
};

/** A task with everything known about it right now */
export interface TaskView {
  task: Task;
  status: TaskStatus;
  group: TaskGroup;
  session?: AgentSession;
  handoffs: Handoff[];
  projectName: string;
  agentName: string;
  summary: string;
  /** Epoch milliseconds of the last thing that happened */
  changedAt: number;
}

export function agentName(agents: KnownAgent[], kind: AgentKind): string {
  return agents.find((agent) => agent.kind === kind)?.name ?? kind;
}

export function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

function firstLine(text?: string): string | undefined {
  return text
    ?.split('\n')
    .map((line) => line.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean);
}

function requestSummary({ requests }: AgentSession): string | undefined {
  const [request] = requests;
  if (!request) return undefined;
  if (request.kind === 'question') return request.questions[0]?.question;
  if (request.isPlan) return `Plan: ${firstMarkdownLine(request.summary) ?? ''}`;
  return `Asks to use ${request.tool}: ${firstLine(request.summary) ?? ''}`;
}

function summarize(
  task: Task,
  status: TaskStatus,
  session: AgentSession | undefined,
  handoffs: Handoff[],
  name: string
): string {
  switch (status) {
    case 'later':
    case 'done':
      return name;
    case 'starting':
      return 'Setting up a worktree';
    case 'failed':
      return firstLine(task.error) ?? 'Did not start';
    case 'needs-input':
      return (session && requestSummary(session)) ?? `${name} is waiting in its terminal`;
    case 'working':
      return (
        handoffSummary(handoffs) ??
        stepProgress(session?.turn?.steps) ??
        firstMarkdownLine(session?.headline) ??
        `${name} is working`
      );
    case 'finished':
      return (
        handoffSummary(handoffs) ??
        firstMarkdownLine(session?.lastMessage) ??
        `${name} finished its turn`
      );
    case 'paused':
      return handoffSummary(handoffs) ?? `${name} is not running`;
  }
}

function handoffSummary(handoffs: Handoff[]): string | undefined {
  const [first] = handoffs;
  if (!first) return undefined;
  return first.kind === 'review' ? `Review: ${first.title}` : `Message for ${first.to}`;
}

export function viewTasks(data: TasksData): TaskView[] {
  return data.tasks.map((task) => {
    const session = sessionForTask(task, data.sessions);
    const handoffs = task.worktreePath
      ? data.handoffs.filter(({ worktreePath }) => worktreePath === task.worktreePath)
      : [];
    const status = taskStatus(task, data.states);
    const name = agentName(data.agents, task.agent);
    return {
      task,
      status,
      group: handoffs.length > 0 && status !== 'done' ? 'needs-you' : groupOf(status),
      session,
      handoffs,
      projectName:
        data.projects.find(({ path }) => path === task.projectPath)?.name ??
        baseName(task.projectPath),
      agentName: name,
      summary: summarize(task, status, session, handoffs, name),
      changedAt: Math.max(
        task.doneAt ?? 0,
        session?.updatedAt ?? 0,
        task.startedAt ?? 0,
        task.createdAt
      )
    };
  });
}

/** A project's tasks, in the order the list shows them */
export interface ProjectTasks {
  path: string;
  name: string;
  open: TaskView[];
  done: TaskView[];
  needsYou: number;
}

/** What needs the user first and longest-waiting on top, then the latest change first */
function byUrgency(a: TaskView, b: TaskView): number {
  if (a.group !== b.group) return TASK_GROUPS.indexOf(a.group) - TASK_GROUPS.indexOf(b.group);
  return a.group === 'needs-you' ? a.changedAt - b.changedAt : b.changedAt - a.changedAt;
}

/** Projects that have tasks, in the order given. Projects no longer known come last */
export function groupByProject(views: TaskView[], projects: TaskProject[]): ProjectTasks[] {
  const paths = new Set([
    ...projects.map(({ path }) => path),
    ...views.map(({ task }) => task.projectPath)
  ]);
  return [...paths].flatMap((path) => {
    const own = views.filter(({ task }) => task.projectPath === path).sort(byUrgency);
    if (own.length === 0) return [];
    return {
      path,
      name: own[0].projectName,
      open: own.filter(({ group }) => group !== 'done'),
      done: own.filter(({ group }) => group === 'done'),
      needsYou: own.filter(({ group }) => group === 'needs-you').length
    };
  });
}

export function formatAge(since: number, now: number): string {
  const minutes = Math.floor((now - since) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / (24 * 60))}d`;
}

export function formatTokens(count: number): string {
  if (count < 1000) return `${count} tokens`;
  if (count < 999_500) return `${Math.round(count / 1000)}k tokens`;
  return `${(count / 1_000_000).toFixed(1)}M tokens`;
}

const HOME = /^(?:\/Users|\/home)\/[^/]+(?=\/)|^[A-Z]:\\Users\\[^\\]+(?=\\)/;

/** "~/.claude/settings.json" for a file in someone's home folder */
export const shortenHome = (path: string): string => path.replace(HOME, '~');
