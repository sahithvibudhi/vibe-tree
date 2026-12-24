import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { addWorktree, listWorktrees, validateProjects } from './git';

describe('addWorktree', () => {
  let root: string;
  let repo: string;

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-git-')));
    repo = path.join(root, 'repo');
    fs.mkdirSync(repo);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
    git('init', '-q');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'Test User');
    git('commit', '-q', '--allow-empty', '-m', 'initial');
    git('branch', 'taken');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('ignores whitespace around the branch name', async () => {
    const result = await addWorktree(repo, '  login-form ');

    expect(result.branch).toBe('login-form');
    expect(path.resolve(result.path)).toBe(path.join(root, 'repo-login-form'));
    const branches = (await listWorktrees(repo)).map((worktree) => worktree.branch);
    expect(branches).toContain('refs/heads/login-form');
  });

  it('reports only the reason when the branch already exists', async () => {
    await expect(addWorktree(repo, 'taken')).rejects.toThrow(
      /^a branch named 'taken' already exists$/
    );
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
