import { describe, expect, it } from 'vitest';
import type { AgentSession, AgentState, Task } from '../types';
import { groupOf, parseTaskTitles, sessionForTask, taskStatus } from './tasks';

const task = (changes: Partial<Task> = {}): Task => ({
  id: '1',
  title: 'Fix login',
  projectPath: '/repo',
  agent: 'claude',
  createdAt: 1,
  ...changes
});

const running = task({ startedAt: 2, worktreePath: '/w', sessionId: 's' });
const withState = (state: AgentState) => ({ s: { worktreePath: '/w', state } });

describe('taskStatus', () => {
  it.each([
    ['a saved task', task(), {}, 'later', 'later'],
    ['a task without a terminal yet', task({ startedAt: 2 }), {}, 'starting', 'working'],
    ['a failed start', task({ startedAt: 2, error: 'No' }), {}, 'failed', 'needs-you'],
    ['a busy agent', running, withState('working'), 'working', 'working'],
    ['a blocked agent', running, withState('needs-input'), 'needs-input', 'needs-you'],
    ['an agent that ended its turn', running, withState('done'), 'finished', 'needs-you'],
    ['a closed terminal', running, {}, 'paused', 'paused'],
    [
      'a done task whose agent still runs',
      { ...running, doneAt: 3 },
      withState('working'),
      'done',
      'done'
    ]
  ] as const)('sorts %s', (_name, subject, states, status, group) => {
    expect(taskStatus(subject, states)).toBe(status);
    expect(groupOf(status)).toBe(group);
  });
});

describe('sessionForTask', () => {
  const session = (id: string, terminalId: string, updatedAt: number) =>
    ({ id, terminalId, updatedAt }) as AgentSession;

  it('takes the latest report from the task terminal', () => {
    const sessions = [session('old', 's', 1), session('new', 's', 5), session('other', 'x', 9)];
    expect(sessionForTask(running, sessions)?.id).toBe('new');
    expect(sessionForTask(task(), sessions)).toBeUndefined();
  });
});

describe('parseTaskTitles', () => {
  it('reads one task per line and drops list markers', () => {
    const pasted =
      '- Fix login\n\n* [ ] Add export\n2. Upgrade Node\n  3D preview  \n-5 degrees bug';
    expect(parseTaskTitles(pasted)).toEqual([
      'Fix login',
      'Add export',
      'Upgrade Node',
      '3D preview',
      '-5 degrees bug'
    ]);
  });
});
