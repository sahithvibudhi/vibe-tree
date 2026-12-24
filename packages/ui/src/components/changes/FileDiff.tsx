import { useMemo, useState } from 'react';
import { DiffModeEnum, DiffView, SplitSide } from '@git-diff-view/react';
import type { ChangedFile } from '@vibetree/core';
import { LineNoteForm } from './LineNoteForm';

export type DiffLayout = 'unified' | 'split';

const LARGE_DIFF_LINES = 3000;

interface FileDiffProps {
  file: ChangedFile;
  text: string;
  layout: DiffLayout;
  theme: 'light' | 'dark';
  onSendNote?: (note: string) => Promise<boolean>;
  onNoteOpenChange?: (open: boolean) => void;
}

function emptyMessage(file: ChangedFile, text: string): string | null {
  if (file.binary || /^Binary files /m.test(text)) return 'Binary file, no preview';
  if (/^@@ /m.test(text)) return null;
  if (file.oldPath) return `Renamed from ${file.oldPath}, content unchanged`;
  return 'No content changes';
}

export function FileDiff({
  file,
  text,
  layout,
  theme,
  onSendNote,
  onNoteOpenChange
}: FileDiffProps) {
  const [showLarge, setShowLarge] = useState(false);
  const { path } = file;
  const oldPath = file.oldPath ?? path;

  const data = useMemo(
    () => ({
      oldFile: { fileName: oldPath, content: null },
      newFile: { fileName: path, content: null },
      hunks: [text]
    }),
    [oldPath, path, text]
  );

  const message = emptyMessage(file, text);
  if (message) {
    return <p className="p-8 text-center text-sm text-muted-foreground">{message}</p>;
  }

  const lineCount = file.additions + file.deletions;
  if (lineCount > LARGE_DIFF_LINES && !showLarge) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        <p>Large diff with {lineCount.toLocaleString()} changed lines</p>
        <button
          type="button"
          onClick={() => setShowLarge(true)}
          className="mt-3 h-7 px-2.5 text-xs font-medium border rounded text-foreground hover:bg-accent"
        >
          Show anyway
        </button>
      </div>
    );
  }

  return (
    <DiffView
      data={data}
      diffViewMode={layout === 'split' ? DiffModeEnum.Split : DiffModeEnum.Unified}
      diffViewTheme={theme}
      diffViewFontSize={12}
      diffViewHighlight
      diffViewWrap
      diffViewAddWidget={onSendNote !== undefined}
      renderWidgetLine={({ side, lineNumber, onClose }) => {
        if (!onSendNote) return null;
        const location =
          side === SplitSide.old
            ? `${oldPath}:${lineNumber} (before the change)`
            : `${path}:${lineNumber}`;
        return (
          <LineNoteForm
            location={location}
            onSend={(note) => onSendNote(`In ${location}: ${note}`)}
            onClose={onClose}
            onOpenChange={onNoteOpenChange}
          />
        );
      }}
    />
  );
}
