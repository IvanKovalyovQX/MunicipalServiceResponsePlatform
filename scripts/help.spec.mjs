import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const HELP = new URL('../docs/help/', import.meta.url);
const read = (locale, file) => readFileSync(new URL(`${locale}/${file}`, HELP), 'utf8');
/** `slug`, `title` and `roles` at the top of an article. */
const headOf = (text) =>
  Object.fromEntries(
    (/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '').split('\n').map((line) => {
      const at = line.indexOf(':');
      return [line.slice(0, at), line.slice(at + 1).trim()];
    }),
  );
const files = readdirSync(new URL('en/', HELP));

test('DOC-03: every article exists in both languages, for the same roles', () => {
  assert.deepEqual(readdirSync(new URL('uk/', HELP)), files);
  for (const file of files) {
    const [uk, en] = [headOf(read('uk', file)), headOf(read('en', file))];
    assert.equal(en.slug, file.replace(/\.md$/, ''));
    assert.ok(en.title && en.roles, file);
    assert.deepEqual([uk.slug, uk.roles], [en.slug, en.roles]);
    assert.match(uk.title, /[а-яіїєґ]/i);
  }
});

test('stage1-queue AC-63 DOC-02: the articles about complaints are there', () => {
  for (const name of ['complaints-executor', 'complaints-view', 'complaints-portal-admin']) {
    assert.ok(files.includes(`${name}.md`), name);
  }
});
