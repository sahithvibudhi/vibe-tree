import { useMemo } from 'react';
import { ChangesView } from '@vibetree/ui';
import type { ChangesSource } from '@vibetree/ui';
import '@git-diff-view/react/styles/diff-view.css';
import { backend } from '../services/backend';

interface GitDiffViewProps {
  worktreePath: string;
  theme?: 'light' | 'dark';
}

export function GitDiffView({ worktreePath, theme }: GitDiffViewProps) {
  const source = useMemo<ChangesSource>(
    () => ({
      getChangeSet: (scope) => backend.git.changeSet(worktreePath, scope),
      getFileDiff: (scope, file) => backend.git.fileDiff(worktreePath, scope, file)
    }),
    [worktreePath]
  );

  return <ChangesView key={worktreePath} source={source} theme={theme} />;
}
