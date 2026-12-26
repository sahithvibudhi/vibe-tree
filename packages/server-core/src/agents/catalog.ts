import { escapeShellPath, type AgentKind } from '@vibetree/core';

export interface AgentCli {
  kind: AgentKind;
  name: string;
  command: string;
  installUrl: string;
  /** Turns on the step list, which newer models leave out by default */
  stepList?: { env?: Record<string, string>; options?: string };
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
    stepList: { env: { CLAUDE_CODE_ENABLE_TODO_TOOLS: '1' } },
    start: (prompt) => prompt,
    resume: (prompt) => `--continue ${prompt}`
  },
  {
    kind: 'codex',
    name: 'Codex',
    command: 'codex',
    installUrl: 'https://developers.openai.com/codex/cli/',
    stepList: { options: '-c tools.update_plan.enabled=true' },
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
  const isWindows = platform === 'win32';
  const { env = {}, options } = cli.stepList ?? {};
  const variables = Object.entries(env).map(([name, value]) =>
    isWindows ? `$env:${name}='${value}';` : `${name}=${value}`
  );
  const read = isWindows
    ? `Get-Content -Raw -LiteralPath '${promptFile.replace(/'/g, "''")}'`
    : `cat ${escapeShellPath(promptFile)}`;
  const args = cli[mode](`"$(${read})"`);
  return [...variables, cli.command, options, args].filter(Boolean).join(' ');
}
