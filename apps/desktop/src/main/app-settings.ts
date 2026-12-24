import type { AppSettings } from '@vibetree/core';
import { SettingsStore } from './settings-store';

export const appSettingsManager = new SettingsStore<AppSettings>('app-settings.json', {
  hasSeenOnboarding: false,
  openProjects: [],
  frontProject: null,
  defaultAgent: null
});
