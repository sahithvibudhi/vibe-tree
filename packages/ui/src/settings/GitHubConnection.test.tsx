import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { GitHubAccount, GitHubStatus } from '@vibetree/core';
import { GitHubConnection } from './GitHubConnection';

function show(status: GitHubStatus | null, error?: string) {
  const actions = { onCheck: vi.fn(), onSignIn: vi.fn(), openUrl: vi.fn() };
  render(<GitHubConnection status={status} error={error} checking={false} {...actions} />);
  return actions;
}

const account = (state: GitHubAccount['state'], login?: string): GitHubStatus => ({
  cli: 'ready',
  accounts: [{ host: 'github.com', login, state }]
});
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('names the account that is signed in', () => {
  const { onCheck } = show(account('signed-in', 'octocat'));
  expect(screen.getByText('octocat')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Signed in');
  click('Check again');
  expect(onCheck).toHaveBeenCalled();
});

it('signs in, or again on the host that turned the account down', () => {
  const first = show({ cli: 'ready', accounts: [] });
  click('Sign in');
  expect(first.onSignIn).toHaveBeenCalledWith();

  const again = show(account('rejected'));
  click('Sign in again');
  expect(again.onSignIn).toHaveBeenCalledWith('github.com');
});

it('does not ask to sign in again when GitHub cannot be reached', () => {
  show(account('unreachable', 'octocat'));
  expect(screen.getByRole('status')).toHaveTextContent('Not reached');
  expect(screen.getByRole('button')).toHaveTextContent('Check again');
});

it.each([
  ['missing', 'Install'],
  ['outdated', 'Update']
] as const)('leads to the CLI when it is %s', (cli, action) => {
  const { openUrl } = show({ cli, accounts: [] });
  click(action);
  expect(openUrl).toHaveBeenCalledWith('https://cli.github.com');
});

it('says why it could not check', () => {
  show(null, 'config is broken');
  expect(screen.getByText('config is broken')).toBeInTheDocument();
});
