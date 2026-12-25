import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Task } from '@vibetree/core';
import { ProjectProvider, useProjects } from '../contexts/ProjectContext';
import { TasksProvider, useTasks } from '../contexts/TasksContext';
import { backend } from '../services/backend';
import { TasksTab } from './TasksTab';

const task: Task = {
  id: 'a',
  title: 'Fix login',
  projectPath: '/code/web',
  agent: 'claude',
  createdAt: 1,
  startedAt: 2,
  branch: 'fix-login',
  worktreePath: '/code/web-fix-login',
  sessionId: 'session'
};

const server = vi.hoisted(() => ({ pushTasks: (_tasks: unknown[]) => {} }));

vi.mock('../services/backend', () => {
  const quiet = () => () => {};
  return {
    backend: {
      tasks: {
        list: vi.fn(async () => []),
        history: async () => [],
        onChanged: (callback: typeof server.pushTasks) => {
          server.pushTasks = callback;
          return () => {};
        }
      },
      agents: {
        getStates: async () => ({
          session: { worktreePath: '/code/web-fix-login', state: 'done' }
        }),
        onStatesChanged: quiet,
        listSessions: async () => [],
        onSessionsChanged: quiet,
        listHandoffs: async () => [],
        onHandoffsChanged: quiet,
        list: async () => [{ kind: 'claude', name: 'Claude Code', installed: true }],
        listConnections: async () => []
      }
    }
  };
});

beforeEach(() => {
  vi.mocked(backend.tasks.list).mockResolvedValue([task]);
});

function Probe() {
  const { needsYou } = useTasks();
  const { projects, tasksOpen, showTasks } = useProjects();
  return (
    <>
      <output>
        {JSON.stringify({ needsYou, tasksOpen, open: projects.map((p) => p.selectedWorktree) })}
      </output>
      <button onClick={showTasks}>Show tasks</button>
    </>
  );
}

const probe = () => JSON.parse(screen.getByRole('status').textContent ?? '');

async function show() {
  await act(async () => {
    render(
      <ProjectProvider>
        <TasksProvider>
          <TasksTab />
          <Probe />
        </TasksProvider>
      </ProjectProvider>
    );
  });
}

it('counts the tasks that need the user as they change', async () => {
  await show();
  expect(probe()).toEqual({ needsYou: 1, tasksOpen: true, open: [] });
  act(() => server.pushTasks([{ ...task, doneAt: 3 }]));
  expect(probe().needsYou).toBe(0);
});

it("opens a task's terminal in its project, and comes back", async () => {
  await show();
  fireEvent.click(screen.getByRole('button', { name: /^Fix login/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Open terminal' }));
  expect(probe()).toEqual({ needsYou: 1, tasksOpen: false, open: ['/code/web-fix-login'] });
  fireEvent.click(screen.getByRole('button', { name: 'Show tasks' }));
  expect(probe().tasksOpen).toBe(true);
});
