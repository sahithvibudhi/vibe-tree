import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { RollingNumber } from './RollingNumber';

it('replaces only the digits that changed', () => {
  const { container, rerender } = render(<RollingNumber>129</RollingNumber>);
  const digits = () => [...container.querySelectorAll('span > span')];
  const before = digits();

  rerender(<RollingNumber>139</RollingNumber>);
  const after = digits();
  expect(screen.getByText('3')).toBeInTheDocument();
  expect(container).toHaveTextContent('139');
  expect(after.map((digit, index) => digit === before[index])).toEqual([true, false, true]);
});
