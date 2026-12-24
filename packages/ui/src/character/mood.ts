import type { TaskStatus } from '@vibetree/core';
import type { TaskView } from '../tasks/describe';

export type Mood = 'idle' | 'working' | 'needs-you' | 'done' | 'stuck' | 'asleep';

const MOOD_OF: Record<TaskStatus, Mood> = {
  'needs-input': 'needs-you',
  failed: 'stuck',
  finished: 'done',
  working: 'working',
  starting: 'working',
  paused: 'asleep',
  later: 'asleep',
  done: 'done'
};

export const moodOf = (status: TaskStatus): Mood => MOOD_OF[status];

const count = (amount: number, one: string, many: string) =>
  amount === 1 ? `1 ${one}` : `${amount} ${many}`;

/** How things stand across every task, as a mood and a sentence */
export function overallMood(views: TaskView[]): { mood: Mood; line: string } {
  const inGroup = (group: TaskView['group']) => views.filter((view) => view.group === group).length;
  const waiting = inGroup('needs-you');
  const working = inGroup('working');

  if (waiting > 0) {
    return { mood: 'needs-you', line: count(waiting, 'task needs you', 'tasks need you') };
  }
  if (working > 0) {
    const agents = count(working, 'agent is working', 'agents are working');
    return { mood: 'idle', line: `Nothing needs you, and ${agents}` };
  }
  return { mood: 'asleep', line: 'No agents are running' };
}
