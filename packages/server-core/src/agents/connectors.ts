import path from 'path';
import type { AgentKind } from '@vibetree/core';
import { AgentConnector } from './AgentConnector';
import { HookConfig, type HookEvent } from './hook-config';
import { ClaudeMcpConfig, CodexMcpConfig } from './mcp-config';
import { openCodePlugin } from './opencode-plugin';
import { OwnFile } from './OwnFile';
import { piExtension } from './pi-extension';
import { SKILL } from './skill';
import { readAgentVersion } from './version';

const DAY_SECONDS = 24 * 60 * 60;

const CLAUDE_HOOKS: Record<string, HookEvent> = {
  SessionStart: { timeout: 5 },
  UserPromptSubmit: { timeout: 5 },
  // Held open until the user answers here or in the terminal
  PermissionRequest: { timeout: DAY_SECONDS },
  PostToolUse: { timeout: 5, async: true },
  PostToolUseFailure: { timeout: 5, async: true },
  Stop: { timeout: 5 },
  StopFailure: { timeout: 5, since: '2.1.78' },
  Interrupt: { timeout: 1, since: '2.1.335' },
  SessionEnd: { timeout: 1 }
};

const CODEX_HOOKS: Record<string, HookEvent> = {
  SessionStart: { timeout: 5 },
  UserPromptSubmit: { timeout: 5 },
  PermissionRequest: {
    timeout: DAY_SECONDS,
    statusMessage: 'Waiting for your answer in VibeTree'
  },
  PostToolUse: { timeout: 5, async: true },
  Stop: { timeout: 5 },
  Interrupt: { timeout: 1 },
  SessionEnd: { timeout: 1 }
};

/** Where each agent keeps its user configuration, honoring its own override */
export function createConnectors(
  homeDir: string,
  env: NodeJS.ProcessEnv = process.env,
  readVersion = readAgentVersion
): Record<AgentKind, AgentConnector> {
  const claudeDir = env.CLAUDE_CONFIG_DIR || path.join(homeDir, '.claude');
  const claudeSettings = path.join(claudeDir, 'settings.json');
  const claudeState = path.join(env.CLAUDE_CONFIG_DIR || homeDir, '.claude.json');
  const codexDir = env.CODEX_HOME || path.join(homeDir, '.codex');
  const codexHooks = path.join(codexDir, 'hooks.json');
  const openCodeDir = path.join(env.XDG_CONFIG_HOME || path.join(homeDir, '.config'), 'opencode');
  const openCodeFile = path.join(openCodeDir, 'plugins', 'vibetree.js');
  const piDir = env.PI_CODING_AGENT_DIR || path.join(homeDir, '.pi', 'agent');
  const piFile = path.join(piDir, 'extensions', 'vibetree.js');

  const skill = (configDir: string) =>
    new OwnFile(path.join(configDir, 'skills', 'vibetree', 'SKILL.md'), SKILL, true);

  return {
    claude: new AgentConnector('claude', claudeSettings, [
      new HookConfig('claude', homeDir, claudeSettings, CLAUDE_HOOKS, () => readVersion('claude')),
      new ClaudeMcpConfig(homeDir, claudeState, claudeSettings),
      skill(claudeDir)
    ]),
    codex: new AgentConnector('codex', codexHooks, [
      new HookConfig('codex', homeDir, codexHooks, CODEX_HOOKS),
      new CodexMcpConfig(homeDir, path.join(codexDir, 'config.toml')),
      skill(codexDir)
    ]),
    opencode: new AgentConnector('opencode', openCodeFile, [
      new OwnFile(openCodeFile, openCodePlugin(homeDir)),
      skill(openCodeDir)
    ]),
    pi: new AgentConnector('pi', piFile, [new OwnFile(piFile, piExtension(homeDir)), skill(piDir)])
  };
}
