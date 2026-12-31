/*
 * The main set: 100,000 complaints of Kyiv, of which 500 are about one object, 200 of one resident
 * and every fifth active one is in the unit of the executor. Then a few that people make.
 */
import { randomUUID } from 'node:crypto';
import type { Person } from 'backup/test/support/client.ts';
import pg from 'pg';
import { build, readyFiles, save, type Place } from '../complaint-data.mjs';
import { saveEvents } from './history.ts';
import { COMPLAINTS } from './judge.ts';
import type { Facts, Who } from './reads.ts';
import type { SpeedSystem } from './system.ts';

const ABOUT_OBJECT = 500;
const OF_RESIDENT = 200;
const UNROUTED = 500;
const PRIORITY = 500;
const RARE = 5;
const DAY = 86_400_000;
const AT_ONCE = 5000;
/** In every ten: 4 waiting, 1 in progress, 4 resolved, 1 rejected. */
const STATUSES = [
  ...(['OPEN', 'CLOSED', 'OPEN', 'CLOSED', 'IN_PROGRESS'] as const),
  ...(['OPEN', 'CLOSED', 'REJECTED', 'CLOSED', 'OPEN'] as const),
];
const SIX = [...Array<'PHOTO'>(5).fill('PHOTO'), 'VIDEO' as const];

interface Named {
  readonly id: string;
}
interface MapObject extends Named {
  readonly cityId: string;
  readonly districtId: string;
  readonly type: string;
  readonly title: unknown;
  readonly detail: unknown;
  readonly districtName: unknown;
}
type Listed<T> = { readonly items: T[]; readonly nextCursor: string | null };

export async function withClient<T>(
  url: string,
  work: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  // An interruption ends the database first: the statement under way fails, not the program.
  client.on('error', () => undefined);
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}
const read = <T>(system: SpeedSystem, who: Who, path: string) => {
  const { people, root } = system.scenario;
  const visitor =
    who === 'guest'
      ? people.visitor()
      : who === 'platformAdmin'
        ? root.visitor
        : system.crowd[who].visitor;
  return visitor.do<T>(200, 'GET', path);
};

export async function objectOf(system: SpeedSystem): Promise<MapObject> {
  const [found] = await system.scenario.sql<Named>(
    'geo',
    `SELECT id FROM geo_object WHERE type = 'BUILDING' AND status = 'ACTIVE' AND district_id = $1
     ORDER BY id LIMIT 1`,
    [system.unit.districtId],
  );
  return read<MapObject>(system, 'guest', `/objects/${found?.id}`);
}

async function fill(system: SpeedSystem, client: pg.Client, object: MapObject, rareDay: number) {
  const { cityId, unit, crowd } = system;
  const guest = system.scenario.people.visitor();
  const { items: cities } = await read<{ items: (Named & { timezone: string })[] }>(
    ...([system, 'guest', '/cities'] as const),
  );
  const timezone = cities.find(({ id }) => id === cityId)?.timezone ?? '';
  const categories = await system.scenario.people.all<Named>(guest, `/cities/${cityId}/categories`);
  const units = await system.scenario.people.all<Named & { districtId: string }>(
    ...([guest, `/cities/${cityId}/units`] as const),
  );
  const others = units.filter(({ id }) => id !== unit.id);
  const own = categories.find(({ id }) => id === unit.categoryId);
  if (!own || others.length === 0) throw new Error('Kyiv has too few units or categories');
  const { type, title, detail, districtName } = object;
  const placeIn = (districtId: string, objectId: string = randomUUID()): Place => ({
    ...{ city: { id: cityId, timezone }, districtId, objectId },
    snapshot: { type, title, detail, districtName },
  });
  const authors = Array.from({ length: 20_000 }, () => randomUUID());
  const { rows } = await client.query<{ number: number }>(
    `SELECT nextval('complaint_number')::int AS number FROM generate_series(1, $1)`,
    [COMPLAINTS],
  );
  let [active, unrouted, rare, about] = [0, 0, 0, 0];
  for (let from = 0; from < COMPLAINTS; from += AT_ONCE) {
    const built = rows.slice(from, from + AT_ONCE).map(({ number }, offset) => {
      const index = from + offset;
      const status = STATUSES[index % STATUSES.length] ?? 'OPEN';
      const isActive = status === 'OPEN' || status === 'IN_PROGRESS';
      // Rejected ones are not in the public history.
      const isAbout = status !== 'REJECTED' && about < ABOUT_OBJECT;
      if (isAbout) about++;
      const isFifth = isActive && (active++ + Math.floor(index / 10)) % 5 === 0;
      const isOwn = isFifth || isAbout;
      const isUnrouted = status === 'OPEN' && !isOwn && index % 7 === 0 && unrouted < UNROUTED;
      const isRare = isFifth && !isAbout && status === 'OPEN' && rare < RARE;
      if (isUnrouted) unrouted++;
      if (isRare) rare++;
      const other = others[index % others.length] ?? unit;
      const place = isOwn ? unit : other;
      const isPriority = isActive && index % 100 === 0 && index / 100 < PRIORITY;
      const isOfResident = index >= 1000 && index < 1000 + OF_RESIDENT;
      const author = authors[index % authors.length] ?? randomUUID();
      const item = build({
        ...{ number, status, isOverdue: isPriority },
        staffId: isOwn ? crowd.executor.id : undefined,
        authorId: isOfResident ? crowd.resident.id : author,
        unitId: isUnrouted ? null : place.id,
        place: isAbout ? placeIn(unit.districtId, object.id) : placeIn(place.districtId),
        category: isOwn ? own : (categories[index % categories.length] ?? own),
        createdAt: isRare ? rareDay : Date.now() - 3 * DAY - (index % 700) * DAY - index,
      });
      return isPriority ? { ...item, complaint: { ...item.complaint, isPriority } } : item;
    });
    await save(client, built);
    await saveEvents(client, built);
  }
  if (unrouted !== UNROUTED || rare !== RARE || about !== ABOUT_OBJECT) {
    throw new Error('the complaints are not as planned');
  }
}

/** The 100,000 are made through the domain, these few as people make them. */
async function byPeople(system: SpeedSystem, object: MapObject) {
  const { scenario, crowd, unit } = system;
  const { people, source } = scenario;
  const { resident, neighbour, executor, portalAdmin } = crowd;
  const mediaUrl = source.env.MEDIA_DATABASE_URL ?? '';
  return withClient(mediaUrl, async (media) => {
    const files = async (person: Person, kinds: ('PHOTO' | 'VIDEO')[], owner?: 'STAFF') => {
      const made = await readyFiles(media, object.cityId, [person.id], kinds, owner);
      return (made.get(person.id) ?? []).map(({ id }) => id);
    };
    const send = async (author: Person) => {
      const place = { objectId: object.id, categoryId: unit.categoryId };
      const mediaIds = await files(author, SIX);
      const body = { ...place, description: 'Sent for the measurement', mediaIds };
      return (await people.submit(author, body)).id;
    };
    const follow = async (id: string) => {
      await scenario.approve(portalAdmin, id);
      await resident.visitor.do(204, 'PUT', `/complaints/${id}/subscription`);
    };
    const [ownId, publicId, followedId, cardId] = [
      await send(resident),
      await send(neighbour),
      await send(neighbour),
      await send(neighbour),
    ];
    await follow(publicId);
    await follow(followedId);
    const reason = { reason: 'DUPLICATE', comment: 'Rejected for the measurement' };
    await people.act(executor, followedId, 'reject', reason);
    // Fifty entries in its history and a hundred subscribers.
    for (let version = 1; version < 50; version++) {
      const action = version % 2 === 1 ? 'take' : 'release';
      await executor.visitor.do(200, 'POST', `/staff/complaints/${cardId}/${action}`, { version });
    }
    await scenario.sql(
      'complaint',
      `INSERT INTO complaint_subscriber (complaint_id, citizen_id, created_at)
       SELECT $1, gen_random_uuid(), now() FROM generate_series(1, 100)`,
      [cardId],
    );
    const thirty = Array<'PHOTO'>(30).fill('PHOTO');
    const [residentFile = ''] = await files(resident, thirty);
    const [staffFile = ''] = await files(executor, thirty, 'STAFF');
    return { ownId, publicId, followedId, cardId, residentFile, staffFile };
  });
}

/** The street with most sections in one district, given by any of its sections. */
async function busiestStreet(system: SpeedSystem): Promise<string> {
  const [street] = await system.scenario.sql<Named>(
    'geo',
    `SELECT min(id::text) AS id FROM geo_object
     WHERE type = 'STREET_SEGMENT' AND status = 'ACTIVE' AND city_id = $1 AND address IS NOT NULL
     GROUP BY district_id, address ORDER BY count(*) DESC, 1 LIMIT 1`,
    [system.cityId],
  );
  return street?.id ?? '';
}

export async function makeMainSet(system: SpeedSystem): Promise<{ facts: Facts; count: number }> {
  const object = await objectOf(system);
  const rareDay = Date.now() - 900 * DAY;
  const url = system.scenario.source.env.COMPLAINT_DATABASE_URL ?? '';
  await withClient(url, (client) => fill(system, client, object, rareDay));
  await system.keepSignedIn();
  const made = await byPeople(system, object);
  const count = await withClient(url, async (client) => {
    await client.query('VACUUM ANALYZE');
    const { rows } = await client.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM complaint',
    );
    return rows[0]?.count ?? 0;
  });
  const { cityId, unit, crowd } = system;
  const page: Facts['page'] = async (who, path, number) => {
    let next = path;
    for (let turn = 1; turn < number; turn++) {
      const { nextCursor } = await read<Listed<unknown>>(system, who, next);
      if (!nextCursor) throw new Error(`${path} has fewer than ${number} pages`);
      next = `${path}${path.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(nextCursor)}`;
    }
    return next;
  };
  const query = new URLSearchParams({ cityId, q: 'садова 4' }).toString();
  const found = await read<Listed<{ id: string; kind: string }>>(
    ...([system, 'guest', `/objects/search?${query}`] as const),
  );
  const facts: Facts = {
    ...{ cityId, page, rareDay, rare: RARE, ...made },
    ...{ residentId: crowd.resident.id, executorId: crowd.executor.id },
    ...{ objectId: object.id, unitId: unit.id, departmentId: unit.departmentId },
    ...{ districtId: unit.districtId, categoryId: unit.categoryId },
    house: found.items.find(({ kind }) => kind === 'OBJECT')?.id ?? '',
    street: await busiestStreet(system),
  };
  return { facts, count };
}
