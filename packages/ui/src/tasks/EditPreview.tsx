import React from 'react';
import type { ProposedEdit } from '@vibetree/core';
import { card } from '../controls/styles';

type LineKind = 'same' | 'removed' | 'added';

const LINE_STYLE: Record<LineKind, { mark: string; className: string }> = {
  same: { mark: ' ', className: 'text-muted-foreground' },
  removed: { mark: '-', className: 'bg-[hsl(var(--diff-removed))]' },
  added: { mark: '+', className: 'bg-[hsl(var(--diff-added))]' }
};

const splitLines = (text: string): string[] => (text ? text.replace(/\n$/, '').split('\n') : []);

/** Agents quote the lines around a change to locate it, so matching ends are not part of it */
export function editLines({ before, after }: ProposedEdit): Array<[LineKind, string]> {
  const old = splitLines(before);
  const next = splitLines(after);
  const shortest = Math.min(old.length, next.length);

  let start = 0;
  while (start < shortest && old[start] === next[start]) start += 1;
  let end = 0;
  while (end < shortest - start && old[old.length - 1 - end] === next[next.length - 1 - end]) {
    end += 1;
  }

  const as = (kind: LineKind, lines: string[]) =>
    lines.map((line): [LineKind, string] => [kind, line]);
  return [
    ...as('same', old.slice(0, start)),
    ...as('removed', old.slice(start, old.length - end)),
    ...as('added', next.slice(start, next.length - end)),
    ...as('same', old.slice(old.length - end))
  ];
}

interface EditPreviewProps {
  file: string;
  edit: ProposedEdit;
}

export const EditPreview: React.FC<EditPreviewProps> = ({ file, edit }) => {
  const scope = edit.overwrites
    ? 'replaces the whole file'
    : edit.everywhere && 'every match in the file';
  return (
    <div className={`${card} mt-2 font-mono text-xs leading-relaxed`}>
      <p className="break-words border-b px-3.5 py-2">
        {file}
        {scope && <span className="ml-2 font-sans text-muted-foreground">{scope}</span>}
      </p>
      <div className="max-h-80 overflow-auto py-1">
        {editLines(edit).map(([kind, line], index) => (
          <div
            key={index}
            className={`flex select-text whitespace-pre-wrap px-3.5 ${LINE_STYLE[kind].className}`}
          >
            <span className="w-4 flex-none select-none">{LINE_STYLE[kind].mark}</span>
            <span className="min-w-0 break-words">{line || ' '}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
