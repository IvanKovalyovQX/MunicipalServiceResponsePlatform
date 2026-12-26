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

test('stage1-admin-categories AC-NFR-01 DOC-05: platform admins read how categories work', () => {
  for (const [locale, parts] of Object.entries({
    en: ['Add a category', 'Edit a category', 'Disable and enable', 'Delete a category'],
    uk: ['Додайте категорію', 'Змініть категорію', 'Вимкніть або увімкніть', 'Видаліть категорію'],
  })) {
    const text = read(locale, 'categories.md');
    assert.equal(headOf(text).roles, '[PLATFORM_ADMIN]');
    for (const heading of parts) assert.ok(sectionOf(text, heading), `${locale}: ${heading}`);
    for (const limit of ['80', '200', '10']) assert.ok(text.includes(limit), `${locale}: ${limit}`);
  }
});

test('stage1-admin-departments AC-NFR-01 DOC-05: platform admins read how departments work', () => {
  for (const [locale, parts, sentences] of [
    [
      'en',
      ['Add a department', 'Rename a department', 'Delete a department', 'Move open complaints'],
      ['The new units have no executors yet', 'can only reject them, or move them', '2 to 80'],
    ],
    [
      'uk',
      ['Додайте службу', 'Перейменуйте службу', 'Видаліть службу', 'Перемістіть відкриті'],
      ['Нові підрозділи ще не мають виконавців', 'лише відхилити їх або перемістити', '2 до 80'],
    ],
  ]) {
    const text = read(locale, 'departments.md');
    assert.equal(headOf(text).roles, '[PLATFORM_ADMIN]');
    for (const heading of parts) assert.ok(sectionOf(text, heading), `${locale}: ${heading}`);
    for (const part of sentences) assert.ok(text.includes(part), `${locale}: ${part}`);
  }
  const reasons = { en: 'its department has been deleted', uk: 'його службу видалено' };
  for (const [locale, reason] of Object.entries(reasons)) {
    assert.ok(read(locale, 'staff-management.md').includes(reason), locale);
  }
});

test('stage1-admin-routes AC-NFR-01 DOC-05: platform admins read how routes work', () => {
  for (const [locale, parts, sentences] of [
    [
      'en',
      ['Read the list', 'Change a route', 'Remove a route', 'Set a missing route', 'When the main'],
      [
        'Check first that the unit has executors',
        'does not come back by itself',
        'until a portal administrator sends them on',
        'does not remember that it was set by hand',
      ],
    ],
    [
      'uk',
      ['Прочитайте список', 'Змініть маршрут', 'Видаліть маршрут', 'Задайте відсутній', 'Коли змі'],
      [
        'Спочатку перевірте, чи є в підрозділі виконавці',
        'не повертається сам',
        'доки адміністратор порталу не надішле їх далі',
        'не пам’ятає, що його задали вручну',
      ],
    ],
  ]) {
    const text = read(locale, 'routes.md');
    assert.equal(headOf(text).roles, '[PLATFORM_ADMIN]');
    for (const heading of parts) assert.ok(sectionOf(text, heading), `${locale}: ${heading}`);
    for (const part of sentences) assert.ok(text.includes(part), `${locale}: ${part}`);
  }
  // The two other articles no longer promise every district to the main department.
  const spec = readFileSync(
    new URL('../docs/specs/stage1-admin-routes/spec.md', import.meta.url),
    'utf8',
  );
  const changes = spec.slice(spec.indexOf('### 5.6'), spec.indexOf('### 5.7')).split('\n');
  const rows = changes
    .filter((line) => /^\| .*`(en|uk)` \|/.test(line))
    .map((line) => line.slice(2, -2).split(' | '));
  assert.equal(rows.length, 12);
  for (const [place, old, wanted] of rows) {
    const locale = place.includes('`en`') ? 'en' : 'uk';
    const texts = ['categories.md', 'departments.md'].map((file) => read(locale, file));
    assert.ok(
      texts.some((text) => text.includes(wanted)),
      wanted,
    );
    assert.ok(!texts.some((text) => text.includes(old)), old);
  }
});

/** The section of an article with this heading, up to the next one. */
const sectionOf = (text, heading) => text.split(/^## /m).find((part) => part.startsWith(heading));

test('stage1-emails D-08 DOC-02: staff read who gets an email, and what is not in it', () => {
  for (const [locale, file, heading, sentence] of [
    [
      ...['en', 'complaints-executor.md', 'What you can do'],
      'When you mark a complaint as resolved or reject it, its author and the residents who follow it get an email. Your comment is not in the email; the author reads it on the complaint page.',
    ],
    [
      ...['uk', 'complaints-executor.md', 'Що можна зробити'],
      'Коли ви позначаєте звернення вирішеним або відхиляєте його, автор і мешканці, які за ним стежать, отримують лист. Вашого коментаря в листі немає: автор читає його на сторінці звернення.',
    ],
    [
      ...['en', 'complaints-portal-admin.md', 'Other actions'],
      'When you reject a complaint, its author and the residents who follow it get an email with the reason from the list. Your comment is not in the email. While your city is switched off, followers get no emails.',
    ],
    [
      ...['uk', 'complaints-portal-admin.md', 'Інші дії'],
      'Коли ви відхиляєте звернення, автор і мешканці, які за ним стежать, отримують лист із причиною зі списку. Вашого коментаря в листі немає. Поки місто вимкнено, ті, хто стежить, листів не отримують.',
    ],
  ]) {
    assert.ok(sectionOf(read(locale, file), heading)?.includes(sentence), `${locale}/${file}`);
  }
});
