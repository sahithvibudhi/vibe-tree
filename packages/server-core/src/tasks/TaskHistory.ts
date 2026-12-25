import fs from 'fs';
import path from 'path';
import type { AgentSession, AgentTurn, Task } from '@vibetree/core';
import { writeJsonFile } from './json-file';

/** The turns of each task, oldest first, with one JSON file per task when given a folder */
export class TaskHistory {
  private turns = new Map<string, AgentTurn[]>();

  constructor(private readonly directory?: string) {}

  list(taskId: string): AgentTurn[] {
    let turns = this.turns.get(taskId);
    if (!turns) {
      turns = this.load(taskId);
      this.turns.set(taskId, turns);
    }
    return turns;
  }

  /** Keeps what the agents of these tasks reported since the last call */
  record(tasks: Task[], sessions: AgentSession[]): void {
    for (const { terminalId, turn } of sessions) {
      const task = terminalId && tasks.find(({ sessionId }) => sessionId === terminalId);
      if (task && turn) this.save(task.id, turn);
    }
  }

  remove(taskId: string): void {
    this.turns.delete(taskId);
    const file = this.fileOf(taskId);
    if (file) fs.rmSync(file, { force: true });
  }

  private save(taskId: string, turn: AgentTurn): void {
    const turns = this.list(taskId);
    const index = turns.findIndex(({ id }) => id === turn.id);
    if (turns[index] === turn) return;
    const updated =
      index < 0 ? [...turns, turn] : turns.map((known, at) => (at === index ? turn : known));
    this.turns.set(taskId, updated);
    const file = this.fileOf(taskId);
    if (file) writeJsonFile(file, updated);
  }

  private load(taskId: string): AgentTurn[] {
    const file = this.fileOf(taskId);
    if (!file || !fs.existsSync(file)) return [];
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as AgentTurn[];
    } catch (error) {
      console.error(`Could not read the history in ${file}:`, error);
      return [];
    }
  }

  private fileOf(taskId: string): string | undefined {
    return this.directory && path.join(this.directory, `${taskId}.json`);
  }
}
