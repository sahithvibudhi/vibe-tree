import { expect, it } from 'vitest';
import type { TaskGroup } from '@vibetree/core';
import type { TaskView } from '../tasks/describe';
import { overallMood } from './mood';

const views = (...groups: TaskGroup[]) => groups.map((group) => ({ group }) as TaskView);

it.each([
  [views('needs-you', 'working'), 'needs-you', '1 task needs you'],
  [views('needs-you', 'needs-you'), 'needs-you', '2 tasks need you'],
  [views('working', 'done'), 'idle', 'Nothing needs you, and 1 agent is working'],
  [views('working', 'working'), 'idle', 'Nothing needs you, and 2 agents are working'],
  [views('done', 'later'), 'asleep', 'No agents are running']
])('puts what needs the user first', (tasks, mood, line) => {
  expect(overallMood(tasks)).toEqual({ mood, line });
});
