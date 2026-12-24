import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AgentStates, Project } from '@vibetree/core';
import { BoardScreen } from './BoardScreen';

const mocks = vi.hoisted(() => ({
  projects: [] as Project[],
  getAgentStates: vi.fn(),
  onAgentStatesChanged: vi.fn()
}));

vi.mock('../contexts/ProjectContext', () => ({
  useProjects: () => ({ projects: mocks.projects })
}));
vi.mock('../services/backend', () => ({
  backend: {
    shell: {
      getAgentStates: mocks.getAgentStates,
      onAgentStatesChanged: mocks.onAgentStatesChanged
    }
  }
}));

const project: Project = {
  id: 'project-1',
  name: 'shop',
  path: '/shop',
  selectedWorktree: null,
  worktrees: [
    { path: '/shop', branch: 'refs/heads/main', head: 'aaaaaaaaaa' },
    { path: '/shop-login', branch: 'refs/heads/login', head: 'bbbbbbbbbb' },
    { path: '/shop-detached', head: 'cccccccccc' }
  ]
};

let publish: (states: AgentStates) => void;

beforeEach(() => {
  mocks.projects = [project];
  mocks.getAgentStates.mockResolvedValue({});
  mocks.onAgentStatesChanged.mockImplementation((callback) => {
    publish = callback;
    return () => {};
  });
});

const column = (name: string) => within(screen.getByRole('region', { name }));

describe('BoardScreen', () => {
  it('sorts worktrees into columns by agent state', async () => {
    mocks.getAgentStates.mockResolvedValue({
      session: { worktreePath: '/shop-login', state: 'needs-input' }
    });

    render(<BoardScreen onOpenWorktree={vi.fn()} onOpenWorktrees={vi.fn()} />);

    expect(await column('Needs you').findByText('login')).toBeInTheDocument();
    expect(column('Idle').getByText('main')).toBeInTheDocument();
    expect(column('Idle').getByText('cccccccc')).toBeInTheDocument();
  });

  it('moves a card when its agent changes state', async () => {
    render(<BoardScreen onOpenWorktree={vi.fn()} onOpenWorktrees={vi.fn()} />);
    await column('Idle').findByText('login');

    act(() => publish({ session: { worktreePath: '/shop-login', state: 'working' } }));

    expect(column('Working').getByText('login')).toBeInTheDocument();
    expect(column('Idle').queryByText('login')).not.toBeInTheDocument();
  });

  it('opens the worktree behind a card', async () => {
    const onOpenWorktree = vi.fn();
    render(<BoardScreen onOpenWorktree={onOpenWorktree} onOpenWorktrees={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /login/ }));

    expect(onOpenWorktree).toHaveBeenCalledWith('project-1', '/shop-login');
  });

  it('points to Worktrees when no project is open', async () => {
    mocks.projects = [];
    const onOpenWorktrees = vi.fn();
    render(<BoardScreen onOpenWorktree={vi.fn()} onOpenWorktrees={onOpenWorktrees} />);

    await userEvent.click(screen.getByRole('button', { name: 'Open Worktrees' }));

    expect(onOpenWorktrees).toHaveBeenCalledOnce();
  });
});
