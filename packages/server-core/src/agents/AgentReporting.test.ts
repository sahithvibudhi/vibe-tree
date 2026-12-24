import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { execFileSync, spawn } from 'child_process';
import fs from 'fs';
import { createServer } from 'http';
import type { AddressInfo } from 'net';
import os from 'os';
import path from 'path';
import { WebSocket } from 'ws';
import type { AgentConnection, AgentKind, AgentSession, Handoff, IPty } from '@vibetree/core';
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
    child.stdin.on('error', reject);
    child.on('close', () => resolve(output));
    child.stdin.end(JSON.stringify(payload));
  });
}

/** Sends one message to the installed MCP server the way an agent does */
async function callMcp(
  home: string,
  cwd: string,
  method: string,
  params: object = {},
  env: Record<string, string> = {}
) {
  const script = path.join(home, '.vibetree', 'agent-hooks', 'mcp.sh');
  const child = spawn('sh', [script, 'claude'], { cwd, env: { PATH: process.env.PATH, ...env } });
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  child.stdin.end(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })}\n`);
  await new Promise((resolve) => child.on('close', resolve));
  return JSON.parse(output);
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
    // Agents report real paths, and the temporary folder is a symlink on macOS
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-hömé-')));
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

  it('reports under the path the user opened, though agents see through symlinks', async () => {
    const opened = path.join(home, 'opened');
    fs.symlinkSync(repo, opened);
    await request('shell:start', { worktreePath: opened });
    const { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN } = terminalEnv;
    const env = { VIBETREE_REPORT_URL, VIBETREE_REPORT_TOKEN };

    await runHook(home, hook('Stop'), env);
    const review = { name: 'request_review', arguments: { title: 'Ready' } };
    await callMcp(home, repo, 'tools/call', review, env);
    expect(await request('agent:list-sessions')).toMatchObject([{ worktreePath: opened }]);
    expect(await request('agent:list-handoffs')).toMatchObject([{ worktreePath: opened }]);

    const other = path.join(home, 'other');
    fs.mkdirSync(path.join(other, '.git'), { recursive: true });
    await runHook(home, hook('Stop', { cwd: other }), env);
    expect(await request('agent:list-sessions')).toMatchObject([{ worktreePath: other }]);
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

  describe('handoffs', () => {
    const callTool = (name: string, input: object) =>
      callMcp(home, repo, 'tools/call', { name, arguments: input }).then(({ result }) => result);

    it('offers its tools and says when to use them', async () => {
      const { result } = await callMcp(home, repo, 'initialize', { protocolVersion: '2025-06-18' });
      expect(result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} } });
      expect(result.instructions).toContain('request_review');

      const { tools } = (await callMcp(home, repo, 'tools/list')).result;
      expect(tools.map(({ name }: { name: string }) => name)).toEqual([
        'report_status',
        'request_review',
        'draft_message'
      ]);
    });

    it('lists what an agent hands over until it is dismissed', async () => {
      const review = { title: 'Fix café login', url: 'https://example.com/pr/1' };
      expect((await callTool('request_review', review)).isError).toBe(false);
      await callTool('draft_message', { to: 'Dana', body: 'Merged' });

      const handoffs = await request<Handoff[]>('agent:list-handoffs');
      expect(handoffs).toMatchObject([
        { kind: 'review', agent: 'claude', worktreePath: repo, ...review },
        { kind: 'message', to: 'Dana', body: 'Merged' }
      ]);
      const dismissed = await request('agent:dismiss-handoff', { id: handoffs[0].id });
      expect(dismissed).toEqual({ success: true });
      expect(await request('agent:list-handoffs')).toHaveLength(1);
    });

    it('shows a headline on the session in the same worktree', async () => {
      await runHook(home, hook('UserPromptSubmit', { prompt: 'fix it' }));
      await callTool('report_status', { headline: 'Writing tests' });
      expect(await request('agent:list-sessions')).toMatchObject([{ headline: 'Writing tests' }]);
    });

    it.each([
      ['request_review', {}, '"title" is required'],
      ['request_review', { title: 'x', url: 'javascript:alert(1)' }, '"url" must start with']
    ])('tells the agent what is wrong with %s %o', async (name, input, message) => {
      const result = await callTool(name, input);
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain(message);
      expect(await request('agent:list-handoffs')).toEqual([]);
    });

    it('answers agents while VibeTree is closed, offering nothing', async () => {
      await server.close();
      const { result } = await callMcp(home, repo, 'initialize', { protocolVersion: '2025-06-18' });
      expect(result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: {} });
      expect((await callMcp(home, repo, 'tools/list')).error.message).toContain('not running');
      server = { close: async () => {} } as VibeTreeServer;
    });
  });

  it.runIf(process.platform === 'linux')(
    'answers while closed with a sed that has no GNU extensions, as on macOS',
    async () => {
      await server.close();
      server = { close: async () => {} } as VibeTreeServer;
      const bin = path.join(home, 'bin');
      fs.mkdirSync(bin);
      const sed = execFileSync('which', ['sed'], { encoding: 'utf8' }).trim();
      fs.writeFileSync(path.join(bin, 'sed'), `#!/bin/sh\nexec ${sed} --posix "$@"\n`, {
        mode: 0o755
      });

      const params = { protocolVersion: '2025-06-18' };
      const env = { PATH: `${bin}:${process.env.PATH}` };
      const reply = await callMcp(home, repo, 'initialize', params, env);
      expect(reply).toMatchObject({ id: 1, result: params });
    }
  );

  it('answers agents when VibeTree is stuck', async () => {
    const stuck = createServer(() => {});
    await new Promise<void>((resolve) => stuck.listen(0, '127.0.0.1', resolve));
    const { port } = stuck.address() as AddressInfo;
    const endpoint = path.join(home, '.vibetree', 'agent-hooks', 'endpoint');
    fs.writeFileSync(endpoint, `http://127.0.0.1:${port}\ntoken\n`);

    const { result } = await callMcp(home, repo, 'initialize', { protocolVersion: '2025-06-18' });
    expect(result.capabilities).toEqual({});
    stuck.closeAllConnections();
    stuck.close();
  }, 10_000);

  it('says why an agent cannot reach VibeTree, and repairs it by connecting again', async () => {
    const claude = async () =>
      (await request<AgentConnection[]>('agent:list-connections')).find(
        ({ agent }) => agent === 'claude'
      );
    expect(await claude()).toEqual({
      agent: 'claude',
      connected: true,
      configPath: expect.stringContaining('settings.json')
    });

    fs.rmSync(path.join(home, '.vibetree', 'agent-hooks', 'endpoint'));
    fs.writeFileSync(path.join(home, '.vibetree', 'agent-hooks', 'report.sh'), 'exit 1');
    expect(await claude()).toMatchObject({
      connected: false,
      problem: expect.stringContaining('did not reach VibeTree')
    });
    await request('agent:set-connected', { agent: 'claude', connected: true });
    expect(await claude()).toMatchObject({ connected: true });

    await request('agent:set-connected', { agent: 'claude', connected: false });
    const disconnected = await claude();
    expect(disconnected).toMatchObject({ connected: false });
    expect(disconnected).not.toHaveProperty('problem');
  });

  it('lets hooks pass quietly once VibeTree is closed', async () => {
    await server.close();
    // Larger than a pipe holds, so a hook that exits without reading it fails
    const payload = { ...hook('Stop'), last_assistant_message: 'x'.repeat(1_000_000) };
    expect(await runHook(home, payload)).toBe('');
    server = { close: async () => {} } as VibeTreeServer;
  });
});
