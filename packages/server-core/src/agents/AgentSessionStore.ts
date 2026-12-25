import { randomUUID } from 'crypto';
import { isDeepStrictEqual } from 'util';
import type {
  AgentAnswer,
  AgentKind,
  AgentRequest,
  AgentSession,
  AgentState,
  AgentTurn,
  TokenUsage
} from '@vibetree/core';
import type { AgentEvent, NewAgentRequest, ToolCall } from './events';
import { applyStepChange } from './steps';

type ChangeListener = (sessions: AgentSession[]) => void;

interface PendingRequest {
  sessionId: string;
  call: ToolCall;
  settle: (answer: AgentAnswer | null) => void;
}

interface SessionOrigin {
  agent: AgentKind;
  worktreePath: string;
  terminalId?: string;
}

/**
 * What agents have reported about themselves. A request stays open until the
 * user answers it here, or until the agent reports progress that shows it was
 * answered in the terminal.
 */
export class AgentSessionStore {
  private sessions = new Map<string, AgentSession>();
  private pending = new Map<string, PendingRequest>();
  private listeners = new Set<ChangeListener>();

  /** @param lastTurnIn What happened last in a terminal's task, for an agent that resumes it */
  constructor(private readonly lastTurnIn?: (terminalId: string) => AgentTurn | undefined) {}

  list(): AgentSession[] {
    return [...this.sessions.values()];
  }

  /** The matching session that reported last */
  findLatest(matches: (session: AgentSession) => boolean): AgentSession | undefined {
    return this.list()
      .filter(matches)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Applies every event except requests, which go through openRequest */
  apply(event: Exclude<AgentEvent, { type: 'request' }>, origin: SessionOrigin): void {
    if (event.type === 'ended') {
      this.remove(event.sessionId);
      return;
    }

    const session = this.ensure(event, origin);
    switch (event.type) {
      case 'started':
        break;
      case 'working':
        this.closeRequests(session);
        session.lastPrompt = event.prompt;
        this.startTurn(session, event.prompt);
        session.state = 'working';
        break;
      case 'waiting':
        session.state = 'needs-input';
        session.lastMessage = event.message ?? session.lastMessage;
        break;
      case 'resumed':
        session.state = session.requests.length > 0 ? 'needs-input' : 'working';
        break;
      case 'tool-finished':
        this.closeRequests(session, (pending) => isSameCall(pending.call, event.call));
        session.state = session.requests.length > 0 ? 'needs-input' : 'working';
        break;
      case 'finished':
        this.finish(session, 'done', event.message);
        break;
      case 'interrupted':
        this.finish(session, 'idle');
        break;
      case 'failed':
        this.finish(session, 'needs-input', event.message);
        break;
    }
    if (event.usage) session.usage = event.usage;
    if (event.steps) {
      const { steps } = session.turn ?? this.startTurn(session);
      const changed = applyStepChange(steps, event.steps, Date.now());
      this.updateTurn(session, { steps: changed });
    }
    this.touch(session);
  }

  /** Resolves with the user's answer, or null once no answer is needed any more */
  openRequest(
    event: Extract<AgentEvent, { type: 'request' }>,
    origin: SessionOrigin
  ): { id: string; answer: Promise<AgentAnswer | null> } {
    const session = this.ensure(event, origin);
    const request = createRequest(event.request);
    const answer = new Promise<AgentAnswer | null>((settle) => {
      this.pending.set(request.id, { sessionId: session.id, call: event.call, settle });
    });
    session.requests = [...session.requests, request];
    session.state = 'needs-input';
    this.touch(session);
    return { id: request.id, answer };
  }

  /** Returns false when the request is already closed or the answer does not fit it */
  answer(requestId: string, answer: AgentAnswer): boolean {
    const pending = this.pending.get(requestId);
    const session = pending && this.sessions.get(pending.sessionId);
    const request = session?.requests.find(({ id }) => id === requestId);
    if (!session || !request || !fits(answer, request)) return false;

    const leftToTerminal = answer.behavior === 'ask-in-terminal';
    this.settle(session, requestId, leftToTerminal ? null : answer);
    if (session.requests.length === 0 && !leftToTerminal) session.state = 'working';
    this.touch(session);
    return true;
  }

  /** Drops a request whose agent stopped waiting */
  withdraw(requestId: string): void {
    const session = this.sessions.get(this.pending.get(requestId)?.sessionId ?? '');
    if (!session) return;
    this.settle(session, requestId, null);
    if (session.requests.length === 0) session.state = 'working';
    this.touch(session);
  }

  setUsage(sessionId: string, usage: TokenUsage): void {
    const session = this.sessions.get(sessionId);
    if (!session || isDeepStrictEqual(session.usage, usage)) return;
    session.usage = usage;
    this.touch(session);
  }

  setHeadline(sessionId: string, headline: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.headline = headline;
    this.touch(session);
  }

  removeTerminal(terminalId: string): void {
    for (const session of this.list()) {
      if (session.terminalId === terminalId) this.remove(session.id);
    }
  }

  dispose(): void {
    this.listeners.clear();
    for (const session of this.list()) this.remove(session.id);
  }

  private ensure({ sessionId, cwd }: AgentEvent, origin: SessionOrigin): AgentSession {
    const now = Date.now();
    const session: AgentSession = this.sessions.get(sessionId) ?? {
      id: sessionId,
      ...origin,
      cwd,
      state: 'idle',
      startedAt: now,
      updatedAt: now,
      requests: []
    };
    Object.assign(session, origin, { cwd });
    this.sessions.set(sessionId, session);
    return session;
  }

  private finish(session: AgentSession, state: AgentState, message?: string): void {
    this.closeRequests(session);
    session.state = state;
    session.lastMessage = message ?? session.lastMessage;
    if (message) this.updateTurn(session, { reply: message });
  }

  /** An unfinished list carries over, since the next message is often just "continue" */
  private startTurn(session: AgentSession, prompt?: string): AgentTurn {
    const previous =
      session.turn ?? (session.terminalId ? this.lastTurnIn?.(session.terminalId) : undefined);
    const steps = previous?.steps ?? [];
    const isOpen = steps.some(({ status }) => status !== 'completed');
    session.turn = {
      id: randomUUID(),
      startedAt: Date.now(),
      prompt,
      steps: isOpen ? steps : []
    };
    return session.turn;
  }

  /** Replaces the turn instead of changing it, so whoever keeps turns can tell which are new */
  private updateTurn(session: AgentSession, changes: Partial<AgentTurn>): void {
    if (session.turn) session.turn = { ...session.turn, ...changes };
  }

  private closeRequests(
    session: AgentSession,
    matches: (pending: PendingRequest) => boolean = () => true
  ): void {
    for (const { id } of session.requests) {
      const pending = this.pending.get(id);
      if (pending && matches(pending)) this.settle(session, id, null);
    }
  }

  private settle(session: AgentSession, requestId: string, answer: AgentAnswer | null): void {
    const pending = this.pending.get(requestId);
    this.pending.delete(requestId);
    session.requests = session.requests.filter(({ id }) => id !== requestId);
    pending?.settle(answer);
  }

  private remove(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.closeRequests(session);
    this.sessions.delete(sessionId);
    this.emit();
  }

  private touch(session: AgentSession): void {
    session.updatedAt = Date.now();
    this.emit();
  }

  private emit(): void {
    const sessions = this.list();
    this.listeners.forEach((listener) => listener(sessions));
  }
}

function createRequest(request: NewAgentRequest): AgentRequest {
  return { ...request, id: randomUUID(), createdAt: Date.now() };
}

/** Answering a question changes the tool's input, so questions match by tool alone */
function isSameCall(asked: ToolCall, finished: ToolCall): boolean {
  if (asked.tool !== finished.tool) return false;
  return (
    isDeepStrictEqual(asked.input, finished.input) ||
    (isRecord(finished.input) && 'answers' in finished.input)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function fits(answer: AgentAnswer, request: AgentRequest): boolean {
  if (answer.behavior === 'deny' || answer.behavior === 'ask-in-terminal') return true;
  if (request.kind === 'approval') return answer.behavior === 'allow';
  return (
    answer.behavior === 'answer' &&
    request.questions.every(({ question }) => typeof answer.answers?.[question] === 'string')
  );
}
