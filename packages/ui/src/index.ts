// Export terminal component
export { Terminal } from './components/Terminal';
export type { TerminalProps, TerminalConfig } from './components/Terminal';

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
