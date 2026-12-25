import fs from 'fs';
import path from 'path';
import {
  addWorktree,
  executeGitCommand,
  taskTerminalId,
  worktreePathFor,
  type AgentSession,
  type AgentState,
  type NewTask,
  type Task,
  type TaskUpdate
} from '@vibetree/core';
import { agentCommand } from '../agents/catalog';
import type { TerminalSessions } from '../services/TerminalSessions';
import { branchNameFor } from './branch-name';
import type { TaskHistory } from './TaskHistory';
import type { TaskStore } from './TaskStore';

const PROMPT_TIMEOUT_MS = 2000;

export interface TaskRunnerServices {
  /** Folder for the prompts agents read when they start */
  promptDir: string;
  store: TaskStore;
  history: Pick<TaskHistory, 'remove'>;
  terminals: Pick<TerminalSessions, 'open' | 'write'>;
  /** Resolves once the shell has printed something, or after the timeout */
  waitForOutput: (sessionId: string, timeoutMs: number) => Promise<void>;
  isAgentRunning: (sessionId: string) => Promise<boolean>;
  stateOf: (sessionId: string) => AgentState | undefined;
  reportOf: (sessionId: string) => AgentSession | undefined;
}

/** Gives each task a worktree and a terminal with its agent */
export class TaskRunner {
  constructor(private readonly services: TaskRunnerServices) {}

  create({ start, title, projectPath, agent }: NewTask): Task {
    if (!title.trim()) throw new Error('Say what should get done');
    const task = this.services.store.add({ title: title.trim(), projectPath, agent });
    return start ? this.start(task.id) : task;
  }

  /** Returns at once. A project's setup hook can take minutes, so watch the task for the rest */
  start(id: string): Task {
    const { store } = this.services;
    const task = store.get(id);
    if (task.startedAt && !task.error) return task;
    const started = store.update(id, {
      startedAt: Date.now(),
      error: undefined,
      sessionId: undefined
    });
    this.launch(started).catch((error) => {
      if (!this.exists(id)) return;
      store.update(id, { error: error instanceof Error ? error.message : String(error) });
    });
    return started;
  }

  /** Passes on a next step, reopening the agent if it has stopped */
  async send(id: string, message: string): Promise<Task> {
    const task = this.services.store.get(id);
    const text = message.trim();
    if (!text) throw new Error('Write a message first');
    if (!task.worktreePath) throw new Error('Start this task first');

    const { sessionId } = task;
    if (!sessionId || !(await this.services.isAgentRunning(sessionId))) {
      return this.runAgent(task, task.worktreePath, 'resume', text);
    }
    if (!this.acceptsMessages(sessionId)) {
      throw new Error('The agent is busy or waiting for an answer. Reply in its terminal.');
    }
    // Bracketed paste keeps newlines from submitting early
    await this.services.terminals.write(sessionId, `\x1b[200~${text}\x1b[201~`);
    await this.services.terminals.write(sessionId, '\r');
    return this.services.store.update(id, { doneAt: undefined });
  }

  remove(id: string): void {
    this.services.store.remove(id);
    this.services.history.remove(id);
    fs.rmSync(path.join(this.services.promptDir, `${id}.txt`), { force: true });
  }

  update(id: string, { done, ...changes }: TaskUpdate): Task {
    return this.services.store.update(id, {
      ...changes,
      ...(done === undefined ? {} : { doneAt: done ? Date.now() : undefined })
    });
  }

  /**
   * Enter accepts whatever prompt is on screen, so only type when the agent is
   * known to be reading a message.
   */
  private acceptsMessages(sessionId: string): boolean {
    const report = this.services.reportOf(sessionId);
    if (report) return report.requests.length === 0;
    const state = this.services.stateOf(sessionId);
    return state === 'done' || state === 'idle';
  }

  private async launch(task: Task): Promise<void> {
    const worktreePath = task.worktreePath ?? (await this.createWorktree(task));
    await this.runAgent(task, worktreePath, 'start', task.title);
  }

  private async createWorktree({ id, title, projectPath }: Task): Promise<string> {
    const { store } = this.services;
    const refs = await executeGitCommand(
      ['for-each-ref', '--format=%(refname:short)', 'refs/heads'],
      projectPath
    );
    const taken = new Set(refs.split('\n').map((name) => name.trim()));
    for (const task of store.list()) {
      if (task.projectPath === projectPath && task.id !== id && task.branch) taken.add(task.branch);
    }

    const branch = branchNameFor(
      title,
      (name) => taken.has(name) || fs.existsSync(worktreePathFor(projectPath, name))
    );
    store.update(id, { branch });
    const worktree = await addWorktree(projectPath, branch);
    store.update(id, { worktreePath: worktree.path });
    return worktree.path;
  }

  private async runAgent(
    { id, agent }: Task,
    worktreePath: string,
    mode: 'start' | 'resume',
    prompt: string
  ): Promise<Task> {
    const { store, terminals, waitForOutput } = this.services;
    const promptFile = this.writePrompt(id, prompt);
    const terminal = await terminals.open({
      worktreePath,
      terminalId: taskTerminalId({ id })
    });
    if (!terminal.success || !terminal.processId) {
      throw new Error(terminal.error ?? 'The terminal did not open');
    }
    const command = agentCommand(agent, mode, promptFile);
    if (terminal.isNew) await waitForOutput(terminal.processId, PROMPT_TIMEOUT_MS);
    // A new terminal has nothing to keep, so wipe the shell's greeting and this command
    await terminals.write(terminal.processId, `${terminal.isNew ? 'clear; ' : ''}${command}\r`);
    return store.update(id, {
      sessionId: terminal.processId,
      startedAt: Date.now(),
      doneAt: undefined,
      error: undefined
    });
  }

  private writePrompt(id: string, prompt: string): string {
    const { promptDir } = this.services;
    const file = path.join(promptDir, `${id}.txt`);
    fs.mkdirSync(promptDir, { recursive: true, mode: 0o700 });
    // A leading dash would read as an option
    fs.writeFileSync(file, prompt.replace(/^(?=-)/, ' '), { mode: 0o600 });
    return file;
  }

  private exists(id: string): boolean {
    return this.services.store.list().some((task) => task.id === id);
  }
}
