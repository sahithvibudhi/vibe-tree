import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { KnownAgent } from '@vibetree/core';
import { HomeScreen } from './HomeScreen';

const detect = vi.fn<() => Promise<KnownAgent[]>>();

beforeEach(() => {
  detect.mockReset();
  window.electronAPI.agents = { detect };
});

describe('HomeScreen', () => {
  it('shows which agents are on this computer', async () => {
    detect.mockResolvedValue([
      { name: 'Claude Code', command: 'claude', installed: true },
      { name: 'Codex', command: 'codex', installed: false }
    ]);

    render(<HomeScreen onOpenWorktrees={vi.fn()} />);

    const [claude, codex] = await screen.findAllByRole('listitem');
    expect(within(claude).getByText('Installed')).toBeInTheDocument();
    expect(within(codex).getByText('Not found')).toBeInTheDocument();
  });

  it('suggests installing an agent when none is found', async () => {
    detect.mockResolvedValue([{ name: 'Pi', command: 'pi', installed: false }]);

    render(<HomeScreen onOpenWorktrees={vi.fn()} />);

    expect(await screen.findByText(/Install one/)).toBeInTheDocument();
  });

  it('stays usable when detection fails', async () => {
    detect.mockRejectedValue(new Error('no handler'));
    const onOpenWorktrees = vi.fn();

    render(<HomeScreen onOpenWorktrees={onOpenWorktrees} />);
    await screen.findByText(/Install one/);
    await userEvent.click(screen.getByRole('button', { name: 'Open Worktrees' }));

    expect(onOpenWorktrees).toHaveBeenCalledOnce();
  });
});
