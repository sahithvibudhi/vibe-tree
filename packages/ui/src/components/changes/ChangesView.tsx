import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import type { DiffScope } from '@vibetree/core';
import { Columns2, RefreshCw, Rows2, Send } from 'lucide-react';
import { Select } from '../../controls/Select';
import { iconButton } from '../../controls/styles';
import { ChangedFileList, FileKind, LineCounts } from './ChangedFileList';
import { FileDiff } from './FileDiff';
import type { DiffLayout } from './FileDiff';
import { useChangeSet, useFileDiff } from './useChangeSet';
import type { ChangesSource } from './useChangeSet';
import { useContainerWidth } from './useContainerWidth';

const LAYOUT_KEY = 'vibetree:diff-layout';
const SIDE_BY_SIDE_MIN_WIDTH = 800;

const SCOPES: { value: DiffScope; label: string }[] = [
  { value: 'branch', label: 'All changes' },
  { value: 'unstaged', label: 'Unstaged' },
  { value: 'staged', label: 'Staged' }
];

const EMPTY_TEXT: Record<DiffScope, string> = {
  branch: 'No changes on this branch',
  unstaged: 'No unstaged changes',
  staged: 'No staged changes'
};

function storedLayout(): DiffLayout | null {
  const value = localStorage.getItem(LAYOUT_KEY);
  return value === 'unified' || value === 'split' ? value : null;
}

export interface ChangesViewProps {
  /** Must keep its identity between renders; a new source reloads everything. */
  source: ChangesSource;
  theme?: 'light' | 'dark';
  /** Delivers a note to the agent and resolves to whether it was sent. Omit to hide notes. */
  onSendNote?: (note: string) => Promise<boolean>;
  headerActions?: ReactNode;
  /** Where to put the controls instead of a header of their own. Null while it mounts */
  toolbar?: HTMLElement | null;
}

export function ChangesView({
  source,
  theme = 'light',
  onSendNote,
  headerActions,
  toolbar
}: ChangesViewProps) {
  const [scope, setScope] = useState<DiffScope>('branch');
  const [selectedPath, setSelectedPath] = useState<string>();
  const [chosenLayout, setChosenLayout] = useState(storedLayout);
  const [lineNoteOpen, setLineNoteOpen] = useState(false);
  const [fileNote, setFileNote] = useState('');
  const [containerRef, width] = useContainerWidth<HTMLDivElement>();

  const { changeSet, error, refreshing, revision, refresh } = useChangeSet(source, scope);
  const files = changeSet?.files ?? [];
  const selected = files.find((file) => file.path === selectedPath) ?? files[0];
  const diff = useFileDiff(source, scope, selected, revision, lineNoteOpen);

  const wide = width >= SIDE_BY_SIDE_MIN_WIDTH;
  const layout = chosenLayout ?? (wide ? 'split' : 'unified');
  const otherLayout: DiffLayout = layout === 'split' ? 'unified' : 'split';
  const layoutLabel = `Switch to ${otherLayout} view`;

  const toggleLayout = () => {
    localStorage.setItem(LAYOUT_KEY, otherLayout);
    setChosenLayout(otherLayout);
  };

  const sendFileNote = async () => {
    if (!onSendNote || !selected || !fileNote.trim()) return;
    if (await onSendNote(`In ${selected.path}: ${fileNote.trim()}`)) setFileNote('');
  };

  const totals = files.reduce(
    (sum, file) => ({
      additions: sum.additions + file.additions,
      deletions: sum.deletions + file.deletions
    }),
    { additions: 0, deletions: 0 }
  );

  const renderDiff = () => {
    if (!selected) return null;
    if (diff.text === null) {
      return (
        <p
          role={diff.error ? 'alert' : 'status'}
          className={`p-8 text-center text-sm ${diff.error ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {diff.error ?? 'Loading diff...'}
        </p>
      );
    }
    return (
      <FileDiff
        key={`${scope}:${selected.path}`}
        file={selected}
        text={diff.text}
        layout={layout}
        theme={theme}
        onSendNote={onSendNote}
        onNoteOpenChange={setLineNoteOpen}
      />
    );
  };

  const controls = (
    <div className="flex items-center gap-1">
      <Select
        quiet
        aria-label="Show"
        value={scope}
        onChange={(event) => setScope(event.target.value as DiffScope)}
      >
        {SCOPES.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <button
        type="button"
        onClick={toggleLayout}
        className={iconButton}
        title={layoutLabel}
        aria-label={layoutLabel}
      >
        {layout === 'split' ? <Rows2 className="h-4 w-4" /> : <Columns2 className="h-4 w-4" />}
      </button>
      <button
        type="button"
        onClick={refresh}
        disabled={refreshing}
        className={iconButton}
        title="Refresh changes"
        aria-label="Refresh changes"
      >
        <RefreshCw className="h-4 w-4" />
      </button>
      {headerActions}
    </div>
  );

  return (
    <div ref={containerRef} className="flex-1 flex flex-col h-full min-w-0" data-testid="changes">
      {toolbar === undefined ? (
        <div className="flex h-10 flex-none items-center justify-between border-b pl-3 pr-2">
          <h2 className="text-sm font-semibold">Changes</h2>
          {controls}
        </div>
      ) : (
        toolbar && createPortal(controls, toolbar)
      )}

      {error && (
        <p role="alert" className="px-3 py-1.5 border-b text-xs text-destructive">
          {error}
        </p>
      )}

      {!selected ? (
        <p className="p-8 text-center text-sm text-muted-foreground">
          {changeSet ? EMPTY_TEXT[scope] : !error && 'Loading changes...'}
        </p>
      ) : (
        <div className={`flex-1 flex min-h-0 ${wide ? 'flex-row' : 'flex-col'}`}>
          <div
            className={`overflow-auto flex-shrink-0 ${wide ? 'w-64 border-r' : 'max-h-48 border-b'}`}
          >
            <p className="flex items-baseline gap-2 whitespace-nowrap px-3 pb-1 pt-2.5 text-xs text-muted-foreground">
              <span>
                {files.length} {files.length === 1 ? 'file' : 'files'}
              </span>
              <LineCounts {...totals} />
              {changeSet?.baseBranch && (
                <span className="truncate">since {changeSet.baseBranch}</span>
              )}
            </p>
            <ChangedFileList
              files={files}
              selectedPath={selected.path}
              onSelect={setSelectedPath}
            />
          </div>
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <div className="flex flex-none items-baseline gap-2 border-b px-3 py-2 text-xs">
              <h3 className="min-w-0 truncate font-mono">{selected.path}</h3>
              <FileKind kind={selected.kind} />
            </div>
            {onSendNote && (
              <div className="border-b px-3 h-11 flex items-center gap-2 flex-shrink-0">
                <input
                  type="text"
                  value={fileNote}
                  onChange={(event) => setFileNote(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) sendFileNote();
                  }}
                  placeholder={`Tell the agent about ${selected.path.split('/').pop()}...`}
                  className="flex-1 min-w-0 h-7 px-2.5 text-xs border border-input bg-background rounded focus:outline-none focus:ring-2 focus:ring-ring/15"
                  data-testid="diff-note-input"
                />
                <button
                  type="button"
                  onClick={sendFileNote}
                  disabled={!fileNote.trim()}
                  className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium border rounded hover:bg-accent disabled:opacity-50 transition-colors"
                  data-testid="diff-note-send"
                >
                  <Send className="h-3 w-3" />
                  Send to agent
                </button>
              </div>
            )}
            <div className="flex-1 overflow-auto">{renderDiff()}</div>
          </div>
        </div>
      )}
    </div>
  );
}
