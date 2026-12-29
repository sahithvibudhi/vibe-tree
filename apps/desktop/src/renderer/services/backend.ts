import { WebSocketAdapter } from '@vibetree/core';
import type {
  AgentAnswer,
  AgentConnection,
  AgentKind,
  AgentSession,
  AgentStates,
  AgentTurn,
  GitHubStatus,
  Handoff,
  KnownAgent,
  NewTask,
  ProjectValidationResult,
  Task,
  TaskUpdate,
  ShellStartResult,
  ShellWriteResult,
  ShellResizeResult,
  Worktree,
  GitStatus,
  WorktreeAddResult,
  WorktreeRemoveOptions,
  WorktreeRemoveResult,
  ChangedFile,
  ChangeSet,
  DiffScope
} from '@vibetree/core';

/**
 * Shell and git operations go to the server embedded in the main process,
 * over the same WebSocket protocol the web client uses. The adapter is a
 * lazy singleton: the first call fetches the endpoint (port + token) from
 * the preload bridge and connects.
 */
let adapterPromise: Promise<WebSocketAdapter> | null = null;

async function createAdapter(): Promise<WebSocketAdapter> {
  const { url } = await window.electronAPI.server.getEndpoint();
  const adapter = new WebSocketAdapter(url, undefined, () => {
    // The embedded server only goes away when the app quits; if the socket
    // drops for any other reason, reconnect lazily on the next call
    adapterPromise = null;
  });
  await adapter.connect();
  return adapter;
}

export function getAdapter(): Promise<WebSocketAdapter> {
  if (!adapterPromise) {
    adapterPromise = createAdapter().catch((error) => {
      adapterPromise = null;
      throw error;
    });
  }
  return adapterPromise;
}

type Unsubscribe = () => void;

/**
 * Subscriptions must survive reconnects, so event listeners are registered
 * through a helper that re-attaches automatically when a new adapter is
 * created after a drop.
 */
function subscribe(attach: (adapter: WebSocketAdapter) => Unsubscribe): Unsubscribe {
  let disposed = false;
  let detach: Unsubscribe = () => {};

  getAdapter().then((adapter) => {
    if (!disposed) {
      detach = attach(adapter);
    }
  });

  return () => {
    disposed = true;
    detach();
  };
}

export const backend = {
  shell: {
    start: async (
      worktreePath: string,
      cols?: number,
      rows?: number,
      forceNew?: boolean,
      terminalId?: string
    ): Promise<ShellStartResult> => {
      const adapter = await getAdapter();
      return adapter.startShell(worktreePath, cols, rows, forceNew, terminalId);
    },
    write: async (processId: string, data: string): Promise<ShellWriteResult> => {
      const adapter = await getAdapter();
      return adapter.writeToShell(processId, data);
    },
    resize: async (processId: string, cols: number, rows: number): Promise<ShellResizeResult> => {
      const adapter = await getAdapter();
      return adapter.resizeShell(processId, cols, rows);
    },
    status: async (processId: string): Promise<{ running: boolean }> => {
      const adapter = await getAdapter();
      return adapter.getShellStatus(processId);
    },
    getBuffer: async (processId: string): Promise<{ success: boolean; buffer: string | null }> => {
      const adapter = await getAdapter();
      return adapter.getShellBuffer(processId);
    },
    terminate: async (processId: string): Promise<{ success: boolean; error?: string }> => {
      const adapter = await getAdapter();
      return adapter.terminateShell(processId);
    },
    terminateForWorktree: async (
      worktreePath: string
    ): Promise<{ success: boolean; count: number }> => {
      const adapter = await getAdapter();
      return adapter.terminateShellsForWorktree(worktreePath);
    },
    getWorktreeSessions: async (): Promise<Record<string, number>> => {
      const adapter = await getAdapter();
      return adapter.getWorktreeSessions();
    },
    onOutput: (processId: string, callback: (data: string) => void): Unsubscribe =>
      subscribe((adapter) => adapter.onShellOutput(processId, callback)),
    onExit: (processId: string, callback: (code: number) => void): Unsubscribe =>
      subscribe((adapter) => adapter.onShellExit(processId, callback)),
    onSessionsChanged: (callback: (sessions: Record<string, number>) => void): Unsubscribe =>
      subscribe((adapter) => adapter.onSessionsChanged(callback))
  },
  tasks: {
    list: async (): Promise<Task[]> => (await getAdapter()).listTasks(),
    history: async (id: string): Promise<AgentTurn[]> => (await getAdapter()).getTaskHistory(id),
    create: async (task: NewTask): Promise<Task> => (await getAdapter()).createTask(task),
    start: async (id: string): Promise<Task> => (await getAdapter()).startTask(id),
    send: async (id: string, message: string): Promise<Task> =>
      (await getAdapter()).sendToTask(id, message),
    update: async (id: string, changes: TaskUpdate): Promise<Task> =>
      (await getAdapter()).updateTask(id, changes),
    remove: async (id: string): Promise<{ success: boolean }> =>
      (await getAdapter()).removeTask(id),
    onChanged: (callback: (tasks: Task[]) => void): Unsubscribe =>
      subscribe((adapter) => adapter.onTasksChanged(callback))
  },
  agents: {
    list: async (): Promise<KnownAgent[]> => (await getAdapter()).listAgents(),
    getStates: async (): Promise<AgentStates> => (await getAdapter()).getAgentStates(),
    onStatesChanged: (callback: (states: AgentStates) => void): Unsubscribe =>
      subscribe((adapter) => adapter.onAgentStatesChanged(callback)),
    listSessions: async (): Promise<AgentSession[]> => (await getAdapter()).listAgentSessions(),
    onSessionsChanged: (callback: (sessions: AgentSession[]) => void): Unsubscribe =>
      subscribe((adapter) => adapter.onAgentSessionsChanged(callback)),
    answer: async (requestId: string, answer: AgentAnswer): Promise<{ success: boolean }> =>
      (await getAdapter()).answerAgentRequest(requestId, answer),
    listHandoffs: async (): Promise<Handoff[]> => (await getAdapter()).listHandoffs(),
    onHandoffsChanged: (callback: (handoffs: Handoff[]) => void): Unsubscribe =>
      subscribe((adapter) => adapter.onHandoffsChanged(callback)),
    dismissHandoff: async (id: string): Promise<{ success: boolean }> =>
      (await getAdapter()).dismissHandoff(id),
    listConnections: async (): Promise<AgentConnection[]> =>
      (await getAdapter()).listAgentConnections(),
    setConnected: async (agent: AgentKind, connected: boolean): Promise<AgentConnection> =>
      (await getAdapter()).setAgentConnected(agent, connected)
  },
  github: {
    status: async (): Promise<GitHubStatus> => (await getAdapter()).getGitHubStatus()
  },
  projects: {
    validate: async (paths: string[]): Promise<ProjectValidationResult[]> =>
      (await getAdapter()).validateProjects(paths)
  },
  git: {
    listWorktrees: async (projectPath: string): Promise<Worktree[]> => {
      const adapter = await getAdapter();
      return adapter.listWorktrees(projectPath);
    },
    addWorktree: async (projectPath: string, branchName: string): Promise<WorktreeAddResult> => {
      const adapter = await getAdapter();
      return adapter.addWorktree(projectPath, branchName);
    },
    removeWorktree: async (
      projectPath: string,
      worktreePath: string,
      branchName: string,
      options?: WorktreeRemoveOptions
    ): Promise<WorktreeRemoveResult> => {
      const adapter = await getAdapter();
      return adapter.removeWorktree(projectPath, worktreePath, branchName, options);
    },
    status: async (worktreePath: string): Promise<GitStatus[]> => {
      const adapter = await getAdapter();
      return adapter.getGitStatus(worktreePath);
    },
    changeSet: async (worktreePath: string, scope: DiffScope): Promise<ChangeSet> => {
      const adapter = await getAdapter();
      return adapter.getChangeSet(worktreePath, scope);
    },
    fileDiff: async (
      worktreePath: string,
      scope: DiffScope,
      file: ChangedFile
    ): Promise<string> => {
      const adapter = await getAdapter();
      return adapter.getFileDiff(worktreePath, scope, file);
    }
  }
};
