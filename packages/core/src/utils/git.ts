import { spawn } from 'child_process';
import * as path from 'path';
import {
  Worktree,
  GitStatus,
  WorktreeAddResult,
  WorktreeRemoveResult,
  ProjectValidationResult
} from '../types';
import { formatGitError, parseWorktrees, parseGitStatus } from './git-parser';
import { runWorktreeHookIfPresent } from './worktree-hooks';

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
 * Remove a git worktree and optionally its branch
 * @param projectPath - Path to the main git repository
 * @param worktreePath - Path to the worktree to remove
 * @param branchName - Name of the branch to delete
 * @returns Result indicating success and any warnings
 */
export async function removeWorktree(
  projectPath: string,
  worktreePath: string,
  branchName: string
): Promise<WorktreeRemoveResult> {
  // Per-project pre-remove hook (.vibetree/hooks/pre-remove): stop dev
  // servers, back up state, etc. Failure warns but never blocks removal -
  // the user asked to delete and a broken script should not hold that hostage
  const hook = await runWorktreeHookIfPresent('pre-remove', {
    projectPath,
    worktreePath,
    branch: branchName
  });
  const hookWarning =
    hook && !hook.ok
      ? `pre-remove hook ${hook.timedOut ? 'timed out' : `exited with code ${hook.exitCode}`}`
      : undefined;

  try {
    // First remove the worktree
    await executeGitCommand(['worktree', 'remove', worktreePath, '--force'], projectPath);

    try {
      // Then try to delete the branch
      await executeGitCommand(['branch', '-D', branchName], projectPath);
      return { success: true, warning: hookWarning, hook };
    } catch (branchError) {
      // If branch deletion fails, still consider it success since worktree was removed
      console.warn('Failed to delete branch but worktree was removed:', branchError);
      const warning = `Worktree removed but failed to delete branch: ${branchError}`;
      return {
        success: true,
        warning: hookWarning ? `${warning}; ${hookWarning}` : warning,
        hook
      };
    }
  } catch (error) {
    throw new Error(`Failed to remove worktree: ${error}`);
  }
}

/**
 * Check if a path is a git repository
 * @param path - Path to check
 * @returns True if path is a git repository
 */
export async function isGitRepository(path: string): Promise<boolean> {
  try {
    await executeGitCommand(['rev-parse', '--git-dir'], path);
    return true;
  } catch {
    return false;
  }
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

/**
 * Validate multiple project paths
 * @param projectPaths - Array of project paths to validate
 * @returns Array of validation results
 */
export async function validateProjects(projectPaths: string[]): Promise<ProjectValidationResult[]> {
  const results = await Promise.allSettled(
    projectPaths.map(async (projectPath) => {
      try {
        // Check if directory exists by trying to access it
        const isGitRepo = await isGitRepository(projectPath);
        if (!isGitRepo) {
          return {
            path: projectPath,
            valid: false,
            error: 'Not a git repository'
          } as ProjectValidationResult;
        }

        // Get repository name from path
        const name = path.basename(projectPath);

        return {
          path: projectPath,
          name,
          valid: true
        } as ProjectValidationResult;
      } catch (error) {
        return {
          path: projectPath,
          valid: false,
          error: `Directory not accessible: ${(error as Error).message}`
        } as ProjectValidationResult;
      }
    })
  );

  return results.map((result, index) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        path: projectPaths[index],
        valid: false,
        error: `Validation failed: ${result.reason}`
      };
    }
  });
}
