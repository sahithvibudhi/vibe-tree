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

const docs = pages.filter((page) => page.startsWith('docs/'));
const menuOf = (page) =>
  [...read(page).matchAll(/<a class="item(?: active)?" href="([^"]+)">(.*?)<\/a>/g)].map(
    ([, href, label]) => ({ href, label })
  );

test('every docs page has the same menu, with a link to each page', () => {
  const menu = menuOf('docs/index.html');
  assert.deepEqual(menu.map(({ href }) => `docs/${href}`).sort(), [...docs].sort());
  for (const page of docs) {
    assert.deepEqual(menuOf(page), menu, page);
    const [, active] = read(page).match(/<a class="item active" href="([^"]+)"/);
    assert.equal(`docs/${active}`, page);
  }
});

test('previous and next follow the order of the menu', () => {
  const order = menuOf('docs/index.html').map(({ href }) => href);
  order.forEach((href, index) => {
    const pager = read(`docs/${href}`).split('<div class="pager">')[1];
    const links = [...pager.matchAll(/<a href="([^"]+)"/g)].map(([, link]) => link);
    assert.deepEqual(links, [order[index - 1], order[index + 1]].filter(Boolean), href);
  });
});

test('search engines and agents are told about every docs page', () => {
  const full = read('llms-full.txt');
  for (const page of docs) {
    const url = `https://sahithvibudhi.github.io/vibe-tree/${page.replace('index.html', '')}`;
    assert.ok(read('sitemap.xml').includes(`<loc>${url}</loc>`), `sitemap.xml: ${url}`);
    assert.ok(read('llms.txt').includes(`(${url})`), `llms.txt: ${url}`);
    for (const [, heading] of read(page).matchAll(/<h[123]>(.*?)<\/h[123]>/g)) {
      assert.ok(full.includes(`# ${text(heading)}\n`), `llms-full.txt: ${heading}`);
    }
  }
});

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
