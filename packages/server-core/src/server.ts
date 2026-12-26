import express, { type Express } from 'express';
import { WebSocketServer } from 'ws';
import cors from 'cors';
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { mostUrgentState, type AgentSession, type AgentState } from '@vibetree/core';
import { setupWebSocketHandlers } from './api/websocket';
import { setupRestRoutes } from './api/rest';
import { ShellManager, type PtySpawn, type ShellSettings } from './services/ShellManager';
import { AgentStateTracker } from './services/AgentStateTracker';
import { AgentReporting } from './agents/AgentReporting';
import { TerminalSessions, type SessionHooks } from './services/TerminalSessions';
import { TaskHistory } from './tasks/TaskHistory';
import { TaskRunner } from './tasks/TaskRunner';
import { TaskStore } from './tasks/TaskStore';
import { AuthService } from './auth/AuthService';
import { isAllowedOrigin } from './auth/origin';
import type { ServerConfig } from './config';

export interface CreateServerOptions {
  config: ServerConfig;
  /** node-pty spawn, injected by the host (standalone server or Electron main) */
  spawn: PtySpawn;
  /** Directory with a built web app to serve as the UI (single-process deploys) */
  staticDir?: string;
  hooks?: SessionHooks;
  getShellSettings?: () => ShellSettings;
  /** Home folder whose agent settings VibeTree may manage. Omit to leave them alone */
  homeDir?: string;
  /** Where tasks are kept. Omit to keep them in memory only */
  dataDir?: string;
}

export interface VibeTreeServer {
  app: Express;
  httpServer: http.Server;
  wss: WebSocketServer;
  shellManager: ShellManager;
  authService: AuthService;
  listen: () => Promise<{ port: number; host: string }>;
  close: () => Promise<void>;
}

/** One state per terminal, the most urgent when several agents share it */
function terminalStates(sessions: AgentSession[]): Map<string, AgentState> {
  const states = new Map<string, AgentState>();
  for (const { terminalId, state } of sessions) {
    if (!terminalId) continue;
    const current = states.get(terminalId);
    states.set(terminalId, current ? mostUrgentState([current, state])! : state);
  }
  return states;
}

export function createVibeTreeServer(options: CreateServerOptions): VibeTreeServer {
  const { config, spawn, staticDir, hooks, getShellSettings, homeDir, dataDir } = options;

  const authService = new AuthService(config);

  const app = express();
  // Health stays reachable from any origin: the web app probes it to find the port
  app.use('/health', cors());
  app.use('/api', (req, res, next) => {
    if (isAllowedOrigin(req.headers.origin, req.headers.host, config.allowedOrigins)) {
      return next();
    }
    res.status(403).json({ error: 'Origin not allowed' });
  });

  const taskStore = new TaskStore(dataDir && path.join(dataDir, 'tasks.json'));
  const taskHistory = new TaskHistory(dataDir && path.join(dataDir, 'task-history'));
  const agentReporting = new AgentReporting(homeDir, (terminalId) => {
    const task = taskStore.list().find(({ sessionId }) => sessionId === terminalId);
    return task && taskHistory.list(task.id).at(-1);
  });
  agentReporting.sessions.onChange((sessions) => taskHistory.record(taskStore.list(), sessions));
  agentReporting.mount(app);

  app.use('/api', cors(), authService.requireStaticToken);
  app.use(express.json());

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    // The desktop renderer loads from file://, so embedded mode relies on the
    // token instead of the origin
    verifyClient: ({ origin, req }, done) => {
      if (authService.isEmbedded) {
        const token = new URL(req.url ?? '/', 'http://localhost').searchParams.get('token');
        return done(authService.validateStaticToken(token), 401);
      }
      done(isAllowedOrigin(origin, req.headers.host, config.allowedOrigins), 403);
    }
  });

  const shellManager = new ShellManager(spawn, getShellSettings, agentReporting.terminalEnv);
  const agentStateTracker = new AgentStateTracker();
  agentReporting.sessions.onChange((sessions) =>
    agentStateTracker.setReported(terminalStates(sessions))
  );

  const terminals = new TerminalSessions(shellManager, agentStateTracker, agentReporting, hooks);
  const taskRunner = new TaskRunner({
    store: taskStore,
    history: taskHistory,
    terminals,
    promptDir: path.join(dataDir ?? path.join(os.tmpdir(), 'vibetree'), 'prompts'),
    waitForOutput: (sessionId, timeoutMs) => shellManager.waitForOutput(sessionId, timeoutMs),
    isAgentRunning: (sessionId) => shellManager.isRunningCommand(sessionId),
    stateOf: (sessionId) => agentStateTracker.getStates()[sessionId]?.state,
    reportOf: (sessionId) =>
      agentReporting.sessions.list().find(({ terminalId }) => terminalId === sessionId)
  });

  if (config.sessionIdleTimeoutMs > 0) {
    shellManager.startIdleCleanup(config.sessionIdleTimeoutMs);
  }

  setupRestRoutes(app, { shellManager, authService, config, agentStateTracker });
  setupWebSocketHandlers(wss, {
    shellManager,
    authService,
    config,
    terminals,
    taskStore,
    taskHistory,
    taskRunner,
    agentStateTracker,
    agentReporting
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', version: '0.0.1' });
  });

  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir));
    // SPA fallback: anything that is not an API route serves the web app
    app.get(/^\/(?!api\/|health).*/, (req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  } else {
    app.get('/', (req, res) => {
      res.json({
        name: 'VibeTree Server',
        version: '0.0.1',
        endpoints: {
          websocket: `ws://${req.headers.host}`,
          health: '/health',
          config: '/api/config',
          api: '/api/*'
        }
      });
    });
  }

  return {
    app,
    httpServer,
    wss,
    shellManager,
    authService,
    listen: () =>
      new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(config.port, config.host, () => {
          const address = httpServer.address();
          const port = typeof address === 'object' && address ? address.port : config.port;
          agentReporting
            .start(config.host, port)
            .catch((error) => console.warn('Agents outside VibeTree cannot report:', error))
            .then(() => resolve({ port, host: config.host }));
        });
      }),
    close: async () => {
      authService.dispose();
      await agentReporting.stop();
      await shellManager.cleanup();
      wss.clients.forEach((client) => client.terminate());
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  };
}
