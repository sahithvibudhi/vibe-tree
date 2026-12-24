import type { AgentKind } from './agent-report';

/** One thing the user wants done, and the agent working on it */
export interface Task {
  id: string;
  title: string;
  projectPath: string;
  agent: AgentKind;
  /** Timestamps are epoch milliseconds */
  createdAt: number;
  startedAt?: number;
  doneAt?: number;
  branch?: string;
  /** Set once the worktree exists */
  worktreePath?: string;
  /** Terminal the agent runs in. Only live while the server is up */
  sessionId?: string;
  /** Why the last attempt to start failed */
  error?: string;
}

export interface NewTask {
  title: string;
  projectPath: string;
  agent: AgentKind;
  /** Start right away instead of saving the task for later */
  start: boolean;
}

export type TaskUpdate = Partial<Pick<Task, 'title' | 'agent'>> & { done?: boolean };

/** An agent CLI VibeTree can start */
export interface KnownAgent {
  kind: AgentKind;
  name: string;
  installed: boolean;
  /** Page that explains how to install it */
  installUrl: string;
}
