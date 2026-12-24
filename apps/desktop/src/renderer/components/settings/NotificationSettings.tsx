import { useCallback, useEffect, useState } from 'react';
import type {
  NotificationPermissionStatus,
  NotificationSettings as Settings,
  NotificationSettingsUpdate
} from '@vibetree/core';
import { plainButton, SettingGroup, SettingRow, Switch, useAction } from '@vibetree/ui';
import { useLive } from '../../hooks/useLive';
import { playSound } from '../../services/sounds';

const source = {
  load: (): Promise<Settings | null> => window.electronAPI.notification.getSettings(),
  subscribe: (callback: (settings: Settings) => void) =>
    window.electronAPI.notification.onSettingsChanged(callback)
};

function describePermission(permission: NotificationPermissionStatus): string {
  if (!permission.supported) return 'This computer does not support notifications';
  if (!permission.authorized) return 'Blocked in your system settings';
  if (permission.authorizationStatus === 'authorized') return 'Allowed in your system settings';
  return 'Send a test to see if notifications arrive';
}

export function NotificationSettings() {
  const settings = useLive(source, null);
  const [permission, setPermission] = useState<NotificationPermissionStatus | null>(null);
  const change = useAction();
  const test = useAction();

  const checkPermission = useCallback(
    () =>
      window.electronAPI.notification
        .getPermissionStatus()
        .then(setPermission)
        .catch((error) => console.error('Could not check notifications:', error)),
    []
  );

  // The user comes back from the system settings with a new answer
  useEffect(() => {
    void checkPermission();
    window.addEventListener('focus', checkPermission);
    return () => window.removeEventListener('focus', checkPermission);
  }, [checkPermission]);

  if (!settings) return null;

  const update = (changes: NotificationSettingsUpdate) =>
    void change.run(() => window.electronAPI.notification.updateSettings(changes));

  const sendTest = () =>
    void test.run(async () => {
      const { showTest } = window.electronAPI.notification;
      if (!(await showTest('completed', '/test/project', 'test-branch'))) {
        throw new Error('Not shown. Turn on notifications first');
      }
    });

  return (
    <>
      <SettingGroup title="Notifications">
        <SettingRow
          label="Show notifications"
          detail="When an agent finishes or asks a question"
          error={change.error}
        >
          <Switch
            aria-label="Show notifications"
            on={settings.enabled}
            onChange={(enabled) => update({ enabled })}
          />
        </SettingRow>
        {permission && (
          <SettingRow
            label="System permission"
            detail={describePermission(permission)}
            error={test.error}
          >
            {permission.supported &&
              (permission.authorized ? (
                <button
                  type="button"
                  disabled={test.busy}
                  onClick={sendTest}
                  className={plainButton}
                >
                  Send a test
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void window.electronAPI.notification.openSystemSettings()}
                  className={plainButton}
                >
                  Open system settings
                </button>
              ))}
          </SettingRow>
        )}
      </SettingGroup>
      <SettingGroup title="Sounds">
        <SettingRow label="Task sounds" detail="When a task starts, needs you or is done">
          <Switch
            aria-label="Task sounds"
            on={settings.sounds}
            onChange={(sounds) => {
              if (sounds) playSound('needs-you');
              update({ sounds });
            }}
          />
        </SettingRow>
      </SettingGroup>
    </>
  );
}
