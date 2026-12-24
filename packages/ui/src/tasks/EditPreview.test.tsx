import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EditPreview, editLines } from './EditPreview';

describe('editLines', () => {
  it('keeps the lines around a change', () => {
    expect(editLines({ before: 'a\nb\nc', after: 'a\nx\ny\nc' })).toEqual([
      ['same', 'a'],
      ['removed', 'b'],
      ['added', 'x'],
      ['added', 'y'],
      ['same', 'c']
    ]);
  });

  it('counts a repeated line once', () => {
    expect(editLines({ before: 'a', after: 'a\na' })).toEqual([
      ['same', 'a'],
      ['added', 'a']
    ]);
  });

  it('shows a new file and a deletion', () => {
    expect(editLines({ before: '', after: 'a\n' })).toEqual([['added', 'a']]);
    expect(editLines({ before: 'a', after: '' })).toEqual([['removed', 'a']]);
  });
});

it('says when an edit applies to every match', () => {
  render(<EditPreview file="src/a.ts" edit={{ before: 'a', after: 'b', everywhere: true }} />);
  expect(screen.getByText('src/a.ts')).toHaveTextContent('every match in the file');
});
