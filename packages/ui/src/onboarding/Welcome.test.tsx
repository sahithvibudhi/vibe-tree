import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Welcome, type WelcomeProps } from './Welcome';

const agents: WelcomeProps['data']['agents'] = [
  { kind: 'claude', name: 'Claude Code', installed: true, installUrl: '' },
  { kind: 'codex', name: 'Codex', installed: true, installUrl: '' },
  { kind: 'pi', name: 'Pi', installed: false, installUrl: '' }
];

const connections: WelcomeProps['data']['connections'] = [
  { agent: 'claude', connected: false, configPath: '/home/sam/.claude/settings.json' },
  { agent: 'codex', connected: false, configPath: '/home/sam/.codex/config.toml' }
];

function show(overrides: Partial<WelcomeProps> = {}) {
  const props = {
    firstRun: true,
    data: { agents, connections },
    actions: { connectAgent: vi.fn(async () => {}), create: vi.fn(async () => []) },
    recentProjects: [{ path: '/home/sam/code/web', name: 'web', lastOpened: Date.now() }],
    pickFolder: vi.fn<WelcomeProps['pickFolder']>(async () => '/code/api'),
    openProject: vi.fn<WelcomeProps['openProject']>(async () => {}),
    forgetProject: vi.fn(),
    onDone: vi.fn(),
    ...overrides
  };
  const { rerender } = render(<Welcome {...props} />);
  return {
    ...props,
    opened: (projectPath: string) => rerender(<Welcome {...props} projectPath={projectPath} />)
  };
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Welcome, on the first run', () => {
  it('connects the agents left on, opens a project and starts the first task', async () => {
    const { actions, openProject, opened, onDone } = show();
    expect(screen.getByText('~/.claude/settings.json')).toBeInTheDocument();
    expect(screen.queryByText('Pi')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: /Claude Code/ }));
    click('Connect');

    fireEvent.click(await screen.findByRole('button', { name: /^web/ }));
    expect(actions.connectAgent.mock.calls).toEqual([['codex']]);
    await waitFor(() => expect(openProject).toHaveBeenCalledWith('/home/sam/code/web'));
    opened('/home/sam/code/web');

    expect(screen.getByRole('button', { name: 'Start task' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('First task'), { target: { value: ' Fix login ' } });
    click('Start task');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(actions.create).toHaveBeenCalledWith([
      { title: 'Fix login', projectPath: '/home/sam/code/web', agent: 'codex', start: true }
    ]);
  });

  it('stays on the agents when one cannot be connected, and retries only that one', async () => {
    const { actions } = show();
    actions.connectAgent.mockResolvedValueOnce();
    actions.connectAgent.mockRejectedValueOnce(new Error('Settings are read-only'));
    click('Connect');
    expect(await screen.findByRole('alert')).toHaveTextContent('Settings are read-only');
    click('Connect');
    await screen.findByRole('heading', { name: 'Open a project' });
    expect(actions.connectAgent.mock.calls).toEqual([['claude'], ['codex'], ['codex']]);
  });

  it('changes no settings and starts nothing when skipped', () => {
    const { actions, opened, onDone } = show();
    click('Not now');
    opened('/code/api');
    click('Not now');
    expect(actions.connectAgent).not.toHaveBeenCalled();
    expect(actions.create).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalled();
  });

  it('saves the task when no agent is installed', async () => {
    const { actions, opened } = show({ data: { agents: [agents[2]], connections: [] } });
    click('Continue');
    await screen.findByRole('heading', { name: 'Open a project' });
    opened('/code/api');
    fireEvent.change(screen.getByLabelText('First task'), { target: { value: 'Fix login' } });
    click('Save task');
    await waitFor(() =>
      expect(actions.create).toHaveBeenCalledWith([expect.objectContaining({ start: false })])
    );
  });
});

describe('Welcome, after the first run', () => {
  it('starts with the projects', () => {
    show({ firstRun: false });
    expect(screen.getByRole('heading', { name: 'Open a project' })).toBeInTheDocument();
    expect(screen.queryByText(/of 3/)).not.toBeInTheDocument();
  });

  it('opens a folder, and stays put when that is cancelled', async () => {
    const { pickFolder, openProject } = show({ firstRun: false });
    pickFolder.mockResolvedValueOnce(undefined);
    click('Open Project Folder');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Open Project Folder' })).toBeEnabled()
    );
    expect(openProject).not.toHaveBeenCalled();

    click('Open Project Folder');
    await waitFor(() => expect(openProject).toHaveBeenCalledWith('/code/api'));
  });

  it('says why a folder cannot be opened', async () => {
    const { openProject } = show({ firstRun: false });
    openProject.mockRejectedValueOnce(new Error('Could not open api: Not a git repository'));
    click('Open Project Folder');
    expect(await screen.findByRole('alert')).toHaveTextContent('Not a git repository');
  });

  it('removes a recent project without opening it', () => {
    const { forgetProject, openProject } = show({ firstRun: false });
    click('Remove web from recent projects');
    expect(forgetProject).toHaveBeenCalledWith('/home/sam/code/web');
    expect(openProject).not.toHaveBeenCalled();
  });
});
