import type { AgentKind } from './agent-report';

export interface AppSettings {
  hasSeenOnboarding: boolean;
  /** Folders of the project tabs to reopen on launch, in tab order */
  openProjects: string[];
  /** Folder of the project tab in front, or null for Tasks */
  frontProject: string | null;
  /** Agent picked first for new tasks, or null for the last one used */
  defaultAgent: AgentKind | null;
}

export interface TerminalSettings {
  fontFamily: string;
  fontSize: number;
  cursorBlink: boolean;
  scrollback: number;
  tabStopWidth: number;
  setLocaleVariables: boolean;
}

export type TerminalSettingsUpdate = Partial<TerminalSettings>;

export interface NotificationSettings {
  /** Master toggle for all notifications */
  enabled: boolean;
  /** Play a sound when a task starts, needs the user or is done */
  sounds: boolean;
}

export type NotificationSettingsUpdate = Partial<NotificationSettings>;

export interface NotificationPermissionStatus {
  /** Whether notifications are supported on this platform */
  supported: boolean;
  /** Whether the app is authorized to show notifications */
  authorized: boolean;
  authorizationStatus: 'not-determined' | 'denied' | 'authorized' | 'provisional' | 'unknown';
}

/**
 * Per-project configuration, stored in the repository at
 * .vibetree/config.json so a team can commit shared defaults.
 */
export interface ProjectConfig {
  agentCommand?: string;
}

export interface RecentProject {
  path: string;
  name: string;
  lastOpened: number;
}

export interface SchedulerHistoryEntry {
  command: string;
  delayMs: number;
  repeat: boolean;
  timestamp: number;
}

export type Theme = 'light' | 'dark';

/** System follows the computer */
export type ThemePreference = 'system' | Theme;

export type SettingsSection =
  'general' | 'connections' | 'changes' | 'terminal' | 'notifications' | 'about';

export interface AppInfo {
  version: string;
  homeDir: string;
}
