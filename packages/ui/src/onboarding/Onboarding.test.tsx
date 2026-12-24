import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Onboarding, type OnboardingProps } from './Onboarding';

const agents: OnboardingProps['data']['agents'] = [
  { kind: 'claude', name: 'Claude Code', installed: true },
  { kind: 'codex', name: 'Codex', installed: true },
  { kind: 'pi', name: 'Pi', installed: false }
];

function show(data: Partial<OnboardingProps['data']> = {}) {
  const props = {
    data: {
      agents,
      connections: [
        { agent: 'claude', connected: false, configPath: '/home/sam/.claude/settings.json' },
        { agent: 'codex', connected: false, configPath: '/home/sam/.codex/config.toml' }
      ],
      projects: [{ path: '/code/web', name: 'web' }],
      ...data
    } satisfies OnboardingProps['data'],
    actions: { connectAgent: vi.fn(async () => {}), create: vi.fn(async () => []) },
    pickFolder: vi.fn<OnboardingProps['pickFolder']>(async () => '/code/api'),
    onProject: vi.fn(),
    onDone: vi.fn()
  };
  render(<Onboarding {...props} />);
  return props;
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Onboarding', () => {
  it('connects the agents left on, opens a project and starts the first task', async () => {
    const { actions, onProject, onDone } = show();
    expect(screen.getByText('~/.claude/settings.json')).toBeInTheDocument();
    expect(screen.queryByText('Pi')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: /Claude Code/ }));
    click('Connect');

    fireEvent.click(await screen.findByRole('button', { name: /web/ }));
    expect(actions.connectAgent.mock.calls).toEqual([['codex']]);
    expect(onProject).toHaveBeenCalledWith('/code/web');

    expect(screen.getByRole('button', { name: 'Start task' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('First task'), { target: { value: ' Fix login ' } });
    click('Start task');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(actions.create).toHaveBeenCalledWith([
      { title: 'Fix login', projectPath: '/code/web', agent: 'codex', start: true }
    ]);
  });

  it('stays on the agents when one cannot be connected', async () => {
    const { actions } = show();
    actions.connectAgent.mockRejectedValueOnce(new Error('Settings are read-only'));
    click('Connect');
    expect(await screen.findByRole('alert')).toHaveTextContent('Settings are read-only');
    expect(screen.getByRole('switch', { name: /Codex/ })).toBeInTheDocument();
  });

  it('changes no settings when skipped', () => {
    const { actions, onDone } = show();
    click('Not now');
    click('Not now');
    expect(actions.connectAgent).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalled();
  });

  it('opens another folder, and stays put when that is cancelled', async () => {
    const { pickFolder, onProject } = show();
    click('Not now');
    pickFolder.mockResolvedValueOnce(undefined);
    click('Choose a folder');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Choose a folder' })).toBeEnabled()
    );
    expect(onProject).not.toHaveBeenCalled();

    click('Choose a folder');
    expect(await screen.findByLabelText('First task')).toBeInTheDocument();
    expect(onProject).toHaveBeenCalledWith('/code/api');
  });

  it('saves the task when no agent is installed', async () => {
    const { actions } = show({ agents: [agents[2]] });
    click('Continue');
    fireEvent.click(await screen.findByRole('button', { name: /web/ }));
    fireEvent.change(screen.getByLabelText('First task'), { target: { value: 'Fix login' } });
    click('Save task');
    await waitFor(() =>
      expect(actions.create).toHaveBeenCalledWith([expect.objectContaining({ start: false })])
    );
  });
});
