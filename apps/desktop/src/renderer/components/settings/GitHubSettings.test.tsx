import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { GitHubStatus } from '@vibetree/core';
import type { TerminalProps } from '@vibetree/ui';
import { backend } from '../../services/backend';
import { GitHubSettings } from './GitHubSettings';

vi.mock('@vibetree/ui', async (load) => {
  const { useEffect } = await import('react');
  return {
    ...(await load<object>()),
    Terminal: ({ onReady }: TerminalProps) => {
      useEffect(() => {
        onReady?.({ cols: 80, rows: 24, write: vi.fn(), writeln: vi.fn() } as never);
      }, []);
      return <div>sign-in terminal</div>;
    }
  };
});

const signedOut: GitHubStatus = { cli: 'ready', accounts: [] };
const signedIn: GitHubStatus = {
  cli: 'ready',
  accounts: [{ host: 'github.com', login: 'octocat', state: 'signed-in' }]
};
let exit: () => void;

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(backend.github, 'status').mockResolvedValue(signedOut);
  vi.spyOn(backend.shell, 'start').mockResolvedValue({ success: true, processId: 'p1' });
  vi.spyOn(backend.shell, 'write').mockResolvedValue({ success: true });
  vi.spyOn(backend.shell, 'terminate').mockResolvedValue({ success: true });
  vi.spyOn(backend.shell, 'onOutput').mockReturnValue(() => {});
  vi.spyOn(backend.shell, 'onExit').mockImplementation((_id, callback) => {
    exit = () => callback(0);
    return () => {};
  });
  window.electronAPI.app.getInfo = async () => ({ version: '1.2.3', homeDir: '/home/sam' });
});

const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));

const openSignIn = async () => {
  await act(async () => void render(<GitHubSettings theme="light" />));
  await click('Sign in');
};

it('signs in through the CLI and then shows the account', async () => {
  await openSignIn();
  expect(backend.shell.start).toHaveBeenCalledWith('/home/sam', 80, 24, true, 'github-sign-in');
  expect(backend.shell.write).toHaveBeenCalledWith('p1', 'gh auth login; exit\r');

  vi.mocked(backend.github.status).mockResolvedValue(signedIn);
  await act(async () => exit());
  expect(screen.getByText('octocat')).toBeInTheDocument();
  expect(screen.queryByText('sign-in terminal')).toBeNull();
  expect(backend.shell.terminate).not.toHaveBeenCalled();
});

it('keeps the terminal readable when signing in failed, and stops it on close', async () => {
  await openSignIn();
  await act(async () => exit());
  expect(screen.getByText('sign-in terminal')).toBeInTheDocument();
  await click('Close');
  expect(screen.queryByText('sign-in terminal')).toBeNull();
});

it('stops a sign-in that is closed halfway', async () => {
  await openSignIn();
  await click('Close');
  expect(backend.shell.terminate).toHaveBeenCalledWith('p1');
});
