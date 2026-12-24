import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangedFile, ChangeSet, DiffScope } from '@vibetree/core';
import { ChangesView } from './ChangesView';
import type { ChangesSource } from './useChangeSet';

interface DiffViewStubProps {
  data: { hunks: string[] };
  diffViewMode: number;
  renderWidgetLine: (props: {
    side: number;
    lineNumber: number;
    onClose: () => void;
  }) => React.ReactNode;
}

const onWidgetClose = vi.fn();

vi.mock('@git-diff-view/react', () => ({
  DiffModeEnum: { Split: 3, Unified: 4 },
  SplitSide: { old: 1, new: 2 },
  DiffView: ({ data, diffViewMode, renderWidgetLine }: DiffViewStubProps) => (
    <div data-testid="diff" data-mode={diffViewMode}>
      {data.hunks[0]}
      {renderWidgetLine({ side: 2, lineNumber: 7, onClose: onWidgetClose })}
    </div>
  )
}));

const changed = (path: string, overrides: Partial<ChangedFile> = {}): ChangedFile => ({
  path,
  kind: 'modified',
  additions: 2,
  deletions: 1,
  binary: false,
  ...overrides
});

const diffText = (path: string) => `diff --git a/${path} b/${path}\n@@ -1 +1 @@\n+${path} body\n`;

function createSource(byScope: Partial<Record<DiffScope, ChangedFile[]>>) {
  return {
    getChangeSet: vi.fn(async (scope: DiffScope): Promise<ChangeSet> => ({
      scope,
      ...(scope === 'branch' && { baseBranch: 'main' }),
      files: byScope[scope] ?? []
    })),
    getFileDiff: vi.fn(async (_scope: DiffScope, file: ChangedFile) => diffText(file.path))
  } satisfies ChangesSource;
}

const fileButton = (name: RegExp) =>
  within(screen.getByRole('list', { name: 'Changed files' })).getByRole('button', { name });

beforeEach(() => {
  localStorage.clear();
  onWidgetClose.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ChangesView', () => {
  it('opens on the branch scope with totals and the first file', async () => {
    const source = createSource({
      branch: [changed('src/a.ts'), changed('b.ts', { kind: 'untracked', additions: 5 })]
    });
    render(<ChangesView source={source} />);

    expect(await screen.findByText(/src\/a\.ts body/)).toBeInTheDocument();
    expect(screen.getByText('2 files')).toBeInTheDocument();
    expect(screen.getByText('since main')).toBeInTheDocument();
    expect(screen.getByText('+7')).toBeInTheDocument();
    expect(fileButton(/b\.ts/)).toBeInTheDocument();
  });

  it('puts its controls in the toolbar it is given', async () => {
    const toolbar = document.body.appendChild(document.createElement('div'));
    const source = createSource({ branch: [changed('a.ts')] });
    const { container } = render(<ChangesView source={source} toolbar={toolbar} />);
    await screen.findByText(/a\.ts body/);
    expect(within(toolbar).getByLabelText('Show')).toBeInTheDocument();
    expect(within(container).queryByLabelText('Show')).not.toBeInTheDocument();
    toolbar.remove();
  });

  it('moves the selection with the arrow keys', async () => {
    render(<ChangesView source={createSource({ branch: [changed('a.ts'), changed('b.ts')] })} />);
    await screen.findByText(/a\.ts body/);

    fireEvent.keyDown(fileButton(/a\.ts/), { key: 'ArrowDown' });

    expect(await screen.findByText(/b\.ts body/)).toBeInTheDocument();
    expect(fileButton(/b\.ts/)).toHaveFocus();
  });

  it('selects a file of the new scope after switching', async () => {
    const source = createSource({ branch: [changed('a.ts')], staged: [changed('c.ts')] });
    render(<ChangesView source={source} />);
    await screen.findByText(/a\.ts body/);

    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'staged' } });
    expect(await screen.findByText(/c\.ts body/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'unstaged' } });
    expect(await screen.findByText('No unstaged changes')).toBeInTheDocument();
  });

  it('ignores a slow diff that arrives after another file was selected', async () => {
    const source = createSource({ branch: [changed('a.ts'), changed('b.ts')] });
    let finishA: (text: string) => void = () => {};
    source.getFileDiff.mockImplementation((_scope, file) =>
      file.path === 'a.ts'
        ? new Promise((resolve) => (finishA = resolve))
        : Promise.resolve(diffText('b.ts'))
    );
    render(<ChangesView source={source} />);
    fireEvent.click(await screen.findByRole('button', { name: /b\.ts/ }));
    await screen.findByText(/b\.ts body/);

    await act(async () => finishA(diffText('a.ts')));
    expect(screen.getByTestId('diff')).toHaveTextContent('b.ts body');
  });

  it('picks up background edits', async () => {
    vi.useFakeTimers();
    const source = createSource({ branch: [changed('a.ts')] });
    render(<ChangesView source={source} />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByTestId('diff')).toHaveTextContent('a.ts body');

    source.getFileDiff.mockResolvedValue('@@ -1 +1 @@\n+edited again\n');
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByTestId('diff')).toHaveTextContent('edited again');
  });

  it('keeps showing the files when a refresh fails', async () => {
    const source = createSource({ branch: [changed('a.ts')] });
    render(<ChangesView source={source} />);
    await screen.findByText(/a\.ts body/);

    source.getChangeSet.mockRejectedValueOnce(new Error('connection lost'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('connection lost');
    expect(screen.getByTestId('diff')).toBeInTheDocument();
  });

  it('remembers the chosen layout', async () => {
    const source = createSource({ branch: [changed('a.ts')] });
    const { unmount } = render(<ChangesView source={source} />);
    expect(await screen.findByTestId('diff')).toHaveAttribute('data-mode', '4');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to split view' }));
    expect(screen.getByTestId('diff')).toHaveAttribute('data-mode', '3');

    unmount();
    render(<ChangesView source={source} />);
    expect(await screen.findByTestId('diff')).toHaveAttribute('data-mode', '3');
  });

  it('explains files that have no diff to render', async () => {
    const source = createSource({
      branch: [
        changed('a.png', { binary: true }),
        changed('new.ts', { kind: 'renamed', oldPath: 'old.ts', additions: 0, deletions: 0 })
      ]
    });
    source.getFileDiff.mockResolvedValue('diff --git a/x b/x\n');
    render(<ChangesView source={source} />);
    expect(await screen.findByText('Binary file, no preview')).toBeInTheDocument();

    fireEvent.click(fileButton(/new\.ts/));
    expect(await screen.findByText('Renamed from old.ts, content unchanged')).toBeInTheDocument();
  });

  it('asks before rendering a very large diff', async () => {
    render(
      <ChangesView source={createSource({ branch: [changed('big.ts', { additions: 9000 })] })} />
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Show anyway' }));
    expect(screen.getByTestId('diff')).toBeInTheDocument();
  });

  it('sends a line note with its location, and pauses diff reloads while it is open', async () => {
    const onSendNote = vi.fn().mockResolvedValue(true);
    const source = createSource({ branch: [changed('a.ts')] });
    render(<ChangesView source={source} onSendNote={onSendNote} />);

    const input = await screen.findByLabelText('Note about a.ts:7');
    const loads = source.getFileDiff.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh changes' }));
    await waitFor(() => expect(source.getChangeSet).toHaveBeenCalledTimes(2));
    expect(source.getFileDiff).toHaveBeenCalledTimes(loads);

    fireEvent.change(input, { target: { value: 'use a map' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onWidgetClose).toHaveBeenCalled());
    expect(onSendNote).toHaveBeenCalledWith('In a.ts:7: use a map');
  });

  it('keeps a line note that could not be sent', async () => {
    const onSendNote = vi.fn().mockResolvedValue(false);
    render(
      <ChangesView source={createSource({ branch: [changed('a.ts')] })} onSendNote={onSendNote} />
    );
    const input = await screen.findByLabelText('Note about a.ts:7');
    fireEvent.change(input, { target: { value: 'keep me' } });
    await act(async () => fireEvent.keyDown(input, { key: 'Enter' }));
    expect(onWidgetClose).not.toHaveBeenCalled();
    expect(input).toHaveValue('keep me');
  });
});
