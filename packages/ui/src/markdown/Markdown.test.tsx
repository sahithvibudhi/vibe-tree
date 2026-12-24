import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Markdown } from './Markdown';

function show(text: string) {
  const openUrl = vi.fn();
  const { container } = render(<Markdown text={text} openUrl={openUrl} />);
  return { container, openUrl };
}

describe('formatting', () => {
  it('formats headings, emphasis, lists and code', () => {
    const { container } = show(
      '## Summary\n\nFixed **both** bugs in `cart.ts`:\n\n1. Totals\n2. Rounding\n\n```ts\nconst a = 1;\n```'
    );
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByText('both').tagName).toBe('STRONG');
    expect(screen.getByText('cart.ts').tagName).toBe('CODE');
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Totals',
      'Rounding'
    ]);
    expect(container.querySelector('pre')).toHaveTextContent('const a = 1;');
  });

  it('formats tables and checklists', () => {
    show('| File | Lines |\n| --- | --- |\n| cart.ts | 12 |\n\n- [x] Tests\n- [ ] Docs');
    expect(screen.getByRole('columnheader', { name: 'File' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'cart.ts' })).toBeInTheDocument();
    const [tests, docs] = screen.getAllByRole('checkbox');
    expect(tests).toBeChecked();
    expect(docs).not.toBeChecked();
  });

  it('keeps single line breaks', () => {
    const { container } = show('Tests pass\nLint passes');
    expect(container.querySelectorAll('br')).toHaveLength(1);
  });
});

describe('untrusted text', () => {
  it('opens web links outside the app', () => {
    const { openUrl } = show('See [the pull request](https://example.com/1)');
    const link = screen.getByRole('link', { name: 'the pull request' });
    expect(link).toHaveAttribute('title', 'https://example.com/1');
    expect(fireEvent.click(link)).toBe(false);
    expect(openUrl).toHaveBeenCalledWith('https://example.com/1');
  });

  it('does not open a window on a middle click', () => {
    const { openUrl } = show('https://example.com/1');
    const link = screen.getByRole('link');
    const middleClick = createEvent('auxclick', link, {
      button: 1,
      bubbles: true,
      cancelable: true
    });
    fireEvent(link, middleClick);
    expect(middleClick.defaultPrevented).toBe(true);
    expect(openUrl).not.toHaveBeenCalled();
  });

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'vscode://file/a', 'src/cart.ts'])(
    'does not link to %s',
    (url) => {
      show(`[open](${url})`);
      expect(screen.getByText('open')).toBeInTheDocument();
      expect(screen.queryByRole('link')).toBeNull();
    }
  );

  it('shows HTML as text', () => {
    const { container } = show('<img src=x onerror="alert(1)">\n\nUse <b>bold</b>');
    expect(container.querySelector('img, b')).toBeNull();
    expect(container).toHaveTextContent('<img src=x onerror="alert(1)">');
    expect(container).toHaveTextContent('Use <b>bold</b>');
  });

  it('names pictures instead of loading them', () => {
    const { container } = show('![Before and after](https://example.com/pixel.png)');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Before and after')).toBeInTheDocument();
  });
});
