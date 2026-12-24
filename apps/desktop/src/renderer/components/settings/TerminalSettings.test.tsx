import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { TerminalSettings } from './TerminalSettings';

const { terminalSettings } = window.electronAPI;

beforeEach(async () => {
  vi.clearAllMocks();
  await act(async () => void render(<TerminalSettings />));
});

const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it('saves each change at once', () => {
  change('Font', 'monospace');
  fireEvent.click(screen.getByRole('switch', { name: 'Blinking cursor' }));
  expect(vi.mocked(terminalSettings.update).mock.calls).toEqual([
    [{ fontFamily: 'monospace' }],
    [{ cursorBlink: false }]
  ]);
});

it('takes a custom font once it is typed', () => {
  expect(screen.queryByLabelText('Custom font')).toBeNull();
  change('Font', 'custom');
  change('Custom font', 'Berkeley Mono');
  expect(terminalSettings.update).not.toHaveBeenCalled();
  fireEvent.blur(screen.getByLabelText('Custom font'));
  expect(terminalSettings.update).toHaveBeenCalledWith({ fontFamily: 'Berkeley Mono' });
});
