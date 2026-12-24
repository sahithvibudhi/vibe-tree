import { randomUUID } from 'crypto';
import fs from 'fs';
import type { AgentKind, Handoff, MessageHandoff, ReviewHandoff } from '@vibetree/core';
import { readConfigFile, writeConfigFile } from './config-file';

type Generated = 'id' | 'createdAt' | 'agent' | 'worktreePath';
export type NewHandoff = Omit<ReviewHandoff, Generated> | Omit<MessageHandoff, Generated>;

type ChangeListener = (handoffs: Handoff[]) => void;

/** What agents left for the user. Survives restarts when given a file */
export class HandoffStore {
  private handoffs: Handoff[] = [];
  private listeners = new Set<ChangeListener>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly file?: string) {}

  list(): Promise<Handoff[]> {
    return this.enqueue(() => this.load());
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  add(handoff: NewHandoff, origin: { agent: AgentKind; worktreePath: string }): Promise<Handoff> {
    return this.enqueue(async () => {
      const added = { ...handoff, ...origin, id: randomUUID(), createdAt: Date.now() } as Handoff;
      const others = (await this.load()).filter((existing) => !isSameReview(existing, added));
      await this.save([...others, added]);
      return added;
    });
  }

  /** Returns false when it was already dismissed */
  dismiss(id: string): Promise<boolean> {
    return this.enqueue(async () => {
      const before = await this.load();
      const after = before.filter((handoff) => handoff.id !== id);
      if (after.length === before.length) return false;
      await this.save(after);
      return true;
    });
  }

  dispose(): void {
    this.listeners.clear();
  }

  /** Read every time, since another VibeTree can share the file */
  private async load(): Promise<Handoff[]> {
    if (this.file) {
      try {
        this.handoffs = JSON.parse((await readConfigFile(this.file)) ?? '[]') as Handoff[];
      } catch {
        this.handoffs = [];
      }
    }
    return this.handoffs.filter(({ worktreePath }) => fs.existsSync(worktreePath));
  }

  private async save(handoffs: Handoff[]): Promise<void> {
    this.handoffs = handoffs;
    if (this.file) await writeConfigFile(this.file, JSON.stringify(handoffs, null, 2));
    this.listeners.forEach((listener) => listener(handoffs));
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }
}

/** One pull request, or one worktree without a pull request, is reviewed once */
function isSameReview(existing: Handoff, added: Handoff): boolean {
  return (
    existing.kind === 'review' &&
    added.kind === 'review' &&
    existing.worktreePath === added.worktreePath &&
    (existing.url === added.url || !existing.url)
  );
}
