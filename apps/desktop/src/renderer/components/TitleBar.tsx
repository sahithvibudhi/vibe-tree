import { ReactNode } from 'react';
import { Button } from './ui/button';
import { Moon, Settings, Sun, PanelLeft } from 'lucide-react';
import type { Theme } from '@vibetree/core';

const IS_MAC = navigator.platform.toUpperCase().includes('MAC');

interface TitleBarProps {
  theme: Theme;
  onThemeToggle: () => void;
  settingsOpen: boolean;
  onSettingsToggle: () => void;
  onToggleSidebar?: () => void;
  children?: ReactNode;
}

/** 8px clear of the OS window controls, or of the window edge when there are none */
const PADDING_LEFT = IS_MAC ? 78 : 'calc(env(titlebar-area-x, 0px) + 8px)';
const PADDING_RIGHT =
  'calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 8px)';

const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

/**
 * Single compact titlebar in the Linear/Slack style: it is the window drag
 * region and carries the project tabs and window-level controls, instead
 * of a banner header stacked above separate tab rows. On macOS the left
 * padding clears the inset traffic lights; on Windows/Linux the
 * padding follows the measured area of the window controls.
 */
export function TitleBar({
  theme,
  onThemeToggle,
  settingsOpen,
  onSettingsToggle,
  onToggleSidebar,
  children
}: TitleBarProps) {
  return (
    <div
      className="h-[42px] border-b bg-chrome flex items-center gap-1.5 flex-shrink-0 select-none"
      style={
        {
          WebkitAppRegion: 'drag',
          paddingLeft: PADDING_LEFT,
          paddingRight: PADDING_RIGHT
        } as React.CSSProperties
      }
      data-testid="titlebar"
    >
      {/* The brand lives in the OS chrome (menu bar, dock, window title);
          inside the window it is a screen-reader-only heading so the page
          keeps a top-level h1 (the e2e suite also reads it) */}
      <h1 className="sr-only">VibeTree</h1>

      {onToggleSidebar && (
        <Button
          size="icon"
          variant="ghost"
          onClick={onToggleSidebar}
          title="Toggle sidebar (Cmd/Ctrl+B)"
          className="h-6 w-6 text-muted-foreground"
          style={noDrag}
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </Button>
      )}

      {/* Project tabs (and the add button) live inside the drag region;
          each interactive element opts out individually */}
      <div className="flex-1 min-w-0 flex items-center h-full" style={noDrag}>
        {children}
      </div>

      <Button
        size="icon"
        variant="ghost"
        onClick={onThemeToggle}
        title="Toggle theme"
        className="h-6 w-6 flex-none text-muted-foreground"
        style={noDrag}
      >
        {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </Button>
      <Button
        size="icon"
        variant="ghost"
        onClick={onSettingsToggle}
        title="Settings (Cmd/Ctrl+,)"
        aria-label="Settings"
        aria-pressed={settingsOpen}
        className="h-6 w-6 flex-none text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground"
        style={noDrag}
      >
        <Settings className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
