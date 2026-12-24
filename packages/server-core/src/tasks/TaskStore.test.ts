import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskStore } from './TaskStore';

const LOGIN = { title: 'Fix login', projectPath: '/repo', agent: 'claude' } as const;

describe('TaskStore', () => {
  let directory: string;
  let file: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-tasks-'));
    file = path.join(directory, 'nested', 'tasks.json');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('keeps tasks across restarts', () => {
    const store = new TaskStore(file);
    const kept = store.add(LOGIN);
    store.remove(store.add({ ...LOGIN, title: 'Drop me' }).id);
    store.update(kept.id, { doneAt: 5 });

    expect(new TaskStore(file).list()).toEqual([{ ...kept, doneAt: 5 }]);
  });

  it('saves a start that never got its terminal for later', () => {
    const store = new TaskStore(file);
    store.update(store.add(LOGIN).id, { startedAt: 5 });
    store.update(store.add(LOGIN).id, { startedAt: 5, worktreePath: '/w' });
    store.update(store.add(LOGIN).id, { startedAt: 5, worktreePath: '/w', sessionId: 's' });

    const starts = new TaskStore(file).list().map((task) => task.startedAt);
    expect(starts).toEqual([undefined, undefined, 5]);
  });

  it('sets an unreadable file aside instead of overwriting it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, '{ half');

    new TaskStore(file).add(LOGIN);

    expect(fs.readFileSync(`${file}.unreadable`, 'utf8')).toBe('{ half');
    expect(new TaskStore(file).list()).toHaveLength(1);
  });

  it('tells listeners about each change until they stop', () => {
    const store = new TaskStore();
    const listener = vi.fn();
    const stop = store.onChange(listener);
    const { id } = store.add(LOGIN);
    store.update(id, { title: 'Fix sign in' });
    stop();
    store.remove(id);

    expect(listener.mock.calls.map(([tasks]) => tasks[0].title)).toEqual([
      'Fix login',
      'Fix sign in'
    ]);
    expect(() => store.get(id)).toThrow('no longer exists');
  });
});
