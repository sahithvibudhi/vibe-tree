import { WebSocketServer, WebSocket } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import {
  listWorktrees,
  getGitStatus,
  getGitDiff,
  getGitDiffStaged,
  getChangeSet,
  getFileDiff,
  addWorktree,
  removeWorktree,
  validateProjects
} from '@vibetree/core';
import { ShellManager } from '../services/ShellManager';
import { AgentStateTracker } from '../services/AgentStateTracker';
import { AgentReporting } from '../agents/AgentReporting';
import type { TerminalSessions } from '../services/TerminalSessions';
import { detectAgents } from '../agents/detect';
import { readGitHubStatus } from '../github/status';
import type { TaskHistory } from '../tasks/TaskHistory';
import type { TaskRunner } from '../tasks/TaskRunner';
import type { TaskStore } from '../tasks/TaskStore';
import { AuthService } from '../auth/AuthService';
import type { ServerConfig } from '../config';

interface Services {
  shellManager: ShellManager;
  authService: AuthService;
  config: ServerConfig;
  terminals: TerminalSessions;
  taskStore: TaskStore;
  taskHistory: TaskHistory;
  taskRunner: TaskRunner;
  agentStateTracker: AgentStateTracker;
  agentReporting: AgentReporting;
}

interface WSMessage {
  type: string;
  payload: any;
  id?: string;
}

export function setupWebSocketHandlers(wss: WebSocketServer, services: Services) {
  const {
    shellManager,
    authService,
    config,
    terminals,
    taskStore,
    taskHistory,
    taskRunner,
    agentStateTracker,
    agentReporting
  } = services;

  function broadcastSessionsChanged() {
    const message = JSON.stringify({
      type: 'shell:sessions-changed',
      payload: shellManager.getWorktreeSessionCounts()
    });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  agentStateTracker.onChange((states) => {
    const message = JSON.stringify({ type: 'shell:agent-states-changed', payload: states });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  });

  terminals.onChange(broadcastSessionsChanged);

  wss.on('connection', (ws: WebSocket, req) => {
    const connectionId = `conn-${uuidv4()}`;
    console.log('New WebSocket connection from:', req.headers.origin || 'unknown');

    let authenticated = false;
    let deviceId: string | null = null;
    // Sessions this connection has attached listeners to. Closing the
    // connection detaches the listeners but leaves the sessions running.
    const attachedSessions = new Set<string>();

    const url = new URL(req.url!, `http://${req.headers.host}`);
    const token = url.searchParams.get('token');
    const jwt = url.searchParams.get('jwt');
    const sessionToken = url.searchParams.get('session_token');

    if (authService.isEmbedded) {
      // The handshake already checked the static token
      authenticated = true;
      deviceId = 'embedded';
      ws.send(JSON.stringify({ type: 'auth:success', payload: { deviceId } }));
    } else if (sessionToken) {
      if (authService.validateSessionToken(sessionToken)) {
        authenticated = true;
        deviceId = 'web-session';
        ws.send(JSON.stringify({ type: 'auth:success', payload: { deviceId } }));
      } else {
        ws.send(
          JSON.stringify({
            type: 'auth:error',
            payload: { error: 'Invalid or expired session token' }
          })
        );
        ws.close();
        return;
      }
    } else if (token) {
      if (authService.validateToken(token)) {
        authenticated = true;
        ws.send(
          JSON.stringify({
            type: 'auth:request',
            payload: { message: 'Please provide device information' }
          })
        );
      } else {
        ws.send(
          JSON.stringify({ type: 'auth:error', payload: { error: 'Invalid or expired token' } })
        );
        ws.close();
        return;
      }
    } else if (jwt) {
      const decoded = authService.verifyJWT(jwt);
      if (decoded) {
        authenticated = true;
        deviceId = decoded.deviceId;
        ws.send(JSON.stringify({ type: 'auth:success', payload: { deviceId } }));
      } else {
        ws.send(JSON.stringify({ type: 'auth:error', payload: { error: 'Invalid JWT' } }));
        ws.close();
        return;
      }
    } else {
      if (!config.authRequired) {
        authenticated = true;
        deviceId = 'no-auth';
        ws.send(JSON.stringify({ type: 'auth:success', payload: { deviceId } }));
      } else {
        const isLocalhost =
          req.headers.host?.includes('localhost') || req.headers.host?.includes('127.0.0.1');

        if (config.nodeEnv !== 'production' && (isLocalhost || config.allowInsecureLan)) {
          authenticated = true;
          deviceId = isLocalhost ? 'localhost-dev' : 'lan-dev';
          ws.send(JSON.stringify({ type: 'auth:success', payload: { deviceId } }));
          console.log(
            `Dev auth: allowing ${isLocalhost ? 'localhost' : 'LAN'} connection without token`
          );
        } else {
          ws.send(
            JSON.stringify({ type: 'auth:error', payload: { error: 'Authentication required' } })
          );
          ws.close();
          return;
        }
      }
    }

    const broadcast = (type: string) => (payload: unknown) => {
      if (authenticated && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, payload }));
      }
    };
    const stopAgentUpdates = agentReporting.sessions.onChange(broadcast('agent:sessions-changed'));
    const stopTaskUpdates = taskStore.onChange(broadcast('task:changed'));
    const stopHandoffUpdates = agentReporting.handoffs.onChange(
      broadcast('agent:handoffs-changed')
    );

    function attachSessionForwarding(sessionId: string) {
      attachedSessions.add(sessionId);

      // skipReplay: scrollback restore is request/response via the buffer
      // in the shell:start response (or shell:get-buffer), which avoids
      // replay racing the client's event subscription
      shellManager.addOutputListener(
        sessionId,
        connectionId,
        (data) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'shell:output', payload: { sessionId, data } }));
          }
        },
        true
      );

      shellManager.addExitListener(sessionId, connectionId, (exitCode) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'shell:exit', payload: { sessionId, code: exitCode } }));
        }
        attachedSessions.delete(sessionId);
      });
    }

    ws.on('message', async (data) => {
      try {
        const message: WSMessage = JSON.parse(data.toString());

        if (message.type === 'auth:pair' && token) {
          try {
            const jwtToken = await authService.pairDevice(token, message.payload);
            deviceId = message.payload.deviceId;
            authenticated = true;
            ws.send(JSON.stringify({ type: 'auth:success', payload: { jwt: jwtToken, deviceId } }));
          } catch (error) {
            ws.send(
              JSON.stringify({ type: 'auth:error', payload: { error: (error as Error).message } })
            );
            ws.close();
          }
          return;
        }

        if (!authenticated) {
          ws.send(
            JSON.stringify({
              type: 'error',
              payload: { error: 'Not authenticated' },
              id: message.id
            })
          );
          return;
        }

        const respond = (type: string, payload: unknown) => {
          ws.send(JSON.stringify({ type, payload, id: message.id }));
        };

        const respondError = (error: unknown) => {
          ws.send(
            JSON.stringify({
              type: 'error',
              payload: { error: error instanceof Error ? error.message : String(error) },
              id: message.id
            })
          );
        };

        switch (message.type) {
          case 'shell:start': {
            const result = await terminals.open(message.payload);
            let buffer: string | undefined;
            if (result.success && result.processId) {
              attachSessionForwarding(result.processId);
              if (!result.isNew) buffer = shellManager.getBuffer(result.processId) ?? undefined;
            }

            respond('shell:start:response', { ...result, buffer });
            break;
          }

          case 'shell:write': {
            const result = await terminals.write(message.payload.sessionId, message.payload.data);
            respond('shell:write:response', result);
            break;
          }

          case 'shell:get-agent-states': {
            respond('shell:get-agent-states:response', agentStateTracker.getStates());
            break;
          }

          case 'agent:list-sessions': {
            respond('agent:list-sessions:response', agentReporting.sessions.list());
            break;
          }

          case 'agent:answer': {
            const { requestId, answer } = message.payload;
            respond('agent:answer:response', {
              success: agentReporting.sessions.answer(requestId, answer)
            });
            break;
          }

          case 'agent:list-handoffs': {
            try {
              respond('agent:list-handoffs:response', await agentReporting.handoffs.list());
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'agent:dismiss-handoff': {
            try {
              respond('agent:dismiss-handoff:response', {
                success: await agentReporting.handoffs.dismiss(message.payload.id)
              });
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'agent:list-connections': {
            try {
              respond('agent:list-connections:response', await agentReporting.listConnections());
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'agent:set-connected': {
            try {
              const { agent, connected } = message.payload;
              respond(
                'agent:set-connected:response',
                await agentReporting.setConnected(agent, connected)
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'shell:resize': {
            const result = await shellManager.resizeShell(
              message.payload.sessionId,
              message.payload.cols,
              message.payload.rows
            );
            respond('shell:resize:response', result);
            break;
          }

          case 'shell:status': {
            respond('shell:status:response', {
              running: shellManager.hasSession(message.payload.sessionId)
            });
            break;
          }

          case 'shell:get-buffer': {
            respond('shell:get-buffer:response', {
              success: true,
              buffer: shellManager.getBuffer(message.payload.sessionId)
            });
            break;
          }

          case 'shell:terminate': {
            const result = await shellManager.terminateSession(message.payload.sessionId);
            attachedSessions.delete(message.payload.sessionId);
            respond('shell:terminate:response', result);
            broadcastSessionsChanged();
            break;
          }

          case 'shell:terminate-for-worktree': {
            const count = await shellManager.terminateSessionsForWorktree(
              message.payload.worktreePath
            );
            respond('shell:terminate-for-worktree:response', { success: true, count });
            broadcastSessionsChanged();
            break;
          }

          case 'shell:get-worktree-sessions': {
            respond(
              'shell:get-worktree-sessions:response',
              shellManager.getWorktreeSessionCounts()
            );
            break;
          }

          case 'task:list': {
            try {
              respond('task:list:response', taskStore.list());
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'task:history': {
            try {
              respond(
                'task:history:response',
                taskHistory.list(taskStore.get(message.payload.id).id)
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'task:create': {
            try {
              respond('task:create:response', taskRunner.create(message.payload));
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'task:start': {
            try {
              respond('task:start:response', taskRunner.start(message.payload.id));
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'task:send': {
            try {
              respond(
                'task:send:response',
                await taskRunner.send(message.payload.id, message.payload.message)
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'task:update': {
            try {
              respond(
                'task:update:response',
                taskRunner.update(message.payload.id, message.payload.changes)
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'task:remove': {
            taskRunner.remove(message.payload.id);
            respond('task:remove:response', { success: true });
            break;
          }

          case 'agent:list': {
            respond('agent:list:response', await detectAgents());
            break;
          }

          case 'github:status': {
            try {
              respond('github:status:response', await readGitHubStatus());
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'project:validate': {
            try {
              respond(
                'project:validate:response',
                await validateProjects(message.payload.projectPaths)
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:worktree:list': {
            try {
              respond(
                'git:worktree:list:response',
                await listWorktrees(message.payload.projectPath)
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:status': {
            try {
              respond('git:status:response', await getGitStatus(message.payload.worktreePath));
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:diff': {
            try {
              const diff = await getGitDiff(message.payload.worktreePath, message.payload.filePath);
              respond('git:diff:response', { diff });
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:diff:staged': {
            try {
              const diff = await getGitDiffStaged(
                message.payload.worktreePath,
                message.payload.filePath
              );
              respond('git:diff:staged:response', { diff });
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:changes': {
            try {
              const { worktreePath, scope } = message.payload;
              respond('git:changes:response', await getChangeSet(worktreePath, scope));
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:file-diff': {
            try {
              const { worktreePath, scope, file } = message.payload;
              const diff = await getFileDiff(worktreePath, scope, file);
              respond('git:file-diff:response', { diff });
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:worktree:add': {
            try {
              respond(
                'git:worktree:add:response',
                await addWorktree(message.payload.projectPath, message.payload.branchName)
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          case 'git:worktree:remove': {
            try {
              respond(
                'git:worktree:remove:response',
                await removeWorktree(
                  message.payload.projectPath,
                  message.payload.worktreePath,
                  message.payload.branchName,
                  { force: message.payload.force === true }
                )
              );
            } catch (error) {
              respondError(error);
            }
            break;
          }

          default:
            ws.send(
              JSON.stringify({
                type: 'error',
                payload: { error: `Unknown message type: ${message.type}` },
                id: message.id
              })
            );
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({ type: 'error', payload: { error: 'Failed to process message' } }));
      }
    });

    ws.on('close', (code, reason) => {
      console.log('WebSocket connection closed:', {
        code,
        reason: reason.toString(),
        authenticated,
        deviceId
      });
      stopAgentUpdates();
      stopHandoffUpdates();
      stopTaskUpdates();
      // Detach this connection's listeners but keep sessions alive so a
      // page reload or network blip does not kill running terminals.
      // Idle sessions are reaped separately by the session manager.
      for (const sessionId of attachedSessions) {
        shellManager.removeOutputListener(sessionId, connectionId);
        shellManager.removeExitListener(sessionId, connectionId);
      }
      attachedSessions.clear();
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });
}
