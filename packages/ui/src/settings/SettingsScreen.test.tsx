import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { NumberField } from '../controls/NumberField';
import { SettingsScreen } from './SettingsScreen';

function show(content = <p>Theme</p>) {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(
    <SettingsScreen
      panes={[
        { id: 'general', title: 'General', description: 'For every project', content },
        { id: 'about', title: 'About', description: 'This app', content: <p>Version</p> }
      ]}
      selected="general"
      onSelect={onSelect}
      onClose={onClose}
    />
  );
  return { onSelect, onClose };
}

it('shows the selected section and asks for another', () => {
  const { onSelect } = show();
  expect(screen.getByRole('button', { name: 'General' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByText('Theme')).toBeInTheDocument();
  expect(screen.queryByText('Version')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'About' }));
  expect(onSelect).toHaveBeenCalledWith('about');
});

it('closes on Escape, except while typing', () => {
  const { onClose } = show(<input aria-label="Font" />);
  fireEvent.keyDown(screen.getByLabelText('Font'), { key: 'Escape' });
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledOnce();
});

it('reports a number only when it is complete and in range', () => {
  const onChange = vi.fn();
  render(<NumberField aria-label="Lines" value={500} min={100} max={9000} onChange={onChange} />);
  const input = screen.getByLabelText('Lines');

  fireEvent.change(input, { target: { value: '100' } });
  fireEvent.change(input, { target: { value: '1000' } });
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.blur(input);
  expect(onChange.mock.calls).toEqual([[1000]]);

  for (const value of ['5', '', '9001', '150.5']) {
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  }
  expect(onChange).toHaveBeenCalledOnce();
  expect(input).toHaveValue(500);
});
