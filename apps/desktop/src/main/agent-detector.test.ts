import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { detectAgents, findAgents } from './agent-detector';

const installedCommands = (agents: ReturnType<typeof findAgents>) =>
  agents.filter((agent) => agent.installed).map((agent) => agent.command);

describe.skipIf(process.platform === 'win32')('agent detection', () => {
  let directory: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-agents-'));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  function addFile(name: string, content: string, mode: number): string {
    const file = path.join(directory, name);
    fs.writeFileSync(file, content, { mode });
    return file;
  }

  it('lists every known agent, installed or not', () => {
    const agents = findAgents('');

    expect(agents.map((agent) => agent.command)).toEqual(['claude', 'codex', 'opencode', 'pi']);
    expect(installedCommands(agents)).toEqual([]);
  });

  it('finds executables in any directory on the path', () => {
    addFile('codex', '', 0o755);

    const searchPath = ['/does-not-exist', directory].join(path.delimiter);

    expect(installedCommands(findAgents(searchPath))).toEqual(['codex']);
  });

  it('ignores directories and files that cannot be run', () => {
    fs.mkdirSync(path.join(directory, 'claude'));
    addFile('pi', '', 0o644);

    expect(installedCommands(findAgents(directory))).toEqual([]);
  });

  it('finds agents that only the login shell has on its path', async () => {
    addFile('claude', '', 0o755);
    const shell = addFile(
      'shell',
      `#!/bin/sh\necho 'Welcome back'\nexport PATH="${directory}:$PATH"\neval "$2"\n`,
      0o755
    );
    vi.stubEnv('PATH', '/usr/bin:/bin');
    vi.stubEnv('SHELL', shell);

    expect(installedCommands(await detectAgents())).toContain('claude');
  });

  it('falls back to the app path when the login shell fails', async () => {
    addFile('codex', '', 0o755);
    vi.stubEnv('PATH', directory);
    vi.stubEnv('SHELL', '/does-not-exist');

    expect(installedCommands(await detectAgents())).toEqual(['codex']);
  });
});
