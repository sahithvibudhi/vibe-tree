import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { readGitHubStatus } from './status';

describe.skipIf(process.platform === 'win32')('GitHub status', () => {
  let directory: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-github-'));
  });

  afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

  const status = (script: string) => {
    fs.writeFileSync(path.join(directory, 'gh'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    return readGitHubStatus(directory);
  };
  const answer = (entry: object) =>
    status(`echo '${JSON.stringify({ hosts: { 'github.com': [entry] } })}'`);

  it('says when the CLI is missing or too old to ask', async () => {
    expect(await readGitHubStatus(directory)).toEqual({ cli: 'missing', accounts: [] });
    expect(await status('echo "unknown flag: --json" >&2; exit 1')).toEqual({
      cli: 'outdated',
      accounts: []
    });
  });

  it('is signed out without accounts', async () => {
    expect(await status(`echo "not logged in" >&2; echo '{"hosts":{}}'`)).toEqual({
      cli: 'ready',
      accounts: []
    });
  });

  it.each([
    [{ state: 'success' }, 'signed-in'],
    [{ state: 'error', error: 'HTTP 401: Bad credentials' }, 'rejected'],
    [{ state: 'error', error: 'dial tcp: lookup api.github.com: no such host' }, 'unreachable'],
    [{ state: 'timeout' }, 'unreachable']
  ])('reads %j as %s and keeps nothing else', async (entry, state) => {
    const { accounts } = await answer({
      ...entry,
      host: 'github.com',
      login: 'octocat',
      tokenSource: 'keyring',
      scopes: 'repo'
    });
    expect(accounts).toEqual([{ host: 'github.com', login: 'octocat', state }]);
  });

  it('fails with the reason the CLI gives', async () => {
    await expect(status('echo "config is broken" >&2; exit 1')).rejects.toThrow('config is broken');
    await expect(status('echo nonsense')).rejects.toThrow('cannot read');
  });
});
