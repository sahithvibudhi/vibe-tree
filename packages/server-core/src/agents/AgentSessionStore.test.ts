import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { AgentQuestion, AgentStepStatus } from '@vibetree/core';
import { AgentSessionStore } from './AgentSessionStore';
import type { ToolCall } from './events';

const origin = { agent: 'claude' as const, worktreePath: '/repo', terminalId: 'terminal-1' };
const event = { sessionId: 's1', cwd: '/repo/src' };
const bash = (command: string): ToolCall => ({ tool: 'Bash', input: { command } });

describe('AgentSessionStore', () => {
  let store: AgentSessionStore;
  const session = () => store.list()[0];

  const askApproval = (call = bash('ls')) =>
    store.openRequest(
      {
        ...event,
        type: 'request',
        call,
        request: { kind: 'approval', tool: call.tool, summary: '' }
      },
      origin
    );

  const askQuestion = (questions: AgentQuestion[]) =>
    store.openRequest(
      {
        ...event,
        type: 'request',
        call: { tool: 'AskUserQuestion', input: { questions } },
        request: { kind: 'question', questions }
      },
      origin
    );

  beforeEach(() => {
    store = new AgentSessionStore();
  });

  it('follows a session from prompt to finish to end', () => {
    store.apply({ ...event, type: 'started' }, origin);
    expect(session()).toMatchObject({ ...origin, id: 's1', cwd: '/repo/src', state: 'idle' });

    store.apply({ ...event, type: 'working', prompt: 'fix it' }, origin);
    expect(session()).toMatchObject({ state: 'working', lastPrompt: 'fix it' });

    store.apply({ ...event, type: 'finished', message: 'Fixed' }, origin);
    expect(session()).toMatchObject({ state: 'done', lastMessage: 'Fixed' });

    store.apply({ ...event, type: 'ended' }, origin);
    expect(store.list()).toEqual([]);
  });

  it('hands the answer to the waiting agent once', async () => {
    const { id, answer } = askApproval();
    expect(session().state).toBe('needs-input');

    expect(store.answer(id, { behavior: 'allow' })).toBe(true);
    expect(await answer).toEqual({ behavior: 'allow' });
    expect(session()).toMatchObject({ state: 'working', requests: [] });
    expect(store.answer(id, { behavior: 'deny' })).toBe(false);
  });

  it('keeps needing input until every parallel request is settled', async () => {
    const first = askApproval(bash('one'));
    const second = askApproval(bash('two'));

    store.apply({ ...event, type: 'tool-finished', call: bash('one') }, origin);
    expect(await first.answer).toBeNull();
    expect(session().requests.map(({ id }) => id)).toEqual([second.id]);
    expect(session().state).toBe('needs-input');

    store.answer(second.id, { behavior: 'allow' });
    expect(session().state).toBe('working');
  });

  it.each([
    ['a new prompt', { type: 'working' as const, prompt: 'never mind' }, 'working'],
    ['an interrupt', { type: 'interrupted' as const }, 'idle'],
    ['the end of the turn', { type: 'finished' as const }, 'done']
  ])('closes open requests on %s', async (_, next, state) => {
    const { answer } = askApproval();
    store.apply({ ...event, ...next }, origin);
    expect(await answer).toBeNull();
    expect(session()).toMatchObject({ state, requests: [] });
  });

  it('notices a question answered in the terminal', async () => {
    const questions = [{ question: 'Which?', multiSelect: false, options: [{ label: 'A' }] }];
    const { answer } = askQuestion(questions);
    const input = { questions, answers: { 'Which?': 'A' } };
    store.apply(
      { ...event, type: 'tool-finished', call: { tool: 'AskUserQuestion', input } },
      origin
    );
    expect(await answer).toBeNull();
  });

  it('leaves a request to the terminal when asked to', async () => {
    const { id, answer } = askApproval();
    expect(store.answer(id, { behavior: 'ask-in-terminal' })).toBe(true);
    expect(await answer).toBeNull();
    expect(session()).toMatchObject({ state: 'needs-input', requests: [] });
  });

  it('shows a prompt it cannot answer as needing input until the agent resumes', () => {
    store.apply({ ...event, type: 'waiting', message: 'Pick a branch' }, origin);
    expect(session()).toMatchObject({ state: 'needs-input', lastMessage: 'Pick a branch' });
    store.apply({ ...event, type: 'resumed' }, origin);
    expect(session().state).toBe('working');
  });

  it('refuses an answer that does not fit the request', () => {
    const approval = askApproval();
    expect(store.answer(approval.id, { behavior: 'answer', answers: {} })).toBe(false);

    const question = askQuestion([{ question: 'Which?', multiSelect: false, options: [] }]);
    expect(store.answer(question.id, { behavior: 'allow' })).toBe(false);
    expect(store.answer(question.id, { behavior: 'answer', answers: {} })).toBe(false);
    expect(store.answer(question.id, { behavior: 'answer', answers: { 'Which?': 'A' } })).toBe(
      true
    );
  });

  it('drops sessions and requests when their terminal closes', async () => {
    const { answer } = askApproval();
    store.removeTerminal('terminal-1');
    expect(await answer).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('takes usage from events that carry it', () => {
    const usage = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 };
    store.apply({ ...event, type: 'finished', usage }, origin);
    expect(session().usage).toEqual(usage);
  });

  it('stays quiet when usage has not changed', () => {
    const usage = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 };
    store.apply({ ...event, type: 'started' }, origin);
    store.setUsage('s1', usage);

    const listener = vi.fn();
    store.onChange(listener);
    store.setUsage('s1', { ...usage });
    expect(listener).not.toHaveBeenCalled();
    expect(session().usage).toEqual(usage);
  });

  describe('turns', () => {
    const prompt = (text: string) =>
      store.apply({ ...event, type: 'working', prompt: text }, origin);
    const plan = (...statuses: AgentStepStatus[]) =>
      store.apply(
        {
          ...event,
          type: 'resumed',
          steps: {
            type: 'replace',
            steps: statuses.map((status, index) => ({ title: `Step ${index + 1}`, status }))
          }
        },
        origin
      );
    const statuses = () => session().turn?.steps.map(({ status }) => status);

    it('collects the prompt, steps and reply of a turn', () => {
      prompt('improve it');
      plan('completed', 'completed');
      store.apply({ ...event, type: 'finished', message: 'Improved' }, origin);
      expect(session().turn).toMatchObject({ prompt: 'improve it', reply: 'Improved' });
      expect(statuses()).toEqual(['completed', 'completed']);
    });

    it('carries over a list until everything on it is done', () => {
      prompt('improve it');
      plan('completed', 'pending');
      const first = session().turn;
      prompt('continue');
      expect(session().turn?.id).not.toBe(first?.id);
      expect(session().turn?.reply).toBeUndefined();
      expect(statuses()).toEqual(['completed', 'pending']);

      plan('completed', 'completed');
      prompt('now something else');
      expect(statuses()).toEqual([]);
    });

    it('picks up the list of a task it resumes', () => {
      const steps = [{ id: '4', title: 'Four', status: 'pending' as const }];
      store = new AgentSessionStore((terminalId) =>
        terminalId === 'terminal-1' ? { id: 'old', startedAt: 1, steps } : undefined
      );
      prompt('continue');
      const change = { type: 'update' as const, id: '4', status: 'completed' as const };
      store.apply({ ...event, type: 'resumed', steps: change }, origin);
      expect(statuses()).toEqual(['completed']);
    });

    it('starts a turn for an agent that was already at work', () => {
      plan('in-progress');
      expect(session().turn?.prompt).toBeUndefined();
      expect(statuses()).toEqual(['in-progress']);
    });
  });
});
