import { execFile } from 'child_process';
import type { GitHubAccount, GitHubStatus } from '@vibetree/core';
import { commandPath, findCommand } from '../agents/detect';

const TIMEOUT_MS = 15_000;

interface AuthEntry {
  state: 'success' | 'timeout' | 'error';
  error?: string;
  host: string;
  login?: string;
}

function accountState({ state, error }: AuthEntry): GitHubAccount['state'] {
  if (state === 'success') return 'signed-in';
  // The CLI reports a dead network and a revoked token as the same state
  return state === 'error' && /\b401\b/.test(error ?? '') ? 'rejected' : 'unreachable';
}

export function parseAuthStatus(output: string): GitHubAccount[] {
  const { hosts } = JSON.parse(output) as { hosts: Record<string, AuthEntry[]> };
  return Object.values(hosts)
    .flat()
    .map((entry) => ({
      host: entry.host,
      ...(entry.login && { login: entry.login }),
      state: accountState(entry)
    }));
}

/** Asks the GitHub CLI who is signed in. The CLI leaves the token out of its answer */
export async function readGitHubStatus(searchPath?: string): Promise<GitHubStatus> {
  const PATH = searchPath ?? (await commandPath());
  const [gh] = findCommand('gh', PATH);
  if (!gh) return { cli: 'missing', accounts: [] };

  return new Promise((resolve, reject) => {
    execFile(
      gh,
      ['auth', 'status', '--active', '--json', 'hosts'],
      { timeout: TIMEOUT_MS, env: { ...process.env, PATH } },
      (error, stdout, stderr) => {
        if (/unknown flag/.test(stderr)) return resolve({ cli: 'outdated', accounts: [] });
        if (error) return reject(new Error(stderr.trim() || 'The GitHub CLI did not answer'));
        try {
          resolve({ cli: 'ready', accounts: parseAuthStatus(stdout) });
        } catch {
          reject(new Error('The GitHub CLI gave an answer VibeTree cannot read'));
        }
      }
    );
  });
}
