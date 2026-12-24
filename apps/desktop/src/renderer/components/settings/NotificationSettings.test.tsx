import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { NotificationPermissionStatus } from '@vibetree/core';
import { playSound } from '../../services/sounds';
import { NotificationSettings } from './NotificationSettings';

vi.mock('../../services/sounds', () => ({ playSound: vi.fn() }));

const { notification } = window.electronAPI;

const allowed: NotificationPermissionStatus = {
  supported: true,
  authorized: true,
  authorizationStatus: 'authorized'
};
const blocked: NotificationPermissionStatus = {
  ...allowed,
  authorized: false,
  authorizationStatus: 'denied'
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(notification.getSettings).mockResolvedValue({ enabled: true, sounds: false });
});

const show = async (permission: NotificationPermissionStatus) => {
  vi.mocked(notification.getPermissionStatus).mockResolvedValue(permission);
  await act(async () => void render(<NotificationSettings />));
};
const click = (role: 'button' | 'switch', name: string) =>
  act(async () => void fireEvent.click(screen.getByRole(role, { name })));

it('turns notifications off, and says when that fails', async () => {
  vi.mocked(notification.updateSettings).mockRejectedValueOnce(new Error('Disk full'));
  await show(allowed);
  expect(screen.getByRole('switch', { name: 'Show notifications' })).toBeChecked();
  await click('switch', 'Show notifications');
  expect(notification.updateSettings).toHaveBeenCalledWith({ enabled: false });
  expect(screen.getByRole('alert')).toHaveTextContent('Disk full');
});

it('plays a sample when task sounds are turned on', async () => {
  await show(allowed);
  await click('switch', 'Task sounds');
  expect(playSound).toHaveBeenCalledWith('needs-you');
  expect(notification.updateSettings).toHaveBeenCalledWith({ sounds: true });
});

it('sends a test, and says when it was not shown', async () => {
  vi.mocked(notification.showTest).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await show(allowed);
  await click('button', 'Send a test');
  expect(screen.queryByRole('alert')).toBeNull();
  await click('button', 'Send a test');
  expect(screen.getByRole('alert')).toHaveTextContent('Turn on notifications first');
});

it('leads to the system settings when blocked, and checks again on return', async () => {
  await show(blocked);
  expect(screen.getByText('Blocked in your system settings')).toBeInTheDocument();
  await click('button', 'Open system settings');
  expect(notification.openSystemSettings).toHaveBeenCalled();

  vi.mocked(notification.getPermissionStatus).mockResolvedValue(allowed);
  await act(async () => void window.dispatchEvent(new Event('focus')));
  expect(screen.getByText('Allowed in your system settings')).toBeInTheDocument();
});

it.each([
  [{ ...allowed, supported: false }, /does not support/, false],
  [{ ...allowed, authorizationStatus: 'unknown' }, /Send a test to see/, true]
] as const)('explains the permission %j', async (permission, text, testable) => {
  await show(permission);
  expect(screen.getByText(text)).toBeInTheDocument();
  expect(screen.queryAllByRole('button', { name: 'Send a test' })).toHaveLength(testable ? 1 : 0);
});
