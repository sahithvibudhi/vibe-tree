import { act, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Worktree } from '@vibetree/core';
import { ProjectProvider, useProjects } from '../contexts/ProjectContext';
import { backend } from '../services/backend';
import { ProjectWorkspace } from './ProjectWorkspace';

vi.mock('./RightPaneView', () => ({ RightPaneView: () => null }));

const worktrees: Worktree[] = [{ path: '/code/web', branch: 'refs/heads/main', head: 'abc' }];

function Workspace() {
  const { projects, addProject } = useProjects();
  return projects.length > 0 ? (
    <ProjectWorkspace projectId={projects[0].id} theme="light" />
  ) : (
    <button onClick={() => addProject('/code/web')}>Open</button>
  );
}

beforeEach(() => {
  vi.spyOn(backend.git, 'status').mockResolvedValue([]);
  vi.spyOn(backend.shell, 'getWorktreeSessions').mockResolvedValue({});
  vi.spyOn(backend.shell, 'onSessionsChanged').mockReturnValue(() => {});
});

it('loads the worktrees once when a project opens', async () => {
  const listWorktrees = vi
    .spyOn(backend.git, 'listWorktrees')
    .mockResolvedValueOnce(worktrees)
    .mockReturnValue(new Promise(() => {}));
  render(
    <ProjectProvider>
      <Workspace />
    </ProjectProvider>
  );
  act(() => screen.getByText('Open').click());
  await screen.findByRole('button', { name: /main/ });
  expect(listWorktrees).toHaveBeenCalledTimes(1);
});
