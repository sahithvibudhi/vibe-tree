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

it.each([
  ['applies to every match', { everywhere: true }, 'every match in the file'],
  ['replaces an existing file', { overwrites: true }, 'replaces the whole file']
])('says when an edit %s', (_, scope, label) => {
  render(<EditPreview file="src/a.ts" edit={{ before: '', after: 'b', ...scope }} />);
  expect(screen.getByText('src/a.ts')).toHaveTextContent(label);
});
