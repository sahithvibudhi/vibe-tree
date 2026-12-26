import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SITE = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, SITE), 'utf8');
const pages = [
  'index.html',
  ...readdirSync(new URL('docs/', SITE))
    .filter((name) => name.endsWith('.html'))
    .map((name) => `docs/${name}`)
];
const text = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();

const home = read('index.html');
const prompt = text(home.match(/<pre id="prompt">(.*?)<\/pre>/s)[1]);
const BREW = 'brew install --cask sahithvibudhi/tap/vibetree';

for (const page of pages) {
  test(`${page} links only to files and sections that exist`, () => {
    const html = read(page);
    for (const [, link] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      if (/^(https?|data):/.test(link)) continue;
      const [path, section] = link.split('#');
      const target = path ? new URL(path, new URL(page, SITE)) : new URL(page, SITE);
      const file = target.pathname.endsWith('/') ? new URL('index.html', target) : target;
      assert.ok(existsSync(fileURLToPath(file)), `${page} links to missing ${link}`);
      if (section) assert.ok(readFileSync(file, 'utf8').includes(`id="${section}"`), link);
    }
  });
}

test('the install steps use the same Homebrew command everywhere', () => {
  const readme = read('../../README.md');
  for (const source of [prompt, home, read('docs/index.html'), read('llms-full.txt'), readme]) {
    assert.ok(source.includes(BREW));
    assert.ok(!source.includes('--no-quarantine'));
  }
});

test('the README has the same install prompt as the site', () => {
  assert.ok(read('../../README.md').includes(prompt));
});

test('the prompt tells the agent to leave security warnings to the person', () => {
  assert.match(prompt, /don't turn off any protection/);
  assert.doesNotMatch(prompt, /xattr/);
  assert.match(prompt, /Ask me before you use sudo/);
});

test('the preview at the top is the start of the prompt', () => {
  const preview = text(home.match(/<pre aria-hidden="true">(.*?)<\/pre>/s)[1]);
  assert.ok(prompt.startsWith(preview));
});

test('search engines get the same questions and answers as readers', () => {
  const [faq] = [...home.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .map(([, json]) => JSON.parse(json))
    .filter((data) => data['@type'] === 'FAQPage');
  const shown = [...home.matchAll(/<summary>(.*?)<\/summary>\s*<p>(.*?)<\/p>/gs)].map(
    ([, question, answer]) => [text(question), text(answer)]
  );
  assert.ok(shown.length > 0);
  assert.deepEqual(
    faq.mainEntity.map(({ name, acceptedAnswer }) => [name, acceptedAnswer.text]),
    shown
  );
});
