import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ClaudeConnection } from './claude-connection';

describe('ClaudeConnection', () => {
  let home: string;
  let settingsPath: string;
  let connection: ClaudeConnection;

  const readSettings = () => JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  const writeSettings = (content: string) => {
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    fs.writeFileSync(settingsPath, content);
  };

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), "vibetree o'home-"));
    settingsPath = path.join(home, '.claude', 'settings.json');
    connection = new ClaudeConnection(home, path.dirname(settingsPath));
  });
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  it('connects and disconnects without disturbing other settings', async () => {
    const original = {
      model: 'opus',
      hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say done' }] }] }
    };
    writeSettings(JSON.stringify(original));

    expect(await connection.status()).toMatchObject({ connected: false, configPath: settingsPath });
    expect((await connection.connect()).connected).toBe(true);
    expect(readSettings().model).toBe('opus');
    expect(readSettings().hooks.Stop).toHaveLength(2);

    expect((await connection.disconnect()).connected).toBe(false);
    expect(readSettings()).toEqual(original);
  });

  it('adds its hooks once however often it connects', async () => {
    await connection.connect();
    await connection.connect();
    expect(readSettings().hooks.Stop).toHaveLength(1);
  });

  it('leaves no settings file behind when there was nothing to remove', async () => {
    await connection.disconnect();
    expect(fs.existsSync(settingsPath)).toBe(false);
  });

  it('refuses to touch a file it cannot parse', async () => {
    writeSettings('{ "model": ');
    await expect(connection.connect()).rejects.toThrow('not valid JSON');
    expect(fs.readFileSync(settingsPath, 'utf8')).toBe('{ "model": ');
  });

  it.skipIf(process.platform === 'win32')('keeps a symlinked settings file linked', async () => {
    const dotfile = path.join(home, 'dotfile.json');
    fs.writeFileSync(dotfile, '{}');
    fs.mkdirSync(path.dirname(settingsPath));
    fs.symlinkSync(dotfile, settingsPath);

    await connection.connect();
    expect(fs.lstatSync(settingsPath).isSymbolicLink()).toBe(true);
    expect(JSON.parse(fs.readFileSync(dotfile, 'utf8')).hooks).toBeDefined();
  });
});
