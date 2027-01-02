import type { Locale, StaffRole } from '@msrp/contracts';
import { HELP_FILES } from './files.ts';
import { parseArticle, visibleText, type Block } from './markdown.ts';

/** The order of the articles for every role: first what each role works with most. */
export const HELP_ORDER = [
  'complaints-executor',
  'complaints-view',
  'complaints-portal-admin',
  'statistics',
  'staff-management',
  'panel-first-steps',
  'new-city',
  'map-update',
  'district-boundaries',
  'categories',
  'departments',
  'routes',
  'settings',
  'rejection-reasons',
  'overdue-thresholds',
  'staff-access',
  'platform-admin-setup',
] as const;
export type HelpSlug = (typeof HELP_ORDER)[number];

/** Read by people who cannot sign in yet. */
export const PUBLIC_ARTICLE = 'staff-access' satisfies HelpSlug;

export interface HelpArticle {
  readonly slug: HelpSlug;
  readonly title: string;
  readonly roles: readonly string[];
  /** The articles that this one names. */
  readonly see: readonly string[];
  readonly blocks: readonly Block[];
  /** For the search. */
  readonly text: string;
}

const listOf = (value = '[]') =>
  value
    .slice(1, -1)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

function read(locale: Locale, slug: HelpSlug): HelpArticle {
  const file = `docs/help/${locale}/${slug}.md`;
  const source = HELP_FILES[`../../../../${file}`];
  if (source === undefined) throw new Error(`${file} is missing`);
  const { head, blocks } = parseArticle(file, source);
  if (head.slug !== slug || !head.title) throw new Error(`${file}: wrong slug or no title`);
  return {
    ...{ slug, title: head.title, roles: listOf(head.roles), see: listOf(head.see) },
    ...{ blocks, text: visibleText(blocks) },
  };
}

const known = new Map<string, HelpArticle>();
/** Read once, when it is needed first. */
export function helpArticle(locale: Locale, slug: HelpSlug): HelpArticle {
  const key = `${locale}/${slug}`;
  const article = known.get(key) ?? read(locale, slug);
  known.set(key, article);
  return article;
}

/** The articles of a role, in their order. */
export const articlesFor = (locale: Locale, role: StaffRole): HelpArticle[] =>
  HELP_ORDER.map((slug) => helpArticle(locale, slug)).filter(({ roles }) => roles.includes(role));

/** Nothing when it does not exist or is not for this role. */
export const findArticle = (locale: Locale, role: StaffRole, slug: string) =>
  articlesFor(locale, role).find((article) => article.slug === slug);

/** The articles that this one names, in the common order. */
export const relatedTo = (locale: Locale, { see }: HelpArticle): HelpArticle[] =>
  HELP_ORDER.filter((slug) => see.includes(slug)).map((slug) => helpArticle(locale, slug));
