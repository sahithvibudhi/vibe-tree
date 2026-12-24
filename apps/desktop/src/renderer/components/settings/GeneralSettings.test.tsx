import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { AppSettings, KnownAgent } from '@vibetree/core';
import { GeneralSettings } from './GeneralSettings';

const agents = [
  { kind: 'claude', name: 'Claude Code', installed: true },
  { kind: 'pi', name: 'Pi', installed: false }
] as KnownAgent[];
vi.mock('../../contexts/TasksContext', () => ({ useTasks: () => ({ data: { agents } }) }));

const { appSettings } = window.electronAPI;

it('picks a theme and an agent for new tasks', async () => {
  const saved = await appSettings.get();
  vi.mocked(appSettings.update).mockImplementation(async (changes) => ({ ...saved, ...changes }));
  const onThemeChange = vi.fn();
  await act(
    async () => void render(<GeneralSettings theme="system" onThemeChange={onThemeChange} />)
  );

  fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
  expect(onThemeChange).toHaveBeenCalledWith('dark');

  const agent = screen.getByLabelText('Default agent');
  expect(agent).toHaveDisplayValue('Last used');
  expect(screen.getByRole('option', { name: 'Pi (not installed)' })).toBeDisabled();
  await act(async () => void fireEvent.change(agent, { target: { value: 'claude' } }));
  expect(appSettings.update).toHaveBeenCalledWith({
    defaultAgent: 'claude'
  } satisfies Partial<AppSettings>);
  expect(agent).toHaveDisplayValue('Claude Code');
});
