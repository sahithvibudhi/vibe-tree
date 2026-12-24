import { describe, expect, it, vi } from 'vitest';
import { AgentStateTracker } from './AgentStateTracker';

function trackerWithSession() {
  const tracker = new AgentStateTracker();
  tracker.register('s1', '/repo');
  const stateOf = () => tracker.getStates().s1?.state;
  return { tracker, stateOf };
}

describe('AgentStateTracker', () => {
  it('starts idle and ignores output nobody asked for', () => {
    const { tracker, stateOf } = trackerWithSession();
    tracker.handleOutput('s1', 'Do you want to proceed?\n');
    expect(stateOf()).toBe('idle');
  });

  it('is working only once the input is submitted', () => {
    const { tracker, stateOf } = trackerWithSession();
    tracker.handleInput('s1', 'fix the bug');
    expect(stateOf()).toBe('idle');
    tracker.handleInput('s1', '\r');
    expect(stateOf()).toBe('working');
  });

  it('reports a question as needs-input and a finished response as done', () => {
    const { tracker, stateOf } = trackerWithSession();
    tracker.handleInput('s1', 'go\r');
    tracker.handleOutput('s1', 'Do you want to proceed?\n');
    expect(stateOf()).toBe('needs-input');

    tracker.handleInput('s1', 'y\r');
    tracker.handleOutput('s1', '↵ send');
    expect(stateOf()).toBe('done');
  });

  it('notifies listeners once per change until they unsubscribe', () => {
    const { tracker } = trackerWithSession();
    const listener = vi.fn();
    const unsubscribe = tracker.onChange(listener);

    tracker.handleInput('s1', '\r');
    tracker.handleInput('s1', '\r');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ s1: { worktreePath: '/repo', state: 'working' } });

    unsubscribe();
    tracker.unregister('s1');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(tracker.getStates()).toEqual({});
  });

  it('ignores traffic for unknown sessions', () => {
    const tracker = new AgentStateTracker();
    tracker.handleInput('missing', '\r');
    tracker.handleOutput('missing', 'send');
    expect(tracker.getStates()).toEqual({});
  });

  it('prefers what the agent reports until it stops reporting', () => {
    const { tracker, stateOf } = trackerWithSession();
    tracker.setReported(new Map([['s1', 'working']]));
    tracker.handleOutput('s1', 'Do you want to proceed?\n');
    expect(stateOf()).toBe('working');

    tracker.setReported(new Map());
    expect(stateOf()).toBe('idle');
    tracker.handleInput('s1', 'go\r');
    expect(stateOf()).toBe('working');
  });
});
