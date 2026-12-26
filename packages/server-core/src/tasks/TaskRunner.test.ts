import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentSession, AgentState } from '@vibetree/core';
import { TaskRunner } from './TaskRunner';
import { TaskStore } from './TaskStore';

// `git worktree add` can take seconds on a busy machine
const START_TIMEOUT_MS = 10_000;

describe('TaskRunner', { timeout: 2 * START_TIMEOUT_MS }, () => {
  let root: string;
  let projectPath: string;
  let store: TaskStore;
  let runner: TaskRunner;
  let written: string[];
  let agent: { running: boolean; state?: AgentState; report?: Partial<AgentSession> };

  const git = (...args: string[]) => execFileSync('git', args, { cwd: projectPath });
  const opened = vi.fn();
  const forget = vi.fn();
  const waitForStart = (check: () => void) => vi.waitFor(check, { timeout: START_TIMEOUT_MS });

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-runner-')));
    projectPath = path.join(root, 'app');
    fs.mkdirSync(projectPath);
    git('init', '-q', '-b', 'main');
    git(
      '-c',
      'user.name=T',
      '-c',
      'user.email=t@e.com',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'x'
    );

    store = new TaskStore();
    written = [];
    agent = { running: false };
    opened.mockReset().mockResolvedValue({ success: true, processId: 'session', isNew: true });
    runner = new TaskRunner({
      store,
      history: { remove: forget },
      promptDir: path.join(root, 'prompts'),
      terminals: {
        open: opened,
        write: async (_id, data) => {
          written.push(data);
          return { success: true };
        }
      },
      waitForOutput: async () => {},
      isAgentRunning: async () => agent.running,
      stateOf: () => agent.state,
      reportOf: () => agent.report as AgentSession | undefined
    });
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  const prompt = (id: string) => fs.readFileSync(path.join(root, 'prompts', `${id}.txt`), 'utf8');

  async function startTask(title = 'Fix login') {
    const { id } = runner.create({ title, projectPath, agent: 'claude', start: true });
    await waitForStart(() => {
      const task = store.get(id);
      expect(task.sessionId ?? task.error).toBeTruthy();
    });
    written.length = 0;
    return store.get(id);
  }

  it('saves a task without starting it', () => {
    const task = runner.create({ title: ' Fix login ', projectPath, agent: 'codex', start: false });
    expect(task).toMatchObject({ title: 'Fix login', agent: 'codex' });
    expect(task.startedAt).toBeUndefined();
    expect(opened).not.toHaveBeenCalled();
  });

  it('starts the agent in a new worktree with the title as its prompt', async () => {
    const { id } = runner.create({
      title: `Say "hi" to $USER's team`,
      projectPath,
      agent: 'claude',
      start: true
    });
    await waitForStart(() => expect(store.get(id).sessionId).toBe('session'));

    const worktreePath = path.join(root, 'app-say-hi-to-users-team');
    expect(store.get(id)).toMatchObject({ branch: 'say-hi-to-users-team', worktreePath });
    expect(fs.existsSync(path.join(worktreePath, '.git'))).toBe(true);
    expect(opened).toHaveBeenCalledWith({ worktreePath, terminalId: `task-${id}` });
    expect(written).toEqual([
      expect.stringMatching(/^clear; CLAUDE_CODE_ENABLE_TODO_TOOLS=1 claude "\$\(cat .*\.txt\)"\r$/)
    ]);
    expect(prompt(id)).toBe(`Say "hi" to $USER's team`);
  });

  it('gives tasks started together their own branches', async () => {
    const tasks = await Promise.all([startTask(), startTask(), startTask()]);
    expect(tasks.map(({ branch }) => branch).sort()).toEqual([
      'fix-login',
      'fix-login-2',
      'fix-login-3'
    ]);
  });

  it('says why a start failed, then starts again without a second worktree', async () => {
    opened.mockResolvedValueOnce({ success: false, error: 'No terminals left' });
    const failed = await startTask();
    expect(failed.error).toBe('No terminals left');

    runner.start(failed.id);
    await waitForStart(() => expect(store.get(failed.id).sessionId).toBe('session'));
    expect(store.get(failed.id)).toMatchObject({ branch: 'fix-login', error: undefined });
  });

  it('reports a project that is not a repository', async () => {
    projectPath = root;
    expect((await startTask()).error).toMatch(/not a git repository/i);
  });

  it('does not start a running task twice', async () => {
    const { id } = await startTask();
    runner.start(id);
    expect(opened).toHaveBeenCalledTimes(1);
  });

  describe('send', () => {
    it('pastes the message when the agent has ended its turn', async () => {
      const { id } = await startTask();
      Object.assign(agent, { running: true, state: 'done' });
      await runner.send(id, 'Add a test\nand docs');
      expect(written).toEqual(['\x1b[200~Add a test\nand docs\x1b[201~', '\r']);
    });

    it('accepts messages from a reporting agent while it works', async () => {
      const { id } = await startTask();
      Object.assign(agent, { running: true, state: 'working', report: { requests: [] } });
      await runner.send(id, 'Also fix the title');
      expect(written).toHaveLength(2);
    });

    it.each([
      ['a report shows an open request', { report: { requests: [{ id: 'r' }] } }],
      ['nothing says the agent reads messages', { state: 'working' }]
    ])('types nothing when %s', async (_name, state) => {
      const { id } = await startTask();
      Object.assign(agent, { running: true, ...state });
      await expect(runner.send(id, 'Yes')).rejects.toThrow('Reply in its terminal');
      expect(written).toEqual([]);
    });

    it('clears a new terminal before resuming in it', async () => {
      const { id } = await startTask();
      await runner.send(id, 'Go on');
      expect(written).toEqual([
        expect.stringMatching(/^clear; CLAUDE_CODE_ENABLE_TODO_TOOLS=1 claude --continue /)
      ]);
    });

    it('reopens a stopped agent in its terminal, keeping what is there', async () => {
      const { id } = await startTask();
      opened.mockResolvedValue({ success: true, processId: 'session', isNew: false });
      runner.update(id, { done: true });
      expect(store.get(id).doneAt).toBeTruthy();

      await runner.send(id, '- one more thing');

      expect(written).toEqual([
        expect.stringMatching(/^CLAUDE_CODE_ENABLE_TODO_TOOLS=1 claude --continue /)
      ]);
      expect(prompt(id)).toBe(' - one more thing');
      expect(store.get(id).doneAt).toBeUndefined();
    });

    it('needs a message and a started task', async () => {
      const saved = runner.create({ title: 'Later', projectPath, agent: 'pi', start: false });
      await expect(runner.send(saved.id, 'Go')).rejects.toThrow('Start this task first');
      await expect(runner.send(saved.id, '  ')).rejects.toThrow('Write a message first');
    });
  });

  it('forgets a removed task and its prompt', async () => {
    const { id } = await startTask();
    runner.remove(id);
    expect(forget).toHaveBeenCalledWith(id);
    expect(store.list()).toEqual([]);
    expect(fs.existsSync(path.join(root, 'prompts', `${id}.txt`))).toBe(false);
  });
});
