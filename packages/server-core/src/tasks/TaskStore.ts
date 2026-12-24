import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { Task } from '@vibetree/core';

type ChangeListener = (tasks: Task[]) => void;

/** Tasks in creation order, kept in a JSON file when one is given */
export class TaskStore {
  private tasks: Task[];
  private listeners = new Set<ChangeListener>();

  constructor(private readonly file?: string) {
    this.tasks = this.load();
  }

  list(): Task[] {
    return [...this.tasks];
  }

  get(id: string): Task {
    const task = this.tasks.find((candidate) => candidate.id === id);
    if (!task) throw new Error('This task no longer exists');
    return task;
  }

  add(task: Pick<Task, 'title' | 'projectPath' | 'agent'>): Task {
    const added: Task = { ...task, id: randomUUID(), createdAt: Date.now() };
    this.replace([...this.tasks, added]);
    return added;
  }

  update(id: string, changes: Partial<Omit<Task, 'id'>>): Task {
    const updated = { ...this.get(id), ...changes };
    this.replace(this.tasks.map((task) => (task.id === id ? updated : task)));
    return updated;
  }

  remove(id: string): void {
    this.replace(this.tasks.filter((task) => task.id !== id));
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private replace(tasks: Task[]): void {
    this.save(tasks);
    this.tasks = tasks;
    this.listeners.forEach((listener) => listener(this.list()));
  }

  private load(): Task[] {
    if (!this.file || !fs.existsSync(this.file)) return [];
    try {
      const { tasks } = JSON.parse(fs.readFileSync(this.file, 'utf8')) as { tasks: Task[] };
      // A start cut short by a quit never got its worktree
      return tasks.map((task) =>
        task.startedAt && !task.worktreePath ? { ...task, startedAt: undefined } : task
      );
    } catch (error) {
      const backup = `${this.file}.unreadable`;
      fs.renameSync(this.file, backup);
      console.error(`Could not read tasks, so they were moved to ${backup}:`, error);
      return [];
    }
  }

  private save(tasks: Task[]): void {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify({ tasks }, null, 2));
    fs.renameSync(temporary, this.file);
  }
}
