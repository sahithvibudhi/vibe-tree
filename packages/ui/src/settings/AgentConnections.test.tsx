import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { AgentConnection, KnownAgent } from '@vibetree/core';
import { AgentConnections } from './AgentConnections';

const codex: KnownAgent = {
  kind: 'codex',
  name: 'Codex',
  installed: true,
  installUrl: 'https://codex.example'
};
const configPath = '/home/sam/.codex/hooks.json';

function show(agent: KnownAgent, connection: Omit<AgentConnection, 'agent' | 'configPath'>) {
  const actions = {
    connect: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
    openUrl: vi.fn()
  };
  const view = (state: typeof connection) => (
    <AgentConnections
      agents={[agent]}
      connections={[{ agent: agent.kind, configPath, ...state }]}
      {...actions}
    />
  );
  const { rerender } = render(view(connection));
  return { ...actions, now: (state: typeof connection) => rerender(view(state)) };
}

const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));

it('disconnects a connected agent and names the file it changed', async () => {
  const { disconnect } = show(codex, { connected: true });
  expect(screen.getByRole('status')).toHaveTextContent('Connected');
  expect(screen.getByText('~/.codex/hooks.json')).toBeInTheDocument();
  await click('Disconnect Codex');
  expect(disconnect).toHaveBeenCalledWith('codex');
});

it('connects an agent, and says when that fails', async () => {
  const { connect, now } = show(codex, { connected: false });
  connect.mockRejectedValueOnce(new Error('Read-only file'));
  await click('Connect Codex');
  expect(screen.getByRole('alert')).toHaveTextContent('Read-only file');

  await click('Connect Codex');
  now({ connected: true });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText(/trust the hooks/)).toBeInTheDocument();
});

it('explains a broken connection and repairs it', async () => {
  const { connect } = show(codex, { connected: false, problem: 'It did not reach VibeTree' });
  expect(screen.getByRole('status')).toHaveTextContent('Needs repair');
  expect(screen.getByText('It did not reach VibeTree')).toBeInTheDocument();
  await click('Repair Codex');
  expect(connect).toHaveBeenCalledWith('codex');
});

it('leads to the install page of a missing agent', async () => {
  const { openUrl } = show({ ...codex, installed: false }, { connected: false });
  expect(screen.getByRole('status')).toHaveTextContent('Not installed');
  await click('Install Codex');
  expect(openUrl).toHaveBeenCalledWith('https://codex.example');
});
