import { useEffect, useState } from 'react';
import { SegmentedControl, type SegmentedOption } from '@vibetree/ui';
import { TerminalGrid } from './TerminalGrid';
import { GitDiffView } from './GitDiffView';

type View = 'terminal' | 'changes';

const VIEWS: SegmentedOption<View>[] = [
  { value: 'terminal', label: 'Terminal' },
  { value: 'changes', label: 'Changes' }
];

interface RightPaneViewProps {
  worktreePath: string;
  projectId?: string;
  theme?: 'light' | 'dark';
}

export function RightPaneView({ worktreePath, projectId, theme }: RightPaneViewProps) {
  const [view, setView] = useState<View>('terminal');
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);

  // Fired by the Worktree menu accelerator; only the visible pane is mounted
  useEffect(() => {
    const toggle = () => setView((current) => (current === 'terminal' ? 'changes' : 'terminal'));
    window.addEventListener('vibetree:toggle-view', toggle);
    return () => window.removeEventListener('vibetree:toggle-view', toggle);
  }, []);

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <div className="flex h-10 flex-none items-center justify-between border-b px-2">
        <SegmentedControl aria-label="View" options={VIEWS} value={view} onChange={setView} />
        <div ref={setToolbar} />
      </div>
      <div className="min-h-0 flex-1">
        {view === 'terminal' ? (
          <TerminalGrid worktreePath={worktreePath} projectId={projectId} theme={theme} />
        ) : (
          <GitDiffView worktreePath={worktreePath} theme={theme} toolbar={toolbar} />
        )}
      </div>
    </div>
  );
}
