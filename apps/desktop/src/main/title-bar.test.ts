import { describe, expect, it, vi } from 'vitest';
import { setTitleBarTheme, titleBarOptions } from './title-bar';

describe('title bar', () => {
  it.each(['win32', 'linux'] as const)('recolors the window controls on %s', (platform) => {
    const window = { setTitleBarOverlay: vi.fn() };

    setTitleBarTheme(window, 'dark', platform);

    expect(window.setTitleBarOverlay).toHaveBeenCalledWith(
      titleBarOptions('dark', platform).titleBarOverlay
    );
    expect(titleBarOptions('dark', platform)).not.toEqual(titleBarOptions('light', platform));
  });

  it('leaves the macOS traffic lights alone', () => {
    const window = { setTitleBarOverlay: vi.fn() };

    setTitleBarTheme(window, 'dark', 'darwin');

    expect(window.setTitleBarOverlay).not.toHaveBeenCalled();
    expect(titleBarOptions('dark', 'darwin')).toEqual({ titleBarStyle: 'hiddenInset' });
  });
});
