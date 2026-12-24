import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSettings } from '@vibetree/core';
import { backend } from '../services/backend';
import { ProjectProvider, useProjects } from './ProjectContext';

const { appSettings, recentProjects } = window.electronAPI;

function savedAs(settings: Partial<AppSettings>) {
  vi.mocked(appSettings.get).mockResolvedValue({
    hasSeenOnboarding: true,
    openProjects: [],
    frontProject: null,
    defaultAgent: null,
    ...settings
  });
}

function show() {
  const seen = {} as { projects: ReturnType<typeof useProjects> };
  const Probe = () => {
    seen.projects = useProjects();
    return null;
  };
  render(
    <ProjectProvider>
      <Probe />
    </ProjectProvider>
  );
  return seen;
}

const paths = ({ projects }: ReturnType<typeof show>) => projects.projects.map(({ path }) => path);

beforeEach(() => {
  vi.clearAllMocks();
  savedAs({});
  vi.spyOn(backend.projects, 'validate').mockImplementation(async (folders) =>
    folders.map((path) =>
      path.startsWith('/code/')
        ? { path, valid: true }
        : { path, valid: false, error: 'Not a git repository' }
    )
  );
});

describe('reopening projects on launch', () => {
  it('brings back the tabs that still exist, with the same one in front', async () => {
    savedAs({ openProjects: ['/code/web', '/gone', '/code/api'], frontProject: '/code/api' });
    const seen = show();
    await waitFor(() => expect(seen.projects.restored).toBe(true));
    expect(paths(seen)).toEqual(['/code/web', '/code/api']);
    expect(seen.projects.getActiveProject()?.path).toBe('/code/api');
    expect(seen.projects.tasksOpen).toBe(false);
  });

  it('stays on Tasks when Tasks was in front', async () => {
    savedAs({ openProjects: ['/code/web'] });
    const seen = show();
    await waitFor(() => expect(paths(seen)).toEqual(['/code/web']));
    expect(seen.projects.tasksOpen).toBe(true);
  });

  it('keeps a project opened while the others were loading in front', async () => {
    savedAs({ openProjects: ['/code/web'], frontProject: '/code/web' });
    const seen = show();
    act(() => void seen.projects.addProject('/code/new'));
    await waitFor(() => expect(paths(seen)).toEqual(['/code/web', '/code/new']));
    expect(seen.projects.getActiveProject()?.path).toBe('/code/new');
  });

  it('remembers the open tabs and the one in front', async () => {
    const seen = show();
    await waitFor(() => expect(seen.projects.restored).toBe(true));
    act(() => void seen.projects.addProject('/code/web'));
    expect(appSettings.update).toHaveBeenLastCalledWith({
      openProjects: ['/code/web'],
      frontProject: '/code/web'
    });
    act(() => seen.projects.showTasks());
    expect(appSettings.update).toHaveBeenLastCalledWith({
      openProjects: ['/code/web'],
      frontProject: null
    });
  });
});

describe('opening a folder', () => {
  it('adds no tab and no recent project when it is not a repository', async () => {
    const seen = show();
    await waitFor(() => expect(seen.projects.restored).toBe(true));
    await expect(seen.projects.openProject('/home/sam/notes')).rejects.toThrow(
      'Could not open notes: Not a git repository'
    );
    expect(paths(seen)).toEqual([]);
    expect(recentProjects.add).not.toHaveBeenCalled();
  });

  it('opens a repository once', async () => {
    const seen = show();
    await act(async () => {
      await Promise.all([
        seen.projects.openProject('/code/web'),
        seen.projects.openProject('/code/web')
      ]);
    });
    expect(paths(seen)).toEqual(['/code/web']);
    expect(seen.projects.tasksOpen).toBe(false);
  });
});

describe('settings', () => {
  it('cover what was in front, and make way when a project or Tasks is opened', () => {
    const seen = show();
    act(() => void seen.projects.addProject('/code/web'));
    act(() => seen.projects.openSettings());
    expect(seen.projects.settingsSection).toBe('general');
    expect(seen.projects.tasksOpen).toBe(false);

    act(() => seen.projects.closeSettings());
    expect(seen.projects.settingsSection).toBeNull();
    expect(seen.projects.tasksOpen).toBe(false);

    act(() => seen.projects.openSettings('terminal'));
    act(() => void seen.projects.addProject('/code/api'));
    expect(seen.projects.settingsSection).toBeNull();

    act(() => seen.projects.openSettings());
    act(() => seen.projects.showTasks());
    expect(seen.projects.settingsSection).toBeNull();
  });
});
