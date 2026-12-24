import { useCallback, useEffect, useState } from 'react';
import type { AppSettings } from '@vibetree/core';

/** The app's own settings, null until they load */
export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings | null>(null);

  useEffect(() => {
    window.electronAPI.appSettings
      .get()
      .then(setSettings)
      .catch((error) => console.error('Could not load settings:', error));
  }, []);

  const update = useCallback((changes: Partial<AppSettings>) => {
    window.electronAPI.appSettings
      .update(changes)
      .then(setSettings)
      .catch((error) => console.error('Could not save settings:', error));
  }, []);

  return [settings, update] as const;
}
