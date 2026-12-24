import type { Theme } from '@vibetree/core';
import type {
  AppInfo,
  AppSettings,
  IDE,
  NotificationPermissionStatus,
  NotificationSettings,
  NotificationSettingsUpdate,
  RecentProject,
  SchedulerHistoryEntry,
  SettingsSection,
  TelemetryStatus,
  TerminalSettings,
  TerminalSettingsUpdate
} from '@vibetree/core';

export interface ElectronAPI {
  app: {
    getInfo: () => Promise<AppInfo>;
  };
  server: {
    getEndpoint: () => Promise<{ url: string; port: number }>;
  };
  shell: {
    getForegroundProcess: (
      processId: string
    ) => Promise<{ pid: number | null; command: string | null }>;
    openExternal: (url: string) => Promise<void>;
  };
  ide: {
    detect: () => Promise<IDE[]>;
    open: (ideName: string, worktreePath: string) => Promise<{ success: boolean; error?: string }>;
  };
  theme: {
    get: () => Promise<Theme>;
    setTitleBar: (theme: Theme) => Promise<void>;
    onChange: (callback: (theme: Theme) => void) => () => void;
  };
  dialog: {
    selectDirectory: () => Promise<string | undefined>;
    showError: (title: string, message: string) => Promise<void>;
  };
  project: {
    openPath: (projectPath: string) => Promise<{ success: boolean; path?: string; error?: string }>;
    openCwd: () => Promise<{ success: boolean; path?: string; error?: string }>;
  };
  recentProjects: {
    get: () => Promise<RecentProject[]>;
    add: (projectPath: string) => Promise<void>;
    remove: (projectPath: string) => Promise<void>;
    clear: () => Promise<void>;
    onOpenProject: (callback: (path: string) => void) => () => void;
    onOpenRecentProject: (callback: (path: string) => void) => () => void;
  };
  appSettings: {
    get: () => Promise<AppSettings>;
    update: (updates: Partial<AppSettings>) => Promise<AppSettings>;
  };
  telemetry: {
    get: () => Promise<TelemetryStatus>;
    setConsent: (granted: boolean) => Promise<TelemetryStatus>;
    onChanged: (callback: (status: TelemetryStatus) => void) => () => void;
  };
  terminalSettings: {
    get: () => Promise<TerminalSettings>;
    update: (updates: TerminalSettingsUpdate) => Promise<void>;
    reset: () => Promise<void>;
    getFonts: () => Promise<string[]>;
    onChange: (callback: (settings: TerminalSettings) => void) => () => void;
  };
  schedulerHistory: {
    get: () => Promise<SchedulerHistoryEntry[]>;
    add: (command: string, delayMs: number, repeat: boolean) => Promise<void>;
    clear: () => Promise<void>;
  };
  menu: {
    onOpenSettings: (callback: (section?: SettingsSection) => void) => () => void;
    onNewWorktree: (callback: () => void) => () => void;
    onToggleView: (callback: () => void) => () => void;
    onSelectWorktreeDelta: (callback: (delta: number) => void) => () => void;
    onToggleSidebar: (callback: () => void) => () => void;
  };
  utils: {
    getPathForFile: (file: File) => string;
  };
  debug: {
    createStressTestRepo: () => Promise<{ success: boolean; path?: string; error?: string }>;
    addStressTestWorktree: (
      repoPath: string,
      index: number
    ) => Promise<{ success: boolean; path?: string; branch?: string; error?: string }>;
  };
  // General notification APIs - can be used by any feature
  notification: {
    getSettings: () => Promise<NotificationSettings>;
    updateSettings: (updates: NotificationSettingsUpdate) => Promise<void>;
    resetSettings: () => Promise<void>;
    getPermissionStatus: () => Promise<NotificationPermissionStatus>;
    openSystemSettings: () => Promise<void>;
    showTest: (type: string, worktreePath: string, branchName: string) => Promise<boolean>;
    onSettingsChanged: (callback: (settings: NotificationSettings) => void) => () => void;
  };
  // Claude-specific notification APIs - session tracking, state detection
  claudeNotification: {
    enable: (processId: string) => Promise<boolean>;
    disable: (processId: string) => Promise<void>;
    isEnabled: (processId: string) => Promise<boolean>;
    markUserInput: (processId: string) => Promise<void>;
    onClicked: (callback: (processId: string, worktreePath: string) => void) => () => void;
  };
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
