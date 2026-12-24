import { fromMarkdown } from 'mdast-util-from-markdown';
import { toString } from 'mdast-util-to-string';

/** The first line of markdown that has words in it, without its formatting */
export function firstMarkdownLine(text?: string): string | undefined {
  for (const line of text?.split('\n') ?? []) {
    const words = toString(fromMarkdown(line.trim())).trim();
    if (words) return words;
  }
  return undefined;
}
