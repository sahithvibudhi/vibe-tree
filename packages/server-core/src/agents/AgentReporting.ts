import express, { type Express } from 'express';
import type { AgentConnection, AgentKind } from '@vibetree/core';
import { AgentSessionStore } from './AgentSessionStore';
import { claudeAdapter } from './claude';
import { codexAdapter } from './codex';
import type { AgentConnector } from './connector';
import { createConnectors } from './connectors';
import type { AgentAdapter, AgentEvent } from './events';
import { pluginAdapter } from './plugin-adapter';
import { findWorktreeRoot } from './worktree-root';
import { ReportTokens } from './report-token';
import { publishEndpoint, withdrawEndpoint } from './reporter';

const REPORT_PATH = '/api/agent-reports';

const ADAPTERS: Record<AgentKind, AgentAdapter> = {
  claude: claudeAdapter,
  codex: codexAdapter,
  opencode: pluginAdapter,
  pi: pluginAdapter
};

/** Receives reports from coding agents and manages which agents send them */
export class AgentReporting {
  readonly sessions = new AgentSessionStore();
  private readonly tokens = new ReportTokens();
  private readonly connections: Partial<Record<AgentKind, AgentConnector>>;
  private url: string | null = null;

  /** @param homeDir Where agent settings live. Omit to leave the user's files alone */
  constructor(private readonly homeDir?: string) {
    this.connections = homeDir ? createConnectors(homeDir) : {};
  }

  /** Call once the server is listening, so terminals and hooks can find it */
  async start(host: string, port: number): Promise<void> {
    const reachable = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
    this.url = `http://${reachable}:${port}${REPORT_PATH}`;
    if (this.homeDir) {
      await publishEndpoint(this.homeDir, this.url, this.tokens.create());
      await this.refreshConnections();
    }
  }

  async stop(): Promise<void> {
    this.sessions.dispose();
    if (this.url && this.homeDir) {
      await withdrawEndpoint(this.homeDir, this.url, this.tokens.create());
    }
  }

  terminalEnv = (terminalId: string): Record<string, string> =>
    this.url
      ? {
          VIBETREE_REPORT_URL: this.url,
          VIBETREE_REPORT_TOKEN: this.tokens.create(terminalId)
        }
      : {};

  listConnections(): Promise<AgentConnection[]> {
    return Promise.all(Object.values(this.connections).map((connection) => connection.status()));
  }

  setConnected(agent: AgentKind, connected: boolean): Promise<AgentConnection> {
    const connection = this.connections[agent];
    if (!connection) throw new Error(`Connecting ${agent} is not supported yet`);
    return connected ? connection.connect() : connection.disconnect();
  }

  /** Mount before the API's own authentication: agents present a report token */
  mount(app: Express): void {
    // Tool input can hold whole files
    app.post(`${REPORT_PATH}/:agent`, express.json({ limit: '50mb' }), async (req, res) => {
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      const source = this.tokens.verify(token);
      if (!source) return res.status(401).json({ error: 'Invalid report token' });

      const agent = req.params.agent as AgentKind;
      const adapter = Object.hasOwn(ADAPTERS, agent) ? ADAPTERS[agent] : undefined;
      if (!adapter) return res.status(404).json({ error: `Unknown agent: ${agent}` });

      const event = adapter.parse(req.body);
      if (!event) return res.status(204).end();

      const origin = {
        agent,
        terminalId: source.terminalId,
        worktreePath: await this.resolveWorktree(event)
      };

      if (event.type !== 'request') {
        this.sessions.apply(event, origin);
        res.status(204).end();
        if (event.type === 'finished') await this.updateUsage(adapter, event);
        return;
      }

      if (adapter.hidesPromptWhileAsking && !source.terminalId) {
        // Whoever started this agent elsewhere is waiting for its prompt there
        const { sessionId, cwd } = event;
        this.sessions.apply({ sessionId, cwd, type: 'waiting' }, origin);
        return res.status(204).end();
      }

      if (res.destroyed) return;
      const request = this.sessions.openRequest(event, origin);
      res.on('close', () => this.sessions.withdraw(request.id));
      const answer = await request.answer;
      if (res.destroyed) return;
      if (answer) res.json(adapter.formatAnswer(answer, event.call));
      else res.status(204).end();
    });
  }

  private async refreshConnections(): Promise<void> {
    for (const connection of Object.values(this.connections)) {
      try {
        await connection.refresh();
      } catch (error) {
        console.warn('Could not update an agent connection:', (error as Error).message);
      }
    }
  }

  private async resolveWorktree({ sessionId, cwd }: AgentEvent): Promise<string> {
    const known = this.sessions.list().find(({ id }) => id === sessionId);
    if (known?.cwd === cwd) return known.worktreePath;
    return (await findWorktreeRoot(cwd)) ?? cwd;
  }

  private async updateUsage(adapter: AgentAdapter, event: AgentEvent): Promise<void> {
    if (!event.transcriptPath) return;
    const usage = await adapter.readUsage?.(event.transcriptPath);
    if (usage) this.sessions.setUsage(event.sessionId, usage);
  }
}
