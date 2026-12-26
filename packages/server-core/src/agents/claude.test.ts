import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { claudeAdapter } from './claude';

/** Payload shapes recorded from Claude Code 2.1.357 */
const base = {
  session_id: 'session-1',
  transcript_path: '/home/me/.claude/projects/repo/session-1.jsonl',
  cwd: '/repo',
  permission_mode: 'default'
};
const parsed = { sessionId: 'session-1', cwd: '/repo', transcriptPath: base.transcript_path };

const questionInput = {
  questions: [
    {
      question: 'Which database?',
      header: 'DB',
      multiSelect: false,
      options: [{ label: 'Postgres', description: 'Server' }, { label: 'SQLite' }]
    }
  ]
};

describe('claudeAdapter.parse', () => {
  it.each([
    [{ hook_event_name: 'SessionStart', source: 'startup' }, { type: 'started' }],
    [
      { hook_event_name: 'UserPromptSubmit', prompt: 'fix it' },
      { type: 'working', prompt: 'fix it' }
    ],
    [
      { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } },
      { type: 'tool-finished', call: { tool: 'Bash', input: { command: 'ls' } } }
    ],
    [
      {
        hook_event_name: 'PostToolUse',
        tool_name: 'TaskUpdate',
        tool_input: { taskId: '1', status: 'completed' },
        tool_response: { success: true, taskId: '1', updatedFields: ['status'] }
      },
      {
        type: 'tool-finished',
        call: { tool: 'TaskUpdate', input: { taskId: '1', status: 'completed' } },
        steps: { type: 'update', id: '1', title: undefined, status: 'completed' }
      }
    ],
    [
      { hook_event_name: 'Stop', last_assistant_message: 'All done.' },
      { type: 'finished', message: 'All done.' }
    ],
    [{ hook_event_name: 'Interrupt' }, { type: 'interrupted' }],
    [{ hook_event_name: 'SessionEnd', reason: 'other' }, { type: 'ended' }]
  ])('reads %o', (payload, event) => {
    expect(claudeAdapter.parse({ ...base, ...payload })).toEqual({ ...parsed, ...event });
  });

  it.each([
    ['Bash', { command: 'rm -rf dist', description: 'Clean' }, 'rm -rf dist'],
    ['Write', { file_path: '/repo/src/a.ts', content: 'x' }, 'src/a.ts'],
    ['Write', { file_path: '/repo-2/a.ts', content: 'x' }, '/repo-2/a.ts'],
    ['ExitPlanMode', { plan: '1. Do it' }, '1. Do it'],
    ['mcp__db__run', { id: 7 }, '{"id":7}']
  ])('summarizes a %s approval', (tool, input, summary) => {
    const event = claudeAdapter.parse({
      ...base,
      hook_event_name: 'PermissionRequest',
      tool_name: tool,
      tool_input: input
    });
    expect(event).toMatchObject({ type: 'request', request: { kind: 'approval', tool, summary } });
  });

  it.each([
    ['ExitPlanMode', { plan: '1. Do it' }, true],
    ['ExitPlanMode', {}, false],
    ['mcp__trips__book', { plan: 'basic' }, false]
  ])('marks only plans as plans: %s %o', (tool, input, isPlan) => {
    const event = claudeAdapter.parse({
      ...base,
      hook_event_name: 'PermissionRequest',
      tool_name: tool,
      tool_input: input
    });
    const request = event?.type === 'request' ? event.request : undefined;
    expect(request && 'isPlan' in request).toBe(isPlan);
  });

  it.each([
    ['Edit', { old_string: 'a', new_string: '' }, { before: 'a', after: '' }],
    [
      'Edit',
      { old_string: 'a', new_string: 'b', replace_all: true },
      { before: 'a', after: 'b', everywhere: true }
    ],
    ['Write', { content: 'new file' }, { before: '', after: 'new file' }],
    [
      'Write',
      { file_path: __filename, content: 'new text' },
      { before: '', after: 'new text', overwrites: true }
    ],
    ['Write', { content: 'x'.repeat(50_001) }, undefined],
    ['Bash', { command: 'ls' }, undefined]
  ])('reads what a %s would change', (tool, input, edit) => {
    const event = claudeAdapter.parse({
      ...base,
      hook_event_name: 'PermissionRequest',
      tool_name: tool,
      tool_input: { file_path: '/repo/a.ts', ...input }
    });
    expect(event?.type === 'request' && event.request).toHaveProperty('kind', 'approval');
    expect(event?.type === 'request' && 'edit' in event.request && event.request.edit).toEqual(
      edit ?? false
    );
  });

  it('turns AskUserQuestion into a question with its options', () => {
    const event = claudeAdapter.parse({
      ...base,
      hook_event_name: 'PermissionRequest',
      tool_name: 'AskUserQuestion',
      tool_input: questionInput
    });
    expect(event).toMatchObject({
      type: 'request',
      request: { kind: 'question', ...questionInput }
    });
  });

  it.each([null, 'text', {}, { ...base, hook_event_name: 'SomethingNew' }])(
    'ignores %o',
    (payload) => {
      expect(claudeAdapter.parse(payload)).toBeNull();
    }
  );
});

describe('claudeAdapter.formatAnswer', () => {
  const decisionFor = (answer: Parameters<typeof claudeAdapter.formatAnswer>[0]) =>
    claudeAdapter.formatAnswer(answer, { tool: 'AskUserQuestion', input: questionInput });

  it('adds answers to the original tool input', () => {
    const answers = { 'Which database?': 'SQLite' };
    expect(decisionFor({ behavior: 'answer', answers })).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PermissionRequest',
        decision: { behavior: 'allow', updatedInput: { ...questionInput, answers } }
      }
    });
  });

  it('passes a denial and its message through', () => {
    expect(decisionFor({ behavior: 'deny', message: 'Use the script' })).toMatchObject({
      hookSpecificOutput: { decision: { behavior: 'deny', message: 'Use the script' } }
    });
  });

  it('says that the user denied it when they gave no reason', () => {
    expect(decisionFor({ behavior: 'deny' })).toMatchObject({
      hookSpecificOutput: {
        decision: { behavior: 'deny', message: expect.stringContaining('The user') }
      }
    });
  });
});

describe('claudeAdapter.readUsage', () => {
  let dir: string;
  beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-usage-'))));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const line = (id: string, input: number, output: number) =>
    JSON.stringify({
      type: 'assistant',
      message: {
        id,
        usage: {
          input_tokens: input,
          output_tokens: output,
          cache_read_input_tokens: 5,
          cache_creation_input_tokens: 1
        }
      }
    });

  it('counts each message once and skips a half-written line', async () => {
    const file = path.join(dir, 'session.jsonl');
    const lines = [line('a', 10, 1), line('a', 10, 8), line('b', 20, 2), '{"message":{"usage"'];
    fs.writeFileSync(file, lines.join('\n'));
    expect(await claudeAdapter.readUsage?.(file)).toEqual({
      input: 30,
      output: 10,
      cacheRead: 10,
      cacheWrite: 2
    });
  });

  it('returns nothing for a missing transcript', async () => {
    expect(await claudeAdapter.readUsage?.(path.join(dir, 'missing.jsonl'))).toBeUndefined();
  });
});
