export type AgentState = 'idle' | 'working' | 'needs-input' | 'done';

export interface AgentStateEntry {
  worktreePath: string;
  state: AgentState;
}

/** Agent states keyed by terminal session ID */
export type AgentStates = Record<string, AgentStateEntry>;

/** An agent CLI VibeTree knows about, and whether it is on this machine */
export interface KnownAgent {
  name: string;
  command: string;
  installed: boolean;
}
