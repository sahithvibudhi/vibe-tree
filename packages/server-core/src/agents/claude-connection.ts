import fs from 'fs/promises';
import path from 'path';
import { escapeShellPath, type AgentConnection } from '@vibetree/core';
import { installReporter, reporterScript } from './reporter';

interface HookGroup {
  matcher?: string;
  hooks?: Array<{ type: string; command?: string; timeout?: number; async?: boolean }>;
}

type Settings = Record<string, unknown> & { hooks?: Record<string, HookGroup[]> };

const DAY_SECONDS = 24 * 60 * 60;

const HOOK_OPTIONS: Record<string, { timeout?: number; async?: boolean }> = {
  SessionStart: { timeout: 5 },
  UserPromptSubmit: { timeout: 5 },
  // Held open until the user answers here or in the terminal
  PermissionRequest: { timeout: DAY_SECONDS },
  PostToolUse: { timeout: 5, async: true },
  PostToolUseFailure: { timeout: 5, async: true },
  Stop: { timeout: 5 },
  StopFailure: { timeout: 5 },
  Interrupt: { timeout: 1 },
  SessionEnd: { timeout: 1 }
};

/** Adds VibeTree's hooks to Claude Code's user settings, and takes them out again */
export class ClaudeConnection {
  constructor(
    private readonly homeDir: string,
    private readonly configDir = process.env.CLAUDE_CONFIG_DIR || path.join(homeDir, '.claude')
  ) {}

  async status(): Promise<AgentConnection> {
    const { hooks = {} } = await this.read();
    return {
      agent: 'claude',
      connected: Object.keys(HOOK_OPTIONS).every((event) =>
        hooks[event]?.some((group) => this.isOurs(group))
      ),
      configPath: this.settingsPath
    };
  }

  async connect(): Promise<AgentConnection> {
    const settings = this.withoutOurHooks(await this.read());
    await installReporter(this.homeDir);

    const hooks = { ...settings.hooks };
    for (const [event, options] of Object.entries(HOOK_OPTIONS)) {
      hooks[event] = [
        ...(hooks[event] ?? []),
        { hooks: [{ type: 'command', command: this.command, ...options }] }
      ];
    }
    await this.write({ ...settings, hooks });
    return this.status();
  }

  async disconnect(): Promise<AgentConnection> {
    const settings = await this.read();
    if (settings.hooks) await this.write(this.withoutOurHooks(settings));
    return this.status();
  }

  private get settingsPath(): string {
    return path.join(this.configDir, 'settings.json');
  }

  private get command(): string {
    return `sh ${escapeShellPath(reporterScript(this.homeDir))} claude`;
  }

  private isOurs(group: HookGroup): boolean {
    return group.hooks?.some(({ command }) => command === this.command) ?? false;
  }

  private withoutOurHooks(settings: Settings): Settings {
    const { hooks, ...rest } = settings;
    const remaining = Object.entries(hooks ?? {})
      .map(([event, groups]) => [event, groups.filter((group) => !this.isOurs(group))] as const)
      .filter(([, groups]) => groups.length > 0);
    return remaining.length > 0 ? { ...rest, hooks: Object.fromEntries(remaining) } : rest;
  }

  private async read(): Promise<Settings> {
    let content: string;
    try {
      content = await fs.readFile(this.settingsPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw error;
    }
    try {
      return JSON.parse(content) as Settings;
    } catch {
      throw new Error(`${this.settingsPath} is not valid JSON, so VibeTree left it unchanged`);
    }
  }

  private async write(settings: Settings): Promise<void> {
    await fs.mkdir(this.configDir, { recursive: true });
    // Follow symlinks so a settings file kept in a dotfiles repo stays linked
    const target = await fs.realpath(this.settingsPath).catch(() => this.settingsPath);
    const temporary = `${target}.vibetree-tmp`;
    const mode = await fs.stat(target).then(
      (stats) => stats.mode,
      () => 0o600
    );
    await fs.writeFile(temporary, `${JSON.stringify(settings, null, 2)}\n`, { mode });
    await fs.rename(temporary, target);
  }
}
