import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ClaudeMcpConfig, CodexMcpConfig } from './mcp-config';

describe('MCP configuration', () => {
  let home: string;
  beforeEach(() => (home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibetree-mcp-'))));
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  const write = (name: string, content: string) => {
    const file = path.join(home, name);
    fs.writeFileSync(file, content);
    return file;
  };
  const read = (file: string) => fs.readFileSync(file, 'utf8');
  const readJson = (file: string) => JSON.parse(read(file));

  describe('Claude Code', () => {
    it('adds and removes the server and its permission next to the user’s own', async () => {
      const state = { projects: {}, mcpServers: { db: { command: 'db' } } };
      const settings = { permissions: { allow: ['Bash(ls)'], deny: ['Read(.env)'] } };
      const statePath = write('.claude.json', JSON.stringify(state));
      const settingsPath = write('settings.json', JSON.stringify(settings));
      const config = new ClaudeMcpConfig(home, statePath, settingsPath);

      await config.install();
      await config.install();
      expect(await config.isInstalled()).toBe(true);
      expect(Object.keys(readJson(statePath).mcpServers)).toEqual(['db', 'vibetree']);
      expect(readJson(settingsPath).permissions.allow).toEqual(['Bash(ls)', 'mcp__vibetree']);

      await config.remove();
      expect(await config.isInstalled()).toBe(false);
      expect(readJson(statePath)).toEqual(state);
      expect(readJson(settingsPath)).toEqual(settings);
    });

    it('leaves nothing behind in empty settings', async () => {
      const statePath = write('.claude.json', '{}');
      const settingsPath = write('settings.json', '{}');
      const config = new ClaudeMcpConfig(home, statePath, settingsPath);
      await config.install();
      await config.remove();
      expect(readJson(statePath)).toEqual({});
      expect(readJson(settingsPath)).toEqual({});
    });
  });

  describe('Codex', () => {
    const original = 'model = "m"\n\n[mcp_servers.vibetree_other]\ncommand = "x"\n';

    it('restores the file it was given', async () => {
      const file = write('config.toml', original);
      const config = new CodexMcpConfig(home, file);
      expect(await config.isInstalled()).toBe(false);

      await config.install();
      const installed = read(file);
      await config.install();
      expect(read(file)).toBe(installed);
      expect(installed.startsWith(original)).toBe(true);
      expect(await config.isInstalled()).toBe(true);

      await config.remove();
      expect(read(file)).toBe(original);
    });

    it('keeps what Codex wrote after our table, and removes what it nested under it', async () => {
      const file = write('config.toml', original);
      const config = new CodexMcpConfig(home, file);
      await config.install();
      const trusted = '\n# mine\n[projects."/repo"]\ntrust_level = "trusted"\n';
      const nested = '\n[mcp_servers.vibetree.tools.draft_message]\napproval_mode = "prompt"\n';
      fs.appendFileSync(file, nested + trusted);

      await config.remove();
      expect(read(file)).toBe(original + trusted);
    });
  });
});
