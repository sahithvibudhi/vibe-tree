import type { AgentState } from './agent';

/** Agents VibeTree knows how to receive reports from */
export type AgentKind = 'claude' | 'codex' | 'opencode' | 'pi';

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface AgentQuestionOption {
  label: string;
  description?: string;
}

export interface AgentQuestion {
  question: string;
  header?: string;
  multiSelect: boolean;
  options: AgentQuestionOption[];
}

interface AgentRequestBase {
  id: string;
  createdAt: number;
}

/** Text an agent wants to change in a file. A written file has no `before` */
export interface ProposedEdit {
  before: string;
  after: string;
  /** Set when it applies to every match in the file */
  everywhere?: boolean;
  /** Set when a write replaces a file that already exists */
  overwrites?: boolean;
}

export interface AgentApprovalRequest extends AgentRequestBase {
  kind: 'approval';
  tool: string;
  /** The command, file or plan the agent wants approved */
  summary: string;
  /** Set when the summary is a plan, which agents write in markdown */
  isPlan?: boolean;
  edit?: ProposedEdit;
}

export interface AgentQuestionRequest extends AgentRequestBase {
  kind: 'question';
  questions: AgentQuestion[];
}

/** Something an agent is blocked on until the user responds */
export type AgentRequest = AgentApprovalRequest | AgentQuestionRequest;

export type AgentAnswer =
  | { behavior: 'allow' }
  | { behavior: 'deny'; message?: string }
  /** Keyed by question text. Join the labels with ", " for a multi-select question */
  | { behavior: 'answer'; answers: Record<string, string> }
  /** Closes the request here and leaves it to the agent's own prompt */
  | { behavior: 'ask-in-terminal' };

export type AgentStepStatus = 'pending' | 'in-progress' | 'completed';

/** One entry of the list an agent keeps while it works through something longer */
export interface AgentStep {
  id: string;
  title: string;
  status: AgentStepStatus;
  /** Epoch milliseconds */
  completedAt?: number;
}

/** One message to an agent, and what came of it */
export interface AgentTurn {
  id: string;
  /** Epoch milliseconds */
  startedAt: number;
  /** Missing when the agent was already at work when it first reported */
  prompt?: string;
  reply?: string;
  /** The agent's whole list, with what it finished in earlier turns while the list was open */
  steps: AgentStep[];
}

export interface AgentSession {
  id: string;
  agent: AgentKind;
  /** Set when the agent runs in a VibeTree terminal */
  terminalId?: string;
  cwd: string;
  /** Root of the worktree that contains cwd, or cwd itself outside a repository */
  worktreePath: string;
  state: AgentState;
  /** Timestamps are epoch milliseconds */
  startedAt: number;
  updatedAt: number;
  lastPrompt?: string;
  /** What the agent says it is working on */
  headline?: string;
  lastMessage?: string;
  /** The latest turn. Earlier ones are in the task's history */
  turn?: AgentTurn;
  usage?: TokenUsage;
  requests: AgentRequest[];
}

export interface AgentConnection {
  agent: AgentKind;
  connected: boolean;
  /** Why an agent that was set up is not connected */
  problem?: string;
  /** File that connecting the agent changes */
  configPath: string;
}
