import type { ITheme } from '@xterm/xterm';

const ansi: ITheme = {
  black: '#000000',
  red: '#cd3131',
  green: '#0dbc79',
  yellow: '#e5e510',
  blue: '#2472c8',
  magenta: '#bc3fbc',
  cyan: '#11a8cd',
  white: '#e5e5e5',
  brightBlack: '#666666',
  brightRed: '#f14c4c',
  brightGreen: '#23d18b',
  brightYellow: '#f5f543',
  brightBlue: '#3b8eea',
  brightMagenta: '#d670d6',
  brightCyan: '#29b8db',
  brightWhite: '#e5e5e5'
};

/** Backgrounds match --background in theme.css, so the canvas blends into its pane */
export const terminalThemes = {
  light: {
    ...ansi,
    background: '#fbfcfa',
    foreground: '#16211b',
    cursor: '#16211b',
    cursorAccent: '#fbfcfa',
    selectionBackground: '#c4d3c4'
  },
  dark: {
    ...ansi,
    background: '#0f1512',
    foreground: '#e8eee9',
    cursor: '#e8eee9',
    cursorAccent: '#0f1512',
    selectionBackground: '#3a4a41'
  }
} satisfies Record<'light' | 'dark', ITheme>;
