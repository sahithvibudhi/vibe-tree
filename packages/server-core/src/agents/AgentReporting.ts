import express, { type Express, type Request } from 'express';
import type { AgentConnection, AgentKind, AgentTurn } from '@vibetree/core';
import path from 'path';
import type { AgentConnector } from './AgentConnector';
import { AgentSessionStore } from './AgentSessionStore';
import { claudeAdapter } from './claude';
import { codexAdapter } from './codex';
import { createConnectors } from './connectors';
import type { AgentAdapter, AgentEvent } from './events';
import { HANDOFF_INSTRUCTIONS, handoffTools } from './handoff-tools';
import { HandoffStore } from './HandoffStore';
import { handleMcpMessage } from './mcp';
import { pluginAdapter } from './plugin-adapter';
import { findWorktreeRoot, isSameFolder } from './worktree-root';
import { ReportTokens } from './report-token';
import {
  checkScripts,
  installScripts,
  publishEndpoint,
  reporterDir,
  withdrawEndpoint
} from './reporter';

const REPORT_PATH = '/api/agent-reports';

const ADAPTERS: Record<AgentKind, AgentAdapter> = {
  claude: claudeAdapter,
  codex: codexAdapter,
  opencode: pluginAdapter,
  pi: pluginAdapter
};

/** Receives reports from coding agents and manages which agents send them */
export class AgentReporting {
  readonly sessions: AgentSessionStore;
  readonly handoffs: HandoffStore;
  private readonly tokens = new ReportTokens();
  private readonly connections: Partial<Record<AgentKind, AgentConnector>>;
  private readonly terminalWorktrees = new Map<string, string>();
  private url: string | null = null;
  private refreshed: Promise<void> = Promise.resolve();

  /**
   * @param homeDir Where agent settings live. Omit to leave the user's files alone
   * @param lastTurnIn What happened last in a terminal's task
   */
  constructor(
    private readonly homeDir?: string,
    lastTurnIn?: (terminalId: string) => AgentTurn | undefined
  ) {
    this.sessions = new AgentSessionStore(lastTurnIn);
    this.handoffs = new HandoffStore(homeDir && path.join(homeDir, '.vibetree', 'handoffs.json'));
    this.connections = homeDir ? createConnectors(homeDir) : {};
  }

  /** Call once the server is listening, so terminals and hooks can find it */
  async start(host: string, port: number): Promise<void> {
    const reachable = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
    this.url = `http://${reachable}:${port}${REPORT_PATH}`;
    if (this.homeDir) {
      await this.installReporter();
      // Not awaited: it can run the agent's CLI, and nothing else needs to wait for that
      this.refreshed = this.refreshConnections();
    }
  }

  async stop(): Promise<void> {
    await this.refreshed;
    this.sessions.dispose();
    this.handoffs.dispose();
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

  addTerminal(terminalId: string, worktreePath: string): void {
    this.terminalWorktrees.set(terminalId, worktreePath);
  }

  removeTerminal(terminalId: string): void {
    this.terminalWorktrees.delete(terminalId);
    this.sessions.removeTerminal(terminalId);
  }

  /** An agent counts as connected when it is set up and its scripts reach this server */
  async listConnections(): Promise<AgentConnection[]> {
    await this.refreshed;
    return Promise.all(
      Object.values(this.connections).map(async (connection) => {
        const status = await connection.status();
        if (!status.connected) return status;
        return this.check(status.agent).then(
          () => status,
          (error: Error) => ({ ...status, connected: false, problem: error.message })
        );
      })
    );
  }

  /** Connecting an agent again repairs it */
  async setConnected(agent: AgentKind, connected: boolean): Promise<AgentConnection> {
    const connection = this.connections[agent];
    if (!connection) throw new Error(`Connecting ${agent} is not supported yet`);
    await this.refreshed;
    if (!connected) return connection.disconnect();
    const status = await connection.connect();
    await this.check(agent).catch(async () => {
      await this.installReporter();
      await this.check(agent);
    });
    return status;
  }

  /** Mount before the API's own authentication: agents present a report token */
  mount(app: Express): void {
    app.post(`${REPORT_PATH}/mcp/:agent`, express.json({ limit: '5mb' }), async (req, res) => {
      const source = this.authenticate(req);
      if (!source) return res.status(401).json({ error: 'Invalid report token' });
      const agent = req.params.agent as AgentKind;
      if (!Object.hasOwn(ADAPTERS, agent)) {
        return res.status(404).json({ error: `Unknown agent: ${agent}` });
      }

      // Node reads headers as latin1, but the path was sent as UTF-8
      const cwd = Buffer.from(req.get('X-VibeTree-Cwd') ?? '', 'latin1').toString('utf8');
      const worktreePath = await this.resolveWorktree(cwd, source.terminalId);
      const tools = handoffTools({
        add: (handoff) => this.handoffs.add(handoff, { agent, worktreePath }),
        setHeadline: (headline) => {
          const session = this.sessions.findLatest(
            (candidate) =>
              candidate.agent === agent &&
              (source.terminalId
                ? candidate.terminalId === source.terminalId
                : candidate.worktreePath === worktreePath)
          );
          if (session) this.sessions.setHeadline(session.id, headline);
        }
      });
      const reply = await handleMcpMessage(req.body, tools, HANDOFF_INSTRUCTIONS);
      if (reply) res.json(reply);
      else res.status(202).end();
    });

    // Tool input can hold whole files
    app.post(`${REPORT_PATH}/:agent`, express.json({ limit: '50mb' }), async (req, res) => {
      const source = this.authenticate(req);
      if (!source) return res.status(401).json({ error: 'Invalid report token' });

      const agent = req.params.agent as AgentKind;
      const adapter = Object.hasOwn(ADAPTERS, agent) ? ADAPTERS[agent] : undefined;
      if (!adapter) return res.status(404).json({ error: `Unknown agent: ${agent}` });

      const event = adapter.parse(req.body);
      if (!event) return res.status(204).end();

      const origin = {
        agent,
        terminalId: source.terminalId,
        worktreePath: await this.worktreeOf(event, source.terminalId)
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

  private authenticate(req: Request): { terminalId?: string } | null {
    return this.tokens.verify(req.headers.authorization?.replace(/^Bearer /, ''));
  }

  private async installReporter(): Promise<void> {
    if (!this.homeDir || !this.url) return;
    await publishEndpoint(this.homeDir, this.url, this.tokens.create());
    await installScripts(this.homeDir);
  }

  private async check(agent: AgentKind): Promise<void> {
    if (this.homeDir && this.url) await checkScripts(this.homeDir, agent);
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

  private async worktreeOf(
    { sessionId, cwd }: AgentEvent,
    terminalId: string | undefined
  ): Promise<string> {
    const known = this.sessions.list().find(({ id }) => id === sessionId);
    if (known?.cwd === cwd) return known.worktreePath;
    return this.resolveWorktree(cwd, terminalId);
  }

  /**
   * Agents report real paths. A project opened through a symlink is known by
   * that path everywhere else, so prefer the one its terminal was opened with.
   */
  private async resolveWorktree(cwd: string, terminalId: string | undefined): Promise<string> {
    const root = (await findWorktreeRoot(cwd)) ?? cwd;
    const opened = terminalId && this.terminalWorktrees.get(terminalId);
    return opened && (await isSameFolder(opened, root)) ? opened : root;
  }

  private async updateUsage(adapter: AgentAdapter, event: AgentEvent): Promise<void> {
    if (!event.transcriptPath) return;
    const usage = await adapter.readUsage?.(event.transcriptPath);
    if (usage) this.sessions.setUsage(event.sessionId, usage);
  }
}
