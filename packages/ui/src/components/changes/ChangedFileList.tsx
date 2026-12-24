import type { KeyboardEvent } from 'react';
import type { ChangedFile, ChangeKind } from '@vibetree/core';

const KINDS: Record<ChangeKind, { letter: string; label: string; className: string }> = {
  added: { letter: 'A', label: 'Added', className: 'text-working' },
  untracked: { letter: 'N', label: 'New', className: 'text-working' },
  modified: { letter: 'M', label: 'Modified', className: 'text-muted-foreground' },
  deleted: { letter: 'D', label: 'Deleted', className: 'text-destructive' },
  renamed: { letter: 'R', label: 'Renamed', className: 'text-muted-foreground' },
  copied: { letter: 'C', label: 'Copied', className: 'text-muted-foreground' },
  conflicted: { letter: '!', label: 'Conflict', className: 'text-attention' }
};

export function FileKind({ kind }: { kind: ChangeKind }) {
  return <span className={`flex-none ${KINDS[kind].className}`}>{KINDS[kind].label}</span>;
}

export function LineCounts({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className="inline-flex flex-none gap-1 whitespace-nowrap text-xs tabular-nums">
      {additions > 0 && <span className="text-working">+{additions}</span>}
      {deletions > 0 && <span className="text-destructive">−{deletions}</span>}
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
    <ul className="space-y-px p-1.5" aria-label="Changed files" onKeyDown={moveSelection}>
      {files.map((file) => {
        const kind = KINDS[file.kind];
        const nameStart = file.path.lastIndexOf('/') + 1;
        const selected = file.path === selectedPath;
        return (
          <li key={file.path}>
            <button
              type="button"
              aria-current={selected}
              title={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
              onClick={() => onSelect(file.path)}
              className={`flex h-7 w-full items-center gap-2 rounded-md px-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selected ? 'bg-accent' : 'hover:bg-muted'
              }`}
            >
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                <span className="max-w-full flex-none truncate">{file.path.slice(nameStart)}</span>
                <span className="min-w-0 truncate text-xs text-muted-foreground">
                  {file.path.slice(0, Math.max(nameStart - 1, 0))}
                </span>
              </span>
              {file.binary ? (
                <span className="text-xs text-muted-foreground">binary</span>
              ) : (
                <LineCounts additions={file.additions} deletions={file.deletions} />
              )}
              <span
                className={`w-3 flex-none text-center text-xs font-medium ${kind.className}`}
                title={kind.label}
              >
                {kind.letter}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
