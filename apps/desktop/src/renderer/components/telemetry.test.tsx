import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { TelemetryStatus } from '@vibetree/core';
import { GeneralSettingsTab } from './GeneralSettingsTab';
import { TelemetryPrompt } from './TelemetryPrompt';

const { telemetry } = window.electronAPI;
let push: (status: TelemetryStatus) => void;

beforeEach(() => {
  vi.mocked(telemetry.setConsent).mockClear();
  vi.mocked(telemetry.onChanged).mockImplementation((callback) => {
    push = callback;
    return () => {};
  });
});

const show = async (ui: JSX.Element, status: TelemetryStatus) => {
  vi.mocked(telemetry.get).mockResolvedValue(status);
  await act(async () => void render(ui));
};

it.each([
  ['Share', true],
  ['No thanks', false]
])('answers the prompt with %s and then hides it', async (name, granted) => {
  await show(<TelemetryPrompt />, { available: true, consent: 'unset' });
  fireEvent.click(screen.getByRole('button', { name }));
  expect(telemetry.setConsent).toHaveBeenCalledWith(granted);

  act(() => push({ available: true, consent: granted ? 'granted' : 'denied' }));
  expect(screen.queryByText('Help improve VibeTree?')).toBeNull();
});

it.each([
  { available: true, consent: 'granted' },
  { available: true, consent: 'denied' },
  { available: false, consent: 'unset' }
] as const)('does not ask when %j', async (status) => {
  await show(<TelemetryPrompt />, status);
  expect(screen.queryByText('Help improve VibeTree?')).toBeNull();
});

it('turns sharing off from Settings', async () => {
  await show(<GeneralSettingsTab />, { available: true, consent: 'granted' });
  const toggle = screen.getByRole('checkbox', { name: /Share anonymous usage/ });
  expect(toggle).toBeChecked();
  expect(screen.getByText(/Turning this off tells us once/)).toBeInTheDocument();
  fireEvent.click(toggle);
  expect(telemetry.setConsent).toHaveBeenCalledWith(false);
});

it('shows sharing as off and locked when it is unavailable', async () => {
  await show(<GeneralSettingsTab />, { available: false, consent: 'granted' });
  const toggle = screen.getByRole('checkbox', { name: /Share anonymous usage/ });
  expect(toggle).not.toBeChecked();
  expect(toggle).toBeDisabled();
});
