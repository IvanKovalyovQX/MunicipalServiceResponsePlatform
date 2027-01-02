import type { StaffRole } from '@msrp/contracts';
import { createI18n, LOCALES, resources } from '@msrp/i18n';
import { expect, test } from 'vitest';
import {
  articlesFor,
  findArticle,
  HELP_ORDER,
  helpArticle,
  PUBLIC_ARTICLE,
  relatedTo,
} from './articles.ts';
import { HELP_FILES } from './files.ts';
import type { Block } from './markdown.ts';

const ROLES: StaffRole[] = ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN'];
const slugs = (list: readonly { slug: string }[]) => list.map(({ slug }) => slug);

test.each([
  ['EXECUTOR', ['complaints-executor', 'staff-access']],
  ['CONTROLLER', ['complaints-view', 'statistics', 'staff-access']],
  ['PORTAL_ADMIN', ['complaints-portal-admin', 'statistics', 'staff-management', 'staff-access']],
  [
    'PLATFORM_ADMIN',
    [
      ...['complaints-view', 'statistics', 'staff-management', 'panel-first-steps', 'new-city'],
      ...['map-update', 'district-boundaries', 'categories', 'departments', 'routes'],
      ...['settings', 'rejection-reasons', 'overdue-thresholds', 'staff-access'],
      'platform-admin-setup',
    ],
  ],
] as const)(
  'stage1-help-portal AC-01, stage1-help-admin AC-01, stage2-help-statistics AC-01 DOC-02 ROLE-01: %s has exactly these articles in this order',
  (role, expected) => {
    for (const locale of LOCALES) expect(slugs(articlesFor(locale, role))).toEqual(expected);
  },
);

test('stage1-help-portal AC-01: every article file has its place in the order and known roles', () => {
  const files = LOCALES.flatMap((locale) =>
    HELP_ORDER.map((slug) => `../../../../docs/help/${locale}/${slug}.md`),
  );
  expect(Object.keys(HELP_FILES).toSorted()).toEqual(files.toSorted());
  for (const locale of LOCALES) {
    for (const slug of HELP_ORDER) {
      const { roles } = helpArticle(locale, slug);
      expect(roles.length).toBeGreaterThan(0);
      expect(ROLES).toEqual(expect.arrayContaining([...roles]));
    }
  }
});

test('stage1-help-portal AC-02 D-15, stage2-help-statistics AC-05 DOC-04: related articles are the same in both languages and open for every reader', () => {
  const related = {
    categories: ['routes', 'staff-access'],
    departments: ['categories', 'routes'],
    'panel-first-steps': [
      ...['staff-management', 'new-city', 'map-update', 'categories', 'departments', 'routes'],
      ...['settings', 'rejection-reasons', 'overdue-thresholds', 'staff-access'],
    ],
    'new-city': [
      ...['staff-management', 'panel-first-steps', 'map-update', 'categories', 'departments'],
    ],
    'map-update': ['new-city', 'district-boundaries'],
    'district-boundaries': ['map-update'],
    'overdue-thresholds': ['statistics'],
    'platform-admin-setup': ['staff-access'],
  } as Readonly<Record<string, string[]>>;
  for (const locale of LOCALES) {
    for (const slug of HELP_ORDER) {
      const article = helpArticle(locale, slug);
      expect(article.see, slug).toEqual(related[slug] ?? []);
      expect(slugs(relatedTo(locale, article))).toEqual(related[slug] ?? []);
      for (const other of relatedTo(locale, article)) {
        expect(other.roles).toEqual(expect.arrayContaining([...article.roles]));
      }
    }
  }
  // AC-04: a reader who is not signed in is sent nowhere else.
  expect(helpArticle('uk', PUBLIC_ARTICLE).see).toEqual([]);
});

test('stage1-help-portal AC-03 D-03: an article of another role is not found, and neither is an unknown one', () => {
  expect(findArticle('uk', 'PLATFORM_ADMIN', 'settings')?.title).toBe('Налаштування міста');
  expect(findArticle('uk', 'EXECUTOR', 'settings')).toBeUndefined();
  expect(findArticle('uk', 'EXECUTOR', 'statistics')).toBeUndefined();
  for (const slug of ['no-such-article', 'constructor', '__proto__', '']) {
    expect(findArticle('uk', 'PLATFORM_ADMIN', slug)).toBeUndefined();
  }
});

/** The words in bold, in the paragraphs and lists. */
const boldIn = (blocks: readonly Block[]) =>
  blocks
    .flatMap((block) => {
      if (block.kind === 'paragraph') return [block.text];
      return block.kind === 'list' ? block.items : [];
    })
    .flat()
    .flatMap(({ text, bold }) => (bold ? [text] : []));

test('stage1-help-portal AC-08, stage1-look-lists AC-08 DOC-05: the names in bold about the list are those of the page', () => {
  for (const [locale, heading] of [
    ['en', 'The list of complaints'],
    ['uk', 'Список звернень'],
  ] as const) {
    const { blocks } = helpArticle(locale, 'complaints-portal-admin');
    const start = blocks.findIndex((block) => block.kind === 'heading' && block.text === heading);
    const end = blocks.findIndex((block, place) => place > start && block.kind === 'heading');
    const names = boldIn(blocks.slice(start, end));
    const { queue, complaint } = resources[locale].translation;
    const { filter } = queue;
    const { t } = createI18n(locale);
    const page: string[] = [
      ...[queue.title, filter.status, queue.label.priority, filter.category, filter.district],
      ...[filter.unit, filter.from, filter.to, filter.title, filter.clear, queue.refresh],
      ...[complaint.more, queue.unrouted, t('list.filtersSet', { number: 2 })],
      ...[t('list.overdue', { count: 2 }), t('list.overdueToday')],
    ];
    expect(new Set(names)).toEqual(new Set(page));
  }
});

test('stage1-help-admin AC-06: the names in bold of the first steps are interface texts', () => {
  for (const locale of LOCALES) {
    const { admin, auth, cities, field, help, portal } = resources[locale].translation;
    const names: string[] = [
      ...[admin.setupTitle, field.email, field.password, auth.signIn, portal.setup.code],
      ...[portal.verify.useRecovery, auth.forgot, cities, admin.departments.categoriesLink],
      ...[admin.departments.link, admin.routes.link, admin.settings.link, admin.reasons.link],
      ...[
        admin.thresholds.link,
        admin.allCities,
        admin.routes.missing,
        portal.staff.title,
        portal.staff.changeRole,
        help.title,
        admin.save,
        auth.signOut,
        // stage3-cities AC-11: the buttons of a city.
        ...[admin.edit, admin.disable, admin.enable],
        // stage3-map-prepare AC-10.
        admin.mapUpdate.link,
        // stage3-new-city AC-11.
        ...[admin.newCity.add, admin.newCity.state, admin.newCity.open],
      ],
    ];
    const { blocks } = helpArticle(locale, 'panel-first-steps');
    expect(new Set(boldIn(blocks))).toEqual(new Set(names));
  }
});

test('stage3-map-prepare AC-10 stage3-map-publish AC-10 (the article only) ADM-01 DOC-05: its names in bold are interface texts', () => {
  for (const locale of LOCALES) {
    const { admin, cities } = resources[locale].translation;
    const { link, start, publish, cancel } = admin.mapUpdate;
    const { blocks } = helpArticle(locale, 'map-update');
    expect(new Set(boldIn(blocks))).toEqual(
      new Set([cities, link, start, publish, cancel, admin.boundary.link]),
    );
  }
});

test('stage3-boundary-page AC-01 (the article only) ADM-02 DOC-05: its names in bold are interface texts', () => {
  for (const locale of LOCALES) {
    const { admin, auth, cities } = resources[locale].translation;
    const { link, show, problems, discard } = admin.boundary;
    const { blocks } = helpArticle(locale, 'district-boundaries');
    const named: string[] = [cities, link, show, problems.again, discard.action];
    // stage3-boundary-move 9.2: how points are moved and saved.
    const { previous, next, nearest, onMap, undo, save, open, replace } = admin.boundary.edit;
    named.push(previous, next, nearest, onMap, undo, save, open, replace);
    // stage3-boundary-points 8.2
    const { add, remove, join } = admin.boundary.edit;
    named.push(add, remove, join);
    // stage3-boundary-preview 8.3
    named.push(admin.boundary.changes.again);
    // stage3-boundary-publish 8.3
    named.push(admin.boundary.publish.action);
    // stage3-district-follow 8.3: how an edited district goes back to OpenStreetMap.
    named.push(admin.boundary.follow.action, admin.boundary.follow.withdraw);
    if (locale === 'en') named.push(auth.signOut);
    expect(new Set(boldIn(blocks))).toEqual(new Set(named));
  }
});

test('stage3-new-city AC-11 (the article only) ADM-01 DOC-05: its names in bold are interface texts', () => {
  for (const locale of LOCALES) {
    const { admin, cities, portal } = resources[locale].translation;
    const { add, state, open } = admin.newCity;
    const { link, start, publish } = admin.mapUpdate;
    // stage3-new-city-counts 4.7: the dialog shows these with a number.
    const counted = [admin.routes.missingCount, admin.newCity.ready.units]
      .concat(admin.newCity.ready.categories)
      .map((text) => text.split(':')[0] ?? '');
    const { blocks } = helpArticle(locale, 'new-city');
    expect(new Set(boldIn(blocks))).toEqual(
      new Set([
        ...[cities, add, state, link, start, publish, admin.edit, open],
        // stage3-new-city-staff 4.11: where people are given to the city.
        ...[portal.requests.title, portal.staff.title, portal.staff.changeRole],
        ...[admin.routes.link, admin.newCity.ready.heading, ...counted],
      ]),
    );
  }
});

test('stage2-help-statistics AC-04 DOC-05: the names in bold and the metrics of the statistics are interface texts', () => {
  for (const locale of LOCALES) {
    const { statistics } = resources[locale].translation;
    const { t } = createI18n(locale);
    const names: string[] = [
      ...[statistics.title, statistics.period, statistics.district, statistics.department],
      ...[statistics.byDistrict, statistics.byDepartment, statistics.refresh],
      ...[statistics.export.downloadPdf, statistics.export.downloadXlsx],
      ...[statistics.export.downloadCsv, t('statistics.asOf', { time: '' }).trim()],
    ];
    const { blocks } = helpArticle(locale, 'statistics');
    // "**Period.**" begins a sentence of its own.
    const bold = boldIn(blocks).map((name) => name.replace(/\.$/, ''));
    expect(new Set(bold)).toEqual(new Set(names));

    const tables = blocks.flatMap((block) => (block.kind === 'table' ? [block] : []));
    const metrics = tables.flatMap(({ rows }) =>
      rows.map(([name]) => name?.map(({ text }) => text).join('')),
    );
    expect(metrics).toEqual(Object.values(statistics.name));
    // The list at the top of the page is described under its own heading.
    const [heading] = statistics.alert.heading.split(':');
    const headings = blocks.flatMap((block) => (block.kind === 'heading' ? [block.text] : []));
    expect(headings).toContain(heading);
  }
});
