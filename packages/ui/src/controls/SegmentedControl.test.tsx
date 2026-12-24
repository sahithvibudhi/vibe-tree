import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

const options = [
  { value: 'terminal', label: 'Terminal' },
  { value: 'changes', label: 'Changes' }
] as const;

it('reports the picked option and moves the highlight to it', () => {
  const onChange = vi.fn();
  const props = { options, onChange, 'aria-label': 'View' };
  const { rerender } = render(<SegmentedControl {...props} value="terminal" />);
  const highlight = screen.getByTestId('segment-highlight');
  expect(highlight).toHaveStyle({ transform: 'translateX(0%)' });

  fireEvent.click(screen.getByRole('button', { name: 'Changes' }));
  expect(onChange).toHaveBeenCalledWith('changes');

  rerender(<SegmentedControl {...props} value="changes" />);
  expect(screen.getByRole('button', { name: 'Changes' })).toHaveAttribute('aria-pressed', 'true');
  expect(highlight).toHaveStyle({ transform: 'translateX(100%)' });
});
