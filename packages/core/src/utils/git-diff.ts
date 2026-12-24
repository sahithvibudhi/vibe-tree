import * as fs from 'fs/promises';
import * as path from 'path';
import type { ChangedFile, ChangeSet, DiffScope } from '../types/diff';
import { executeGitCommand } from './git';
import { parseChangedFiles } from './git-diff-parser';

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const MAX_COUNTED_BYTES = 2 * 1024 * 1024;
const BINARY_SNIFF_BYTES = 8000;

// Agents run git in the same worktree, so reads must never take index.lock.
// Literal pathspecs keep names like app/[id]/page.tsx from acting as globs.
const READ_ONLY = ['--no-optional-locks', '--literal-pathspecs'];

const DIFF = [
  ...READ_ONLY,
  'diff',
  '--no-ext-diff',
  '--no-textconv',
  '--no-color',
  '--find-renames',
  '--src-prefix=a/',
  '--dst-prefix=b/'
];

async function tryGit(args: string[], cwd: string): Promise<string | undefined> {
  try {
    return (await executeGitCommand([...READ_ONLY, ...args], cwd)).trim() || undefined;
  } catch {
    return undefined;
  }
}

interface DiffBase {
  branch?: string;
  commit: string;
}

async function resolveBase(cwd: string): Promise<DiffBase> {
  const head = await tryGit(['rev-parse', '--verify', '--quiet', 'HEAD'], cwd);
  if (!head) return { commit: EMPTY_TREE };

  const remoteHead = await tryGit(
    ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'],
    cwd
  );
  const names = remoteHead ? [remoteHead.replace(/^origin\//, '')] : ['main', 'master'];

  for (const name of names) {
    const refs = (
      await Promise.all(
        [`refs/heads/${name}`, `refs/remotes/origin/${name}`].map((ref) =>
          tryGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd)
        )
      )
    ).filter((ref): ref is string => ref !== undefined);
    if (refs.length === 0) continue;

    // Given several refs, merge-base picks the fork point closest to HEAD, so
    // a stale local or remote copy of the base does not inflate the diff
    const commit = await tryGit(['merge-base', 'HEAD', ...refs], cwd);
    if (commit) return { branch: name, commit };
  }

  return { commit: head };
}

async function scopeArgs(cwd: string, scope: DiffScope): Promise<[string[], string?]> {
  if (scope === 'unstaged') return [[]];
  if (scope === 'staged') return [['--cached']];
  const base = await resolveBase(cwd);
  return [[base.commit], base.branch];
}

async function describeUntracked(cwd: string, filePath: string): Promise<ChangedFile | undefined> {
  const file: ChangedFile = {
    path: filePath,
    kind: 'untracked',
    additions: 0,
    deletions: 0,
    binary: false
  };
  try {
    const absolute = path.join(cwd, filePath);
    const stat = await fs.lstat(absolute);
    if (stat.isSymbolicLink()) return { ...file, additions: 1 };
    if (!stat.isFile()) return undefined;
    if (stat.size === 0 || stat.size > MAX_COUNTED_BYTES) return file;

    const content = await fs.readFile(absolute);
    if (content.subarray(0, BINARY_SNIFF_BYTES).includes(0)) return { ...file, binary: true };
    const text = content.toString('utf8');
    const newlines = text.split('\n').length - 1;
    return { ...file, additions: text.endsWith('\n') ? newlines : newlines + 1 };
  } catch {
    // Deleted between listing and reading
    return undefined;
  }
}

async function listUntracked(cwd: string): Promise<ChangedFile[]> {
  const output = await executeGitCommand(
    [...READ_ONLY, 'ls-files', '--others', '--exclude-standard', '-z'],
    cwd
  );
  const paths = output.split('\0').filter(Boolean);
  const files: ChangedFile[] = [];
  const batchSize = 32;
  for (let i = 0; i < paths.length; i += batchSize) {
    const batch = await Promise.all(
      paths.slice(i, i + batchSize).map((filePath) => describeUntracked(cwd, filePath))
    );
    files.push(...batch.filter((file): file is ChangedFile => file !== undefined));
  }
  return files;
}

export async function getChangeSet(worktreePath: string, scope: DiffScope): Promise<ChangeSet> {
  const [args, baseBranch] = await scopeArgs(worktreePath, scope);
  const [tracked, untracked] = await Promise.all([
    executeGitCommand([...DIFF, '--raw', '--numstat', '-z', ...args, '--'], worktreePath),
    scope === 'staged' ? [] : listUntracked(worktreePath)
  ]);

  // A file removed from the index but kept on disk is both deleted and untracked
  const files = new Map(parseChangedFiles(tracked).map((file) => [file.path, file]));
  for (const file of untracked) files.set(file.path, file);

  return {
    scope,
    ...(baseBranch && { baseBranch }),
    files: [...files.values()].sort((a, b) => a.path.localeCompare(b.path))
  };
}

export async function getFileDiff(
  worktreePath: string,
  scope: DiffScope,
  file: Pick<ChangedFile, 'path' | 'oldPath' | 'kind'>
): Promise<string> {
  if (file.kind === 'untracked') {
    const relative = path.relative(worktreePath, path.resolve(worktreePath, file.path));
    if (!relative || relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) {
      throw new Error(`Path is outside the worktree: ${file.path}`);
    }
    // --no-index exits with 1 when the files differ
    return executeGitCommand([...DIFF, '--no-index', '--', '/dev/null', file.path], worktreePath, {
      okExitCodes: [0, 1]
    });
  }

  // Without a side to compare, git prints a combined diff the viewer cannot render
  const args =
    file.kind === 'conflicted' && scope !== 'branch'
      ? ['HEAD']
      : (await scopeArgs(worktreePath, scope))[0];
  const paths = file.oldPath ? [file.oldPath, file.path] : [file.path];
  return executeGitCommand([...DIFF, ...args, '--', ...paths], worktreePath);
}
