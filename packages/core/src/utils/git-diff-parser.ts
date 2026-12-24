import type { ChangedFile, ChangeKind } from '../types/diff';

const KIND_BY_STATUS: Record<string, ChangeKind> = {
  A: 'added',
  D: 'deleted',
  R: 'renamed',
  C: 'copied',
  U: 'conflicted'
};

/**
 * Parses `git diff --raw --numstat -z`: every raw record first, then every
 * numstat record. Renames and copies carry two paths in both sections.
 */
export function parseChangedFiles(output: string): ChangedFile[] {
  const fields = output.split('\0');
  const files = new Map<string, ChangedFile>();
  let i = 0;

  while (fields[i]?.startsWith(':')) {
    const status = fields[i].slice(fields[i].lastIndexOf(' ') + 1)[0];
    const kind = KIND_BY_STATUS[status] ?? 'modified';
    const hasOldPath = status === 'R' || status === 'C';
    const oldPath = hasOldPath ? fields[i + 1] : undefined;
    const path = fields[i + (hasOldPath ? 2 : 1)];
    i += hasOldPath ? 3 : 2;

    // A conflicted file is reported as U and again as M
    if (files.get(path)?.kind === 'conflicted') continue;
    files.set(path, {
      path,
      ...(oldPath !== undefined && { oldPath }),
      kind,
      additions: 0,
      deletions: 0,
      binary: false
    });
  }

  while (fields[i]) {
    const [additions, deletions, ...rest] = fields[i].split('\t');
    const inlinePath = rest.join('\t');
    const path = inlinePath || fields[i + 2];
    i += inlinePath ? 1 : 3;

    const file = files.get(path);
    if (!file) continue;
    file.binary = additions === '-';
    file.additions = Number(additions) || 0;
    file.deletions = Number(deletions) || 0;
  }

  return [...files.values()];
}
