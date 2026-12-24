// Export terminal component
export { Terminal } from './components/Terminal';
export type { TerminalProps, TerminalConfig } from './components/Terminal';

export { BranchLine } from './components/BranchLine';
export type { BranchLineProps } from './components/BranchLine';

export { Coconut } from './character/Coconut';
export { Frond } from './character/Frond';
export { Leaf } from './character/Leaf';
export { PalmShade } from './character/PalmShade';
export { pauseMotionInBackground } from './character/pauseMotion';
export type { Mood } from './character/mood';

export { RollingNumber } from './controls/RollingNumber';
export { SegmentedControl } from './controls/SegmentedControl';
export type { SegmentedControlProps, SegmentedOption } from './controls/SegmentedControl';
export { NumberField } from './controls/NumberField';
export { Select } from './controls/Select';
export { Switch } from './controls/Switch';
export { useAction } from './controls/useAction';
export { field, plainButton, primaryButton } from './controls/styles';

export { Welcome } from './onboarding/Welcome';
export type { WelcomeProps } from './onboarding/Welcome';

export { AgentConnections } from './settings/AgentConnections';
export type { AgentConnectionsProps } from './settings/AgentConnections';
export { DiffLayoutSettings } from './settings/DiffLayoutSettings';
export { GitHubConnection } from './settings/GitHubConnection';
export type { GitHubConnectionProps } from './settings/GitHubConnection';
export { SettingGroup, SettingRow } from './settings/SettingRow';
export { SettingsScreen } from './settings/SettingsScreen';
export type { SettingsPane, SettingsScreenProps } from './settings/SettingsScreen';

export { TasksScreen } from './tasks/TasksScreen';
export type { TasksScreenProps } from './tasks/TasksScreen';
export { baseName, groupTasks, viewTasks } from './tasks/describe';
export type { TaskProject, TasksActions, TasksData } from './tasks/types';

export { terminalThemes } from './theme/terminalThemes';

export { TabStrip } from './components/TabStrip';
export type { TabStripProps } from './components/TabStrip';

// Export tabs component
export { Tabs, TabsList, TabsTrigger, TabsContent } from './components/Tabs';
export type {
  TabsProps,
  TabsListProps,
  TabsTriggerProps,
  TabsContentProps
} from './components/Tabs';

export { ChangesView } from './components/changes/ChangesView';
export type { ChangesViewProps } from './components/changes/ChangesView';
export type { ChangesSource } from './components/changes/useChangeSet';

// Future exports for other shared components
// export { WorktreeList } from './components/WorktreeList';
// export { Button } from './components/Button';
// export { Dialog } from './components/Dialog';
