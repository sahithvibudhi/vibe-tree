import { describe, expect, it } from 'vitest';
import { parseChangedFiles } from './git-diff-parser';

const raw = (status: string, ...paths: string[]) =>
  [`:100644 100644 1111111 2222222 ${status}`, ...paths].join('\0') + '\0';

describe('parseChangedFiles', () => {
  it('returns nothing for an empty diff', () => {
    expect(parseChangedFiles('')).toEqual([]);
  });

  it('joins status and line counts by path', () => {
    const output = raw('M', 'a.ts') + raw('D', 'b.ts') + '3\t1\ta.ts\0' + '0\t9\tb.ts\0';
    expect(parseChangedFiles(output)).toEqual([
      { path: 'a.ts', kind: 'modified', additions: 3, deletions: 1, binary: false },
      { path: 'b.ts', kind: 'deleted', additions: 0, deletions: 9, binary: false }
    ]);
  });

  it('keeps both paths of a rename and continues with the next record', () => {
    const output =
      raw('R090', 'old name.ts', 'new\tname.ts') +
      raw('A', 'z.ts') +
      '2\t1\t\0old name.ts\0new\tname.ts\0' +
      '5\t0\tz.ts\0';
    expect(parseChangedFiles(output)).toEqual([
      {
        path: 'new\tname.ts',
        oldPath: 'old name.ts',
        kind: 'renamed',
        additions: 2,
        deletions: 1,
        binary: false
      },
      { path: 'z.ts', kind: 'added', additions: 5, deletions: 0, binary: false }
    ]);
  });

  it('flags binary files', () => {
    const [file] = parseChangedFiles(raw('M', 'logo.png') + '-\t-\tlogo.png\0');
    expect(file).toMatchObject({ binary: true, additions: 0, deletions: 0 });
  });

  it('reports a conflicted file once', () => {
    const output = raw('U', 'a.ts') + raw('M', 'a.ts') + '4\t0\ta.ts\0';
    expect(parseChangedFiles(output)).toEqual([
      { path: 'a.ts', kind: 'conflicted', additions: 4, deletions: 0, binary: false }
    ]);
  });
});
