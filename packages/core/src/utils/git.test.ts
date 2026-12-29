import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { WorktreeRemoveOptions } from '../types';
import { addWorktree, listWorktrees, removeWorktree, validateProjects } from './git';

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, stdio: 'pipe', encoding: 'utf8' });

const commit = (cwd: string, message: string) =>
  git(cwd, 'commit', '-q', '--allow-empty', '-m', message);

function useTestRepo() {
  const dirs = { root: '', repo: '' };

  beforeEach(() => {
    dirs.root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-git-')));
    dirs.repo = path.join(dirs.root, 'repo');
    fs.mkdirSync(dirs.repo);
    git(dirs.repo, 'init', '-q', '-b', 'main');
    git(dirs.repo, 'config', 'user.email', 'test@example.com');
    git(dirs.repo, 'config', 'user.name', 'Test User');
    commit(dirs.repo, 'initial');
  });

  afterEach(() => {
    fs.rmSync(dirs.root, { recursive: true, force: true });
  });

  return dirs;
}

describe('addWorktree', () => {
  const dirs = useTestRepo();

  it('ignores whitespace around the branch name', async () => {
    const result = await addWorktree(dirs.repo, '  login-form ');

    expect(result.branch).toBe('login-form');
    expect(path.resolve(result.path)).toBe(path.join(dirs.root, 'repo-login-form'));
    const branches = (await listWorktrees(dirs.repo)).map((worktree) => worktree.branch);
    expect(branches).toContain('refs/heads/login-form');
  });

  it('reports only the reason when the branch already exists', async () => {
    git(dirs.repo, 'branch', 'taken');
    await expect(addWorktree(dirs.repo, 'taken')).rejects.toThrow(
      /^a branch named 'taken' already exists$/
    );
  });
});

describe('removeWorktree', () => {
  const dirs = useTestRepo();
  let worktree: string;

  beforeEach(async () => {
    worktree = (await addWorktree(dirs.repo, 'feature/login')).path;
  });

  const remove = (options?: WorktreeRemoveOptions) =>
    removeWorktree(dirs.repo, worktree, 'feature/login', options);
  const branches = () => git(dirs.repo, 'branch', '--format=%(refname:short)').trim().split('\n');

  it('refuses to discard uncommitted changes, before running the hook', async () => {
    const hooks = path.join(dirs.repo, '.vibetree/hooks');
    fs.mkdirSync(hooks, { recursive: true });
    fs.writeFileSync(path.join(hooks, 'pre-remove'), '#!/bin/sh\ntouch hook-ran\n', {
      mode: 0o755
    });
    fs.writeFileSync(path.join(worktree, 'draft.txt'), 'draft');

    await expect(remove()).rejects.toThrow(/^Worktree has 1 uncommitted change\./);
    expect(fs.readdirSync(worktree)).not.toContain('hook-ran');
    expect(fs.existsSync(path.join(worktree, 'draft.txt'))).toBe(true);
    expect(branches()).toContain('feature/login');
  });

  it('discards uncommitted changes when forced', async () => {
    fs.writeFileSync(path.join(worktree, 'draft.txt'), 'draft');

    expect((await remove({ force: true })).success).toBe(true);
    expect(fs.existsSync(worktree)).toBe(false);
  });

  it('removes a worktree whose folder is already gone', async () => {
    fs.rmSync(worktree, { recursive: true });

    expect((await remove()).branch).toEqual({ status: 'deleted' });
    expect(await listWorktrees(dirs.repo)).toHaveLength(1);
  });

  it('deletes a branch without commits of its own', async () => {
    expect(await remove()).toMatchObject({ branch: { status: 'deleted' }, warning: undefined });
    expect(fs.existsSync(worktree)).toBe(false);
    expect(branches()).toEqual(['main']);
  });

  it('keeps a branch with unmerged commits and says so', async () => {
    commit(worktree, 'one');
    commit(worktree, 'two');
    const tip = git(worktree, 'rev-parse', 'HEAD');

    expect(await remove()).toMatchObject({
      branch: { status: 'kept', unmergedCommits: 2 },
      warning: "Kept branch feature/login: 2 commits aren't merged or pushed"
    });
    expect(fs.existsSync(worktree)).toBe(false);
    expect(git(dirs.repo, 'rev-parse', 'feature/login')).toBe(tip);
  });

  it('deletes a merged branch whatever the project has checked out', async () => {
    commit(worktree, 'one');
    git(dirs.repo, 'merge', '-q', '--no-ff', '-m', 'merge', 'feature/login');
    git(dirs.repo, 'checkout', '-q', '-b', 'older', 'HEAD~1');

    expect((await remove()).branch).toEqual({ status: 'deleted' });
    expect(branches()).toEqual(['main', 'older']);
  });

  it('counts only the commits made after the last push', async () => {
    const remote = path.join(dirs.root, 'remote.git');
    git(dirs.root, 'init', '-q', '--bare', remote);
    git(dirs.repo, 'remote', 'add', 'origin', remote);
    commit(worktree, 'pushed');
    git(worktree, 'push', '-q', '-u', 'origin', 'feature/login');
    commit(worktree, 'local');

    expect((await remove()).branch).toEqual({ status: 'kept', unmergedCommits: 1 });
  });

  it('deletes a branch that is fully pushed', async () => {
    const remote = path.join(dirs.root, 'remote.git');
    git(dirs.root, 'init', '-q', '--bare', remote);
    git(dirs.repo, 'remote', 'add', 'origin', remote);
    commit(worktree, 'pushed');
    git(worktree, 'push', '-q', 'origin', 'feature/login');

    expect((await remove()).branch).toEqual({ status: 'deleted' });
  });

  it('does not count a stash as a place that keeps the commits', async () => {
    commit(worktree, 'one');
    fs.writeFileSync(path.join(worktree, 'notes.txt'), 'draft');
    git(worktree, 'stash', '-q', '--include-untracked');

    expect((await remove()).branch).toEqual({ status: 'kept', unmergedCommits: 1 });
  });

  it('reports a branch it could not check', async () => {
    git(worktree, 'checkout', '-q', '--detach');
    git(dirs.repo, 'branch', '-D', 'feature/login');

    const { success, branch, warning } = await remove();
    expect(success).toBe(true);
    expect(branch.status).toBe('failed');
    expect(warning).toMatch(/^Could not delete branch feature\/login: /);
  });

  it('leaves the branch alone when the worktree cannot be removed', async () => {
    git(dirs.repo, 'worktree', 'lock', worktree);

    await expect(remove()).rejects.toThrow(/Failed to remove worktree/);
    expect(branches()).toContain('feature/login');
  });
});

describe('validateProjects', () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-validate-'));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('says why each folder cannot be opened, in the order given', async () => {
    const [notes, repo, gone] = ['notes', 'repo', 'gone'].map((name) => path.join(root, name));
    fs.mkdirSync(notes);
    fs.mkdirSync(repo);
    execFileSync('git', ['init', '-q'], { cwd: repo });

    expect(await validateProjects([notes, repo, gone])).toEqual([
      { path: notes, valid: false, error: 'Not a git repository' },
      { path: repo, name: 'repo', valid: true },
      { path: gone, valid: false, error: 'Folder not found' }
    ]);
  });
});
