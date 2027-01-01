import type {
  AccessRequest,
  AdminCity,
  City,
  ProblemCode,
  StaffAccount,
  StaffMe,
  StaffUnit,
  Unit,
} from '@msrp/contracts';
import { createI18n, toLocale } from '@msrp/i18n';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import { ApiError, type ApiErrorDetails } from '@msrp/ui/http';
import type { Decorator } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { expect } from 'storybook/test';
import type { UnitsByCity } from './unit-options.ts';

/** Test data and helpers for stories only. */
export const cityA: City = {
  id: 'city-a',
  name: { uk: 'Тестове місто', en: 'Test City' },
  timezone: 'Europe/Kyiv',
  bbox: [0, 0, 1, 1],
  tilesUrl: 'http://localhost/a.pmtiles',
};
export const cityB: City = {
  ...cityA,
  id: 'city-b',
  name: { uk: 'Інше місто', en: 'Other City' },
};
export const cities = [cityA, cityB];
/** As `GET /admin/cities` gives a city. */
export const asAdmin = ({ id, name, timezone }: City): AdminCity => ({
  ...{ id, name, timezone, enabled: true, version: 1 },
});

const DEPARTMENTS = [
  ['public-amenities', 'Служба благоустрою', 'Public amenities'],
  ['plumbing', 'Сантехнічна служба', 'Plumbing service'],
  ['electrical', 'Електрослужба', 'Electrical service'],
  ['road', 'Дорожня служба', 'Road service'],
  ['repair', 'Ремонтна служба', 'Repair service'],
] as const;

const unitsOf = (districtId: string, uk: string, en: string): Unit[] =>
  DEPARTMENTS.map(([code, nameUk, nameEn]) => ({
    id: `${districtId}-${code}`,
    districtId,
    name: { uk: `${nameUk}, ${uk}`, en: `${nameEn}, ${en}` },
  }));

export const unitsA = [
  ...unitsOf('west', 'Західний район', 'West District'),
  ...unitsOf('east', 'Східний район', 'East District'),
];
export const units: UnitsByCity = new Map([
  [cityA.id, { status: 'ready', data: unitsA }],
  [cityB.id, { status: 'ready', data: unitsOf('north', 'Північний район', 'North District') }],
]);
const held = (id: string, state: StaffUnit['state'] = 'ACTIVE') =>
  unitsA.filter((unit) => unit.id === id).map((unit): StaffUnit => ({ ...unit, state }));
const electrical = held('west-electrical');

/** The east district is hidden: its units are not offered to anybody new. */
export const unitsWithoutEast: UnitsByCity = new Map([
  ...units,
  [cityA.id, { status: 'ready', data: unitsA.filter(({ districtId }) => districtId === 'west') }],
]);
export const roadEast = held('east-road', 'INACTIVE');
export const withInactive = [...electrical, ...roadEast];
/** Units that the catalog does not know have no names. */
export const withUnknown: StaffUnit[] = [
  ...electrical,
  { id: 'gone-1', state: 'INACTIVE' },
  { id: 'gone-2', state: 'INACTIVE' },
];
export const unchecked: StaffUnit[] = [{ id: 'west-electrical', state: 'UNCHECKED' }];

const cityRef = { id: cityA.id, name: cityA.name };

export const platformAdmin: StaffMe = {
  id: 'pl',
  name: 'Ірина Мельник',
  email: 'pl@example.test',
  role: 'PLATFORM_ADMIN',
  city: null,
  units: [],
  locale: 'uk',
  session: { idleSeconds: 1800, endsInSeconds: 43_200, warningSeconds: 300 },
};
export const portalAdmin: StaffMe = {
  ...platformAdmin,
  id: 'pa',
  name: 'Андрій Бондар',
  email: 'pa-a@example.test',
  role: 'PORTAL_ADMIN',
  city: cityRef,
};
export const controller: StaffMe = { ...portalAdmin, id: 'co', role: 'CONTROLLER' };
export const executor: StaffMe = {
  ...portalAdmin,
  id: 'ex',
  role: 'EXECUTOR',
  units: electrical,
};
/** A name and a city of 100 characters without a space. */
export const LONG_NAME = 'Довге-ім’я'.repeat(10);
export const withLongNames = (me: StaffMe): StaffMe => ({
  ...me,
  name: LONG_NAME,
  city: me.city && {
    ...me.city,
    name: { uk: 'Довге-село'.repeat(10), en: 'Long-town-'.repeat(10) },
  },
});

export const petro: AccessRequest = {
  id: 'request-1',
  name: 'Petro Koval',
  email: 'petro@example.test',
  city: cityRef,
  role: 'EXECUTOR',
  units: electrical,
  locale: 'uk',
  status: 'PENDING',
  createdAt: '2026-03-02T21:30:00.000Z',
};
export const longName: AccessRequest = {
  ...petro,
  id: 'request-2',
  name: 'Олександра-Вікторія'.repeat(5),
  email: `${'very-long-address'.repeat(5)}@example.test`,
  role: 'CONTROLLER',
  units: [],
};

const account = (me: StaffMe, more: Partial<StaffAccount> = {}): StaffAccount => ({
  id: me.id,
  name: me.name,
  email: me.email,
  role: me.role,
  city: me.city,
  units: me.units,
  status: 'ACTIVE',
  twoFactorEnabled: true,
  createdAt: petro.createdAt,
  ...more,
});
export const staff = [
  account(platformAdmin),
  account({ ...executor, name: 'Petro Koval', email: 'ex-a@example.test' }),
  account(
    { ...controller, name: 'Олена Шевчук', email: 'co-a@example.test' },
    { status: 'BLOCKED', twoFactorEnabled: false },
  ),
];

/** Texts in the language that the story is shown in. */
export const texts = (globals: Record<string, unknown>) =>
  createI18n(toLocale(String(globals.locale))).t;

/** The sizes of stage1-look-decisions that the runner does not take by itself. */
export const SIZES = [
  [768, 800],
  [1023, 800],
  [1024, 768],
  [1920, 1080],
  [640, 400],
  [1280, 400],
  [360, 400],
] as const;
export const PHONE = { windowSize: { width: 360, height: 640 } } as const;
export const COMPUTER = { windowSize: { width: 1280, height: 800 } } as const;
const boxOf = (element: Element) => element.getBoundingClientRect();
const values = (card: Element) => [...card.querySelectorAll('dl > div')];
/** Facts of a person side by side on a computer, and one under another on a phone. */
export async function expectFacts(card: Element) {
  const columns = new Set(values(card).map((value) => Math.round(boxOf(value).left)));
  if (innerWidth >= 1024) await expect(columns.size).toBeGreaterThanOrEqual(2);
  else await expect(columns.size).toBe(1);
  const texts = values(card).map((value) => value.textContent);
  await expect(new Set(texts).size).toBe(texts.length);
}
export const factOf = (card: Element, term: string) =>
  [...card.querySelectorAll('dt')].find(({ textContent }) => textContent === term)
    ?.nextElementSibling;
export async function expectPageWidth() {
  const { width } = boxOf(document.querySelector('main')!);
  if (innerWidth < 1900) return;
  await expect(width).toBeGreaterThan(960);
  await expect(width).toBeLessThanOrEqual(1200);
}

/** The article about complaints for each role. */
export const COMPLAINT_HELP = {
  EXECUTOR: 'complaints-executor',
  CONTROLLER: 'complaints-view',
  PORTAL_ADMIN: 'complaints-portal-admin',
  PLATFORM_ADMIN: 'complaints-view',
} as const satisfies Record<StaffMe['role'], HelpSlug>;

/** stage1-help-portal AC-07: the page has one link to help, to this article, or none. */
export async function expectHelp(globals: Record<string, unknown>, slug?: HelpSlug) {
  const links = [...document.querySelectorAll('main a[href^="/help"]')];
  await expect(links.map((link) => link.getAttribute('href'))).toEqual(
    slug ? [`/help/${slug}`] : [],
  );
  if (!slug) return;
  const { title } = helpArticle(toLocale(String(globals.locale)), slug);
  await expect(links[0]).toHaveTextContent(texts(globals)('help.link', { title }));
  await expect(links[0]).toHaveAttribute('target', '_blank');
}

export const failsWith =
  (status: number, code: ProblemCode, details?: ApiErrorDetails) => (): Promise<never> =>
    Promise.reject(new ApiError(status, code, details));

export const unavailable = {
  status: 'error',
  error: new ApiError(502, 'UPSTREAM_UNAVAILABLE'),
  retry: () => undefined,
} as const;

export const inRouter: Decorator = (Story, { parameters }) => (
  <MemoryRouter initialEntries={[(parameters.path as string | undefined) ?? '/']}>
    <Story />
  </MemoryRouter>
);
