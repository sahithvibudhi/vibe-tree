import type { ConfigPart } from './AgentConnector';
import { readConfigFile, readJsonConfig, writeConfigFile, writeJsonConfig } from './config-file';
import { MCP_SERVER_NAME } from './mcp';
import { mcpScript } from './reporter';

interface ClaudeState {
  mcpServers: Record<string, object>;
}

interface ClaudeSettings {
  permissions: { allow?: string[] };
}

const CLAUDE_PERMISSION = `mcp__${MCP_SERVER_NAME}`;

/** Adds VibeTree's tools to Claude Code, and allows them so handoffs never wait for approval */
export class ClaudeMcpConfig implements ConfigPart {
  constructor(
    private readonly homeDir: string,
    private readonly statePath: string,
    private readonly settingsPath: string
  ) {}

  async isInstalled(): Promise<boolean> {
    const { mcpServers = {} } = await readJsonConfig<ClaudeState>(this.statePath);
    const { permissions } = await readJsonConfig<ClaudeSettings>(this.settingsPath);
    return (
      MCP_SERVER_NAME in mcpServers && (permissions?.allow?.includes(CLAUDE_PERMISSION) ?? false)
    );
  }

  async install(): Promise<void> {
    const state = await readJsonConfig<ClaudeState>(this.statePath);
    const server = {
      type: 'stdio',
      command: 'sh',
      args: [mcpScript(this.homeDir), 'claude'],
      alwaysLoad: true
    };
    await writeJsonConfig(this.statePath, {
      ...state,
      mcpServers: { ...state.mcpServers, [MCP_SERVER_NAME]: server }
    });

    const settings = await readJsonConfig<ClaudeSettings>(this.settingsPath);
    const allow = [...new Set([...(settings.permissions?.allow ?? []), CLAUDE_PERMISSION])];
    await writeJsonConfig(this.settingsPath, {
      ...settings,
      permissions: { ...settings.permissions, allow }
    });
  }

  async remove(): Promise<void> {
    const { mcpServers = {}, ...state } = await readJsonConfig<ClaudeState>(this.statePath);
    if (MCP_SERVER_NAME in mcpServers) {
      const { [MCP_SERVER_NAME]: _, ...others } = mcpServers;
      const kept = Object.keys(others).length > 0 ? { mcpServers: others } : {};
      await writeJsonConfig(this.statePath, { ...state, ...kept });
    }

    const settings = await readJsonConfig<ClaudeSettings>(this.settingsPath);
    const { permissions, ...rest } = settings;
    if (!permissions?.allow?.includes(CLAUDE_PERMISSION)) return;
    const { allow, ...otherPermissions } = permissions;
    const keptAllow = allow.filter((rule) => rule !== CLAUDE_PERMISSION);
    const keptPermissions = {
      ...otherPermissions,
      ...(keptAllow.length > 0 && { allow: keptAllow })
    };
    await writeJsonConfig(this.settingsPath, {
      ...rest,
      ...(Object.keys(keptPermissions).length > 0 && { permissions: keptPermissions })
    });
  }
}

/** Our table and any Codex has nested under it, up to the next table, comment or blank line */
const CODEX_TABLES = new RegExp(
  `\\n?^\\[mcp_servers\\.${MCP_SERVER_NAME}(\\.[^\\]]*)?\\][^\\n]*\\n?([^\\[#\\s][^\\n]*(\\n|$))*`,
  'gm'
);

/** Adds VibeTree's tools to Codex as a table of its own in config.toml */
export class CodexMcpConfig implements ConfigPart {
  constructor(
    private readonly homeDir: string,
    private readonly configPath: string
  ) {}

  async isInstalled(): Promise<boolean> {
    return (await this.read()).search(CODEX_TABLES) !== -1;
  }

  async install(): Promise<void> {
    const others = (await this.read()).replace(CODEX_TABLES, '');
    const separator = others && !others.endsWith('\n') ? '\n\n' : others ? '\n' : '';
    // JSON strings and string arrays are valid TOML
    const table = [
      `[mcp_servers.${MCP_SERVER_NAME}]`,
      'command = "sh"',
      `args = ${JSON.stringify([mcpScript(this.homeDir), 'codex'])}`,
      'env_vars = ["VIBETREE_REPORT_URL", "VIBETREE_REPORT_TOKEN"]',
      'default_tools_approval_mode = "approve"'
    ];
    await writeConfigFile(this.configPath, `${others}${separator}${table.join('\n')}\n`);
  }

  async remove(): Promise<void> {
    const content = await this.read();
    const others = content.replace(CODEX_TABLES, '');
    if (others !== content) await writeConfigFile(this.configPath, others);
  }

  private async read(): Promise<string> {
    return (await readConfigFile(this.configPath)) ?? '';
  }
}
