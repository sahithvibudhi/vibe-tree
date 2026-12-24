import { escapeShellPath, type AgentKind } from '@vibetree/core';

export interface AgentCli {
  kind: AgentKind;
  name: string;
  command: string;
  installUrl: string;
  /** Arguments that open the agent with a first prompt */
  start: (prompt: string) => string;
  /** Arguments that pick up the folder's last conversation with a new prompt */
  resume: (prompt: string) => string;
}

export const AGENT_CLIS: AgentCli[] = [
  {
    kind: 'claude',
    name: 'Claude Code',
    command: 'claude',
    installUrl: 'https://code.claude.com/docs/en/setup',
    start: (prompt) => prompt,
    resume: (prompt) => `--continue ${prompt}`
  },
  {
    kind: 'codex',
    name: 'Codex',
    command: 'codex',
    installUrl: 'https://developers.openai.com/codex/cli/',
    start: (prompt) => prompt,
    resume: (prompt) => `resume --last ${prompt}`
  },
  {
    kind: 'opencode',
    name: 'OpenCode',
    command: 'opencode',
    installUrl: 'https://opencode.ai/docs',
    start: (prompt) => `--prompt ${prompt}`,
    resume: (prompt) => `--continue --prompt ${prompt}`
  },
  {
    kind: 'pi',
    name: 'Pi',
    command: 'pi',
    installUrl: 'https://pi.dev',
    start: (prompt) => prompt,
    resume: (prompt) => `--continue ${prompt}`
  }
];

/**
 * The shell command that runs an agent. The prompt is read from a file, so its
 * quotes and newlines never reach the command line.
 */
export function agentCommand(
  kind: AgentKind,
  mode: 'start' | 'resume',
  promptFile: string,
  platform: NodeJS.Platform = process.platform
): string {
  const cli = AGENT_CLIS.find((candidate) => candidate.kind === kind);
  if (!cli) throw new Error(`Unknown agent: ${kind}`);
  const read =
    platform === 'win32'
      ? `Get-Content -Raw -LiteralPath '${promptFile.replace(/'/g, "''")}'`
      : `cat ${escapeShellPath(promptFile)}`;
  return `${cli.command} ${cli[mode](`"$(${read})"`)}`;
}
