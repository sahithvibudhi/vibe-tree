import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CopyButton } from './CopyButton';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const stubClipboard = (writeText: () => Promise<void>) =>
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });

it('confirms the copy for a moment', async () => {
  vi.useFakeTimers();
  const writeText = vi.fn(async () => {});
  stubClipboard(writeText);
  render(<CopyButton text="fix-login" />);

  await act(async () => void fireEvent.click(screen.getByRole('button')));
  expect(writeText).toHaveBeenCalledWith('fix-login');
  expect(screen.getByRole('button')).toHaveAccessibleName('Copied fix-login');

  act(() => void vi.runAllTimers());
  expect(screen.getByRole('button')).toHaveAccessibleName('Copy fix-login');
});

it('does not claim a copy that failed', async () => {
  stubClipboard(() => Promise.reject(new Error('denied')));
  render(<CopyButton text="fix-login" />);
  await act(async () => void fireEvent.click(screen.getByRole('button')));
  expect(screen.getByRole('button')).toHaveAccessibleName('Copy fix-login');
});
