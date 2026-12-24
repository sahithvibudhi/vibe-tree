import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * The specs type into real login shells. Without this they load the
 * developer's own profile, whose prompt and autosuggestions change what the
 * terminal shows, and append every test command to their shell history.
 */
export function isolateShellProfile(): void {
  const profileDir = path.join(os.tmpdir(), 'vibetree-e2e-shell');
  fs.mkdirSync(profileDir, { recursive: true });
  fs.writeFileSync(path.join(profileDir, '.zshrc'), 'unset HISTFILE\n');

  process.env.ZDOTDIR = profileDir;
  process.env.HISTFILE = '/dev/null';
}
