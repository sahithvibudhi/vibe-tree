import type {
  AgentAnswer,
  AgentApprovalRequest,
  AgentQuestionRequest,
  TokenUsage
} from '@vibetree/core';
import type { StepChange } from './steps';

/** A tool call, used to notice that a request was already answered in the terminal */
export interface ToolCall {
  tool: string;
  input: unknown;
}

export type NewAgentRequest =
  Omit<AgentApprovalRequest, 'id' | 'createdAt'> | Omit<AgentQuestionRequest, 'id' | 'createdAt'>;

export type AgentEvent = {
  sessionId: string;
  cwd: string;
  transcriptPath?: string;
  usage?: TokenUsage;
  steps?: StepChange;
} & (
  | { type: 'started' }
  | { type: 'working'; prompt: string }
  /** The agent shows a prompt that can only be answered in its terminal */
  | { type: 'waiting'; message?: string }
  | { type: 'resumed' }
  | { type: 'request'; request: NewAgentRequest; call: ToolCall }
  | { type: 'tool-finished'; call: ToolCall }
  | { type: 'finished'; message?: string }
  | { type: 'interrupted' }
  | { type: 'failed'; message?: string }
  | { type: 'ended' }
);

/** Translates one agent's hook payloads to and from VibeTree's events */
export interface AgentAdapter {
  parse(payload: unknown): AgentEvent | null;
  formatAnswer(answer: AgentAnswer, call: ToolCall): unknown;
  /** For agents whose events carry no usage */
  readUsage?(transcriptPath: string): Promise<TokenUsage | undefined>;
  /** Set when the terminal shows no prompt of its own until VibeTree replies */
  hidesPromptWhileAsking?: boolean;
}
