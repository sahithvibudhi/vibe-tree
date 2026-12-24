/** `branch` covers everything since the branch left its base: commits plus uncommitted work. */
export type DiffScope = 'unstaged' | 'staged' | 'branch';

export type ChangeKind =
  'added' | 'modified' | 'deleted' | 'renamed' | 'copied' | 'untracked' | 'conflicted';

export interface ChangedFile {
  path: string;
  /** Previous path, set for renames and copies. */
  oldPath?: string;
  kind: ChangeKind;
  additions: number;
  deletions: number;
  binary: boolean;
}

export interface ChangeSet {
  scope: DiffScope;
  /** Branch the `branch` scope is compared with. Unset when the repository has no default branch. */
  baseBranch?: string;
  files: ChangedFile[];
}
