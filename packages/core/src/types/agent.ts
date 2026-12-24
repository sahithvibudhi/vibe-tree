export type AgentState = 'idle' | 'working' | 'needs-input' | 'done';

export interface AgentStateEntry {
  worktreePath: string;
  state: AgentState;
}

/** Agent states keyed by terminal session ID */
export type AgentStates = Record<string, AgentStateEntry>;
