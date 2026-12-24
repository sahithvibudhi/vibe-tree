import type { ShellStartResult, ShellWriteResult } from '@vibetree/core';
import type { AgentReporting } from '../agents/AgentReporting';
import type { AgentStateTracker } from './AgentStateTracker';
import type { ShellManager } from './ShellManager';

export interface SessionHooks {
  onSessionStarted?: (info: { sessionId: string; worktreePath: string; isNew: boolean }) => void;
  onSessionExited?: (sessionId: string) => void;
}

export interface OpenTerminalOptions {
  worktreePath: string;
  cols?: number;
  rows?: number;
  forceNew?: boolean;
  terminalId?: string;
}

/** Opens terminals and keeps agent tracking in step, whoever asks for them */
export class TerminalSessions {
  private listeners = new Set<() => void>();

  constructor(
    private readonly shellManager: ShellManager,
    private readonly agentStateTracker: AgentStateTracker,
    private readonly agentReporting: AgentReporting,
    private readonly hooks?: SessionHooks
  ) {}

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notifyChanged(): void {
    this.listeners.forEach((listener) => listener());
  }

  async open(options: OpenTerminalOptions): Promise<ShellStartResult> {
    const { worktreePath, cols, rows, forceNew, terminalId } = options;
    const result = await this.shellManager.startShell(
      worktreePath,
      cols,
      rows,
      forceNew,
      terminalId
    );
    if (!result.success || !result.processId) return result;

    const sessionId = result.processId;
    if (result.isNew) this.track(sessionId, worktreePath);
    this.hooks?.onSessionStarted?.({ sessionId, worktreePath, isNew: result.isNew === true });
    if (result.isNew) this.notifyChanged();
    return result;
  }

  write(sessionId: string, data: string): Promise<ShellWriteResult> {
    this.agentStateTracker.handleInput(sessionId, data);
    return this.shellManager.writeToShell(sessionId, data);
  }

  /** Listener ids are stable, so each session is watched once however many clients attach */
  private track(sessionId: string, worktreePath: string): void {
    this.shellManager.addExitListener(sessionId, 'server:lifecycle', () => {
      this.hooks?.onSessionExited?.(sessionId);
      this.agentStateTracker.unregister(sessionId);
      this.agentReporting.removeTerminal(sessionId);
      this.notifyChanged();
    });
    this.agentStateTracker.register(sessionId, worktreePath);
    this.agentReporting.addTerminal(sessionId, worktreePath);
    this.shellManager.addOutputListener(
      sessionId,
      'server:agent-state',
      (data) => this.agentStateTracker.handleOutput(sessionId, data),
      true
    );
  }
}
