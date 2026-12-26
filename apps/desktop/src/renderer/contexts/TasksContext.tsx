import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  AgentConnection,
  AgentKind,
  AgentSession,
  AgentStates,
  Handoff,
  KnownAgent,
  RecentProject,
  Task
} from '@vibetree/core';
import { viewTasks, type TaskProject, type TasksActions, type TasksData } from '@vibetree/ui';
import { useTaskSounds } from '../hooks/useTaskSounds';
import { useLive } from '../hooks/useLive';
import { backend } from '../services/backend';
import { useProjects } from './ProjectContext';

interface TasksContextType {
  data: TasksData;
  actions: Omit<TasksActions, 'openTerminal'>;
  /** Tasks waiting for the user */
  needsYou: number;
  recentProjects: RecentProject[];
  disconnectAgent: (agent: AgentKind) => Promise<void>;
  /** Looks again for installed agents and tests the connected ones */
  refreshAgents: () => Promise<void>;
  /** Drops a folder from the recent projects */
  forgetProject: (path: string) => void;
}

const TasksContext = createContext<TasksContextType | null>(null);

export function useTasks(): TasksContextType {
  const context = useContext(TasksContext);
  if (!context) throw new Error('useTasks must be used within TasksProvider');
  return context;
}

const NO_TASKS: Task[] = [];
const NO_STATES: AgentStates = {};
const NO_SESSIONS: AgentSession[] = [];
const NO_HANDOFFS: Handoff[] = [];

const TASKS = { load: backend.tasks.list, subscribe: backend.tasks.onChanged };
const STATES = { load: backend.agents.getStates, subscribe: backend.agents.onStatesChanged };
const SESSIONS = {
  load: backend.agents.listSessions,
  subscribe: backend.agents.onSessionsChanged
};
const HANDOFFS = {
  load: backend.agents.listHandoffs,
  subscribe: backend.agents.onHandoffsChanged
};

export function TasksProvider({ children }: { children: ReactNode }) {
  const { projects: openProjects } = useProjects();
  const tasks = useLive(TASKS, NO_TASKS);
  const states = useLive(STATES, NO_STATES);
  const sessions = useLive(SESSIONS, NO_SESSIONS);
  const handoffs = useLive(HANDOFFS, NO_HANDOFFS);
  const [agents, setAgents] = useState<KnownAgent[]>([]);
  const [connections, setConnections] = useState<AgentConnection[]>([]);
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);

  const loadConnections = useCallback(
    async () => setConnections(await backend.agents.listConnections()),
    []
  );

  const refreshAgents = useCallback(async () => {
    await Promise.all([backend.agents.list().then(setAgents), loadConnections()]);
  }, [loadConnections]);

  useEffect(() => {
    refreshAgents().catch((error) => console.error('Could not load agents:', error));
  }, [refreshAgents]);

  const disconnectAgent = useCallback(
    async (agent: AgentKind) => {
      await backend.agents.setConnected(agent, false);
      await loadConnections();
    },
    [loadConnections]
  );

  const loadRecentProjects = useCallback(
    () =>
      window.electronAPI.recentProjects
        .get()
        .then(setRecentProjects)
        .catch(() => setRecentProjects([])),
    []
  );

  useEffect(() => {
    void loadRecentProjects();
  }, [loadRecentProjects, openProjects.length]);

  const forgetProject = useCallback(
    (path: string) => {
      void window.electronAPI.recentProjects.remove(path).then(loadRecentProjects);
    },
    [loadRecentProjects]
  );

  const projects = useMemo<TaskProject[]>(() => {
    const byPath = new Map(
      [...openProjects, ...recentProjects].map(({ path, name }) => [path, { path, name }])
    );
    return [...byPath.values()];
  }, [openProjects, recentProjects]);

  const data = useMemo<TasksData>(
    () => ({ tasks, projects, agents, connections, states, sessions, handoffs }),
    [tasks, projects, agents, connections, states, sessions, handoffs]
  );

  const actions = useMemo<TasksContextType['actions']>(
    () => ({
      create: async (newTasks) => {
        const created: Task[] = [];
        for (const task of newTasks) created.push(await backend.tasks.create(task));
        return created;
      },
      start: backend.tasks.start,
      send: backend.tasks.send,
      update: backend.tasks.update,
      remove: backend.tasks.remove,
      loadHistory: backend.tasks.history,
      answer: backend.agents.answer,
      dismissHandoff: backend.agents.dismissHandoff,
      connectAgent: async (agent) => {
        await backend.agents.setConnected(agent, true);
        await loadConnections();
      },
      openUrl: (url) => void window.electronAPI.shell.openExternal(url)
    }),
    [loadConnections]
  );

  const groups = useMemo(
    () => new Map(viewTasks(data).map(({ task, group }) => [task.id, group])),
    [data]
  );
  const needsYou = [...groups.values()].filter((group) => group === 'needs-you').length;
  useTaskSounds(groups);

  const value = useMemo(
    () => ({
      data,
      actions,
      needsYou,
      recentProjects,
      forgetProject,
      disconnectAgent,
      refreshAgents
    }),
    [data, actions, needsYou, recentProjects, forgetProject, disconnectAgent, refreshAgents]
  );
  return <TasksContext.Provider value={value}>{children}</TasksContext.Provider>;
}
