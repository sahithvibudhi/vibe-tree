import { describe, expect, it } from 'vitest';
import { agentCommand } from './catalog';

describe('agentCommand', () => {
  it.each([
    [
      'claude',
      `CLAUDE_CODE_ENABLE_TODO_TOOLS=1 claude "$(cat /p)"`,
      `CLAUDE_CODE_ENABLE_TODO_TOOLS=1 claude --continue "$(cat /p)"`
    ],
    [
      'codex',
      `codex -c tools.update_plan.enabled=true "$(cat /p)"`,
      `codex -c tools.update_plan.enabled=true resume --last "$(cat /p)"`
    ],
    ['opencode', `opencode --prompt "$(cat /p)"`, `opencode --continue --prompt "$(cat /p)"`],
    ['pi', `pi "$(cat /p)"`, `pi --continue "$(cat /p)"`]
  ] as const)('starts and resumes %s', (kind, start, resume) => {
    expect(agentCommand(kind, 'start', '/p', 'darwin')).toBe(start);
    expect(agentCommand(kind, 'resume', '/p', 'linux')).toBe(resume);
  });

  it('quotes a prompt file whose path has spaces', () => {
    expect(agentCommand('pi', 'start', '/Application Support/p', 'darwin')).toMatch(
      /^pi "\$\(cat (['"])\/Application Support\/p\1\)"$/
    );
  });

  it('uses PowerShell syntax on Windows', () => {
    expect(agentCommand('claude', 'start', "C:\\it's\\p.txt", 'win32')).toBe(
      `$env:CLAUDE_CODE_ENABLE_TODO_TOOLS='1'; claude "$(Get-Content -Raw -LiteralPath 'C:\\it''s\\p.txt')"`
    );
  });
});
