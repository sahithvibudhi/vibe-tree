import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { codexAdapter } from './codex';

/** Payload shapes recorded from Codex 0.180.0 */
const base = {
  session_id: 'session-1',
  turn_id: 'turn-1',
  transcript_path: '/home/me/.codex/sessions/2026/12/24/rollout-session-1.jsonl',
  cwd: '/repo',
  model: 'm',
  permission_mode: 'default'
};

describe('codexAdapter', () => {
  it('reads an approval request', () => {
    const input = {
      command: 'touch /outside',
      description: 'spike',
      sandbox_permissions: 'require_escalated'
    };
    expect(
      codexAdapter.parse({
        ...base,
        hook_event_name: 'PermissionRequest',
        tool_name: 'Bash',
        tool_input: input
      })
    ).toMatchObject({
      type: 'request',
      sessionId: 'session-1',
      request: { kind: 'approval', tool: 'Bash', summary: 'touch /outside' }
    });
  });

  it('answers with nothing but the decision, since Codex rejects unknown fields', () => {
    const call = { tool: 'Bash', input: {} };
    expect(codexAdapter.formatAnswer({ behavior: 'allow' }, call)).toEqual({
      hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } }
    });
  });

  describe('readUsage', () => {
    let dir: string;
    beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-usage-'))));
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    const record = (input: number, cached: number, output: number) =>
      JSON.stringify({
        type: 'token_usage_record',
        payload: {
          usage: { input_tokens: 1, output_tokens: 1 },
          thread_token_usage: {
            input_tokens: input,
            cached_input_tokens: cached,
            cache_write_input_tokens: 0,
            output_tokens: output
          }
        }
      });

    it('takes the latest running total and separates cached input', async () => {
      const file = path.join(dir, 'rollout.jsonl');
      fs.writeFileSync(file, [record(100, 0, 20), record(300, 80, 40)].join('\n'));
      expect(await codexAdapter.readUsage?.(file)).toEqual({
        input: 220,
        output: 40,
        cacheRead: 80,
        cacheWrite: 0
      });
    });

    it('returns nothing before the first model call', async () => {
      const file = path.join(dir, 'rollout.jsonl');
      fs.writeFileSync(file, '{"type":"session_meta","payload":{}}\n');
      expect(await codexAdapter.readUsage?.(file)).toBeUndefined();
    });
  });
});
