import type { TerminalSettings } from '@vibetree/core';
import { SettingsStore } from './settings-store';

const DEFAULT_SETTINGS: TerminalSettings = {
  fontFamily: 'Menlo, Monaco, "Courier New", monospace',
  fontSize: 14,
  cursorBlink: true,
  scrollback: 10000,
  tabStopWidth: 4,
  setLocaleVariables: true
};

class TerminalSettingsManager extends SettingsStore<TerminalSettings> {
  /** Common monospace fonts to offer in the settings UI */
  getAvailableFonts(): string[] {
    return [
      'Menlo, Monaco, "Courier New", monospace',
      '"Cascadia Code", Menlo, Monaco, monospace',
      '"Fira Code", Menlo, Monaco, monospace',
      '"JetBrains Mono", Menlo, Monaco, monospace',
      '"Source Code Pro", Menlo, Monaco, monospace',
      '"SF Mono", Monaco, Menlo, monospace',
      'Consolas, "Courier New", monospace',
      '"IBM Plex Mono", Monaco, Menlo, monospace',
      '"Roboto Mono", Monaco, Menlo, monospace',
      '"Ubuntu Mono", Monaco, Menlo, monospace',
      'monospace'
    ];
  }
}

export const terminalSettingsManager = new TerminalSettingsManager(
  'terminal-settings.json',
  DEFAULT_SETTINGS
);
