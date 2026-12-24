import { expect, it } from 'vitest';
import { firstMarkdownLine } from './firstLine';

it.each([
  ['**Done**: the `export` button works', 'Done: the export button works'],
  ['\n## Summary\n\nFixed it', 'Summary'],
  ['---\n- See [the docs](https://example.com)', 'See the docs'],
  ['```ts\nconst a = 1;\n```', 'const a = 1;'],
  ['Renamed user_id_map', 'Renamed user_id_map'],
  ['Finished', 'Finished'],
  ['\n\n', undefined],
  [undefined, undefined]
])('reads %j as %j', (text, expected) => {
  expect(firstMarkdownLine(text)).toBe(expected);
});
