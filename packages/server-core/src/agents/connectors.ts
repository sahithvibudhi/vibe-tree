import path from 'path';
import type { AgentKind } from '@vibetree/core';
import type { AgentConnector } from './connector';
import { HookConnection, type HookOptions } from './HookConnection';

const DAY_SECONDS = 24 * 60 * 60;

const CLAUDE_HOOKS: Record<string, HookOptions> = {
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

/** Where each agent keeps its user configuration, honoring its own override */
export function createConnectors(
  homeDir: string,
  env: NodeJS.ProcessEnv = process.env
): Partial<Record<AgentKind, AgentConnector>> {
  const claudeDir = env.CLAUDE_CONFIG_DIR || path.join(homeDir, '.claude');
  return {
    claude: new HookConnection(
      'claude',
      homeDir,
      path.join(claudeDir, 'settings.json'),
      CLAUDE_HOOKS
    )
  };
}
