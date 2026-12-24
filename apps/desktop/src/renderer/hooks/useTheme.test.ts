import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Theme } from '@vibetree/core';
import { useTheme } from './useTheme';

const { theme } = window.electronAPI;
let changeSystem: (theme: Theme) => void;

beforeEach(() => {
  localStorage.clear();
  vi.mocked(theme.get).mockResolvedValue('dark');
  vi.mocked(theme.onChange).mockImplementation((callback) => {
    changeSystem = callback;
    return () => {};
  });
});

const show = async () => {
  const { result } = renderHook(useTheme);
  await act(async () => {});
  return result;
};

it('follows the computer until the user picks a theme, and again after picking System', async () => {
  const result = await show();
  expect(result.current).toMatchObject({ theme: 'dark', preference: 'system' });
  act(() => changeSystem('light'));
  expect(result.current.theme).toBe('light');

  act(() => result.current.setPreference('dark'));
  expect(document.documentElement).toHaveClass('dark');
  act(() => changeSystem('light'));
  expect(result.current.theme).toBe('dark');

  act(() => result.current.setPreference('system'));
  expect(result.current.theme).toBe('light');
  expect(document.documentElement).not.toHaveClass('dark');
});

it('keeps the picked theme for the next launch', async () => {
  const first = await show();
  act(() => first.current.setPreference('light'));
  expect((await show()).current).toMatchObject({ theme: 'light', preference: 'light' });
});
