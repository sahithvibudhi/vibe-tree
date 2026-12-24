import type { KeyboardEvent } from 'react';
import type { ChangedFile, ChangeKind } from '@vibetree/core';

const KIND_BADGE: Record<ChangeKind, { letter: string; label: string; className: string }> = {
  added: { letter: 'A', label: 'Added', className: 'text-working' },
  untracked: { letter: 'N', label: 'New file', className: 'text-working' },
  modified: { letter: 'M', label: 'Modified', className: 'text-muted-foreground' },
  deleted: { letter: 'D', label: 'Deleted', className: 'text-destructive' },
  renamed: { letter: 'R', label: 'Renamed', className: 'text-attention' },
  copied: { letter: 'C', label: 'Copied', className: 'text-attention' },
  conflicted: { letter: '!', label: 'Conflict', className: 'text-attention' }
};

export function LineCounts({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className="font-mono text-xs tabular-nums whitespace-nowrap">
      <span className="text-working">+{additions}</span>{' '}
      <span className="text-destructive">-{deletions}</span>
    </span>
  );
}

interface ChangedFileListProps {
  files: ChangedFile[];
  selectedPath?: string;
  onSelect: (path: string) => void;
}

export function ChangedFileList({ files, selectedPath, onSelect }: ChangedFileListProps) {
  const moveSelection = (event: KeyboardEvent<HTMLUListElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = files.findIndex((file) => file.path === selectedPath) + step;
    if (!files[index]) return;
    onSelect(files[index].path);
    event.currentTarget.querySelectorAll('button')[index]?.focus();
  };

  return (
    <ul className="p-1.5 space-y-0.5" aria-label="Changed files" onKeyDown={moveSelection}>
      {files.map((file) => {
        const badge = KIND_BADGE[file.kind];
        const nameStart = file.path.lastIndexOf('/') + 1;
        const selected = file.path === selectedPath;
        return (
          <li key={file.path}>
            <button
              type="button"
              aria-current={selected}
              title={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
              onClick={() => onSelect(file.path)}
              className={`w-full flex items-center gap-2 px-2 h-7 rounded text-left transition-colors hover:bg-muted/50 ${
                selected ? 'bg-muted' : ''
              }`}
            >
              <span
                className={`font-mono text-xs w-3 text-center flex-shrink-0 ${badge.className}`}
                title={badge.label}
              >
                {badge.letter}
              </span>
              <span className="flex-1 min-w-0 flex items-baseline gap-1.5 text-sm">
                <span className="truncate">{file.path.slice(nameStart)}</span>
                <span className="truncate flex-1 text-xs text-muted-foreground">
                  {file.path.slice(0, Math.max(nameStart - 1, 0))}
                </span>
              </span>
              {file.binary ? (
                <span className="text-xs text-muted-foreground">binary</span>
              ) : (
                <LineCounts additions={file.additions} deletions={file.deletions} />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
