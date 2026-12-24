import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ChangedFile, DiffScope } from '../types/diff';
import { getChangeSet, getFileDiff } from './git-diff';

let repo: string;

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' });

const write = (file: string, content: string | Buffer) => {
  const absolute = path.join(repo, file);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, content);
};

const commitAll = (message: string) => {
  git('add', '-A');
  git('commit', '-m', message);
};

const summarize = (files: ChangedFile[]) =>
  files.map((f) => `${f.kind} ${f.path} +${f.additions} -${f.deletions}`);

const changes = async (scope: DiffScope) => summarize((await getChangeSet(repo, scope)).files);

beforeEach(() => {
  repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-diff-')));
  git('init', '-b', 'main');
  git('config', 'user.email', 'test@vibetree.test');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  write('app.ts', 'one\ntwo\nthree\n');
  commitAll('initial');
});

afterEach(() => {
  fs.rmSync(repo, { recursive: true, force: true });
});

describe('getChangeSet', () => {
  it('lists edited and new files as unstaged', async () => {
    write('app.ts', 'one\n2\nthree\n');
    write('src/new.ts', 'a\nb');
    expect(await changes('unstaged')).toEqual([
      'modified app.ts +1 -1',
      'untracked src/new.ts +2 -0'
    ]);
    expect(await changes('staged')).toEqual([]);
  });

  it('leaves ignored files out', async () => {
    write('.gitignore', 'dist/\n');
    commitAll('ignore');
    write('dist/out.js', 'x\n');
    expect(await changes('unstaged')).toEqual([]);
  });

  it('separates staged from unstaged edits of the same file', async () => {
    write('app.ts', 'one\ntwo\nthree\nfour\n');
    git('add', 'app.ts');
    write('app.ts', 'two\nthree\nfour\n');
    expect(await changes('staged')).toEqual(['modified app.ts +1 -0']);
    expect(await changes('unstaged')).toEqual(['modified app.ts +0 -1']);
  });

  it('covers commits, uncommitted edits and new files in the branch scope', async () => {
    git('checkout', '-b', 'feature');
    write('committed.ts', 'x\n');
    commitAll('feature work');
    write('app.ts', 'one\n');
    write('loose.ts', 'y\n');

    const result = await getChangeSet(repo, 'branch');
    expect(result.baseBranch).toBe('main');
    expect(summarize(result.files)).toEqual([
      'modified app.ts +0 -2',
      'added committed.ts +1 -0',
      'untracked loose.ts +1 -0'
    ]);
  });

  it('ignores commits made on the base after the branch forked', async () => {
    git('checkout', '-b', 'feature');
    write('mine.ts', 'x\n');
    commitAll('mine');
    git('checkout', 'main');
    write('theirs.ts', 'y\n');
    commitAll('theirs');
    git('checkout', 'feature');
    expect(await changes('branch')).toEqual(['added mine.ts +1 -0']);
  });

  it('uses the closest fork point when the remote copy of the base is stale', async () => {
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    write('local-main.ts', 'x\n');
    commitAll('local main moved on');
    git('checkout', '-b', 'feature');
    write('mine.ts', 'x\n');
    commitAll('mine');
    expect(await changes('branch')).toEqual(['added mine.ts +1 -0']);
  });

  it('falls back to HEAD when there is no default branch', async () => {
    git('branch', '-m', 'main', 'trunk');
    write('app.ts', 'one\n');
    const result = await getChangeSet(repo, 'branch');
    expect(result.baseBranch).toBeUndefined();
    expect(summarize(result.files)).toEqual(['modified app.ts +0 -2']);
  });

  it('works before the first commit', async () => {
    git('checkout', '--orphan', 'empty');
    git('rm', '-rf', '--cached', '.');
    expect(await changes('branch')).toEqual(['untracked app.ts +3 -0']);
  });

  it('detects renames and binary files', async () => {
    git('mv', 'app.ts', 'main.ts');
    write('logo.bin', Buffer.from([1, 0, 2]));
    expect((await getChangeSet(repo, 'staged')).files).toMatchObject([
      { path: 'main.ts', oldPath: 'app.ts', kind: 'renamed' }
    ]);
    expect((await getChangeSet(repo, 'unstaged')).files).toMatchObject([
      { path: 'logo.bin', kind: 'untracked', binary: true }
    ]);
  });
});

describe('getFileDiff', () => {
  const diffOf = async (scope: DiffScope, filePath: string) => {
    const { files } = await getChangeSet(repo, scope);
    const file = files.find((f) => f.path === filePath);
    if (!file) throw new Error(`${filePath} is not in the change set`);
    return getFileDiff(repo, scope, file);
  };

  it('shows the content of an untracked file', async () => {
    write('new file.ts', 'héllo\n');
    const diff = await diffOf('unstaged', 'new file.ts');
    expect(diff).toContain('new file mode');
    expect(diff).toContain('+héllo');
  });

  it('treats glob characters in a path literally', async () => {
    write('app/[id].ts', 'x\n');
    write('app/i.ts', 'x\n');
    commitAll('routes');
    write('app/[id].ts', 'changed\n');
    write('app/i.ts', 'other\n');
    const diff = await diffOf('unstaged', 'app/[id].ts');
    expect(diff).toContain('+changed');
    expect(diff).not.toContain('+other');
  });

  it('shows a rename as one diff with only the edited lines', async () => {
    write('long.ts', Array.from({ length: 20 }, (_, i) => `line ${i}\n`).join(''));
    commitAll('long');
    git('mv', 'long.ts', 'renamed.ts');
    write('renamed.ts', fs.readFileSync(path.join(repo, 'renamed.ts'), 'utf8') + 'extra\n');
    git('add', '-A');
    const diff = await diffOf('staged', 'renamed.ts');
    expect(diff).toContain('rename from long.ts');
    expect(diff).toContain('+extra');
    expect(diff).not.toContain('-line 0');
  });

  it('ignores user diff settings that would change the format', async () => {
    git('config', 'color.ui', 'always');
    git('config', 'diff.noprefix', 'true');
    git('config', 'diff.external', 'false');
    write('app.ts', 'one\n');
    expect(await diffOf('unstaged', 'app.ts')).toMatch(/^diff --git a\/app\.ts b\/app\.ts\n/);
  });

  it('shows a conflicted file as a regular diff against HEAD', async () => {
    git('checkout', '-b', 'other');
    write('app.ts', 'other\n');
    commitAll('other');
    git('checkout', 'main');
    write('app.ts', 'mine\n');
    commitAll('mine');
    expect(() => git('merge', 'other')).toThrow();

    expect((await getChangeSet(repo, 'unstaged')).files).toMatchObject([
      { path: 'app.ts', kind: 'conflicted' }
    ]);
    const diff = await diffOf('unstaged', 'app.ts');
    expect(diff).toContain('\n@@ ');
    expect(diff).toContain('+<<<<<<< HEAD');
  });

  it('refuses to read an untracked path outside the worktree', async () => {
    await expect(
      getFileDiff(repo, 'unstaged', { path: '../secret', kind: 'untracked' })
    ).rejects.toThrow('outside the worktree');
  });
});
