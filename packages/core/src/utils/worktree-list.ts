import type { BranchRemoval, Worktree } from '../types';

const TRUNKS = ['main', 'master'];

/** Short branch name, or null when the worktree is on a detached HEAD */
export function branchName({ branch }: Pick<Worktree, 'branch'>): string | null {
  return branch ? branch.replace('refs/heads/', '') : null;
}

export function worktreeLabel(worktree: Worktree): string {
  return branchName(worktree) ?? `detached (${worktree.head.substring(0, 8)})`;
}

/** Says what happened to a branch after its worktree was removed */
export function describeBranchRemoval(name: string, removal: BranchRemoval): string {
  switch (removal.status) {
    case 'deleted':
      return `Deleted branch ${name}`;
    case 'kept': {
      const count = removal.unmergedCommits;
      return `Kept branch ${name}: ${count} commit${count === 1 ? " isn't" : "s aren't"} merged or pushed`;
    }
    case 'failed':
      return `Could not delete branch ${name}: ${removal.error}`;
  }
}

/** Trunk first, then alphabetical */
export function sortWorktrees<T extends Worktree>(worktrees: T[]): T[] {
  const isTrunk = (worktree: T) => TRUNKS.includes(branchName(worktree) ?? '');
  return [...worktrees].sort(
    (a, b) =>
      Number(isTrunk(b)) - Number(isTrunk(a)) || worktreeLabel(a).localeCompare(worktreeLabel(b))
  );
}
