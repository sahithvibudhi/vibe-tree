import { describe, expect, it } from 'vitest';
import { agentStatesByWorktree, countAgentStates, mostUrgentState } from './agent-states';

describe('mostUrgentState', () => {
  it('returns null when there are no sessions', () => {
    expect(mostUrgentState([])).toBeNull();
  });

  it('ranks needs-input, working, done, idle', () => {
    expect(mostUrgentState(['idle', 'done', 'working', 'needs-input'])).toBe('needs-input');
    expect(mostUrgentState(['idle', 'done', 'working'])).toBe('working');
    expect(mostUrgentState(['idle', 'done'])).toBe('done');
  });
});

describe('agentStatesByWorktree', () => {
  it('keeps worktrees separate and reports the most urgent session of each', () => {
    expect(
      agentStatesByWorktree({
        s1: { worktreePath: '/a', state: 'needs-input' },
        s2: { worktreePath: '/a', state: 'working' },
        s3: { worktreePath: '/b', state: 'idle' },
        s4: { worktreePath: '/b', state: 'done' }
      })
    ).toEqual({ '/a': 'needs-input', '/b': 'done' });
  });

  it('returns an empty record without sessions', () => {
    expect(agentStatesByWorktree({})).toEqual({});
  });
});

describe('countAgentStates', () => {
  it('counts every state, including those with none', () => {
    expect(countAgentStates(['working', 'working', 'needs-input'])).toEqual({
      idle: 0,
      working: 2,
      'needs-input': 1,
      done: 0
    });
  });
});
