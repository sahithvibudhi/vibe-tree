import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentSession, AgentTurn, Task } from '@vibetree/core';
import { TaskHistory } from './TaskHistory';

const task = { id: 'task-1', sessionId: 'terminal-1' } as Task;
const turn = (id: string, changes: Partial<AgentTurn> = {}): AgentTurn => ({
  id,
  startedAt: 1,
  prompt: id,
  steps: [],
  ...changes
});
const session = (current: AgentTurn, terminalId = 'terminal-1') =>
  ({ terminalId, turn: current }) as AgentSession;

describe('TaskHistory', () => {
  let directory: string;
  let history: TaskHistory;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-history-'));
    history = new TaskHistory(directory);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('keeps every turn across restarts, each as it was last reported', () => {
    history.record([task], [session(turn('first'))]);
    history.record([task], [session(turn('first', { reply: 'Done' }))]);
    history.record([task], [session(turn('second'))]);

    const expected = [turn('first', { reply: 'Done' }), turn('second')];
    expect(history.list(task.id)).toEqual(expected);
    expect(new TaskHistory(directory).list(task.id)).toEqual(expected);
  });

  it('writes only when a turn changed', () => {
    const current = session(turn('first'));
    history.record([task], [current]);
    const write = vi.spyOn(fs, 'writeFileSync');
    history.record([task], [current]);
    expect(write).not.toHaveBeenCalled();
  });

  it('leaves out agents that work on no task', () => {
    history.record([task], [session(turn('other'), 'terminal-2')]);
    expect(history.list(task.id)).toEqual([]);
  });

  it('forgets a removed task', () => {
    history.record([task], [session(turn('first'))]);
    history.remove(task.id);
    expect(history.list(task.id)).toEqual([]);
    expect(fs.readdirSync(directory)).toEqual([]);
  });

  it('starts over when its file cannot be read', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fs.writeFileSync(path.join(directory, `${task.id}.json`), '[ half');
    expect(history.list(task.id)).toEqual([]);
  });
});
