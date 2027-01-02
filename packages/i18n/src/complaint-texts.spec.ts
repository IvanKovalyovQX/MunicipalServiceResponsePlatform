import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { resources, type Locale } from './index.ts';

/** The table of approved texts between two marks of a specification: use, English, Ukrainian. */
function approvedTexts(slug: string, start: string, end: string): string[][] {
  const url = new URL(`../../../docs/specs/${slug}/spec.md`, import.meta.url);
  const spec = readFileSync(url, 'utf8');
  return spec
    .slice(spec.indexOf(start), spec.indexOf(end, spec.indexOf(start)))
    .split('\n')
    .filter((line) => line.startsWith('| ') && !line.startsWith('| Use '))
    .map((line) => line.slice(2, -2).split(' | '));
}

function texts(value: object): string[] {
  return Object.values(value).flatMap((child: unknown) =>
    typeof child === 'string' ? [child] : texts(child as object),
  );
}

/** stage3-boundary-publish 8.2: one of the two texts after its table. */
function borderText(key: string): string[] {
  const url = new URL('../../../docs/specs/stage3-boundary-publish/spec.md', import.meta.url);
  const text = readFileSync(url, 'utf8').split(`\`${key}\``)[1] ?? '';
  const [, english = '', ukrainian = ''] = /^:? "(.+?)" \/ «(.+?)»/.exec(text) ?? [];
  return [key, english, ukrainian];
}

/** stage3-district-follow 8.2: the warning after its table. */
function followsText(): string[] {
  const url = new URL('../../../docs/specs/stage3-district-follow/spec.md', import.meta.url);
  const key = 'admin.mapUpdate.warnings.followsOsm';
  const text = readFileSync(url, 'utf8').split(`\`${key}\`:`)[1] ?? '';
  const [, english = '', ukrainian = ''] = /^- en: "(.+?)"\n- uk: "(.+?)"$/m.exec(text) ?? [];
  return [key, english, ukrainian];
}

/** A cell holds one text, or several with "; " between them. */
const withoutTexts = (cell: string, known: readonly string[]) =>
  [...new Set(known)]
    .toSorted((a, b) => b.length - a.length)
    .reduce((rest, text) => rest.replaceAll(text, ''), cell)
    .replaceAll(/[;\s]/g, '');

/** What it is used for, English and Ukrainian, where the Ukrainian text comes first. */
const adminTexts = (slug: string, start: string, end: string) =>
  approvedTexts(slug, start, end).map(([use = '', ukrainian = '', english = '']) => [
    ...[use, english, ukrainian],
  ]);
/** Two of its texts replace those that earlier specifications approved for the same use. */
/** stage3-new-city-counts 4.6: the last one replaces a text of the page "Routes". */
const COUNT_TEXTS = adminTexts('stage3-new-city-counts', '### 4.6', '### 4.7').filter(([use]) =>
  use?.startsWith('`admin.'),
);
const ROUTE_TEXTS = adminTexts('stage1-admin-routes', '### 4.4', '### 4.5').map((row) =>
  row[0] === 'Note on executors'
    ? (COUNT_TEXTS.find(([use]) => use?.startsWith('`admin.routes.executors`')) ?? row)
    : row,
);
const REPLACED = ['Shown when another department is chosen', 'Refusal: routes lead to it'];
const withReplaced = (rows: string[][]) =>
  rows.map((row) =>
    REPLACED.includes(row[0] ?? '') ? (ROUTE_TEXTS.find(([use]) => use === row[0]) ?? row) : row,
  );

/** stage3-disabled-city 5.6 replaces one sentence: what can be done with an access request. */
const [REQUESTS = []] = adminTexts('stage3-disabled-city', '| `admin.cityEdit`', '| Help "First');
const withDisabledCity = ([use = '', english = '', ukrainian = '']: string[]) => [
  use,
  english.replace('Access requests for this city can only be rejected.', REQUESTS[1] ?? ''),
  ukrainian.replace('Запити на доступ у це місто можна лише відхилити.', REQUESTS[2] ?? ''),
];

/** stage3-new-city 4.9: some are about adding and opening, the others about a first map. */
const rowsOfCity = (slug: string, start: string, end: string) =>
  adminTexts(slug, start, end).filter(([use]) => use !== '---' && use !== 'Use (key)');
/** stage3-new-city-catalog 4.7: four of them replace those of the first slice, two are new. */
/** stage3-new-city-staff 4.10: four of these six are approved again, and the portal has four new. */
const STAFF_TEXTS = rowsOfCity('stage3-new-city-staff', '### 4.10', '### 4.11');
const STAFF_ADMIN = STAFF_TEXTS.filter(([use]) => use?.startsWith('`admin.'));
const keyOf = (use = '') => use.replaceAll('`', '').split('.').at(-1) ?? '';
const CATALOG_TEXTS = rowsOfCity('stage3-new-city-catalog', '### 4.7', '### 4.8').map(
  ([use = '', ...row]) => [
    use,
    ...(STAFF_ADMIN.find(([key]) => keyOf(key) === keyOf(use))?.slice(1) ?? row),
  ],
);
const NEW_CITY_TEXTS = [
  ...rowsOfCity('stage3-new-city', '### 4.9', '### 4.10').map(
    (row) => CATALOG_TEXTS.find(([use]) => use === row[0]) ?? row,
  ),
  ...CATALOG_TEXTS.filter(([use]) => use === '`pageNotice`'),
];
const FIRST_MAP = [
  ...['`sourceLine`', '`notOpen`', '`introNew`', '`sourceName`', '`sourceNoName`'],
  ...['Warning `FIRST_MAP`', '`publishTextNew`', '`publishingNew`', '`publishedNew`', '`next`'],
  ...['`publishedFirst`', '`NO_DISTRICTS`, no map', '`NO_OBJECTS`', '`NO_OBJECTS`, no map'],
];
const NO_CITIES = '`admin.noCities` (replaced)';
/** Cities can be added now, so an empty list says something else. */
const withNoCities = (row: string[]) =>
  row[1]?.includes('There are no published cities yet.')
    ? (NEW_CITY_TEXTS.find(([use]) => use === NO_CITIES) ?? row)
    : row;

type Translation = (typeof resources)[Locale]['translation'];

test.each([
  {
    name: 'stage1-complaints AC-73 AC-72 NFR-01',
    rows: approvedTexts('stage1-complaints', '### 4.11', 'Existing texts for close'),
    atLeast: 50,
    used: ({ complaint, report, account }: Translation) => [
      ...texts(complaint),
      ...texts(report),
      account.deleteText,
    ],
  },
  {
    name: 'stage1-queue AC-NFR-06 NFR-01',
    rows: approvedTexts('stage1-queue', '### 4.10', '## 5.'),
    atLeast: 25,
    used: ({ queue }: Translation) => texts(queue),
  },
  {
    name: 'stage1-moderation AC-NFR-06 NFR-01',
    rows: approvedTexts('stage1-moderation', '### 4.10', '## 5.'),
    atLeast: 20,
    used: ({ moderation, reopening, visibility }: Translation) =>
      texts({ moderation, reopening, visibility }),
  },
  {
    name: 'stage1-admin-categories AC-NFR-01 NFR-01',
    rows: withReplaced(
      adminTexts('stage1-admin-categories', '### 4.4', 'On "Changed meanwhile"'),
    ).map(withNoCities),
    atLeast: 35,
    used: ({ admin }: Translation) =>
      texts({
        ...{ ...admin, departments: {}, routes: {}, settings: {}, reasons: {}, thresholds: {} },
        ...{ cityEdit: {}, cityLanguage: {}, newCity: {}, mapUpdate: {}, boundary: {} },
      }),
  },
  {
    name: 'stage1-admin-departments AC-NFR-01 NFR-01',
    rows: [
      ...withReplaced(adminTexts('stage1-admin-departments', '### 4.4', '### 4.5')),
      // stage3-new-city-catalog AC-11 (texts only)
      ...CATALOG_TEXTS.filter(([use]) => use === '`addedNotOpen`'),
    ],
    atLeast: 19,
    used: ({ admin }: Translation) => texts(admin.departments),
  },
  {
    name: 'stage1-admin-routes AC-NFR-01 NFR-01',
    rows: ROUTE_TEXTS,
    atLeast: 25,
    used: ({ admin }: Translation) => [
      ...texts(admin.routes),
      ...[admin.newDepartment, admin.departments.usedByRoutes],
    ],
  },
  {
    name: 'stage1-admin-settings AC-NFR-01 NFR-01',
    rows: adminTexts('stage1-admin-settings', 'Texts go to `packages/i18n`', '### 4.5'),
    atLeast: 36,
    used: ({ admin, common, state, problem, fieldError }: Translation) => [
      ...texts(admin.settings),
      ...[admin.save, admin.unknownCity, admin.allCities, admin.departments.categoriesLink],
      ...[admin.departments.link, admin.routes.link, fieldError.REQUIRED, common.loading],
      ...[state.retry, problem.network, problem.temporary, problem.unknown],
      ...[problem.sessionEnded, problem.forbidden, problem.refresh],
    ],
  },
  {
    name: 'stage1-admin-reasons AC-NFR-01 NFR-01',
    rows: adminTexts('stage1-admin-reasons', '### 4.3', 'Texts of the staff portal'),
    atLeast: 40,
    used: ({ admin, common, state, problem, fieldError }: Translation) => [
      ...texts(admin.reasons),
      ...[admin.saved, admin.nameUk, admin.nameEn, admin.nameShort, admin.nameLong, admin.status],
      ...[admin.enabled, admin.disabled, admin.edit, admin.disable, admin.enable, admin.save],
      ...[admin.allCities, admin.unknownCity, admin.departments.categoriesLink],
      ...[admin.departments.link, admin.routes.link, admin.settings.link],
      ...[fieldError.REQUIRED, fieldError.INVALID, common.loading, common.cancel, state.retry],
      ...[problem.network, problem.temporary, problem.unknown, problem.sessionEnded],
      ...[problem.forbidden, problem.refresh],
    ],
  },
  {
    name: 'stage2-overdue-threshold AC-08 AC-09 AC-10 (texts only) NFR-01',
    rows: adminTexts('stage2-overdue-threshold', '### 4.4', '### 4.5'),
    atLeast: 11,
    used: ({ admin }: Translation) => texts(admin.thresholds),
  },
  {
    name: 'stage3-cities AC-06 AC-07 AC-08 (texts only) ADM-01 NFR-01',
    // One row has two texts with " / " between them.
    rows: adminTexts('stage3-cities', '### 4.5', '### 4.6').map((row) =>
      withDisabledCity(row).map((cell) => cell.replace(' / ', '; ')),
    ),
    atLeast: 21,
    used: ({ admin }: Translation) => texts(admin.cityEdit),
  },
  {
    name: 'stage3-disabled-city AC-04 AC-07 (texts only) ADM-01 NFR-01',
    rows: [
      ...adminTexts('stage3-disabled-city', '### 4.7', 'Changed (texts of 12a-1').filter(
        ([use]) => use !== '---',
      ),
      // stage3-new-city-staff AC-10 (texts only)
      ...STAFF_TEXTS.filter(([use]) => use?.startsWith('`portal.city.')),
    ],
    atLeast: 4,
    used: ({ portal }: Translation) => texts(portal.city),
  },
  {
    name: 'stage3-city-language AC-05 AC-08 (texts only) ADM-01 NFR-01',
    // The names of the languages are those of the language switch, the same in both languages.
    rows: adminTexts('stage3-city-language', '### 4.7', 'The saved message').filter(
      ([use = '']) => use !== '---' && !use.startsWith('Panel: values'),
    ),
    atLeast: 3,
    used: ({ admin, state }: Translation) => [...texts(admin.cityLanguage), state.empty],
  },
  {
    name: 'stage3-map-prepare AC-10 stage3-map-publish AC-10 (texts only) ADM-01 NFR-01',
    // One row can have two texts with " / " between them, and one names a text of all pages.
    rows: [
      // The second slice publishes, so the note that this is impossible is gone.
      ...adminTexts('stage3-map-prepare', '### 4.8', '### 4.9').filter(
        ([use]) => use !== 'No publish',
      ),
      ...adminTexts('stage3-map-publish', '### 4.9', '### 4.10'),
      // stage3-new-city AC-06 (texts only)
      ...NEW_CITY_TEXTS.filter(([use = '']) => FIRST_MAP.includes(use)),
      // stage3-new-city-versions AC-09 (texts only)
      ...adminTexts('stage3-new-city-versions', '### 4.5', '### 4.6').filter(([use]) =>
        use?.startsWith('`admin.'),
      ),
      // stage3-edited-borders AC-05 AC-07 (texts only)
      ...approvedTexts('stage3-edited-borders', '### 8.4', '### 8.5').filter(
        ([use]) => use !== 'Key',
      ),
      // stage3-boundary-publish AC-06 (texts only)
      borderText('admin.mapUpdate.bordersPublishing'),
      // stage3-district-follow AC-11 (texts only)
      followsText(),
    ]
      .filter(([use]) => use !== '---')
      .map((row) =>
        row.map((cell) => cell.replaceAll(' / ', '; ').replace('`common.cancel`; ', '')),
      ),
    atLeast: 87,
    used: ({ admin }: Translation) => texts(admin.mapUpdate),
  },
  {
    name: 'stage3-boundary-page AC-NFR-01 (texts only) ADM-02 ADM-03 NFR-01',
    rows: [
      ...approvedTexts('stage3-boundary-page', '### 4.11', 'Loading, "Try again"').filter(
        ([use]) => use !== 'Key' && use !== '`problems.largest`',
      ),
      // stage3-boundary-preview AC-NFR-01 (texts only): new ones, and another `problems.largest`.
      ...approvedTexts('stage3-boundary-preview', '### 8.2', '### 8.3').filter(([use = '']) =>
        /^`(changes|problems|discard)\./.test(use),
      ),
      // stage3-boundary-publish AC-NFR-01 (texts only)
      ...approvedTexts('stage3-boundary-publish', '### 8.2', 'Also:').filter(
        ([use = '']) => !use.startsWith('Key'),
      ),
      borderText('admin.boundary.changes.newHeading'),
      // stage3-district-follow AC-11 AC-NFR-01 (texts only)
      ...approvedTexts('stage3-district-follow', '### 8.2', '**Cancel** is').filter(
        ([use]) => use !== 'Key',
      ),
    ],
    atLeast: 116,
    // stage3-boundary-move 4.12 approves `edit`; `scripts/help.spec.mjs` compares it key by key.
    used: ({ admin }: Translation) =>
      texts(Object.fromEntries(Object.entries(admin.boundary).filter(([name]) => name !== 'edit'))),
  },
  {
    name: 'stage3-new-city AC-09 AC-10, stage3-new-city-catalog AC-11 (texts only) ADM-01 NFR-01',
    rows: [
      ...NEW_CITY_TEXTS.filter(([use = '']) => ![...FIRST_MAP, NO_CITIES].includes(use)),
      // stage3-new-city-counts AC-09 (texts only)
      ...COUNT_TEXTS.filter(([use]) => use?.startsWith('`admin.newCity.')),
    ],
    atLeast: 29,
    used: ({ admin }: Translation) => texts(admin.newCity),
  },
  {
    name: 'stage2-overdue-alert AC-07 AC-09 (texts only) NFR-01',
    rows: adminTexts('stage2-overdue-alert', '### 4.4', '### 4.5'),
    atLeast: 5,
    used: ({ statistics }: Translation) => texts(statistics.alert),
  },
  {
    name: 'stage1-help-portal AC-NFR-01 NFR-01',
    rows: adminTexts('stage1-help-portal', '### 4.6', '## 5.'),
    atLeast: 14,
    used: ({ help, auth }: Translation) => [...texts(help), auth.signIn],
  },
])('$name: the interface has exactly the approved texts', ({ rows, atLeast, used }) => {
  const en = used(resources.en.translation);
  const uk = used(resources.uk.translation);
  expect(rows.length).toBeGreaterThanOrEqual(atLeast);
  for (const [use, english = '', ukrainian = ''] of rows) {
    expect(withoutTexts(english, en), `${use} in English`).toBe('');
    expect(withoutTexts(ukrainian, uk), `${use} in Ukrainian`).toBe('');
  }
  const cells = (column: 1 | 2) => rows.map((row) => row[column]).join('\n');
  expect(en.filter((text) => !cells(1).includes(text))).toEqual([]);
  expect(uk.filter((text) => !cells(2).includes(text))).toEqual([]);
});

test('stage3-new-city-catalog AC-11 (texts only) ADM-01 NFR-01: the second slice approves six texts', () => {
  expect(CATALOG_TEXTS.map(([use]) => use)).toEqual(
    ['openText', 'opened', 'closedNewText', 'next', 'pageNotice', 'addedNotOpen'].map(
      (use) => `\`${use}\``,
    ),
  );
});

test('stage3-new-city-staff AC-10 (texts only) ADM-01 NFR-01: eight texts are approved, word for word', () => {
  const at = (texts: unknown, use = ''): unknown =>
    use
      .replaceAll('`', '')
      .split('.')
      .reduce<unknown>((part, key) => (part as Record<string, unknown>)[key], texts);
  expect(STAFF_TEXTS).toHaveLength(8);
  expect(STAFF_ADMIN).toHaveLength(4);
  for (const [use, english, ukrainian] of STAFF_TEXTS) {
    expect(at(resources.en.translation, use), use).toBe(english);
    expect(at(resources.uk.translation, use), use).toBe(ukrainian);
  }
});

test('stage3-new-city-counts AC-09 (texts only) ADM-01 NFR-01: eight texts are approved, word for word', () => {
  const { en, uk } = resources;
  expect(COUNT_TEXTS).toHaveLength(8);
  for (const [use = '', english, ukrainian] of COUNT_TEXTS) {
    const [, page, key = ''] = /^`admin\.(newCity\.ready|routes)\.(\w+)`/.exec(use) ?? [];
    const at = ({ translation: { admin } }: typeof en | typeof uk) =>
      (page === 'routes' ? admin.routes : admin.newCity.ready) as Record<string, unknown>;
    expect([at(en)[key], at(uk)[key]], use).toEqual([english, ukrainian]);
  }
  expect([en.translation.admin.routes.executors, uk.translation.admin.routes.executors]).toEqual([
    expect.not.stringContaining('does not know'),
    expect.not.stringContaining('не знає'),
  ]);
});

test('stage3-city-language AC-05 (texts only) ADM-01: nothing says any more that a city has no map yet', () => {
  for (const { translation } of Object.values(resources)) {
    // stage3-boundary-page 4.11: its page says so about itself, and nothing else does.
    const own = translation.admin.boundary.noMap;
    expect(
      texts(translation)
        .filter((text) => text !== own)
        .filter((text) => /no published map|опублікованої карти/.test(text)),
    ).toEqual([]);
  }
});
