import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import {
  BranchRemoval,
  Worktree,
  GitStatus,
  WorktreeAddResult,
  WorktreeRemoveOptions,
  WorktreeRemoveResult,
  ProjectValidationResult
} from '../types';
import { formatGitError, parseWorktrees, parseGitStatus } from './git-parser';
import { runWorktreeHookIfPresent } from './worktree-hooks';
import { describeBranchRemoval } from './worktree-list';

/**
 * Execute a git command and return the output
 * @param args - Git command arguments
 * @param cwd - Working directory for the command
 * @returns Promise with command output
 */
// Locations to try when 'git' is not on PATH (GUI-launched apps on macOS
// often inherit a minimal PATH)
const GIT_FALLBACK_PATHS = [
  '/usr/bin/git',
  '/usr/local/bin/git',
  '/opt/homebrew/bin/git',
  'C:\\Program Files\\Git\\cmd\\git.exe'
];

let resolvedGitCommand: string | null = null;

export interface GitCommandOptions {
  /** Exit codes that count as success. Defaults to 0 only. */
  okExitCodes?: number[];
}

function runGit(
  gitCommand: string,
  args: string[],
  cwd: string,
  { okExitCodes = [0] }: GitCommandOptions
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(gitCommand, args, {
      cwd,
      env: { ...process.env, PATH: process.env.PATH || '/usr/bin:/bin:/usr/local/bin' }
    });

    let stdout = '';
    let stderr = '';

    // Decoding per stream keeps multi-byte characters split across chunks intact
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (data: string) => {
      stdout += data;
    });

    child.stderr.on('data', (data: string) => {
      stderr += data;
    });

    child.on('error', (error) => {
      reject(error);
    });

    child.on('close', (code) => {
      if (code !== null && okExitCodes.includes(code)) {
        resolve(stdout);
      } else {
        reject(new Error(formatGitError(stderr) || `Git command failed: git ${args.join(' ')}`));
      }
    });
  });
}

export async function executeGitCommand(
  args: string[],
  cwd: string,
  options: GitCommandOptions = {}
): Promise<string> {
  const candidates = resolvedGitCommand ? [resolvedGitCommand] : ['git', ...GIT_FALLBACK_PATHS];

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const output = await runGit(candidate, args, cwd, options);
      resolvedGitCommand = candidate;
      return output;
    } catch (error) {
      lastError = error;
      const code = (error as NodeJS.ErrnoException).code;
      // Only fall through to the next location when the binary is missing;
      // a real git failure (bad args, not a repo) must surface immediately
      if (code !== 'ENOENT') {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('git executable not found. Install git or add it to PATH.');
}

/**
 * List all git worktrees for a project
 * @param projectPath - Path to the main git repository
 * @returns Array of worktree information
 */
export async function listWorktrees(projectPath: string): Promise<Worktree[]> {
  const output = await executeGitCommand(['worktree', 'list', '--porcelain'], projectPath);
  return parseWorktrees(output);
}

/**
 * Get git status for a worktree
 * @param worktreePath - Path to the git worktree
 * @returns Array of file status information
 */
export async function getGitStatus(worktreePath: string): Promise<GitStatus[]> {
  const output = await executeGitCommand(['status', '--porcelain=v1'], worktreePath);
  return parseGitStatus(output);
}

/**
 * Get git diff for unstaged changes
 * @param worktreePath - Path to the git worktree
 * @param filePath - Optional specific file to diff
 * @returns Diff output as string
 */
export async function getGitDiff(worktreePath: string, filePath?: string): Promise<string> {
  const args = ['diff'];
  if (filePath) {
    args.push('--', filePath);
  }
  return executeGitCommand(args, worktreePath);
}

/**
 * Get git diff for staged changes
 * @param worktreePath - Path to the git worktree
 * @param filePath - Optional specific file to diff
 * @returns Staged diff output as string
 */
export async function getGitDiffStaged(worktreePath: string, filePath?: string): Promise<string> {
  const args = ['diff', '--staged'];
  if (filePath) {
    args.push('--', filePath);
  }
  return executeGitCommand(args, worktreePath);
}

/** Worktrees sit next to the project, named after it and their branch */
export function worktreePathFor(projectPath: string, branchName: string): string {
  return path.join(projectPath, '..', `${path.basename(projectPath)}-${branchName}`);
}

/**
 * Create a new git worktree with a new branch
 * @param projectPath - Path to the main git repository
 * @param requestedBranch - Name for the new branch; surrounding whitespace is ignored
 * @returns Result with new worktree path and branch name
 */
export async function addWorktree(
  projectPath: string,
  requestedBranch: string
): Promise<WorktreeAddResult> {
  const branchName = requestedBranch.trim();
  const worktreePath = worktreePathFor(projectPath, branchName);

  await executeGitCommand(['worktree', 'add', '-b', branchName, worktreePath], projectPath);

  // Per-project post-create hook (.vibetree/hooks/post-create): dependency
  // installs, .env copies, etc. A failing hook is reported, not fatal - the
  // worktree already exists
  const hook = await runWorktreeHookIfPresent('post-create', {
    projectPath,
    worktreePath,
    branch: branchName
  });

  return { path: worktreePath, branch: branchName, hook };
}

/**
 * Count the commits that only this branch holds: no other branch, remote
 * branch or tag reaches them, so deleting the branch would lose them
 */
export async function countUnmergedCommits(
  projectPath: string,
  branchName: string
): Promise<number> {
  const output = await executeGitCommand(
    [
      'rev-list',
      '--count',
      `refs/heads/${branchName}`,
      '--not',
      `--exclude=${branchName}`,
      '--branches',
      '--remotes',
      '--tags'
    ],
    projectPath
  );
  return Number(output.trim());
}

async function removeBranch(projectPath: string, branchName: string): Promise<BranchRemoval> {
  try {
    const unmergedCommits = await countUnmergedCommits(projectPath, branchName);
    if (unmergedCommits > 0) return { status: 'kept', unmergedCommits };

    await executeGitCommand(['branch', '-D', branchName], projectPath);
    return { status: 'deleted' };
  } catch (error) {
    return { status: 'failed', error: (error as Error).message };
  }
}

async function assertNothingUncommitted(worktreePath: string): Promise<void> {
  // A folder deleted outside VibeTree has nothing left to lose
  if (!(await fs.stat(worktreePath).catch(() => null))) return;

  const { length } = await getGitStatus(worktreePath);
  if (length > 0) {
    throw new Error(
      `Worktree has ${length} uncommitted ${length === 1 ? 'change' : 'changes'}. ` +
        'Commit first, or use --force to discard'
    );
  }
}

/**
 * Remove a git worktree, and its branch unless that would lose commits
 * @param projectPath - Path to the main git repository
 * @param worktreePath - Path to the worktree to remove
 * @param branchName - Branch of the worktree
 * @param options - Refuses to discard uncommitted changes unless forced
 * @returns What happened to the branch, and any warnings
 */
export async function removeWorktree(
  projectPath: string,
  worktreePath: string,
  branchName: string,
  { force = false }: WorktreeRemoveOptions = {}
): Promise<WorktreeRemoveResult> {
  if (!force) await assertNothingUncommitted(worktreePath);

  // Per-project pre-remove hook (.vibetree/hooks/pre-remove): stop dev
  // servers, back up state, etc. Failure warns but never blocks removal -
  // the user asked to delete and a broken script should not hold that hostage
  const hook = await runWorktreeHookIfPresent('pre-remove', {
    projectPath,
    worktreePath,
    branch: branchName
  });

  try {
    await executeGitCommand(['worktree', 'remove', worktreePath, '--force'], projectPath);
  } catch (error) {
    throw new Error(`Failed to remove worktree: ${error}`);
  }

  const branch = await removeBranch(projectPath, branchName);

  const warnings: string[] = [];
  if (branch.status !== 'deleted') warnings.push(describeBranchRemoval(branchName, branch));
  if (hook && !hook.ok) {
    warnings.push(
      `pre-remove hook ${hook.timedOut ? 'timed out' : `exited with code ${hook.exitCode}`}`
    );
  }

  return { success: true, branch, warning: warnings.join('; ') || undefined, hook };
}

/**
 * Get the current branch name
 * @param worktreePath - Path to the git worktree
 * @returns Current branch name
 */
export async function getCurrentBranch(worktreePath: string): Promise<string> {
  const output = await executeGitCommand(['rev-parse', '--abbrev-ref', 'HEAD'], worktreePath);
  return output.trim();
}

async function validateProject(projectPath: string): Promise<ProjectValidationResult> {
  const invalid = (error: string) => ({ path: projectPath, valid: false, error });

  const stats = await fs.stat(projectPath).catch(() => null);
  if (!stats?.isDirectory()) return invalid('Folder not found');

  try {
    await executeGitCommand(['rev-parse', '--git-dir'], projectPath);
    return { path: projectPath, name: path.basename(projectPath), valid: true };
  } catch (error) {
    const { message } = error as Error;
    return invalid(/not a git repository/i.test(message) ? 'Not a git repository' : message);
  }
}

/** Checks that folders exist and are git repositories, in the order given */
export function validateProjects(projectPaths: string[]): Promise<ProjectValidationResult[]> {
  return Promise.all(projectPaths.map(validateProject));
}
