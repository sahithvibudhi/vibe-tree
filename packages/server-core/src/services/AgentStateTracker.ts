import { AgentActivityMonitor, type AgentState, type AgentStates } from '@vibetree/core';

type ChangeListener = (states: AgentStates) => void;

/**
 * Fleet view of what every terminal session's agent is doing, derived
 * from PTY traffic with the same detection the notification systems use.
 * State transitions: input containing Enter means "working"; a detected
 * completion or question means "done" or "needs-input"; sessions start
 * and stay "idle" until the user submits something, so replayed
 * scrollback can never look like activity.
 *
 * An agent that reports its own state wins: once it has, terminal output is
 * ignored until its session ends.
 */
export class AgentStateTracker {
  private sessions = new Map<
    string,
    { monitor: AgentActivityMonitor; worktreePath: string; state: AgentState; reported?: boolean }
  >();
  private listeners = new Set<ChangeListener>();

  register(sessionId: string, worktreePath: string): void {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        monitor: new AgentActivityMonitor(),
        worktreePath,
        state: 'idle'
      });
      this.emit();
    }
  }

  unregister(sessionId: string): void {
    if (this.sessions.delete(sessionId)) {
      this.emit();
    }
  }

  /** Takes the latest state each reporting terminal's agent gave for itself */
  setReported(states: Map<string, AgentState>): void {
    this.sessions.forEach((session, sessionId) => {
      const state = states.get(sessionId);
      const stoppedReporting = session.reported && !state;
      session.reported = state !== undefined;
      if (state) this.transition(sessionId, state);
      else if (stoppedReporting) this.transition(sessionId, 'idle');
    });
  }

  handleInput(sessionId: string, data: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || session.reported) return;
    if (data.includes('\r') || data.includes('\n')) {
      session.monitor.markUserInput();
      this.transition(sessionId, 'working');
    }
  }

  handleOutput(sessionId: string, data: string): void {
    const session = this.sessions.get(sessionId);
    if (!session || session.reported) return;
    const event = session.monitor.processOutput(data);
    if (event === 'completed') this.transition(sessionId, 'done');
    else if (event === 'question') this.transition(sessionId, 'needs-input');
  }

  getStates(): AgentStates {
    const states: AgentStates = {};
    this.sessions.forEach((session, sessionId) => {
      states[sessionId] = { worktreePath: session.worktreePath, state: session.state };
    });
    return states;
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private transition(sessionId: string, state: AgentState): void {
    const session = this.sessions.get(sessionId);
    if (!session || session.state === state) return;
    session.state = state;
    this.emit();
  }

  private emit(): void {
    const states = this.getStates();
    this.listeners.forEach((listener) => listener(states));
  }
}
