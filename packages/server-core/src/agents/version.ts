import { execFile } from 'child_process';
import path from 'path';
import type { AgentKind } from '@vibetree/core';
import { AGENT_CLIS } from './catalog';
import { commandPath, findCommand } from './detect';

const VERSION_TIMEOUT_MS = 5000;

function readVersion(file: string, searchPath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = execFile(
      file,
      ['--version'],
      {
        timeout: VERSION_TIMEOUT_MS,
        env: { ...process.env, PATH: [path.dirname(file), searchPath].join(path.delimiter) }
      },
      (_error, stdout) => resolve(/\d+\.\d+\.\d+/.exec(stdout)?.[0] ?? null)
    );
    child.stdin?.end();
  });
}

/**
 * The oldest installed version of an agent, because every copy reads the same
 * settings. Null when none is installed or one does not say.
 */
export async function readAgentVersion(agent: AgentKind): Promise<string | null> {
  const { command } = AGENT_CLIS.find(({ kind }) => kind === agent)!;
  const searchPath = await commandPath();
  const versions = await Promise.all(
    findCommand(command, searchPath).map((file) => readVersion(file, searchPath))
  );
  return versions.reduce<string | null>(
    (oldest, version) => (oldest && version && !isAtLeast(version, oldest) ? version : oldest),
    versions.includes(null) ? null : (versions[0] ?? null)
  );
}

export function isAtLeast(version: string, minimum: string): boolean {
  return version.localeCompare(minimum, 'en', { numeric: true }) >= 0;
}
