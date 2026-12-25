import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import fs from 'fs';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import type { AgentKind } from '@vibetree/core';
import { AgentReporting } from './AgentReporting';

type Handler = (...args: unknown[]) => unknown;

const NO_USAGE = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

describe('agent plugins', () => {
  let home: string;
  let http: Server;
  let reporting: AgentReporting;

  const session = () => reporting.sessions.list()[0];
  const hasRequest = () => vi.waitFor(() => expect(session()?.requests).toHaveLength(1));

  const install = async (agent: AgentKind) => {
    const { configPath } = await reporting.setConnected(agent, true);
    return import(/* @vite-ignore */ pathToFileURL(configPath).href);
  };

  beforeEach(async () => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-plugins-'));
    fs.writeFileSync(path.join(home, 'package.json'), '{"type":"module"}');
    for (const name of ['XDG_CONFIG_HOME', 'PI_CODING_AGENT_DIR', 'VIBETREE_REPORT_URL']) {
      vi.stubEnv(name, '');
    }

    const app = express();
    reporting = new AgentReporting(home);
    reporting.mount(app);
    await new Promise<void>((resolve) => (http = app.listen(0, '127.0.0.1', resolve)));
    await reporting.start('127.0.0.1', (http.address() as AddressInfo).port);
  });

  afterEach(async () => {
    await reporting.stop();
    http.closeAllConnections();
    await new Promise((resolve) => http.close(resolve));
    fs.rmSync(home, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it.each(['opencode', 'pi'] as const)('adds and removes only its own %s file', async (agent) => {
    const { configPath } = await reporting.setConnected(agent, true);
    const neighbour = path.join(path.dirname(configPath), 'mine.js');
    fs.writeFileSync(neighbour, '');
    expect((await reporting.setConnected(agent, false)).connected).toBe(false);
    expect(fs.existsSync(configPath)).toBe(false);
    expect(fs.existsSync(neighbour)).toBe(true);
  });

  it('updates a plugin left by an older version on start', async () => {
    const { configPath } = await reporting.setConnected('pi', true);
    const current = fs.readFileSync(configPath, 'utf8');
    fs.writeFileSync(configPath, '// older');
    await reporting.start('127.0.0.1', (http.address() as AddressInfo).port);
    await reporting.listConnections();
    expect(fs.readFileSync(configPath, 'utf8')).toBe(current);
  });

  describe('OpenCode', () => {
    let messages: unknown[];
    let post: ReturnType<typeof vi.fn>;
    let hooks: Record<string, Handler>;

    const sessions: Record<string, object> = {
      main: { id: 'main', directory: '/repo' },
      child: { id: 'child', directory: '/repo', parentID: 'main' }
    };
    const emit = (type: string, properties: object) => hooks.event({ event: { type, properties } });
    const prompt = (sessionID: string, text: string) =>
      hooks['chat.message']({ sessionID }, { parts: [{ type: 'text', text }] });
    const permission = {
      id: 'per_1',
      sessionID: 'main',
      permission: 'bash',
      patterns: ['make'],
      metadata: { command: 'make' }
    };
    const question = {
      id: 'que_1',
      sessionID: 'main',
      questions: [
        { question: 'Which?', header: 'DB', options: [{ label: 'A' }, { label: 'B' }] },
        { question: 'Extras?', multiple: true, options: [{ label: 'C' }, { label: 'D' }] }
      ]
    };

    beforeEach(async () => {
      messages = [];
      post = vi.fn(async () => ({}));
      const { VibeTree } = await install('opencode');
      hooks = await VibeTree({
        client: {
          _client: { post },
          session: {
            get: async ({ path: { id } }: { path: { id: string } }) => ({ data: sessions[id] }),
            messages: async () => ({ data: messages })
          }
        }
      });
    });

    it.each([undefined, 'ask', { bash: 'ask' }])(
      'adds its tools without loosening the permission %o',
      async (permission) => {
        const config = { mcp: { db: {} }, permission };
        await hooks.config(config);
        expect(Object.keys(config.mcp)).toEqual(['db', 'vibetree']);
        const own = typeof permission === 'string' ? { '*': permission } : permission;
        expect(config.permission).toEqual({ ...own, 'vibetree_*': 'allow' });
      }
    );

    it('reports a turn with the usage of the whole session', async () => {
      await prompt('main', 'fix it');
      expect(session()).toMatchObject({
        agent: 'opencode',
        state: 'working',
        lastPrompt: 'fix it',
        cwd: '/repo'
      });

      const tokens = { input: 10, output: 2, reasoning: 1, cache: { read: 5, write: 4 } };
      messages = [
        { info: { role: 'user' }, parts: [] },
        { info: { role: 'assistant', tokens }, parts: [{ type: 'tool' }] },
        { info: { role: 'assistant', tokens }, parts: [{ type: 'text', text: 'Fixed' }] }
      ];
      await emit('session.idle', { sessionID: 'main' });
      expect(session()).toMatchObject({
        state: 'done',
        lastMessage: 'Fixed',
        usage: { input: 20, output: 6, cacheRead: 10, cacheWrite: 8 }
      });
    });

    it.each([
      ['MessageAbortedError', 'idle'],
      ['APIError', 'needs-input']
    ])('tells a turn ended by %s apart', async (name, state) => {
      const tokens = { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } };
      messages = [{ info: { role: 'assistant', tokens, error: { name } }, parts: [] }];
      await emit('session.idle', { sessionID: 'main' });
      expect(session().state).toBe(state);
    });

    it('sends an approval back', async () => {
      const asked = emit('permission.asked', permission);
      await hasRequest();
      expect(session().requests[0]).toMatchObject({
        kind: 'approval',
        tool: 'bash',
        summary: 'make'
      });

      reporting.sessions.answer(session().requests[0].id, { behavior: 'allow' });
      await asked;
      expect(post).toHaveBeenCalledWith(
        expect.objectContaining({
          url: '/permission/per_1/reply',
          body: expect.objectContaining({ reply: 'once' })
        })
      );
    });

    it('sends answers back in the order of the questions', async () => {
      const asked = emit('question.asked', question);
      await hasRequest();
      expect(session().requests[0]).toMatchObject({
        questions: [{ multiSelect: false }, { multiSelect: true }]
      });

      const answers = { 'Extras?': 'C, D', 'Which?': 'A' };
      reporting.sessions.answer(session().requests[0].id, { behavior: 'answer', answers });
      await asked;
      expect(post).toHaveBeenCalledWith(
        expect.objectContaining({
          url: '/question/que_1/reply',
          body: { answers: [['A'], ['C', 'D']] }
        })
      );
    });

    it('withdraws a request answered in the terminal', async () => {
      const asked = emit('permission.asked', permission);
      await hasRequest();
      await emit('permission.replied', { sessionID: 'main', requestID: 'per_1', reply: 'once' });
      await asked;
      await vi.waitFor(() => expect(session()).toMatchObject({ state: 'working', requests: [] }));
      expect(post).not.toHaveBeenCalled();
    });

    it('shows a subagent only through what it asks', async () => {
      await prompt('child', 'explore');
      await emit('session.idle', { sessionID: 'child' });
      expect(reporting.sessions.list()).toEqual([]);

      const asked = emit('permission.asked', { ...permission, sessionID: 'child' });
      await hasRequest();
      expect(session().id).toBe('main');
      reporting.sessions.answer(session().requests[0].id, { behavior: 'deny' });
      await asked;
    });

    it("reports the session's to-do list, but not a subagent's", async () => {
      await prompt('main', 'improve it');
      const todos = [
        { content: 'One', status: 'completed', priority: 'high' },
        { content: 'Two', status: 'in_progress', priority: 'low' },
        { content: 'Three', status: 'cancelled', priority: 'low' }
      ];
      await emit('todo.updated', { sessionID: 'main', todos });
      await emit('todo.updated', { sessionID: 'child', todos: [] });
      expect(session()).toMatchObject({
        state: 'working',
        turn: {
          steps: [
            { title: 'One', status: 'completed' },
            { title: 'Two', status: 'in-progress' }
          ]
        }
      });
    });

    it('removes its sessions when OpenCode closes', async () => {
      await prompt('main', 'fix it');
      await hooks.dispose();
      expect(reporting.sessions.list()).toEqual([]);
    });
  });

  describe('Pi', () => {
    let handlers: Record<string, Handler>;
    let entries: unknown[];
    let idle: boolean;

    const emit = (type: string, event: object = {}) =>
      handlers[type](event, {
        cwd: '/repo',
        isIdle: () => idle,
        sessionManager: { getSessionId: () => 'pi-1', getEntries: () => entries }
      });
    const reply = (message: object) => ({
      type: 'message',
      message: { role: 'assistant', content: [], ...message }
    });

    beforeEach(async () => {
      handlers = {};
      entries = [];
      idle = false;
      const { default: extension } = await install('pi');
      extension({ on: (type: string, handler: Handler) => (handlers[type] = handler) });
    });

    it('reports a turn from start to finish', async () => {
      await emit('session_start');
      expect(session()).toMatchObject({ agent: 'pi', id: 'pi-1', state: 'idle' });
      await emit('before_agent_start', { prompt: 'fix it' });
      expect(session()).toMatchObject({ state: 'working', lastPrompt: 'fix it' });

      const usage = { input: 10, output: 2, cacheRead: 5, cacheWrite: 1, totalTokens: 18 };
      entries = [
        { type: 'model_change' },
        reply({ usage }),
        reply({ usage, content: [{ type: 'text', text: 'Fixed' }] })
      ];
      await emit('agent_settled', { aborted: false });
      expect(session()).toMatchObject({ state: 'done', lastMessage: 'Fixed' });
      expect(session().usage).toEqual({ input: 20, output: 4, cacheRead: 10, cacheWrite: 2 });

      await emit('session_shutdown');
      expect(reporting.sessions.list()).toEqual([]);
    });

    it('tells aborted and failed runs apart', async () => {
      await emit('agent_settled', { aborted: true });
      expect(session()).toMatchObject({ state: 'idle', usage: NO_USAGE });

      entries = [reply({ stopReason: 'error', errorMessage: 'Overloaded' })];
      await emit('agent_settled', { aborted: false });
      expect(session()).toMatchObject({ state: 'needs-input', lastMessage: 'Overloaded' });
    });

    it('needs input while a prompt interrupts a run, but not for prompts the user opened', async () => {
      await emit('before_agent_start', { prompt: 'fix it' });
      await emit('ui_prompt_start', { title: 'Pick a branch' });
      expect(session()).toMatchObject({ state: 'needs-input', lastMessage: 'Pick a branch' });
      await emit('ui_prompt_end');
      expect(session().state).toBe('working');

      await emit('agent_settled', { aborted: false });
      idle = true;
      await emit('ui_prompt_start', { title: 'Settings' });
      await emit('ui_prompt_end');
      expect(session().state).toBe('done');
    });
  });
});
