import assert from 'node:assert/strict';
import { test } from 'node:test';
import { problemsOf } from './problems.ts';
import { STORIES } from './stories.ts';

const pictures = ['a--b-uk-360.png', 'a--b-uk-1280.png', 'a--b-en-360.png', 'a--b-en-1280.png'];
const found = { platform: 'darwin', wanted: ['a--b'], built: ['a--b', 'c--d'], pictures };

void test('NFR-02: 40 different pages are protected', () => {
  assert.equal(new Set(STORIES).size, 40);
  assert.equal(STORIES.length, 40);
});

void test('NFR-02: a complete set has no problems', () => {
  assert.deepEqual(problemsOf(found, false), []);
});

void test('NFR-02: a renamed story is a problem, also for an update', () => {
  const renamed = { ...found, built: ['c--d'] };
  assert.deepEqual(problemsOf(renamed, false), ['there is no story a--b']);
  assert.deepEqual(problemsOf(renamed, true), ['there is no story a--b']);
});

void test('NFR-02: a missing picture is a problem until an update makes it', () => {
  const missing = { ...found, pictures: pictures.slice(1) };
  assert.deepEqual(problemsOf(missing, false), ['a--b-uk-360.png is missing']);
  assert.deepEqual(problemsOf(missing, true), []);
});

void test('NFR-02: a picture without a page is a problem', () => {
  const extra = { ...found, pictures: [...pictures, 'c--d-uk-360.png'] };
  assert.deepEqual(problemsOf(extra, false), ['c--d-uk-360.png belongs to no page of the list']);
  assert.deepEqual(problemsOf(extra, true), ['c--d-uk-360.png belongs to no page of the list']);
});

void test('NFR-02: another system does not compare', () => {
  const problems = problemsOf({ ...found, platform: 'linux' }, true);
  assert.deepEqual(problems, ['the pictures were made on macOS, not linux']);
});
