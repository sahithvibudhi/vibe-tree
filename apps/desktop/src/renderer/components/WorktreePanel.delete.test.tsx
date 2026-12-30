import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { BranchRemoval, GitStatus, Worktree } from '@vibetree/core';
import { backend } from '../services/backend';
import { WorktreePanel } from './WorktreePanel';

const worktrees: Worktree[] = [
  { path: '/code/web', branch: 'refs/heads/main', head: 'abc' },
  { path: '/code/web-login', branch: 'refs/heads/login', head: 'def' }
];
const changed: GitStatus = {
  path: 'src/login.ts',
  status: ' M',
  staged: false,
  modified: true
};

beforeEach(() => {
  vi.spyOn(backend.git, 'listWorktrees').mockResolvedValue(worktrees);
  vi.spyOn(backend.git, 'status').mockResolvedValue([]);
  vi.spyOn(backend.shell, 'getWorktreeSessions').mockResolvedValue({});
  vi.spyOn(backend.shell, 'onSessionsChanged').mockReturnValue(() => {});
  vi.spyOn(backend.shell, 'terminateForWorktree').mockResolvedValue({ success: true, count: 0 });
});

async function openDeleteDialog() {
  render(
    <WorktreePanel
      projectPath="/code/web"
      selectedWorktree="/code/web"
      onSelectWorktree={() => {}}
      initialWorktrees={worktrees}
    />
  );
  await userEvent.click(await screen.findByTestId('delete-worktree-button'));
  return screen.findByRole('dialog', { name: 'Delete Worktree' });
}

async function deleteWith(branch: BranchRemoval) {
  vi.spyOn(backend.git, 'removeWorktree').mockResolvedValue({ success: true, branch });
  const dialog = await openDeleteDialog();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Delete Permanently' }));
}

it('warns about changes made since the sidebar last counted them', async () => {
  const dialog = await openDeleteDialog();
  expect(within(dialog).queryByRole('alert')).toBeNull();

  await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  vi.mocked(backend.git.status).mockResolvedValue([changed, { ...changed, path: 'new.ts' }]);
  await userEvent.click(screen.getByTestId('delete-worktree-button'));
  expect((await screen.findByRole('alert')).textContent).toBe(
    '2 uncommitted changes will be lost.'
  );
});

it('reports a kept branch as a completed deletion', async () => {
  await deleteWith({ status: 'kept', unmergedCommits: 2 });
  await screen.findByRole('dialog', { name: 'Deletion Complete' });
  screen.getByText("Kept branch login: 2 commits aren't merged or pushed");
  expect(backend.git.removeWorktree).toHaveBeenCalledWith('/code/web', '/code/web-login', 'login', {
    force: true
  });
});

it('reports a branch that could not be deleted', async () => {
  await deleteWith({ status: 'failed', error: 'in use' });
  await screen.findByRole('dialog', { name: 'Deletion Failed' });
  expect(screen.getByRole('alert').textContent).toBe('Could not delete branch login: in use');
});
