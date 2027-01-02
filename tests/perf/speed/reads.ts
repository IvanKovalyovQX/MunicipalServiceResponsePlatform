/* The 38 public reads of the API: who asks, what a good answer holds, and the place in the mix. */
import { forms } from './statistics.ts';
import type { Check, Json, MixGroup, Send } from './measure.ts';

export type Who =
  'guest' | 'resident' | 'executor' | 'controller' | 'portalAdmin' | 'platformAdmin';
export type Group = 'A' | 'B' | 'C' | 'D' | 'E';
/** Workers of each group. The small connection pools of the services have to queue. */
export const WORKERS: Readonly<Record<Group, number>> = { A: 5, B: 11, C: 5, D: 7, E: 2 };

/** Reads of the contract that only send the browser on. */
export const NOT_READS = [
  ...['/auth/google', '/auth/google/callback'],
  // Only a map update with a report has an answer, and the speed system has none.
  '/admin/cities/{cityId}/map-update/{updateId}/effects',
  // Only a saved draft has an answer, and the speed system has none.
  '/admin/cities/{cityId}/boundary-draft/changes',
  // Asked only while borders are published, as the state of a map update is.
  '/admin/cities/{cityId}/boundary-draft/publication',
];

/** What the reads are about. All of it is in the disposable system. */
export interface Facts {
  readonly cityId: string;
  readonly residentId: string;
  readonly executorId: string;
  /** With 500 complaints, in the district and the category of the unit. */
  readonly objectId: string;
  readonly districtId: string;
  readonly categoryId: string;
  readonly unitId: string;
  readonly departmentId: string;
  readonly house: string;
  readonly street: string;
  readonly publicId: string;
  readonly ownId: string;
  readonly followedId: string;
  readonly cardId: string;
  readonly residentFile: string;
  readonly staffFile: string;
  /** The day of the complaints that the five filters find. */
  readonly rareDay: number;
  readonly rare: number;
  /** The path of a later page of a list, found by going through the ones before. */
  readonly page: (who: Who, path: string, number: number) => Promise<string>;
}
export interface Variant {
  readonly name: string;
  readonly who: Who;
  readonly path: string;
  readonly check: Check;
}
interface Read {
  readonly path: string;
  readonly group: Group;
  /** Measured on its own in another stage, with other data. */
  readonly isOnlyMixed?: boolean;
  readonly variants: (facts: Facts) => Variant[] | Promise<Variant[]>;
}

const DAY = 86_400_000;
const items = (body: Json) => (Array.isArray(body.items) ? body.items.length : -1);
const some: Check = (body) => items(body) > 0;
const exactly =
  (count: number): Check =>
  (body) =>
    items(body) === count;
const isThe =
  (id: string): Check =>
  (body) =>
    body.id === id;
const has =
  (...names: string[]): Check =>
  (body) =>
    names.every((name) => name in body);
const sizeOf = (value: unknown) => (Array.isArray(value) ? value.length : -1);

const one =
  (who: Who, path: (facts: Facts) => string, check: (facts: Facts) => Check) => (facts: Facts) => [
    { name: '', who, path: path(facts), check: check(facts) },
  ];
const listOf = (who: Who, path: (facts: Facts) => string) => one(who, path, () => some);

const search = ({ cityId }: Facts, q: string) =>
  `/objects/search?${new URLSearchParams({ cityId, q }).toString()}`;
const date = (time: number) => new Date(time).toISOString().slice(0, 10);

async function staffLists(facts: Facts): Promise<Variant[]> {
  const { page, categoryId, districtId, unitId, cityId, rareDay, rare } = facts;
  const list = '/staff/complaints';
  const recent = date(Date.now() - 100 * DAY);
  const five = new URLSearchParams({
    ...{ status: 'OPEN', categoryId, districtId },
    ...{ from: date(rareDay - DAY), to: date(rareDay + DAY) },
  }).toString();
  const by = (who: Who, name: string, path: string, check = some) => ({ name, who, path, check });
  const admin = (name: string, query: string) => by('portalAdmin', name, `${list}?${query}`);
  return [
    by('executor', 'executor, page 1', list),
    by('executor', 'executor, page 10', await page('executor', list, 10)),
    by('executor', 'executor, only mine', `${list}?mine=true`),
    by('controller', 'controller, page 1', list),
    by('portalAdmin', 'portal admin, page 1', list),
    by('portalAdmin', 'portal admin, page 10', await page('portalAdmin', list, 10)),
    ...['OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED'].map((it) => admin(it, `status=${it}`)),
    admin('category', `categoryId=${categoryId}`),
    admin('district', `districtId=${districtId}`),
    admin('from', `from=${recent}`),
    admin('to', `to=${recent}`),
    admin('priority', 'priority=true'),
    admin('no priority', 'priority=false'),
    admin('unit', `unitId=${unitId}`),
    by('portalAdmin', 'five filters', `${list}?${five}`, exactly(rare)),
    admin('unrouted', 'unrouted=true'),
    by('platformAdmin', 'platform admin, page 1', list),
    by('platformAdmin', 'platform admin, page 10', await page('platformAdmin', list, 10)),
    by('platformAdmin', 'platform admin, city', `${list}?cityId=${cityId}`),
  ];
}
const inCity = (path: string) => (facts: Facts) => `/cities/${facts.cityId}${path}`;
const inAdmin = (path: string) => (facts: Facts) => `/admin/cities/${facts.cityId}${path}`;

export const READS: readonly Read[] = [
  {
    path: '/cities',
    group: 'D',
    variants: one(
      'guest',
      () => '/cities',
      ({ cityId }) =>
        (body) =>
          JSON.stringify(body.items).includes(cityId),
    ),
  },
  {
    path: '/cities/{cityId}/districts',
    group: 'D',
    variants: one('guest', inCity('/districts'), () => exactly(10)),
  },
  {
    path: '/cities/{cityId}/units',
    group: 'E',
    variants: listOf('guest', inCity('/units?limit=100')),
  },
  {
    path: '/cities/{cityId}/categories',
    group: 'E',
    variants: listOf('guest', inCity('/categories?limit=100')),
  },
  {
    path: '/cities/{cityId}/limits',
    group: 'E',
    variants: one('guest', inCity('/limits'), () => has('maxPhotos', 'complaintsPerDay')),
  },
  {
    path: '/cities/{cityId}/rejection-reasons',
    group: 'E',
    variants: listOf('guest', inCity('/rejection-reasons')),
  },
  {
    path: '/objects/search',
    group: 'D',
    variants: async (facts) => {
      const by = (name: string, path: string, check = some) => ({
        ...{ name, path, check },
        who: 'guest' as const,
      });
      return [
        ...['вулиця Хрещатик', 'про', 'садова 4'].map((q) => by(`"${q}"`, search(facts, q))),
        by('one-letter words', search(facts, 'а б в')),
        by('"садова", page 5', await facts.page('guest', search(facts, 'садова'), 5)),
        by('no match', search(facts, 'якийсьнезнайденийпровулок'), exactly(0)),
      ];
    },
  },
  {
    path: '/objects/{id}',
    group: 'D',
    variants: one(
      'guest',
      ({ house }) => `/objects/${house}`,
      ({ house }) => isThe(house),
    ),
  },
  {
    path: '/objects/{id}/segments',
    group: 'D',
    variants: listOf('guest', ({ street }) => `/objects/${street}/segments?limit=200`),
  },
  {
    path: '/objects/{id}/nearby',
    group: 'D',
    variants: listOf('guest', ({ house }) => `/objects/${house}/nearby`),
  },
  {
    path: '/objects/{id}/complaints',
    group: 'E',
    variants: async ({ objectId, page }) => {
      const path = `/objects/${objectId}/complaints`;
      return [
        { name: 'page 1', who: 'guest', path, check: some },
        { name: 'page 10', who: 'guest', path: await page('guest', path, 10), check: some },
      ];
    },
  },
  {
    path: '/complaints/{id}',
    group: 'E',
    variants: one(
      'guest',
      ({ publicId }) => `/complaints/${publicId}`,
      ({ publicId }) => isThe(publicId),
    ),
  },
  {
    path: '/auth/providers',
    group: 'E',
    variants: one(
      'guest',
      () => '/auth/providers',
      () => has('google', 'diia'),
    ),
  },
  {
    path: '/me',
    group: 'C',
    variants: one(
      'resident',
      () => '/me',
      ({ residentId }) => isThe(residentId),
    ),
  },
  { path: '/me/complaints', group: 'B', variants: listOf('resident', () => '/me/complaints') },
  {
    path: '/me/complaints/{id}',
    group: 'B',
    variants: one(
      'resident',
      ({ ownId }) => `/me/complaints/${ownId}`,
      ({ ownId }) => isThe(ownId),
    ),
  },
  {
    path: '/me/similar-complaints',
    group: 'B',
    variants: listOf(
      'resident',
      ({ objectId, categoryId }) =>
        `/me/similar-complaints?objectId=${objectId}&categoryId=${categoryId}`,
    ),
  },
  {
    path: '/complaints/{id}/subscription',
    group: 'B',
    variants: one(
      'resident',
      ({ publicId }) => `/complaints/${publicId}/subscription`,
      () => (body) => body.subscribed === true,
    ),
  },
  {
    path: '/me/followed-complaints/{id}',
    group: 'B',
    variants: one(
      'resident',
      ({ followedId }) => `/me/followed-complaints/${followedId}`,
      ({ followedId }) => isThe(followedId),
    ),
  },
  {
    path: '/media',
    group: 'C',
    variants: one(
      'resident',
      () => '/media',
      () => exactly(30),
    ),
  },
  {
    path: '/media/{id}',
    group: 'C',
    variants: one(
      'resident',
      ({ residentFile }) => `/media/${residentFile}`,
      ({ residentFile }) => isThe(residentFile),
    ),
  },
  {
    path: '/staff/me',
    group: 'C',
    variants: one(
      'executor',
      () => '/staff/me',
      ({ executorId }) => isThe(executorId),
    ),
  },
  { path: '/staff/complaints', group: 'B', variants: staffLists },
  {
    path: '/staff/complaints/units',
    group: 'B',
    variants: listOf('portalAdmin', () => '/staff/complaints/units'),
  },
  {
    path: '/staff/analytics/summary',
    group: 'B',
    variants: (facts) => forms(facts),
  },
  {
    path: '/staff/complaints/{id}',
    group: 'B',
    variants: one(
      'executor',
      ({ cardId }) => `/staff/complaints/${cardId}`,
      ({ cardId }) =>
        (body) =>
          body.id === cardId &&
          sizeOf(body.files) === 6 &&
          sizeOf(body.log) === 50 &&
          body.subscriberCount === 100,
    ),
  },
  {
    path: '/staff/media',
    group: 'C',
    variants: one(
      'executor',
      () => '/staff/media',
      () => exactly(30),
    ),
  },
  {
    path: '/staff/media/{id}',
    group: 'C',
    variants: one(
      'executor',
      ({ staffFile }) => `/staff/media/${staffFile}`,
      ({ staffFile }) => isThe(staffFile),
    ),
  },
  {
    path: '/staff/moderation',
    group: 'B',
    isOnlyMixed: true,
    variants: async ({ page }) => {
      const path = '/staff/moderation';
      return [
        { name: 'page 1', who: 'portalAdmin', path, check: exactly(50) },
        {
          name: 'page 10',
          who: 'portalAdmin',
          path: await page('portalAdmin', path, 10),
          check: exactly(50),
        },
      ];
    },
  },
  {
    path: '/staff/accounts',
    group: 'C',
    variants: () => [
      {
        name: 'platform admin',
        who: 'platformAdmin',
        path: '/staff/accounts?limit=100',
        check: exactly(100),
      },
      { name: 'portal admin', who: 'portalAdmin', path: '/staff/accounts?limit=100', check: some },
    ],
  },
  {
    path: '/staff/access-requests',
    group: 'C',
    variants: () => [
      { name: 'platform admin', who: 'platformAdmin', path: '/staff/access-requests', check: some },
      { name: 'portal admin', who: 'portalAdmin', path: '/staff/access-requests', check: some },
    ],
  },
  { path: '/admin/cities', group: 'A', variants: listOf('platformAdmin', () => '/admin/cities') },
  {
    path: '/admin/cities/{cityId}/map-update',
    group: 'A',
    variants: one('platformAdmin', inAdmin('/map-update'), () => has('processAnswers')),
  },
  {
    path: '/admin/cities/{cityId}/boundary-draft',
    group: 'A',
    // An answer without problems is one whose search for them took too long.
    variants: one('platformAdmin', inAdmin('/boundary-draft'), () => has('problems')),
  },
  {
    path: '/admin/cities/{cityId}/categories',
    group: 'A',
    variants: listOf('platformAdmin', inAdmin('/categories?limit=100')),
  },
  {
    path: '/admin/cities/{cityId}/departments',
    group: 'A',
    variants: listOf('platformAdmin', inAdmin('/departments?limit=100')),
  },
  {
    path: '/admin/cities/{cityId}/routing-rules',
    group: 'A',
    variants: listOf('platformAdmin', inAdmin('/routing-rules')),
  },
  {
    path: '/admin/cities/{cityId}/units',
    group: 'A',
    variants: listOf('platformAdmin', inAdmin('/units?limit=100')),
  },
  {
    path: '/admin/cities/{cityId}/settings',
    group: 'A',
    variants: one('platformAdmin', inAdmin('/settings'), () => has('resolutionHours')),
  },
  {
    path: '/admin/cities/{cityId}/rejection-reasons',
    group: 'A',
    variants: listOf('platformAdmin', inAdmin('/rejection-reasons')),
  },
];

/** Public reads that nobody measures, and measured ones that are gone. */
export function compareWithContract(
  paths: Readonly<Record<string, object>>,
  listed: readonly string[] = READS.map(({ path }) => path),
): string[] {
  const reads = Object.entries(paths).flatMap(([path, methods]) =>
    'get' in methods ? [path] : [],
  );
  const expected = reads.filter((path) => !NOT_READS.includes(path));
  return [
    ...expected.filter((it) => !listed.includes(it)).map((it) => `GET ${it}: nobody measures it`),
    ...listed.filter((it) => !reads.includes(it)).map((it) => `GET ${it}: not in the contract`),
  ];
}

export interface ReadyRead {
  readonly name: string;
  readonly group: Group;
  readonly isOnlyMixed: boolean;
  readonly variants: readonly { readonly name: string; readonly send: Send }[];
}
export async function readyReads(facts: Facts, send: (variant: Variant) => Send) {
  const ready: ReadyRead[] = [];
  for (const { path, group, isOnlyMixed = false, variants } of READS) {
    const name = `GET ${path}`;
    const made = (await variants(facts)).map((it) => ({
      name: it.name ? `${name}, ${it.name}` : name,
      send: send(it),
    }));
    ready.push({ name, group, isOnlyMixed, variants: made });
  }
  return ready;
}

export const groupsOf = (reads: readonly ReadyRead[]): MixGroup[] =>
  Object.entries(WORKERS).map(([group, workers]) => ({
    workers,
    reads: reads
      .filter((it) => it.group === group)
      .map(({ name, variants }) => ({ name, variants: variants.map(({ send }) => send) })),
  }));
