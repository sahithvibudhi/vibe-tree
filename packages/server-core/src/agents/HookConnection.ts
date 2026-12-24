import { escapeShellPath, type AgentConnection, type AgentKind } from '@vibetree/core';
import { readConfigFile, writeConfigFile } from './config-file';
import type { AgentConnector } from './connector';
import { installReporter, reporterScript } from './reporter';

export interface HookOptions {
  /** In seconds */
  timeout?: number;
  async?: boolean;
  statusMessage?: string;
}

interface HookGroup {
  matcher?: string;
  hooks?: Array<{ type: string; command?: string } & HookOptions>;
}

type Settings = Record<string, unknown> & { hooks?: Record<string, HookGroup[]> };

/** Adds VibeTree's hooks to an agent's JSON settings, and takes them out again */
export class HookConnection implements AgentConnector {
  constructor(
    private readonly agent: AgentKind,
    private readonly homeDir: string,
    private readonly configPath: string,
    private readonly events: Record<string, HookOptions>
  ) {}

  async status(): Promise<AgentConnection> {
    const { hooks = {} } = await this.read();
    return {
      agent: this.agent,
      connected: Object.keys(this.events).every((event) =>
        hooks[event]?.some((group) => this.isOurs(group))
      ),
      configPath: this.configPath
    };
  }

  async connect(): Promise<AgentConnection> {
    const settings = this.withoutOurHooks(await this.read());
    await installReporter(this.homeDir);

    const hooks = { ...settings.hooks };
    for (const [event, options] of Object.entries(this.events)) {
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

  async refresh(): Promise<void> {
    const groups = Object.values((await this.read()).hooks ?? {}).flat();
    if (groups.some((group) => this.isOurs(group))) await this.connect();
  }

  private get command(): string {
    return `sh ${escapeShellPath(reporterScript(this.homeDir))} ${this.agent}`;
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
    const content = await readConfigFile(this.configPath);
    if (content === null) return {};
    try {
      return JSON.parse(content) as Settings;
    } catch {
      throw new Error(`${this.configPath} is not valid JSON, so VibeTree left it unchanged`);
    }
  }

  private write(settings: Settings): Promise<void> {
    return writeConfigFile(this.configPath, `${JSON.stringify(settings, null, 2)}\n`);
  }
}
