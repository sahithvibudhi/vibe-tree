import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { isAtLeast, readAgentVersion } from './version';

describe('isAtLeast', () => {
  it.each([
    ['2.1.335', '2.1.335', true],
    ['2.1.1000', '2.1.335', true],
    ['3.0.0', '2.1.335', true],
    ['2.1.99', '2.1.335', false],
    ['2.0.400', '2.1.335', false]
  ])('compares %s with %s', (version, minimum, expected) => {
    expect(isAtLeast(version, minimum)).toBe(expected);
  });
});

describe.skipIf(process.platform === 'win32')('readAgentVersion', () => {
  let bin: string;
  beforeEach(() => {
    bin = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-version-'));
    vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`);
    vi.stubEnv('SHELL', '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(bin, { recursive: true, force: true });
  });

  it('reads the version of the installed command', async () => {
    const script = '#!/bin/sh\necho "2.1.218 (Claude Code)"\n';
    fs.writeFileSync(path.join(bin, 'claude'), script, { mode: 0o755 });
    expect(await readAgentVersion('claude')).toBe('2.1.218');
  });

  it('goes by the oldest copy on the path', async () => {
    const older = path.join(bin, 'older');
    fs.mkdirSync(older);
    vi.stubEnv('PATH', `${bin}:${older}:/usr/bin:/bin`);
    fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\necho 2.1.358\n', { mode: 0o755 });
    fs.writeFileSync(path.join(older, 'claude'), '#!/bin/sh\necho 2.1.218\n', { mode: 0o755 });
    expect(await readAgentVersion('claude')).toBe('2.1.218');
  });

  it('knows no version of a command that is missing or fails', async () => {
    expect(await readAgentVersion('claude')).toBeNull();
    fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    expect(await readAgentVersion('claude')).toBeNull();
  });
});
