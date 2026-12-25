import { describe, expect, it } from 'vitest';
import type { AgentStep } from '@vibetree/core';
import { applyStepChange, parseStepCall, type StepChange } from './steps';

const NOW = 1000;
const apply = (changes: StepChange[], from: AgentStep[] = [], now = NOW) =>
  changes.reduce((steps, change) => applyStepChange(steps, change, now), from);

describe('parseStepCall', () => {
  it.each([
    [
      'TaskCreate',
      { subject: 'One', description: 'Do it', activeForm: 'Doing one' },
      { task: { id: '1', subject: 'One', description: 'Do it' } },
      { type: 'add', id: '1', title: 'One' }
    ],
    [
      'TaskUpdate',
      { taskId: '2', subject: 'Two!', status: 'in_progress' },
      { success: true, taskId: '2', updatedFields: ['subject', 'status'] },
      { type: 'update', id: '2', title: 'Two!', status: 'in-progress' }
    ],
    [
      'TaskUpdate',
      { taskId: '3', status: 'deleted' },
      { success: true, taskId: '3', updatedFields: ['deleted'] },
      { type: 'remove', id: '3' }
    ],
    [
      'TodoWrite',
      { todos: [{ content: 'One', status: 'completed', activeForm: 'Doing one' }] },
      {},
      { type: 'replace', steps: [{ title: 'One', status: 'completed' }] }
    ],
    [
      'update_plan',
      { explanation: 'go', plan: [{ step: 'One', status: 'in_progress' }] },
      'Plan updated',
      { type: 'replace', steps: [{ title: 'One', status: 'in-progress' }] }
    ]
  ])('reads %s %o', (tool, input, response, change) => {
    expect(parseStepCall(tool, input, response)).toEqual(change);
  });

  it.each([
    ['Bash', { command: 'ls' }, {}],
    ['TaskUpdate', { taskId: '9', status: 'completed' }, { success: false, taskId: '9' }],
    ['TaskCreate', { subject: 'One' }, 'Blocked by a hook'],
    ['update_plan', {}, 'Plan updated']
  ])('ignores %s %o', (tool, input, response) => {
    expect(parseStepCall(tool, input, response)).toBeUndefined();
  });
});

describe('applyStepChange', () => {
  it('keeps created entries in order, however their hooks arrive', () => {
    const steps = apply([
      { type: 'add', id: '10', title: 'Ten' },
      { type: 'add', id: '2', title: 'Two' }
    ]);
    expect(steps.map(({ title }) => title)).toEqual(['Two', 'Ten']);
  });

  it('follows an entry until it is done or removed', () => {
    const added = apply([
      { type: 'add', id: '1', title: 'One' },
      { type: 'add', id: '2', title: 'Two' }
    ]);
    const done = apply(
      [
        { type: 'update', id: '1', status: 'completed' },
        { type: 'remove', id: '2' }
      ],
      added
    );
    expect(done).toEqual([{ id: '1', title: 'One', status: 'completed', completedAt: NOW }]);

    const renamed = apply([{ type: 'update', id: '1', title: 'First' }], done, NOW + 1);
    expect(renamed[0]).toMatchObject({ title: 'First', completedAt: NOW });
    const reopened = apply([{ type: 'update', id: '1', status: 'in-progress' }], done);
    expect(reopened[0].completedAt).toBeUndefined();
  });

  it('remembers when an entry was done as the whole list is sent again', () => {
    const one = { title: 'One', status: 'completed' as const };
    const first = apply([{ type: 'replace', steps: [one, { title: 'Two', status: 'pending' }] }]);
    const second = apply(
      [{ type: 'replace', steps: [one, { title: 'Two', status: 'completed' }] }],
      first,
      NOW + 5
    );
    expect(second.map(({ completedAt }) => completedAt)).toEqual([NOW, NOW + 5]);
  });
});
