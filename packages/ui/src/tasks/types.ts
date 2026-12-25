import type {
  AgentAnswer,
  AgentConnection,
  AgentKind,
  AgentSession,
  AgentStates,
  AgentTurn,
  Handoff,
  KnownAgent,
  NewTask,
  Task,
  TaskUpdate
} from '@vibetree/core';

export interface TaskProject {
  path: string;
  name: string;
}

export interface TasksData {
  tasks: Task[];
  projects: TaskProject[];
  agents: KnownAgent[];
  connections: AgentConnection[];
  states: AgentStates;
  sessions: AgentSession[];
  handoffs: Handoff[];
}

export interface TasksActions {
  create: (tasks: NewTask[]) => Promise<Task[]>;
  start: (id: string) => Promise<unknown>;
  send: (id: string, message: string) => Promise<unknown>;
  update: (id: string, changes: TaskUpdate) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  /** The task's turns, oldest first */
  loadHistory: (id: string) => Promise<AgentTurn[]>;
  answer: (requestId: string, answer: AgentAnswer) => Promise<{ success: boolean }>;
  dismissHandoff: (id: string) => Promise<unknown>;
  connectAgent: (agent: AgentKind) => Promise<unknown>;
  openTerminal: (task: Task) => void;
  openUrl: (url: string) => void;
}
