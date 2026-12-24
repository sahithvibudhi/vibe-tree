import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { HandoffStore } from './HandoffStore';

describe('HandoffStore', () => {
  let home: string;
  let file: string;
  let store: HandoffStore;
  let origin: { agent: 'claude'; worktreePath: string };
  const url = 'https://example.com/pr/1';

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-handoffs-'));
    file = path.join(home, 'handoffs.json');
    store = new HandoffStore(file);
    origin = { agent: 'claude', worktreePath: path.join(home, 'repo') };
    fs.mkdirSync(origin.worktreePath);
  });
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  it('keeps handoffs across restarts until they are dismissed', async () => {
    const listener = vi.fn();
    store.onChange(listener);
    const added = await store.add({ kind: 'message', to: 'Dana', body: 'Merged' }, origin);
    expect(listener).toHaveBeenLastCalledWith([added]);

    const restarted = new HandoffStore(file);
    expect(await restarted.list()).toEqual([added]);
    expect(await restarted.dismiss(added.id)).toBe(true);
    expect(await restarted.dismiss(added.id)).toBe(false);
    expect(await store.list()).toEqual([]);
  });

  it('updates a review instead of listing the same work twice', async () => {
    await store.add({ kind: 'review', title: 'Changes ready' }, origin);
    await store.add({ kind: 'review', title: 'PR open', url }, origin);
    await store.add({ kind: 'review', title: 'PR updated', url }, origin);
    await store.add({ kind: 'review', title: 'Second PR', url: `${url}2` }, origin);
    expect((await store.list()).map((handoff) => 'title' in handoff && handoff.title)).toEqual([
      'PR updated',
      'Second PR'
    ]);
  });

  it('keeps every handoff that arrives at the same moment', async () => {
    const bodies = ['one', 'two', 'three'];
    await Promise.all(
      bodies.map((body) => store.add({ kind: 'message', to: 'Dana', body }, origin))
    );
    expect(await store.list()).toHaveLength(3);
  });

  it('forgets handoffs of a deleted worktree', async () => {
    await store.add({ kind: 'review', title: 'Changes ready' }, origin);
    fs.rmdirSync(origin.worktreePath);
    expect(await store.list()).toEqual([]);
  });
});
