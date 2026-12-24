import { describe, it, expect } from 'vitest';
import { AgentActivityMonitor, stripAnsi } from './agent-activity';

const ESC = String.fromCharCode(0x1b);
const BEL = String.fromCharCode(0x07);

describe('stripAnsi', () => {
  it('removes CSI sequences and control characters', () => {
    expect(stripAnsi(`${ESC}[31mred${ESC}[0m`)).toBe('red');
    expect(stripAnsi(`${ESC}]0;title${BEL}text`)).toBe('text');
    expect(stripAnsi('plain')).toBe('plain');
  });

  it('keeps words apart when the cursor moves between them', () => {
    expect(stripAnsi(`Yes,${ESC}[12GI${ESC}[1Ctrust`)).toBe('Yes, I trust');
  });
});

describe('AgentActivityMonitor', () => {
  it('fires completed only after user input marked the session working', () => {
    const monitor = new AgentActivityMonitor();

    // Replayed scrollback with a completion hint must not fire
    expect(monitor.processOutput('press ↵ send')).toBeNull();

    monitor.markUserInput();
    expect(monitor.processOutput('press ↵ send')).toBe('completed');
  });

  it('fires question when the CLI asks for confirmation', () => {
    const monitor = new AgentActivityMonitor();
    monitor.markUserInput();
    expect(monitor.processOutput('Do you want to proceed? [y/N]')).toBe('question');
  });

  it.each([
    [
      'the highlighted answer',
      `${ESC}[2G${ESC}[38;5;153m❯${ESC}[4G${ESC}[38;5;246m1.${ESC}[7G${ESC}[38;5;153mYes,${ESC}[12GI${ESC}[14Gtrust${ESC}[39m`
    ],
    [
      'the key hints',
      `${ESC}[2GEnter${ESC}[8Gto${ESC}[11Gconfirm${ESC}[19G·${ESC}[21GEsc${ESC}[25Gto${ESC}[28Gcancel`
    ]
  ])('fires question when Claude Code asks about a new folder, from %s', (_part, output) => {
    const monitor = new AgentActivityMonitor();
    monitor.markUserInput();
    expect(monitor.processOutput(`${ESC}[2GQuick${ESC}[8Gsafety${ESC}[15Gcheck:`)).toBeNull();
    expect(monitor.processOutput(output)).toBe('question');
  });

  it('fires only once per prompt', () => {
    const monitor = new AgentActivityMonitor();
    monitor.markUserInput();
    expect(monitor.processOutput('↵ send')).toBe('completed');
    // Redraws of the same completed prompt stay silent
    expect(monitor.processOutput('other output')).toBeNull();
    expect(monitor.processOutput('↵ send')).toBeNull();

    // The next prompt re-arms it
    monitor.markUserInput();
    expect(monitor.processOutput('↵ send')).toBe('completed');
  });

  it('prioritizes question over completion in the same chunk', () => {
    const monitor = new AgentActivityMonitor();
    monitor.markUserInput();
    expect(monitor.processOutput('Do you want to proceed? [y/N]\n↵ send')).toBe('question');
  });

  it('ignores ANSI-decorated noise', () => {
    const monitor = new AgentActivityMonitor();
    monitor.markUserInput();
    expect(monitor.processOutput(`${ESC}[2K${ESC}[1G`)).toBeNull();
    expect(monitor.processOutput(`${ESC}[32m↵ send${ESC}[0m`)).toBe('completed');
  });
});
