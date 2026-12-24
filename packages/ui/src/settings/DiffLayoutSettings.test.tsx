import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { resolveDiffLayout, useDiffLayoutPreference } from '../components/changes/diffLayout';
import { DiffLayoutSettings } from './DiffLayoutSettings';

vi.mock('@git-diff-view/react', () => ({
  DiffModeEnum: { Split: 'split', Unified: 'unified' },
  SplitSide: { old: 1, new: 2 },
  DiffView: ({ diffViewMode }: { diffViewMode: string }) => (
    <div data-testid="preview">{diffViewMode}</div>
  )
}));

beforeEach(() => localStorage.clear());

const ChangesOpenElsewhere = () => <p data-testid="elsewhere">{useDiffLayoutPreference()[0]}</p>;

it('previews the picked layout and applies it everywhere at once', () => {
  render(
    <>
      <DiffLayoutSettings theme="light" />
      <ChangesOpenElsewhere />
    </>
  );
  expect(screen.getByRole('radio', { name: 'Automatic' })).toBeChecked();

  fireEvent.click(screen.getByRole('radio', { name: 'Side by side' }));
  expect(screen.getByTestId('preview')).toHaveTextContent('split');
  expect(screen.getByTestId('elsewhere')).toHaveTextContent('split');

  fireEvent.click(screen.getByRole('radio', { name: 'Stacked' }));
  expect(screen.getByTestId('preview')).toHaveTextContent('unified');

  fireEvent.click(screen.getByRole('radio', { name: 'Automatic' }));
  expect(screen.getByTestId('elsewhere')).toHaveTextContent('auto');
});

it('only looks at the width when the choice is automatic', () => {
  expect(resolveDiffLayout('auto', 800)).toBe('split');
  expect(resolveDiffLayout('auto', 799)).toBe('unified');
  expect(resolveDiffLayout('split', 100)).toBe('split');
  expect(resolveDiffLayout('unified', 2000)).toBe('unified');
});
