import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { enAdmin } from '../packages/i18n/src/locales/en-admin.ts';
import { ukAdmin } from '../packages/i18n/src/locales/uk-admin.ts';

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
    assert.deepEqual([uk.slug, uk.roles, uk.see], [en.slug, en.roles, en.see]);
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

/** stage3-new-city-catalog 4.8: the article about a new city, and six changes of other articles. */
const catalogSpec = readFileSync(
  new URL('../docs/specs/stage3-new-city-catalog/spec.md', import.meta.url),
  'utf8',
);
const catalogHelp = catalogSpec.slice(
  catalogSpec.indexOf('### 4.8'),
  catalogSpec.indexOf('\n## 5. '),
);
/**
 * stage3-new-city-staff 4.11: three of those six texts, one of stage3-disabled-city and some of the
 * article about a new city are approved again, and there are new ones.
 */
const staffSpec = readFileSync(
  new URL('../docs/specs/stage3-new-city-staff/spec.md', import.meta.url),
  'utf8',
);
const staffHelp = staffSpec.slice(staffSpec.indexOf('### 4.11'), staffSpec.indexOf('\n## 5. '));
const staffTexts = (locale) =>
  [...staffHelp.matchAll(/^- (en|uk): "(.+)"$/gm)]
    .filter(([, found]) => found === locale)
    .map(([, , text]) => text);
/** The sections of the article about a new city: a new one, then two that replace earlier ones. */
const staffSections = (locale) =>
  [...staffHelp.matchAll(/^- (en|uk), "(## .+?)": "(.+)"$/gm)]
    .filter(([, found]) => found === locale)
    .map(([, , heading, text]) => [heading, text]);
const catalogTexts = (locale) => {
  const [order, departments, map] = staffTexts(locale);
  return [...catalogHelp.matchAll(/^ {3}- (en|uk): "(.+)"$/gm)]
    .filter(([, found]) => found === locale)
    .map(([, , text], place) => ({ 1: order, 4: departments, 5: map })[place] ?? text);
};
/** The article that the slice before approved, with what this one approves. */
function withStaff(locale, article) {
  const isUk = locale === 'uk';
  const gone = isUk
    ? ' Призначити працівників у місто ще не можна.'
    : ' Staff cannot be given to the city yet.';
  assert.equal(article.split(gone).length, 2);
  const [[giving, how], ...replaced] = staffSections(locale);
  assert.equal(replaced.length, 2);
  const sections = article.replace(gone, '').trimEnd().split('\n\n## ');
  const wanted = sections.flatMap((section) => {
    const [heading] = section.split('\n');
    const found = replaced.findIndex(([name]) => name === `## ${heading}`);
    if (found < 0) return [section];
    const own = `${heading}\n\n${replaced[found][1]}`;
    return found === 0 ? [`${giving.slice(3)}\n\n${how}`, own] : [own];
  });
  assert.equal(wanted.length, sections.length + 1);
  return `${wanted.join('\n\n## ')}\n`;
}

test('stage3-new-city-staff AC-10 (the help only) ADM-01 DOC-03 DOC-05: staff read how people are given to a city before it is opened', () => {
  const gone =
    /can be given (?:to it )?(?:only )?after the opening|Staff cannot be given|another, enabled city|лише після відкриття|працівників у місто ще не можна|іншого, увімкненого міста/;
  for (const [locale, heading, next, before] of [
    [
      ...['en', '## A city that is not open yet', '## Inactive units'],
      'You get an email saying that the first one is still waiting.',
    ],
    [
      ...['uk', '## Місто, яке ще не відкрите', '## Неактивні підрозділи'],
      'Ви отримаєте лист про те, що перший ще розглядають.',
    ],
  ]) {
    const texts = staffTexts(locale);
    assert.equal(texts.length, 6);
    const [, , , request, asking, signingIn] = texts;
    const points = [
      ...staffHelp
        .slice(staffHelp.indexOf(`"${heading}"`))
        .split('\n\n')[1]
        .matchAll(/^- "(.+)"$/gm),
    ].map(([, text]) => `- ${text}`);
    assert.equal(points.length, 3);
    const managing = read(locale, 'staff-management.md');
    assert.ok(managing.includes(`\n\n${heading}\n\n${points.join('\n')}\n\n${next}\n`), locale);
    assert.match(managing, /\n- [^\n]+\n\n[^\n]+\n\n[^\n]+\n$/);
    const city = managing.split('\n').find((line) => line.endsWith(` ${request}`));
    assert.ok(city?.startsWith(locale === 'uk' ? '- Поки місто вимкнене' : '- While a city'));
    assert.ok(
      read(locale, 'staff-access.md').includes(` ${before}\n\n${asking}\n\n${signingIn}\n\n## `),
      locale,
    );
    for (const file of files) assert.doesNotMatch(read(locale, file), gone, `${locale} ${file}`);
  }
});

const boundarySpec = readFileSync(
  new URL('../docs/specs/stage3-boundary-page/spec.md', import.meta.url),
  'utf8',
);
const boundaryHelp = boundarySpec.slice(boundarySpec.indexOf('### 9.3'));
/** What publishing a map does to a draft of boundaries. */
const outdatesDraft = (locale) => {
  const texts = [...boundaryHelp.matchAll(/^> (.+)$/gm)].map(([, text]) => text);
  assert.equal(texts.length, 2);
  return texts[locale === 'en' ? 0 : 1];
};

const moveSpec = readFileSync(
  new URL('../docs/specs/stage3-boundary-move/spec.md', import.meta.url),
  'utf8',
);
const pointsSpec = readFileSync(
  new URL('../docs/specs/stage3-boundary-points/spec.md', import.meta.url),
  'utf8',
);
/** stage3-boundary-points 8.2: what the heading becomes, and what takes the place of a paragraph. */
const withPoints = (locale, text) => {
  const part = pointsSpec.slice(pointsSpec.indexOf(`In \`docs/help/${locale}/`));
  const [, heading, renamed, old] = part
    .match(
      /heading "(.+?)" to "(.+?)", and replace "(.+?)" with:|rename "(.+?)" to "(.+?)", and replace "(.+?)" with:/,
    )
    .filter((it) => it !== undefined);
  const [, body] = part.match(/```markdown\n(.+?)```/s);
  const result = text.replace(`## ${heading}\n`, `## ${renamed}\n`).replace(`${old}\n`, () => body);
  assert.ok(result.includes(`## ${renamed}\n`) && result.includes(body), locale);
  assert.ok(!result.includes(heading) && !result.includes(old), locale);
  return result;
};
/** The sections about moving points, saving and unsaved changes. */
const movingPoints = (locale) =>
  moveSpec.match(
    new RegExp(
      `\`docs/help/${locale}/district-boundaries\\.md\`[^\n]*\n\n\`\`\`markdown\n(.+?)\`\`\``,
      's',
    ),
  )[1];

const previewSpec = readFileSync(
  new URL('../docs/specs/stage3-boundary-preview/spec.md', import.meta.url),
  'utf8',
);
const previewHelp = previewSpec.slice(
  previewSpec.indexOf('### 8.3'),
  previewSpec.indexOf('\n## 9. As built'),
);
const bordersSpec = readFileSync(
  new URL('../docs/specs/stage3-boundary-publish/spec.md', import.meta.url),
  'utf8',
);
const bordersHelp = bordersSpec.slice(
  bordersSpec.indexOf('### 8.3'),
  bordersSpec.indexOf('\n## 9. As built'),
);
/** stage3-boundary-publish 8.3: one section more about publishing. */
const withPublishing = (locale, text) => {
  const quotes = bordersHelp.match(/(?:^>.*\n)+/gm);
  assert.equal(quotes.length, 2);
  const section = quotes[locale === 'en' ? 0 : 1]
    .replaceAll(/^> ?/gm, '')
    .replace(/^\*\*(.+?)\*\*\n/, '## $1\n');
  const isBefore = locale === 'en' ? '\n## Discarding a draft\n' : '\n## Відкидання чернетки\n';
  assert.equal(text.split(isBefore).length, 2);
  return text.replace(isBefore, () => `\n${section}${isBefore}`);
};
const followSpec = readFileSync(
  new URL('../docs/specs/stage3-district-follow/spec.md', import.meta.url),
  'utf8',
);
const followHelp = followSpec.slice(
  followSpec.indexOf('### 8.3'),
  followSpec.indexOf('\n## 9. As built'),
);
/** stage3-district-follow 8.3: how a sentence of "Publishing" ends, and a sentence for map updates. */
const followSentences = (locale) => {
  const changed = followHelp.slice(followHelp.indexOf('Changed sentences'));
  const found = [...changed.matchAll(/"([^"]+\.)"/g)].map(([, it]) => it);
  assert.equal(found.length, 5);
  const [old, ending, endingUk, sentence, sentenceUk] = found;
  return locale === 'en'
    ? { old, ending, sentence }
    : {
        old: 'Змінений район зберігає свою межу й назву під час наступних оновлень мапи.',
        ...{ ending: endingUk, sentence: sentenceUk },
      };
};
/** stage3-district-follow 8.3: one section more, after the one about publishing. */
const withFollowing = (locale, text) => {
  const quotes = followHelp.match(/(?:^>.*\n)+/gm);
  assert.equal(quotes.length, 2);
  const section = quotes[locale === 'en' ? 0 : 1].replaceAll(/^> ?/gm, '');
  const { old, ending } = followSentences(locale);
  const isBefore = locale === 'en' ? '\n## Discarding a draft\n' : '\n## Відкидання чернетки\n';
  for (const part of [old, isBefore]) assert.equal(text.split(part).length, 2, part);
  return text
    .replace(old, () => `${old.slice(0, -1)}${ending}`)
    .replace(isBefore, () => `\n${section}${isBefore}`);
};
/** stage3-boundary-publish 8.3: what it adds to the map article and to the two about complaints. */
const bordersSentence = (locale, isMap) => {
  const found = [...bordersHelp.matchAll(/["«]([^"»]+?\.)["»]/g)].map(([, it]) => it);
  assert.equal(found.length, 4);
  return found[(isMap ? 0 : 2) + (locale === 'en' ? 0 : 1)];
};
/** An article as it was approved before, without that sentence. */
const withoutBorders = (locale, file) => {
  const parts = read(locale, file).split(` ${bordersSentence(locale, file === 'map-update.md')}`);
  assert.equal(parts.length, 2, `${locale}: ${file}`);
  return parts.join('');
};
test('stage3-boundary-publish AC-NFR-01 (the help only) ADM-04 ADM-11 DOC-03 DOC-05: three articles say what publishing borders means for them', () => {
  for (const [locale, heading] of [
    ['en', 'Publishing'],
    ['uk', 'Публікація'],
  ]) {
    const section = sectionOf(read(locale, 'map-update.md'), heading);
    assert.ok(section.trimEnd().endsWith(bordersSentence(locale, true)), locale);
    for (const file of ['statistics.md', 'complaints-view.md']) {
      const old = withoutBorders(locale, file);
      assert.ok(old.length > 0 && !old.includes(bordersSentence(locale, false)), file);
    }
  }
});

/** stage3-boundary-preview 8.3: two sentences change, one goes, and there is a section more. */
const withPreview = (locale, text) => {
  const index = locale === 'en' ? 0 : 1;
  const quoted = [...previewHelp.matchAll(/["«]([^"»]+?\.)["»]/g)].map(([, it]) => it);
  // In the order of the specification: what goes, what is added, what takes the place of a sentence.
  assert.equal(quoted.length, 6);
  const [gone, joining, hundred] = [0, 2, 4].map((at) => quoted[at + index]);
  const [afterJoin, oldHundred] =
    locale === 'en'
      ? ['After a save they stay one point.', /Of more than 100 entries the [^.]+\./]
      : ['Після збереження це буде одна точка.', /Якщо записів понад 100, [^.]+\./];
  const quotes = previewHelp.match(/(?:^>.*\n)+/gm);
  const section = quotes[index].replaceAll(/^> ?/gm, '').replace(/^\*\*(.+?)\*\*\n/, '## $1\n');
  const isBefore = locale === 'en' ? '\n## Discarding a draft\n' : '\n## Відкидання чернетки\n';
  let result = text;
  for (const [old, next] of [
    [` ${gone}`, ''],
    [afterJoin, `${afterJoin} ${joining}`],
    [oldHundred, hundred],
    [isBefore, `\n${section}${isBefore}`],
  ]) {
    assert.equal(result.split(old).length, 2, `${locale}: ${old}`);
    result = result.replace(old, () => next);
  }
  return result;
};

test('stage3-boundary-page AC-01 (the help only) ADM-02 DOC-04 DOC-05, stage3-boundary-preview AC-NFR-01 (the help only), stage3-boundary-publish AC-NFR-01 (the help only), stage3-district-follow AC-NFR-01 (the help only): the article about district boundaries is the approved text', () => {
  for (const locale of ['uk', 'en']) {
    const [, approved] = boundaryHelp.match(
      new RegExp(
        `\`docs/help/${locale}/district-boundaries\\.md\`:\n\n\`\`\`markdown\n(.+?)\`\`\``,
        's',
      ),
    );
    // stage3-boundary-move 9.2 adds sections after the introduction.
    const at = approved.indexOf('\n## ') + 1;
    const moving = withPoints(locale, movingPoints(locale));
    const text = `${approved.slice(0, at)}${moving}\n${approved.slice(at)}`;
    const published = withPublishing(locale, withPreview(locale, text));
    const wanted = withFollowing(locale, published);
    assert.equal(read(locale, 'district-boundaries.md'), wanted, locale);
  }
});

test('stage3-boundary-move AC-01 (the texts only) ADM-02 NFR-04: the page says what was approved, in both languages', () => {
  const table = moveSpec.slice(moveSpec.indexOf('### 4.12.'), moveSpec.indexOf('## 5.'));
  const rows = [...table.matchAll(/^\| `(\w+)` \| (.+?) \| (.+?) \|$/gm)];
  assert.equal(rows.length, 68);
  // stage3-boundary-points 4.9 changes the title and adds the others.
  const later = pointsSpec.slice(pointsSpec.indexOf('### 4.9.'), pointsSpec.indexOf('## 5.'));
  const added = [...later.matchAll(/^\| `(\w+)` +\| (.+?) +\| (.+?) +\|$/gm)];
  assert.equal(added.length, 15);
  for (const [name, texts, column] of [
    ['en', enAdmin, 2],
    ['uk', ukAdmin, 3],
  ]) {
    const approved = Object.fromEntries([...rows, ...added].map((row) => [row[1], row[column]]));
    // stage3-boundary-preview 8.2 adds two, and says one better in Ukrainian.
    for (const [, key, ...wanted] of previewTexts()) {
      const text = wanted[column - 2];
      if (key.startsWith('edit.') && text !== 'unchanged') approved[key.slice(5)] = text;
    }
    assert.equal(Object.keys(approved).length, 84);
    assert.deepEqual(texts.boundary.edit, approved, name);
  }
});

/** stage3-boundary-preview 8.2: key, English, Ukrainian. */
function previewTexts() {
  const table = previewSpec.slice(previewSpec.indexOf('### 8.2'), previewSpec.indexOf('### 8.3'));
  return [...table.matchAll(/^\| `([\w.]+)`[^|]*\| (.+?) \| (.+?) \|$/gm)];
}
test('stage3-boundary-preview AC-NFR-01 (the texts only) ADM-11 NFR-01: the page says what was approved, in both languages', () => {
  const rows = previewTexts();
  assert.equal(rows.length, 26);
  for (const [name, { boundary }, column] of [
    ['en', enAdmin, 2],
    ['uk', ukAdmin, 3],
  ]) {
    for (const row of rows) {
      const [group, key] = row[1].split('.');
      if (row[column] !== 'unchanged') assert.equal(boundary[group][key], row[column], name);
    }
    const keys = rows.flatMap(([, it]) => (it.startsWith('changes.') ? [it.slice(8)] : []));
    // stage3-boundary-publish 8.2 adds one.
    assert.deepEqual(Object.keys(boundary.changes).toSorted(), [...keys, 'newHeading'].toSorted());
  }
});

test('stage3-boundary-publish AC-NFR-01 (the texts only) ADM-11 NFR-01: the page says what was approved, in both languages', () => {
  const table = bordersSpec.slice(bordersSpec.indexOf('### 8.2'), bordersSpec.indexOf('### 8.3'));
  const rows = [...table.matchAll(/^\| (`[\w.]+`(?:, `[\w.]+`)*) \| (.+?) \| (.+?) \|$/gm)];
  assert.equal(rows.length, 30);
  const [, heading, headingUk] = table.match(/newHeading` "(.+?)" \/ «(.+?)»/);
  const [, waits, waitsUk] = table.match(/bordersPublishing`: "(.+?)" \/ «(.+?)»/);
  for (const [{ boundary, mapUpdate }, column, newHeading, bordersPublishing] of [
    [enAdmin, 2, heading, waits],
    [ukAdmin, 3, headingUk, waitsUk],
  ]) {
    const approved = { failed: {} };
    for (const row of rows) {
      for (const [, key] of row[1].matchAll(/`([\w.]+)`/g)) {
        if (key.startsWith('failed.')) approved.failed[key.slice(7)] = row[column];
        else approved[key] = row[column];
      }
    }
    assert.deepEqual(boundary.publish, approved);
    assert.equal(boundary.changes.newHeading, newHeading);
    assert.equal(mapUpdate.bordersPublishing, bordersPublishing);
  }
});

test('stage3-district-follow AC-NFR-01 (the texts only) ADM-04 NFR-01: the page and the report say what was approved, in both languages', () => {
  const texts = followSpec.slice(followSpec.indexOf('### 8.2'), followSpec.indexOf('### 8.3'));
  const rows = [...texts.matchAll(/^\| `(\w+)` \| (.+?) \| (.+?) \|$/gm)];
  assert.equal(rows.length, 23);
  for (const [locale, { boundary, mapUpdate }, column] of [
    ['en', enAdmin, 2],
    ['uk', ukAdmin, 3],
  ]) {
    const approved = Object.fromEntries(rows.map((row) => [row[1], row[column]]));
    assert.deepEqual(boundary.follow, approved, locale);
    const [, warning] = texts.match(new RegExp(`^- ${locale}: "(.+)"$`, 'm'));
    assert.equal(mapUpdate.warnings.followsOsm, warning, locale);
  }
});
test('stage3-new-city-catalog AC-11 (the help only) ADM-01 DOC-03 DOC-05: the other articles say what can be done before a city is opened', () => {
  const gone =
    /A city that is not published|only after it is opened|Для неопублікованого міста|налаштувати лише після відкриття/;
  for (const locale of ['uk', 'en']) {
    const texts = catalogTexts(locale);
    assert.equal(texts.length, 6);
    const isUk = locale === 'uk';
    const [cities, order, settings, reasons, departments, map] = texts;
    for (const [file, text, before, after] of [
      [
        'panel-first-steps.md',
        cities,
        /(?:^|\n)(?:To return to|Щоб повернутися до) [^\n]+ $/,
        /^\n\n## /,
      ],
      ['panel-first-steps.md', order, /\n\n[^\n]+ $/, /^\n\n1\. /],
      ['settings.md', settings, /\n\n[^\n]+ $/, /^\n\n/],
      ['rejection-reasons.md', reasons, /\n\n[^\n]+ $/, /^\n\n/],
      ['departments.md', departments, /\n2\. [^\n]+\n\n$/, /^\n\n/],
      // stage3-boundary-page 9.3 adds one sentence after it.
      [
        ...['map-update.md', `${map} ${outdatesDraft(locale)}`, /\n\n## [^\n]+\n\n[^\n]+ $/],
        /^\n\n## /,
      ],
    ]) {
      const parts = read(locale, file).split(text);
      assert.equal(parts.length, 2, `${locale}: ${text}`);
      assert.match(parts[0], before, `${locale} ${file}`);
      assert.match(parts[1], after, `${locale} ${file}`);
    }
    const [, adding] = read(locale, 'departments.md').split(
      isUk ? '## Додайте службу' : '## Add a department',
    );
    assert.ok(adding.split('\n## ')[0].includes(departments), locale);
    for (const file of files) assert.doesNotMatch(read(locale, file), gone, `${locale} ${file}`);
  }
});

test('stage1-admin-settings AC-NFR-01 DOC-05: platform admins read what the settings do', () => {
  const RANGES = [
    ...[
      ['365', '14'],
      ['90', '7'],
      ['100', '10'],
      ['20', '5'],
    ],
    ...[
      ['50', '10'],
      ['5', '1'],
      ['256', '100'],
    ],
  ];
  for (const [locale, range, parts, sentences] of [
    [
      ...['en', (max) => `1 to ${max}`],
      [
        ...['The settings', 'Change the settings', 'Whom a change affects', 'A shorter deadline'],
        ...['File limits and evidence', 'Choose the sizes', 'If somebody else', 'A stored value'],
      ],
      [
        ...[catalogTexts('en')[2], 'A day is 24 hours'],
        ...['1,048,576 bytes', 'There is no confirmation', 'nothing is saved, the valid values'],
        ...['before reopening was introduced', 'a priority before an older one'],
        ...['must remove some of them', 'names one to remove', 'within 15 minutes'],
        ...['2.4 Mbit/s', 'nothing of yours is saved', 'until you enter a new one'],
        'an audit log that cannot be edited',
      ],
    ],
    [
      ...['uk', (max) => `від 1 до ${max}`],
      [
        ...['Які є налаштування', 'Змініть налаштування', 'На що впливає', 'Коротший строк'],
        ...['Обмеження файлів і докази', 'Оберіть розміри', 'Якщо налаштування', 'Збережене'],
      ],
      [
        ...[catalogTexts('uk')[2], 'Доба — це 24 години'],
        ...['1 048 576 байтів', 'підтвердження не буде', 'не збережеться нічого'],
        ...['до появи повторного відкриття', 'пріоритетним раніше за старіше'],
        ...['має видалити зайві', 'назве файл, який треба видалити', 'за 15 хвилин', '2,4 Мбіт/с'],
        ...['ваші зміни не збережуться', 'доки ви не введете нове'],
        'в журнал, який неможливо редагувати',
      ],
    ],
  ]) {
    const text = read(locale, 'settings.md');
    assert.equal(headOf(text).roles, '[PLATFORM_ADMIN]');
    for (const heading of parts) assert.ok(sectionOf(text, heading), `${locale}: ${heading}`);
    for (const part of sentences) assert.ok(text.includes(part), `${locale}: ${part}`);
    const rows = text.split('\n').filter((line) => line.startsWith('| **'));
    assert.deepEqual(
      rows.map((row) => row.slice(2, -2).split(' | ').slice(1)),
      RANGES.map(([max, initial]) => [range(max), initial]),
    );
  }
});

test('stage1-admin-reasons AC-NFR-01 DOC-05: the article about rejection reasons in both languages', () => {
  for (const [locale, title, sections] of [
    [
      ...['en', 'Rejection reasons'],
      {
        'Rejection reasons': [catalogTexts('en')[3], 'Residents see the name'],
        'Add a reason': [
          '2 to 80 characters',
          'not even a disabled one',
          'order cannot be changed',
        ],
        'Rename a reason': ['only to correct', 'already has the form open', 'keep the old name'],
        'Disable and enable a reason': ['cannot be deleted', 'choose another one', 'At least one'],
        'If somebody else': ['nothing of yours is saved', 'an audit log that cannot be edited'],
      },
    ],
    [
      ...['uk', 'Причини відхилення звернень'],
      {
        'Причини відхилення звернень': [catalogTexts('uk')[3], 'Мешканці бачать назву'],
        'Додайте причину': ['від 2 до 80 символів', 'навіть вимкненої', 'Порядок змінити не можна'],
        'Перейменуйте причину': ['виправити формулювання', 'уже відкрив форму', 'попередню назву'],
        'Вимкніть або увімкніть причину': [
          'Видалити причину не можна',
          'обрати іншу',
          'Щонайменше одна',
        ],
        'Якщо причину змінив': ['ваші зміни не збережуться', 'який неможливо редагувати'],
      },
    ],
  ]) {
    const text = read(locale, 'rejection-reasons.md');
    const head = headOf(text);
    assert.deepEqual(
      [head.slug, head.title, head.roles],
      [...['rejection-reasons', title, '[PLATFORM_ADMIN]']],
    );
    for (const [heading, sentences] of Object.entries(sections)) {
      const section = heading === title ? text.split(/^## /m)[0] : sectionOf(text, heading);
      for (const part of sentences) assert.ok(section?.includes(part), `${locale}: ${part}`);
    }
    // Why no such reason belongs in the list.
    assert.ok(text.includes(locale === 'en' ? 'closed with evidence' : 'закривають із доказами'));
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
      'When you reject a complaint, its author and the residents who follow it get an email with the reason from the list. Your comment is not in the email. While your city is disabled, followers get no emails.',
    ],
    [
      ...['uk', 'complaints-portal-admin.md', 'Інші дії'],
      'Коли ви відхиляєте звернення, автор і мешканці, які за ним стежать, отримують лист із причиною зі списку. Вашого коментаря в листі немає. Поки місто вимкнено, ті, хто стежить, листів не отримують.',
    ],
  ]) {
    assert.ok(sectionOf(read(locale, file), heading)?.includes(sentence), `${locale}/${file}`);
  }
});

const helpSpec = readFileSync(
  new URL('../docs/specs/stage1-help-portal/spec.md', import.meta.url),
  'utf8',
);

test('stage1-help-portal AC-09 DOC-05: the corrected sentences replace the old ones', () => {
  const rows = helpSpec
    .slice(helpSpec.indexOf('### 5.7'), helpSpec.indexOf('### 5.8'))
    .split('\n')
    .filter((line) => /^\| `(en|uk)\//.test(line))
    .map((line) => line.slice(2, -2).split(' | '));
  assert.equal(rows.length, 6);
  for (const [place, old, wanted] of rows) {
    const text = read(...place.replaceAll('`', '').split('/'));
    assert.ok(text.includes(wanted), wanted);
    assert.ok(!text.includes(old), old);
  }
});

/** Its text about the list replaces the earlier one. */
const listSpec = readFileSync(
  new URL('../docs/specs/stage1-look-lists/spec.md', import.meta.url),
  'utf8',
);

/** The approved text under a heading of an article: the quotation after its name. */
const approved = (heading, spec) => {
  const from = spec
    .slice(spec.indexOf(`heading \`## ${heading}\``))
    .split('\n')
    .slice(2);
  const end = from.findIndex((line) => !line.startsWith('>'));
  return from
    .slice(0, end)
    .map((line) => line.replace(/^> ?/, ''))
    .join('\n');
};

test('stage1-help-portal AC-08, stage1-look-lists AC-08 SLA-01 SLA-02 SLA-03 SLA-04 SLA-05: the approved words about deadlines and the list', () => {
  for (const [locale, deadline, list] of [
    ['en', 'Deadline and priority', 'The list of complaints'],
    ['uk', 'Строк і пріоритет', 'Список звернень'],
  ]) {
    for (const [file, heading] of [
      ...['complaints-executor', 'complaints-view', 'complaints-portal-admin'].map((name) => [
        name,
        deadline,
      ]),
      ['complaints-portal-admin', list],
    ]) {
      const words = approved(heading, heading === list ? listSpec : helpSpec);
      assert.ok(words.length > 300, heading);
      const section = sectionOf(read(locale, `${file}.md`), heading);
      assert.equal(section?.trim(), `${heading}\n\n${words}`, `${locale}/${file}`);
    }
  }
});

test('stage1-help-portal AC-10, stage1-help-admin AC-08 DOC-05: a changed article is not hidden by the cache of a build or a test', () => {
  const { tasks } = JSON.parse(readFileSync(new URL('../turbo.json', import.meta.url), 'utf8'));
  for (const [name, general] of [
    ['service-portal#build', 'build'],
    ['service-portal#test:unit', 'test:unit'],
    ['admin-panel#build', 'build'],
    ['admin-panel#test:unit', 'test:unit'],
    ['@msrp/ui#test:unit', 'test:unit'],
  ]) {
    const { inputs, ...rest } = tasks[name];
    assert.deepEqual(inputs, ['$TURBO_DEFAULT$', '$TURBO_ROOT$/docs/help/**'], name);
    assert.deepEqual(rest, tasks[general], name);
  }
});

test('stage1-help-portal AC-10, stage1-help-admin AC-08: the staff portal and the panel carry the articles, the site of residents does not', () => {
  const sources = (folder) =>
    readdirSync(new URL(`../${folder}/`, import.meta.url), { recursive: true })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => [
        file,
        readFileSync(new URL(`../${folder}/${file}`, import.meta.url), 'utf8'),
      ]);
  const users = (folder, words) => sources(folder).filter(([, text]) => words.test(text)).length;
  assert.ok(users('apps/service-portal/src', /@msrp\/ui\/help/) > 0);
  assert.equal(users('apps/citizen-web/src', /@msrp\/ui\/help/), 0);
  assert.ok(users('apps/admin-panel/src', /@msrp\/ui\/help/) > 0);
  const others = sources('packages/ui/src').filter(([file]) => !file.startsWith('help/'));
  assert.deepEqual(
    others.filter(([, text]) => /from '[^']*\/help\//.test(text)).map(([file]) => file),
    [],
  );
});

const panelSpec = readFileSync(
  new URL('../docs/specs/stage1-help-admin/spec.md', import.meta.url),
  'utf8',
);
const wholeThresholdSpec = readFileSync(
  new URL('../docs/specs/stage2-overdue-threshold/spec.md', import.meta.url),
  'utf8',
);
/** Section 4.5: the approved texts of the help. */
const thresholdSpec = wholeThresholdSpec.slice(
  wholeThresholdSpec.indexOf('### 4.5'),
  wholeThresholdSpec.indexOf('\n## 5.'),
);
const between = (start, end) =>
  panelSpec.slice(panelSpec.indexOf(start), panelSpec.indexOf(`\n${end}`));

const citySpec = readFileSync(
  new URL('../docs/specs/stage3-cities/spec.md', import.meta.url),
  'utf8',
);
/** stage3-cities 4.6: the sentences that changed, and the section that came after the choice. */
const CITY_TEXTS = [
  {
    intro: ['У панелі налаштовують опубліковані міста.', 'У панелі ви налаштовуєте міста.'],
    choice: [
      'Після входу ви побачите **Міста**. Оберіть місто. Його сторінки пов’язані між собою:',
      'Після входу ви побачите **Міста**: увімкнені й вимкнені. Назва ввімкненого міста відкриває його сторінки. Вони пов’язані між собою:',
    ],
    section: /## Міста\n.+?\n(?=## Налаштуйте)/s,
    published: 'опубліковані міста',
  },
  {
    intro: ['In the panel you set up the published cities.', 'In the panel you set up the cities.'],
    choice: [
      'After sign-in you see **Cities**. Choose a city. Its pages are linked to each other:',
      'After sign-in you see **Cities**, both enabled and disabled. The name of an enabled city opens its pages. They are linked to each other:',
    ],
    section: /## Cities\n.+?\n(?=## Set up)/s,
    published: 'published cities',
  },
];

const disabledSpec = readFileSync(
  new URL('../docs/specs/stage3-disabled-city/spec.md', import.meta.url),
  'utf8',
);
/** stage3-disabled-city 4.7: use or article, Ukrainian, English. */
const disabledTexts = disabledSpec
  .slice(disabledSpec.indexOf('### 4.7'), disabledSpec.indexOf('\n## 5.'))
  .split('\n')
  .filter((line) => /^\| (?!Use|Article|---)/.test(line))
  .map((line) => line.slice(2, -2).split(' | '));
const disabledText = (use) => disabledTexts.find(([name]) => name.startsWith(use)).slice(1);

test('stage3-cities AC-11 DOC-03 DOC-05: the first steps article explains the cities', () => {
  const rows = citySpec
    .slice(citySpec.indexOf('### 4.6'), citySpec.indexOf('\n## 5.'))
    .split('\n')
    .filter((line) => line.startsWith('| ') && !line.startsWith('| `'))
    .map((line) => line.slice(2, -2).split(' | '));
  assert.equal(rows.length, 6);
  // stage3-disabled-city 5.6: what can be done with an access request.
  const deadlines = rows.findIndex(([, en]) => en.startsWith('Deadlines and emails'));
  assert.ok(deadlines >= 0);
  rows[deadlines] = disabledText('Help "First steps"');
  for (const [place, locale] of ['uk', 'en'].entries()) {
    const text = read(locale, 'panel-first-steps.md');
    const { section, published } = CITY_TEXTS[place];
    const [found = ''] = text.match(section) ?? [];
    for (const row of rows) assert.ok(found.includes(row[place]), `${locale}: ${row[place]}`);
    assert.ok(!text.includes(published), locale);
  }
});

const languageSpec = readFileSync(
  new URL('../docs/specs/stage3-city-language/spec.md', import.meta.url),
  'utf8',
);
test('stage3-city-language AC-10 DOC-03 DOC-05: the first steps article explains the default language', () => {
  const rows = languageSpec
    .slice(languageSpec.indexOf('Help "First steps"'), languageSpec.indexOf('\n## 5.'))
    .split('\n')
    .filter((line) => /^\| (Bullet|Paragraph) /.test(line))
    .map((line) => line.slice(2, -2).split(' | '));
  assert.equal(rows.length, 2);
  const old = ['назви та часовий пояс;', 'its names and its time zone;'];
  for (const [place, locale] of ['uk', 'en'].entries()) {
    const text = read(locale, 'panel-first-steps.md');
    const [found = ''] = text.match(CITY_TEXTS[place].section) ?? [];
    for (const row of rows) assert.ok(found.includes(row[place + 1]), `${locale}: ${row[0]}`);
    assert.ok(!text.includes(old[place]), locale);
  }
});

const mapSpec = readFileSync(
  new URL('../docs/specs/stage3-map-prepare/spec.md', import.meta.url),
  'utf8',
);
const publishSpec = readFileSync(
  new URL('../docs/specs/stage3-map-publish/spec.md', import.meta.url),
  'utf8',
);
test('stage3-map-prepare AC-10 stage3-map-publish AC-10 (the help only) ADM-01 DOC-03 DOC-05: an article about the map, and its button in the first steps', () => {
  const approved = publishSpec.slice(
    publishSpec.indexOf('### 4.10'),
    publishSpec.indexOf('\n## 5.'),
  );
  const [enBullet, ukBullet] = [...approved.matchAll(/"(\*\*(?:Map|Оновлення)[^"]+;)"/g)].map(
    ([, text]) => text,
  );
  // About a disabled city, which the first slice approved.
  const [enOpen, ukOpen] = ['The map update stays', 'Оновлення мапи для нього'].map((start) =>
    mapSpec.slice(mapSpec.indexOf(start), mapSpec.indexOf('"', mapSpec.indexOf(start))),
  );
  for (const [place, locale, bullet, open] of [
    [0, 'uk', ukBullet, ukOpen],
    [1, 'en', enBullet, enOpen],
  ]) {
    const text = read(locale, 'panel-first-steps.md');
    const [found = ''] = text.match(CITY_TEXTS[place].section) ?? [];
    assert.ok(bullet && found.includes(`\n- ${bullet}\n`), `${locale}: ${bullet}`);
    assert.ok(open.length > 20 && found.includes(open), `${locale}: ${open}`);
    assert.match(text, /^see: \[staff-management, new-city, map-update, /m);
  }
  // The approved text of both languages, whose bold beginnings are headings of the article.
  const paragraphs = approved
    .split('\n')
    .filter((line) => line.startsWith('> '))
    .map((line) => line.slice(2));
  assert.equal(paragraphs.length, 12);
  for (const [locale, wanted] of [
    ['en', paragraphs.slice(0, 6)],
    ['uk', paragraphs.slice(6)],
  ]) {
    const [, ...blocks] = withoutBorders(locale, 'map-update.md')
      .split('\n\n# ')[1]
      .trim()
      .split('\n\n');
    const [intro, report, publishing, after, cancel, last] = wanted.map((text) =>
      // The developer writes the name of the queue as the interface has it.
      text.replace('до черги нерозподілених', 'до черги «Нерозподілені»'),
    );
    const [, name, rest] = report.match(/^\*\*(.+?)\*\*( .+)$/);
    // stage3-new-city-catalog 4.8 adds a sentence about a city that is not open.
    // stage3-boundary-page 9.3 adds one about a draft of boundaries.
    const withNew = `${after} ${catalogTexts(locale)[5]} ${outdatesDraft(locale)}`;
    const sections = [publishing, withNew, cancel].flatMap((text) => {
      const [, heading, body] = text.match(/^\*\*(.+?)\.\*\* (.+)$/);
      return [`## ${heading}`, body];
    });
    // stage3-new-city-versions 4.9 adds a section before the one about cancelling.
    const version = versionSection(locale);
    assert.equal(version.length, 3);
    sections.splice(4, 0, ...version);
    assert.deepEqual(blocks, [
      ...[intro.replace(/^\*\*.+?\*\* /, ''), `## ${name}`, `${name}${rest}`],
      // stage3-edited-borders 8.5 adds a section after the one about the report.
      ...[...editedSection(locale), ...sections, last],
    ]);
  }
});

const editedSpec = readFileSync(
  new URL('../docs/specs/stage3-edited-borders/spec.md', import.meta.url),
  'utf8',
);
/** Its heading and paragraph, in this language. */
function editedSection(locale) {
  const help = editedSpec.slice(
    editedSpec.indexOf('### 8.5'),
    editedSpec.indexOf('\n## 9. As built'),
  );
  const texts = help.split('\n').flatMap((line) => line.match(/^> (.+)$/)?.[1] ?? []);
  assert.equal(texts.length, 4);
  const [heading, text] = locale === 'en' ? texts.slice(0, 2) : texts.slice(2);
  // stage3-district-follow 8.3 adds the last sentence.
  return [`## ${heading.replaceAll('**', '')}`, `${text} ${followSentences(locale).sentence}`];
}

test('stage3-edited-borders AC-07 AC-05 AC-NFR-02 (texts only) ADM-02 ADM-04 DOC-05: the page and the article say what was approved', () => {
  const table = editedSpec.slice(editedSpec.indexOf('### 8.4'), editedSpec.indexOf('### 8.5'));
  const rows = [...table.matchAll(/^\| (?:failure )?`([\w.]+)` +\| (.+?) +\| (.+?) +\|$/gm)];
  assert.equal(rows.length, 5);
  for (const [, key, ...wanted] of rows) {
    for (const [index, locale] of ['en', 'uk'].entries()) {
      const { edited, failure } = { en: enAdmin, uk: ukAdmin }[locale].mapUpdate;
      const name = key.split('.').at(-1);
      assert.equal(edited[name] ?? failure[name], wanted[index], `${locale} ${key}`);
    }
  }
  for (const [locale, next] of [
    ['en', '## Publishing'],
    ['uk', '## Публікація'],
  ]) {
    const section = editedSection(locale).join('\n\n');
    assert.ok(read(locale, 'map-update.md').includes(`\n\n${section}\n\n${next}\n\n`), locale);
  }
});

const versionsSpec = readFileSync(
  new URL('../docs/specs/stage3-new-city-versions/spec.md', import.meta.url),
  'utf8',
);
/** Its heading and paragraphs, in this language. */
function versionSection(locale) {
  const help = versionsSpec.slice(
    versionsSpec.indexOf('### 4.9'),
    versionsSpec.indexOf('\n## 5. '),
  );
  const [, quoted = ''] = help.match(new RegExp(`\n${locale}:\n\n((?:>.*\n)+)`)) ?? [];
  const text = quoted.replaceAll(/^> ?/gm, '').trim();
  return text.split('\n\n');
}

test('stage3-new-city-versions AC-10 (the help only) ADM-01 DOC-03 DOC-05: platform admins read what a new version means for a map', () => {
  for (const [locale, next] of [
    ['en', '## Cancel, expiry and failure'],
    ['uk', '## Скасування, прострочення та помилки'],
  ]) {
    const section = versionSection(locale);
    assert.equal(section.length, 3, locale);
    assert.match(section[0], /^## /);
    assert.ok(
      read(locale, 'map-update.md').includes(`\n\n${section.join('\n\n')}\n\n${next}\n\n`),
      locale,
    );
  }
});

const newCitySpec = readFileSync(
  new URL('../docs/specs/stage3-new-city/spec.md', import.meta.url),
  'utf8',
);
const newCityHelp = newCitySpec.slice(
  newCitySpec.indexOf('### 4.10'),
  newCitySpec.indexOf('\n## 5. '),
);
/** stage3-new-city-counts 4.7: one section of the article about a new city, one sentence of "Routes". */
const countsSpec = readFileSync(
  new URL('../docs/specs/stage3-new-city-counts/spec.md', import.meta.url),
  'utf8',
);
const countsHelp = countsSpec.slice(countsSpec.indexOf('### 4.7'), countsSpec.indexOf('\n## 5. '));
function withCounts(locale, article) {
  const [, heading, text] = countsHelp.match(new RegExp(`^${locale}, "(## .+?)": "(.+)"$`, 'm'));
  const parts = article.split(`\n\n${heading}\n\n`);
  assert.equal(parts.length, 2, heading);
  return `${parts[0]}\n\n${heading}\n\n${text}${parts[1].slice(parts[1].indexOf('\n'))}`;
}
test('stage3-new-city-counts AC-09 (the help only) ADM-06 DOC-05: "Routes" says that this page does not show the executors', () => {
  for (const locale of ['en', 'uk']) {
    const [, old, wanted] = countsHelp.match(
      new RegExp(`^\\| ${locale} \\| (.+?) \\| (.+?) \\|$`, 'm'),
    );
    const text = read(locale, 'routes.md');
    assert.match(text, /^\*\*[^*]+\.\*\* /m);
    assert.ok(text.includes(`.** ${wanted} `), locale);
    assert.ok(!text.includes(old), locale);
  }
});

/** stage3-new-city 4.10: of each language the paragraph about cities, then the added sentence. */
const newCityTexts = (locale) =>
  [...newCityHelp.matchAll(/^ {3}- (en|uk): "(.+)"$/gm)]
    .filter(([, found]) => found === locale)
    .map(([, , text]) => text);

test('stage3-new-city AC-11, stage3-new-city-catalog AC-11 (the help only) ADM-01 DOC-03 DOC-05: the article about a new city is the approved text', () => {
  for (const locale of ['uk', 'en']) {
    // The second slice approves the whole article again.
    const [, title, approved] = catalogHelp.match(
      new RegExp(
        `\`docs/help/${locale}/new-city\\.md\`, title "(.+?)":\n\n~~~markdown\n(.+?)~~~`,
        's',
      ),
    );
    const text = read(locale, 'new-city.md');
    assert.deepEqual(headOf(text), {
      ...{ slug: 'new-city', title, roles: '[PLATFORM_ADMIN]' },
      see: '[staff-management, panel-first-steps, map-update, categories, departments]',
    });
    // stage3-new-city-staff 4.11 and stage3-new-city-counts 4.7 approve some of its parts again.
    const article = withCounts(locale, withStaff(locale, approved));
    assert.equal(text.slice(text.indexOf('\n---\n') + 6), article, locale);
    assert.equal(headOf(read(locale, 'map-update.md')).see, '[new-city, district-boundaries]');
    const [paragraph] = newCityTexts(locale);
    const [, sentence] = catalogTexts(locale);
    const steps = read(locale, 'panel-first-steps.md');
    const [cities = ''] = steps.match(CITY_TEXTS[locale === 'uk' ? 0 : 1].section) ?? [];
    // Right before the list of the buttons.
    assert.match(cities.split(`\n${paragraph}\n\n`)[1] ?? '', /^[^\n]+:\n\n- /, locale);
    assert.ok(sentence && steps.includes(` ${sentence}\n\n1. `), locale);
  }
});

test('stage1-help-admin AC-06 DOC-01: the first steps article is the approved text', () => {
  const articles = [
    ...between('### 5.6', '### 5.7').matchAll(
      /`docs\/help\/(uk|en)\/panel-first-steps\.md`:\n\n~~~markdown\n(.+?)~~~/gs,
    ),
  ];
  assert.deepEqual(
    articles.map(([, locale]) => locale),
    ['uk', 'en'],
  );
  // stage2-overdue-threshold AC-11 adds one page, with the texts that its own spec approves.
  const added = [...thresholdSpec.matchAll(/`(- \*\*(?:Пороги|Overdue)[^`]+)`/g)];
  assert.equal(added.length, 2);
  for (const [place, [, locale, text]] of articles.entries()) {
    const see = 'rejection-reasons, staff-access]';
    const lastPage = /^(- \*\*(?:Причини відхилення|Rejection reasons)\*\*: .+)\.$/m;
    assert.ok(text.includes(see) && lastPage.test(text), locale);
    const { intro, choice, section } = CITY_TEXTS[place];
    const first = 'see: [staff-management, ';
    assert.ok(text.includes(first), locale);
    for (const [before] of [intro, choice]) assert.ok(text.includes(before), locale);
    const wanted = text
      .replace(...intro)
      .replace(...choice)
      .replace(see, 'rejection-reasons, overdue-thresholds, staff-access]')
      // stage3-map-prepare 4.9 names one more article.
      .replace(first, `${first}new-city, map-update, `)
      // stage3-new-city-catalog 4.8 adds one sentence to the way back and one before the steps.
      .replace(
        /^(?:To return to|Щоб повернутися до) .+$/m,
        (found) => `${found} ${catalogTexts(locale)[0]}`,
      )
      .replace(
        /^(## (?:Налаштуйте місто|Set up a city).*\n\n.+)$/m,
        `$1 ${catalogTexts(locale)[1]}`,
      )
      .replace(lastPage, `$1;\n${added[place][1]}`);
    // The test above is about the section that stage3-cities adds.
    assert.equal(read(locale, 'panel-first-steps.md').replace(section, ''), wanted, locale);
  }
});

test('stage2-help-statistics AC-01 DOC-01: the article about statistics is the approved text', () => {
  for (const locale of ['uk', 'en']) {
    const approved = readFileSync(
      new URL(`../docs/specs/stage2-help-statistics/article-${locale}.md`, import.meta.url),
      'utf8',
    );
    // stage3-disabled-city AC-08 adds one paragraph before the first section.
    const added = disabledText('`statistics`')[locale === 'uk' ? 0 : 1];
    const wanted = approved.replace('\n## ', `\n${added}\n\n## `);
    assert.notEqual(wanted, approved);
    assert.equal(withoutBorders(locale, 'statistics.md'), wanted, locale);
  }
});

test('stage2-overdue-threshold AC-11 DOC-03 DOC-05: the article about thresholds has the approved sentences', () => {
  const rows = thresholdSpec
    .split('\n')
    .filter((line) => line.startsWith('| ') && !line.startsWith('| `'))
    .map((line) => line.slice(2, -2).split(' | '));
  assert.equal(rows.length, 6);
  for (const [place, locale, title] of [
    [0, 'uk', 'Пороги прострочення'],
    [1, 'en', 'Overdue thresholds'],
  ]) {
    const text = read(locale, 'overdue-thresholds.md');
    const { slug, title: shown, roles, see } = headOf(text);
    assert.deepEqual(
      [slug, shown, roles, see],
      // stage2-help-statistics AC-05 adds the related article.
      ['overdue-thresholds', title, '[PLATFORM_ADMIN]', '[statistics]'],
    );
    // stage2-threshold-email D-10 replaces exactly one of them: the emails are sent now.
    const isReplaced = (row) => row[1].startsWith('Alerts are not sent yet.');
    assert.equal(rows.filter(isReplaced).length, 1);
    for (const row of rows.filter((it) => !isReplaced(it))) {
      assert.ok(text.includes(row[place]), `${locale}: ${row[place]}`);
    }
    // Such a row would be taken for a setting of the city.
    assert.doesNotMatch(text, /^\| \*\*/m);
  }
});

// The paragraph is the one of stage2-threshold-email 5.10, which replaces that of the alert (O-2).
test('stage2-overdue-alert AC-10 stage2-threshold-email AC-11 DOC-03 DOC-05: the article says who gets an email and where the units above are shown', () => {
  for (const [locale, sentences, removed, added] of [
    [
      'uk',
      'Коли частка підрозділу перевищує його поріг, контролери міста отримують лист. Наступний лист про цей підрозділ може надійти лише після того, як частка перестане перевищувати поріг. Сторінка статистики в порталі працівників показує підрозділи, що перевищили свій поріг.',
      ['Зараз пороги лише зберігаються', 'Сповіщення поки що не надсилаються'],
      'залишаються такими, як були. Зміна порога також може спричинити лист.',
    ],
    [
      'en',
      'When the share of a unit goes above its threshold, the controllers of the city get an email. Another email about this unit can come only after its share is no longer above the threshold. The statistics page of the staff portal shows the units above their threshold.',
      ['For now the thresholds are only kept', 'Alerts are not sent yet'],
      'stay as they are. A changed threshold can also cause an email.',
    ],
  ]) {
    const text = read(locale, 'overdue-thresholds.md');
    assert.ok(text.split('\n\n').includes(sentences), locale);
    for (const old of removed) assert.ok(!text.includes(old), `${locale}: ${old}`);
    const [, change = ''] = text.split(/^## (?:Змініть поріг|Change a threshold)$/m);
    assert.ok(change.split('\n## ')[0].trim().endsWith(added), locale);
  }
});

test('stage2-threshold-email AC-11 D-06 D-11: the requirements and the README hold the approved texts', () => {
  const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const spec = file('docs/specs/stage2-threshold-email/spec.md');
  const requirements = file('docs/app-core/REQUIREMENTS.md').split('\n');
  const quoted = [...spec.matchAll(/^> (.+)$/gm)].map(([, text]) => text);
  const [not07, anl05] = quoted.filter((text) => /^(\*\*NOT-07|Another email about)/.test(text));
  assert.ok(not07 && anl05);
  assert.ok(requirements.includes(`- ${not07}`));
  const line = requirements.find((text) => text.startsWith('- **ANL-05.**'));
  assert.ok(line?.endsWith(` ${anl05}`));

  const readme = file('README.md');
  const texts = [
    /with: "(So far the staff portal.+?)" \|$/m,
    /new paragraph \| "(To try the email.+?)" \|$/m,
  ].map((pattern) => pattern.exec(spec)?.[1]);
  for (const text of texts) assert.ok(text && readme.includes(text), text);
  assert.ok(!readme.includes('no email about them is sent yet'));
});

test('stage1-help-admin AC-07 DOC-05: the panel in the access article, and the portal where its pages are named', () => {
  const words = [...between('### 5.7', '### 5.8').matchAll(/^- `(uk|en)`: (.+)$/gm)];
  assert.equal(words.length, 2);
  for (const [, locale, paragraph] of words) {
    const before = {
      uk: 'Незавершена робота збережеться, доки вкладка відкрита',
      en: 'Unfinished work is kept while the tab stays open',
    };
    const paragraphs = read(locale, 'staff-access.md').split('\n\n');
    const place = paragraphs.findIndex((text) => text.includes(before[locale]));
    assert.ok(place > 0, locale);
    assert.equal(paragraphs[place + 1], paragraph);
  }
  const rows = between('### 5.8', '## 6.')
    .split('\n')
    .filter((line) => /^\| `(en|uk)\//.test(line))
    .map((line) =>
      line
        .slice(2, -2)
        .split('|')
        .map((cell) => cell.trim()),
    );
  assert.equal(rows.length, 10);
  for (const [place, old, wanted] of rows) {
    const text = read(...place.replaceAll('`', '').split('/'));
    assert.ok(text.includes(wanted), wanted);
    assert.ok(!text.includes(old), old);
  }
});

test('stage3-disabled-city AC-08 DOC-03 DOC-05 E-01 E-06: staff read what stays possible for a disabled city', () => {
  const articles = disabledTexts.filter(
    ([use]) => use.startsWith('`') && !use.startsWith('`admin.'),
  );
  const named = articles.flatMap(([use, uk, en]) =>
    [...use.matchAll(/`([a-z-]+)`/g)].map(([, name]) => ({ name, uk, en })),
  );
  assert.deepEqual(
    named.map(({ name }) => name),
    [
      ...['statistics', 'complaints-view', 'complaints-executor', 'complaints-portal-admin'],
      'staff-management',
    ],
  );
  for (const { name, uk, en } of named) {
    // stage3-new-city-staff 4.11 approves the last sentence about approving requests again.
    const [wantedUk, wantedEn] =
      name === 'staff-management'
        ? [
            uk.replace(/Адміністратор платформи може також [^.]+\.$/, staffTexts('uk')[3]),
            en.replace(/A platform administrator can also [^.]+\.$/, staffTexts('en')[3]),
          ]
        : [uk, en];
    assert.ok(read('uk', `${name}.md`).includes(wantedUk), `uk: ${name}`);
    assert.ok(read('en', `${name}.md`).includes(wantedEn), `en: ${name}`);
    assert.doesNotMatch(read('en', `${name}.md`), /switched off/, name);
  }
  assert.doesNotMatch(read('en', 'panel-first-steps.md'), /switched off/);
});
