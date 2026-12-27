import type { StaffRole } from '@msrp/contracts';
import { LOCALES, resources } from '@msrp/i18n';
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

const ROLES: StaffRole[] = ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN'];
const slugs = (list: readonly { slug: string }[]) => list.map(({ slug }) => slug);

test.each([
  ['EXECUTOR', ['complaints-executor', 'staff-access']],
  ['CONTROLLER', ['complaints-view', 'staff-access']],
  ['PORTAL_ADMIN', ['complaints-portal-admin', 'staff-management', 'staff-access']],
  [
    'PLATFORM_ADMIN',
    [
      ...['complaints-view', 'staff-management', 'categories', 'departments', 'routes'],
      ...['settings', 'rejection-reasons', 'staff-access', 'platform-admin-setup'],
    ],
  ],
] as const)(
  'stage1-help-portal AC-01 DOC-02 ROLE-01: %s has exactly these articles in this order',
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

test('stage1-help-portal AC-02 D-15: related articles are the same in both languages and open for every reader', () => {
  const related = {
    categories: ['routes', 'staff-access'],
    departments: ['categories', 'routes'],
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
  for (const slug of ['no-such-article', 'constructor', '__proto__', '']) {
    expect(findArticle('uk', 'PLATFORM_ADMIN', slug)).toBeUndefined();
  }
});

test('stage1-help-portal AC-08 DOC-05: the names in bold about the list are those of the page', () => {
  for (const [locale, heading] of [
    ['en', 'The list of complaints'],
    ['uk', 'Список звернень'],
  ] as const) {
    const { blocks } = helpArticle(locale, 'complaints-portal-admin');
    const start = blocks.findIndex((block) => block.kind === 'heading' && block.text === heading);
    const end = blocks.findIndex((block, place) => place > start && block.kind === 'heading');
    const names = blocks
      .slice(start, end)
      .flatMap((block) => {
        if (block.kind === 'paragraph') return [block.text];
        return block.kind === 'list' ? block.items : [];
      })
      .flat()
      .flatMap(({ text, bold }) => (bold ? [text] : []));
    const { queue, complaint } = resources[locale].translation;
    const { filter } = queue;
    const page: string[] = [
      ...[queue.title, filter.status, queue.label.priority, filter.category, filter.district],
      ...[filter.unit, filter.from, filter.to, filter.title, filter.clear, queue.refresh],
      complaint.more,
    ];
    expect(new Set(names)).toEqual(new Set(page));
  }
});
