import type {
  BrowserWindow,
  BrowserWindowConstructorOptions,
  TitleBarOverlayOptions
} from 'electron';
import type { Theme } from '@vibetree/core';

const OVERLAY: Record<Theme, TitleBarOverlayOptions> = {
  light: { color: '#e5eae3', symbolColor: '#16211b', height: 41 },
  dark: { color: '#1a2420', symbolColor: '#e8eee9', height: 41 }
};

/**
 * The renderer draws the title bar. macOS insets its traffic lights into it;
 * Windows and Linux draw their window controls over its right end.
 */
export function titleBarOptions(
  theme: Theme,
  platform = process.platform
): Pick<BrowserWindowConstructorOptions, 'titleBarStyle' | 'titleBarOverlay'> {
  return platform === 'darwin'
    ? { titleBarStyle: 'hiddenInset' }
    : { titleBarStyle: 'hidden', titleBarOverlay: OVERLAY[theme] };
}

export function setTitleBarTheme(
  window: Pick<BrowserWindow, 'setTitleBarOverlay'> | null,
  theme: Theme,
  platform = process.platform
) {
  if (platform !== 'darwin') {
    window?.setTitleBarOverlay(OVERLAY[theme]);
  }
}
