import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { KnownAgent } from '@vibetree/core';

const AGENTS: Omit<KnownAgent, 'installed'>[] = [
  { name: 'Claude Code', command: 'claude' },
  { name: 'Codex', command: 'codex' },
  { name: 'OpenCode', command: 'opencode' },
  { name: 'Pi', command: 'pi' }
];

const PATH_MARKER = '__VIBETREE_PATH__';
const SHELL_TIMEOUT_MS = 5000;

/**
 * Apps opened from the Finder or a Linux launcher get a minimal PATH, so
 * ask the login shell, where version managers and installers add theirs.
 */
function loginShellPath(): Promise<string> {
  const shell = process.env.SHELL;
  if (process.platform === 'win32' || !shell) return Promise.resolve('');

  return new Promise((resolve) => {
    const child = execFile(
      shell,
      ['-ilc', `printf '%s' "${PATH_MARKER}"; printenv PATH; printf '%s' "${PATH_MARKER}"`],
      { timeout: SHELL_TIMEOUT_MS },
      (_error, stdout) => resolve(stdout.split(PATH_MARKER)[1]?.trim() ?? '')
    );
    child.stdin?.end();
  });
}

function isExecutable(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

export function findAgents(searchPath: string): KnownAgent[] {
  const directories = searchPath.split(path.delimiter).filter(Boolean);
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', '.bat'] : [''];

  return AGENTS.map((agent) => ({
    ...agent,
    installed: directories.some((directory) =>
      extensions.some((extension) => isExecutable(path.join(directory, agent.command + extension)))
    )
  }));
}

export async function detectAgents(): Promise<KnownAgent[]> {
  const searchPath = [process.env.PATH, await loginShellPath()].filter(Boolean);
  return findAgents(searchPath.join(path.delimiter));
}
