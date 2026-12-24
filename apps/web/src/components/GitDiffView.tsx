import { useCallback, useMemo } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { ChangesView } from '@vibetree/ui';
import type { ChangesSource } from '@vibetree/ui';
import '@git-diff-view/react/styles/diff-view.css';
import { useWebSocket } from '../hooks/useWebSocket';
import { useAppStore } from '../store';

interface GitDiffViewProps {
  worktreePath: string;
  theme?: 'light' | 'dark';
  maximized: boolean;
  onToggleMaximize: () => void;
  onClose: () => void;
}

const headerButton =
  'p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent rounded transition-colors';

export function GitDiffView({
  worktreePath,
  theme,
  maximized,
  onToggleMaximize,
  onClose
}: GitDiffViewProps) {
  const { getAdapter } = useWebSocket();
  const { terminalSessions, addToast } = useAppStore();

  const requireAdapter = useCallback(() => {
    const adapter = getAdapter();
    if (!adapter) throw new Error('Not connected to the server');
    return adapter;
  }, [getAdapter]);

  const source = useMemo<ChangesSource>(
    () => ({
      getChangeSet: async (scope) => requireAdapter().getChangeSet(worktreePath, scope),
      getFileDiff: async (scope, file) => requireAdapter().getFileDiff(worktreePath, scope, file)
    }),
    [requireAdapter, worktreePath]
  );

  const sendNote = async (note: string) => {
    const sessionId = terminalSessions.get(worktreePath);
    if (!sessionId) {
      addToast("Open this worktree's terminal first, then send the note", 'error');
      return false;
    }
    try {
      await requireAdapter().writeToShell(sessionId, `${note}\r`);
      addToast('Note sent to the agent', 'success');
      return true;
    } catch (err) {
      addToast(
        `Failed to send note: ${err instanceof Error ? err.message : 'unknown error'}`,
        'error'
      );
      return false;
    }
  };

  const maximizeLabel = maximized ? 'Restore drawer' : 'Maximize changes';

  return (
    <ChangesView
      key={worktreePath}
      source={source}
      theme={theme}
      onSendNote={sendNote}
      headerActions={
        <>
          <button
            onClick={onToggleMaximize}
            className={headerButton}
            title={maximizeLabel}
            aria-label={maximizeLabel}
            data-testid="changes-maximize"
          >
            {maximized ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            onClick={onClose}
            className={headerButton}
            title="Close changes"
            aria-label="Close changes"
            data-testid="changes-close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      }
    />
  );
}
