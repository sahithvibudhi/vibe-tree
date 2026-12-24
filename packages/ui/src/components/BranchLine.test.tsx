import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BranchLine } from './BranchLine';

const draw = (index: number, count: number) => {
  const { queryByTestId } = render(<BranchLine index={index} count={count} />);
  return { trunk: !!queryByTestId('branch-trunk'), limb: !!queryByTestId('branch-limb') };
};

describe('BranchLine', () => {
  it.each([
    ['a lone worktree has no lines', 0, 1, { trunk: false, limb: false }],
    ['the main worktree starts the trunk', 0, 3, { trunk: true, limb: false }],
    ['a middle row branches off and lets the trunk pass', 1, 3, { trunk: true, limb: true }],
    ['the last row ends the trunk', 2, 3, { trunk: false, limb: true }]
  ])('%s', (_name, index, count, expected) => {
    expect(draw(index, count)).toEqual(expected);
  });
});
