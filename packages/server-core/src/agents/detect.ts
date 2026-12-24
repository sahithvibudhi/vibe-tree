import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { KnownAgent } from '@vibetree/core';
import { AGENT_CLIS } from './catalog';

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

/** Where a user's terminal looks for commands, then what this process adds */
export async function commandPath(): Promise<string> {
  return [await loginShellPath(), process.env.PATH].filter(Boolean).join(path.delimiter);
}

/** Every copy of a command on the path, the one a terminal runs first */
export function findCommand(command: string, searchPath: string): string[] {
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', '.bat'] : [''];
  const files = searchPath
    .split(path.delimiter)
    .filter(Boolean)
    .flatMap((directory) => extensions.map((ext) => path.join(directory, command + ext)))
    .filter(isExecutable);
  return [...new Set(files)];
}

export function findAgents(searchPath: string): KnownAgent[] {
  return AGENT_CLIS.map(({ kind, name, command, installUrl }) => ({
    kind,
    name,
    installUrl,
    installed: findCommand(command, searchPath).length > 0
  }));
}

export async function detectAgents(): Promise<KnownAgent[]> {
  return findAgents(await commandPath());
}
