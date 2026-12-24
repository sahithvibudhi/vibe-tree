import type { NotificationSettings } from '@vibetree/core';
import { SettingsStore } from './settings-store';

class NotificationSettingsManager extends SettingsStore<NotificationSettings> {
  isNotificationEnabled(): boolean {
    return this.getSettings().enabled;
  }
}

export const notificationSettingsManager = new NotificationSettingsManager(
  'notification-settings.json',
  { enabled: true, sounds: false }
);
