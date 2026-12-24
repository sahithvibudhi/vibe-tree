import { useCallback, useEffect, useState } from 'react';
import type { Theme, ThemePreference } from '@vibetree/core';

const KEY = 'theme';

function storedPreference(): ThemePreference {
  const value = localStorage.getItem(KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

/** The user's choice of theme, and the theme it comes down to right now */
export function useTheme() {
  const [preference, setStored] = useState(storedPreference);
  const [systemTheme, setSystemTheme] = useState<Theme>('light');
  const theme = preference === 'system' ? systemTheme : preference;

  useEffect(() => {
    void window.electronAPI.theme.get().then(setSystemTheme);
    return window.electronAPI.theme.onChange(setSystemTheme);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    void window.electronAPI.theme.setTitleBar(theme);
  }, [theme]);

  const setPreference = useCallback((next: ThemePreference) => {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
    setStored(next);
  }, []);

  return { theme, preference, setPreference };
}
