import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { WebSocket } from 'ws';
import type { AgentKind, AgentSession, IPty } from '@vibetree/core';
import { loadConfigFromEnv } from '../config';
import { createVibeTreeServer, type VibeTreeServer } from '../server';

const TOKEN = 'embedded-token';

/** Runs the installed hook the way an agent does: payload in, decision out */
function runHook(
  home: string,
  payload: object,
  env: Record<string, string> = {},
  agent: AgentKind = 'claude'
): Promise<string> {
  return new Promise((resolve, reject) => {
    const script = path.join(home, '.vibetree', 'agent-hooks', 'report.sh');
    const child = spawn('sh', [script, agent], { env: { PATH: process.env.PATH, ...env } });
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.on('error', reject);
    child.on('close', () => resolve(output));
    child.stdin.end(JSON.stringify(payload));
  });
}

describe.skipIf(process.platform === 'win32')('agent reporting', () => {
  let home: string;
  let repo: string;
  let server: VibeTreeServer;
  let client: WebSocket;
  let sessions: AgentSession[];
  let terminalEnv: Record<string, string>;

  const request = <T>(type: string, payload: object = {}): Promise<T> =>
    new Promise((resolve, reject) => {
      const id = `${type}-${Math.random()}`;
      const onMessage = (raw: Buffer) => {
        const message = JSON.parse(raw.toString());
        if (message.id !== id) return;
        client.off('message', onMessage);
        if (message.type === 'error') reject(new Error(message.payload.error));
        else resolve(message.payload);
      };
      client.on('message', onMessage);
      client.send(JSON.stringify({ type, payload, id }));
    });

  const hook = (name: string, extra: object = {}) => ({
    session_id: 's1',
    cwd: path.join(repo, 'src'),
    hook_event_name: name,
    ...extra
  });

  beforeEach(async () => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-home-'));
    repo = path.join(home, 'repo');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    vi.stubEnv('CLAUDE_CONFIG_DIR', '');
    vi.stubEnv('CODEX_HOME', '');

    server = createVibeTreeServer({
      config: { ...loadConfigFromEnv({}), host: '127.0.0.1', port: 0, staticToken: TOKEN },
      homeDir: home,
      spawn: (_shell, _args, options) => {
        terminalEnv = (options as { env: Record<string, string> }).env;
        return {
          // Above any real process ID, so cleanup cannot signal one
          pid: 0x7ffffff0,
          onData: () => ({ dispose() {} }),
          onExit: () => ({ dispose() {} }),
          write() {},
          kill() {}
        } as unknown as IPty;
      }
    });
    const { port } = await server.listen();

    client = new WebSocket(`ws://127.0.0.1:${port}?token=${TOKEN}`);
    sessions = [];
    client.on('message', (raw: Buffer) => {
      const message = JSON.parse(raw.toString());
      if (message.type === 'agent:sessions-changed') sessions = message.payload;
    });
    await new Promise((resolve) => client.once('open', resolve));
    await request('agent:set-connected', { agent: 'claude', connected: true });
  });

  afterEach(async () => {
    client.close();
    await server.close();
    fs.rmSync(home, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it('tracks an agent started outside VibeTree by its worktree', async () => {
    await runHook(home, hook('UserPromptSubmit', { prompt: 'fix it' }));
    expect(await request<AgentSession[]>('agent:list-sessions')).toMatchObject([
      { agent: 'claude', worktreePath: repo, state: 'working', lastPrompt: 'fix it' }
    ]);
    expect(sessions[0].terminalId).toBeUndefined();
  });

  it('ties an agent to the terminal it runs in, and its state to that terminal', async () => {
    const { processId } = await request<{ processId: string }>('shell:start', {
      worktreePath: repo
    });
    const { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN } = terminalEnv;
    await runHook(home, hook('Stop'), { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN });

    expect(await request<AgentSession[]>('agent:list-sessions')).toMatchObject([
      { terminalId: processId, state: 'done' }
    ]);
    expect(await request('shell:get-agent-states')).toMatchObject({
      [processId]: { state: 'done' }
    });
  });

  it('returns an answer to the waiting hook', async () => {
    const hookOutput = runHook(
      home,
      hook('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'make' } })
    );
    await vi.waitFor(() => expect(sessions[0]?.requests).toHaveLength(1));

    const requestId = sessions[0].requests[0].id;
    const answer = { behavior: 'allow' };
    expect(await request('agent:answer', { requestId, answer })).toEqual({ success: true });
    expect(JSON.parse(await hookOutput).hookSpecificOutput.decision).toEqual(answer);
  });

  it('says nothing when the request was handled in the terminal', async () => {
    const call = { tool_name: 'Bash', tool_input: { command: 'make' } };
    const hookOutput = runHook(home, hook('PermissionRequest', call));
    await vi.waitFor(() => expect(sessions[0]?.requests).toHaveLength(1));

    await runHook(home, hook('PostToolUse', call));
    expect(await hookOutput).toBe('');
    expect(sessions[0]).toMatchObject({ state: 'working', requests: [] });
  });

  it('holds a Codex approval only in VibeTree terminals, where its own prompt is hidden', async () => {
    const approval = hook('PermissionRequest', {
      tool_name: 'Bash',
      tool_input: { command: 'make' }
    });
    expect(await runHook(home, approval, {}, 'codex')).toBe('');
    expect(await request<AgentSession[]>('agent:list-sessions')).toMatchObject([
      { agent: 'codex', state: 'needs-input', requests: [] }
    ]);

    await request('shell:start', { worktreePath: repo });
    const { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN } = terminalEnv;
    const env = { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN };
    const hookOutput = runHook(home, approval, env, 'codex');
    await vi.waitFor(() => expect(sessions[0]?.requests).toHaveLength(1));

    const requestId = sessions[0].requests[0].id;
    await request('agent:answer', { requestId, answer: { behavior: 'ask-in-terminal' } });
    expect(await hookOutput).toBe('');
  });

  it('accepts reports only with a report token, which opens nothing else', async () => {
    const { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN } = await request('shell:start', {
      worktreePath: repo
    }).then(() => terminalEnv);
    const post = (url: string, token: string) =>
      fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(hook('Stop'))
      }).then(({ status }) => status);

    const [, signature] = VIBETREE_REPORT_TOKEN.split('.');
    expect(await post(`${VIBETREE_REPORT_URL}/claude`, VIBETREE_REPORT_TOKEN)).toBe(204);
    expect(await post(`${VIBETREE_REPORT_URL}/claude`, 'wrong')).toBe(401);
    expect(await post(`${VIBETREE_REPORT_URL}/claude`, `other-terminal.${signature}`)).toBe(401);
    expect(await post(`${VIBETREE_REPORT_URL}/toString`, VIBETREE_REPORT_TOKEN)).toBe(404);

    const { origin } = new URL(VIBETREE_REPORT_URL);
    const shells = await fetch(`${origin}/api/shells`, {
      headers: { Authorization: `Bearer ${VIBETREE_REPORT_TOKEN}` }
    });
    expect(shells.status).toBe(401);
  });

  it('lets hooks pass quietly once VibeTree is closed', async () => {
    await server.close();
    expect(await runHook(home, hook('Stop'))).toBe('');
    server = { close: async () => {} } as VibeTreeServer;
  });
});
