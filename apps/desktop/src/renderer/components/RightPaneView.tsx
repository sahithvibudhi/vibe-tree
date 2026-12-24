import { useEffect, useState } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui/tabs';
import { TerminalGrid } from './TerminalGrid';
import { GitDiffView } from './GitDiffView';

const viewTab =
  'relative h-full rounded-none px-0 text-sm font-medium text-muted-foreground hover:text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary after:opacity-0 data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none data-[state=active]:after:opacity-100';

interface RightPaneViewProps {
  worktreePath: string;
  projectId?: string;
  theme?: 'light' | 'dark';
}

export function RightPaneView({ worktreePath, projectId, theme }: RightPaneViewProps) {
  const [activeTab, setActiveTab] = useState('terminal');
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);

  // Fired by the Worktree menu accelerator; only the visible pane is mounted
  useEffect(() => {
    const toggle = () => setActiveTab((tab) => (tab === 'terminal' ? 'git-diff' : 'terminal'));
    window.addEventListener('vibetree:toggle-view', toggle);
    return () => window.removeEventListener('vibetree:toggle-view', toggle);
  }, []);

  return (
    <div className="flex-1 flex flex-col h-full min-w-0">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
        <div className="flex h-10 flex-none items-center justify-between border-b pl-3 pr-2">
          <TabsList className="h-full gap-4 rounded-none bg-transparent p-0">
            <TabsTrigger value="terminal" className={viewTab}>
              Terminal
            </TabsTrigger>
            <TabsTrigger value="git-diff" className={viewTab}>
              Changes
            </TabsTrigger>
          </TabsList>
          <div ref={setToolbar} />
        </div>

        <TabsContent value="terminal" className="flex-1 m-0 h-full">
          <TerminalGrid worktreePath={worktreePath} projectId={projectId} theme={theme} />
        </TabsContent>

        <TabsContent value="git-diff" className="flex-1 m-0 h-full">
          <GitDiffView worktreePath={worktreePath} theme={theme} toolbar={toolbar} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
