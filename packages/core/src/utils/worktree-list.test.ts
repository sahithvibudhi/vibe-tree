import { describe, expect, it } from 'vitest';
import { branchName, sortWorktrees, worktreeLabel } from './worktree-list';

const worktree = (branch: string, head = 'abcdef1234567890') => ({
  path: `/w/${head}`,
  branch,
  head
});

describe('worktree list', () => {
  it('labels a branch by its short name', () => {
    expect(worktreeLabel(worktree('refs/heads/feature/login'))).toBe('feature/login');
  });

  it('labels a detached worktree by its commit', () => {
    expect(branchName(worktree(''))).toBeNull();
    expect(worktreeLabel(worktree(''))).toBe('detached (abcdef12)');
  });

  it.each(['main', 'master'])('puts %s first and sorts the rest by name', (trunk) => {
    const list = [
      worktree('refs/heads/zeta'),
      worktree('refs/heads/alpha'),
      worktree(`refs/heads/${trunk}`)
    ];
    expect(sortWorktrees(list).map(worktreeLabel)).toEqual([trunk, 'alpha', 'zeta']);
    expect(worktreeLabel(list[0])).toBe('zeta');
  });
});
