import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { City, District, GeoObject, Outline } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import { LOGS } from '../stack/env.ts';
import { closingsOf, factOf, needAnalytics, untilFact } from './fixtures/analytics.ts';
import {
  addObject,
  area,
  destinations,
  type Box,
  type Given,
} from './fixtures/boundary-changes.ts';
import {
  at,
  boundaryCity,
  changeOf,
  closeBoundaryCities,
  EAST,
  newestRelease,
  readDraft,
  release,
  saveDraft,
  sendDraft,
  WEST,
} from './fixtures/boundary-city.ts';
import {
  border,
  confirm,
  draftRows,
  logEntries,
  publicationEnded,
  publicationHold,
  readPublication,
  seen,
  sendConfirmation,
  untilState,
} from './fixtures/boundary-publish.ts';
import { complaintRows, photoInCity, submitted } from './fixtures/complaints.ts';
import { search } from './fixtures/map.ts';
import { inGeo, liveRows } from './fixtures/map-update.ts';
import { reopened, resolved } from './fixtures/moderation.ts';
import { cityNow, sendChange } from './fixtures/new-city.ts';
import { unitCount } from './fixtures/own-city.ts';
import { listAll, rootVisitor, unitsOf } from './fixtures/people.ts';
import { authors, inCatalog, member, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/**
 * stage3-boundary-publish: borders that an admin edited become those of residents. Every case has
 * a city of its own, and only one publication runs at a time on the platform.
 */
test.describe.configure({ mode: 'serial', timeout: 240_000 });
const SOON = { timeout: 30_000 };
const MARKER = `Мітка-${randomUUID().slice(0, 8)}`;
const held = publicationHold();

let root: Visitor;
let owner: Member;
let colleague: Member;
let guest: Visitor;
test.beforeAll(async () => {
  root = await rootVisitor();
  [owner, colleague, guest] = await Promise.all([
    member(root, 'PLATFORM_ADMIN'),
    member(root, 'PLATFORM_ADMIN'),
    Visitor.open(),
  ]);
});
test.afterEach(held.letGo);
test.afterAll(closeBoundaryCities);

/** C of the criteria: with objects of every type, so there is something to draw. */
async function cityC() {
  const city = await boundaryCity(WEST, EAST);
  const [west, east] = city.districts as [string, string];
  const add = (district: string, box: Box, more: Partial<Given> = {}) =>
    addObject(city.id, district, { box, title: `${MARKER}, ${box[0]}`, ...more }).then(
      ({ id }) => id,
    );
  const h1 = await add(east, [420, 100, 20, 20]);
  const h3 = await add(east, [470, 100, 40, 20]);
  const h2 = await add(east, [590, 100, 20, 20]);
  const street = await add(east, [410, 200, 80, 2], { type: 'STREET_SEGMENT' });
  const park = await add(east, [430, 250, 50, 50], { type: 'AREA' });
  const hidden = await add(east, [440, 150, 20, 20], { status: 'HIDDEN' });
  const house = await add(west, [100, 100, 20, 20]);
  // Only an import fills it. Nothing in a publication of borders may empty it.
  await inGeo(
    `UPDATE geo_object SET search_vector = to_tsvector('simple', lower(title->>'uk'))
     WHERE city_id = $1 AND status = 'ACTIVE'`,
    [city.id],
  );
  return { city, west, east, h1, h2, h3, street, park, hidden, house };
}

interface Row {
  readonly id: string;
  readonly district_id: string;
}
const objectRows = async (cityId: string) =>
  (
    await inGeo<{ row: Row }>(
      'SELECT to_jsonb(o) AS row FROM geo_object o WHERE city_id = $1 ORDER BY id',
      [cityId],
    )
  ).map(({ row }) => row);
interface DistrictRow {
  readonly id: string;
  readonly name: { readonly uk: string; readonly en: string };
  readonly version: number;
  readonly edited: boolean;
  readonly outline: Outline;
}
const districtRows = (cityId: string) =>
  inGeo<DistrictRow>(
    `SELECT id, name, version, manually_edited_at IS NOT NULL AS edited,
       ST_AsGeoJSON(boundary, 7)::jsonb AS outline
     FROM district WHERE city_id = $1 ORDER BY id`,
    [cityId],
  );
const releaseRows = (cityId: string) =>
  inGeo<Record<string, unknown> & { id: string }>(
    `SELECT id, data_version, update_id, data_date, data_release_id FROM map_release
     WHERE city_id = $1 ORDER BY published_at DESC`,
    [cityId],
  );
/** Everything that a failed or refused publication leaves as it was. */
const stored = async (cityId: string) => ({
  ...(await liveRows(cityId)),
  ...{ drafts: await draftRows(cityId), log: await logEntries(cityId) },
});

/** What residents read about a city. */
async function asResident(cityId: string, objectId: string) {
  const city = (await listAll<City>(guest, '/cities')).find(({ id }) => id === cityId);
  const districts = await listAll<District>(guest, `/cities/${cityId}/districts`);
  const object = await guest.json<GeoObject>(guest.get(`/objects/${objectId}`, 200));
  const found = await search(guest.api, MARKER, { cityId });
  return { city, districts, object, found };
}

test('stage3-boundary-publish AC-01 AC-07 (without other kinds of job) ADM-02 ADM-04 ADM-10 ADM-11 D-08 D-09 D-13 G-1 G-5: exactly what was previewed is published, and one entry says so', async () => {
  const { city, west, east, h1, h2, hidden } = await cityC();
  const [PA, PB] = [owner.visitor, colleague.visitor];
  await seen(PA, city, border(city, 500));
  const draft = await readDraft(PB, city);
  const { changes, wanted } = {
    changes: destinations(
      await PB.json(
        PB.get(`${city.path}/changes?version=${draft.version}&base=${draft.base}`, 200),
      ),
    ),
    wanted: {
      ...{ version: draft.version, base: draft.base, newProblems: 0 },
      releaseId: await newestRelease(city.id),
    },
  };
  expect(draft.draft?.savedByMe).toBe(false);
  expect(Object.keys(changes)).toHaveLength(4);
  const [objects, districts, resident] = [
    await objectRows(city.id),
    await districtRows(city.id),
    await asResident(city.id, h1),
  ];
  expect(resident.object.districtId).toBe(east);

  await confirm(PB, city, wanted);
  expect(await publicationEnded(PB, city)).toMatchObject({
    ...{ state: 'PUBLISHED', confirmedByMe: true, notDrawn: 0 },
  });
  expect((await readPublication(PA, city)).publication).toMatchObject({ confirmedByMe: false });

  expect(await objectRows(city.id)).toEqual(
    objects.map((it) => ({ ...it, district_id: changes[it.id] ?? it.district_id })),
  );
  const now = Object.fromEntries((await objectRows(city.id)).map((it) => [it.id, it.district_id]));
  expect([now[h1], now[h2], now[hidden]]).toEqual([west, east, east]);
  const drawn = Object.fromEntries(
    draft.draft!.districts.map(({ districtId, outline }) => [districtId, outline]),
  );
  expect(await districtRows(city.id)).toEqual(
    districts.map((it) => ({
      ...{ ...it, version: it.version + 1, edited: true, outline: drawn[it.id] },
    })),
  );
  const [union] = await inGeo<{ same: boolean }>(
    `SELECT ST_Equals(c.boundary, (SELECT ST_Union(boundary) FROM district WHERE city_id = c.id))
       AS same FROM city c WHERE id = $1`,
    [city.id],
  );
  expect(union?.same).toBe(true);

  const after = await readDraft(PA, city);
  expect(after).toMatchObject({ state: 'NONE', version: draft.version + 1 });
  expect(after.problems).toMatchObject({ total: 0, newTotal: 0 });
  await sendDraft(PA, city, changeOf(draft, border(city, 450)), 409);

  const there = await asResident(city.id, h1);
  expect(there.object).toEqual({
    ...resident.object,
    districtId: west,
    districtName: districts.find(({ id }) => id === west)!.name,
  });
  expect(there.found.items.find(({ id }) => id === h1)?.districtName).toEqual(
    there.object.districtName,
  );
  const files = [resident.city, there.city].map((it) => JSON.stringify(it));
  expect(files[1]).not.toBe(files[0]);
  const [newest] = await releaseRows(city.id);
  expect(files[1]).toContain(newest!.id);
  const addresses = [...files[1]!.matchAll(/"(http[^"]+pmtiles)"/g)].map(([, it]) => it!);
  expect(addresses.length).toBeGreaterThan(0);
  for (const address of addresses) {
    expect((await fetch(address, { method: 'HEAD' })).status, address).toBe(200);
  }
  const first = { ...wanted, id: wanted.releaseId };
  const [latest, before] = await releaseRows(city.id);
  expect(before).toMatchObject({ id: first.id, data_release_id: null });
  expect(latest).toEqual({ ...before, id: latest!.id, data_release_id: first.id });

  const [entry, ...more] = await logEntries(city.id);
  expect(more).toEqual([]);
  const side = (outlines: Record<string, Outline>) =>
    (expect.arrayContaining as (list: object[]) => unknown)(
      districts.map(({ id, name }) => ({ districtId: id, name, outline: outlines[id] })),
    );
  expect(entry).toMatchObject({
    actor_id: colleague.id,
    old_value: {
      releaseId: first.id,
      districts: side(Object.fromEntries(districts.map((it) => [it.id, it.outline]))),
    },
    new_value: {
      ...{ releaseId: latest!.id, draftVersion: draft.version, newProblems: 0, notDrawn: 0 },
      districts: side(drawn),
      moved: [
        {
          ...{ fromDistrictId: east, toDistrictId: west },
          ...{ buildings: 2, streetSegments: 1, areas: 1 },
        },
      ],
    },
  });
  const text = JSON.stringify(entry);
  for (const secret of [MARKER, h1, '@']) expect(text).not.toContain(secret);
  for (const change of [
    `UPDATE boundary_log SET actor_id = gen_random_uuid() WHERE id = $1`,
    'DELETE FROM boundary_log WHERE id = $1',
  ]) {
    await expect(inGeo(change, [entry!.id])).rejects.toThrow();
  }
  expect(await logEntries(city.id)).toEqual([entry]);

  // Once more: the data is still that of the first release.
  const again = await seen(PA, city, border(city, 450));
  expect(Object.keys(destinations(again.changes)).length).toBeGreaterThan(0);
  await confirm(PA, city, again.wanted);
  expect((await publicationEnded(PA, city)).state).toBe('PUBLISHED');
  const [third, second] = await releaseRows(city.id);
  expect(second!.id).toBe(latest!.id);
  expect(third).toMatchObject({ data_release_id: first.id });
  expect(await logEntries(city.id)).toHaveLength(2);

  const coordinates = [at(500, 0), at(450, 400)].map(([lon]) => String(lon));
  for (const file of ['geo-service.log', 'geo-import.log']) {
    const log = readFileSync(new URL(file, LOGS), 'utf8');
    expect(log.length).toBeGreaterThan(0);
    for (const value of [MARKER, ...coordinates]) {
      expect(log.includes(value), `${file} ${value}`).toBe(false);
    }
  }
});

test('stage3-boundary-publish AC-02 ADM-04 LIF-09 G-10: old complaints stay where they were, and new ones follow the borders', async () => {
  const endAnalytics = await needAnalytics();
  try {
    const { city, west, east, h1 } = await cityC();
    await expect.poll(() => unitCount(city.id), SOON).toBe(10);
    const units = await unitsOf(city.id);
    const routes = await inCatalog(
      async (catalog) =>
        (
          await catalog.query<{ unit_id: string; category_id: string }>(
            'SELECT unit_id, category_id FROM routing_rule WHERE unit_id = ANY ($1)',
            [units.map(({ id }) => id)],
          )
        ).rows,
    );
    const routed = (district: string, category: string) =>
      routes.find(
        (it) =>
          it.category_id === category &&
          units.find(({ id }) => id === it.unit_id)?.districtId === district,
      )?.unit_id;
    const categories = [...new Set(routes.map((it) => it.category_id))].filter(
      (id) => routed(west, id) && routed(east, id) && routed(west, id) !== routed(east, id),
    );
    const common = categories[0]!;
    // Of another department, whose route can go without the first.
    const onlyEast = categories.find((id) => routed(east, id) !== routed(east, common))!;
    await inCatalog((catalog) =>
      catalog.query('DELETE FROM routing_rule WHERE unit_id = $1 AND category_id = $2', [
        ...[routed(west, onlyEast), onlyEast],
      ]),
    );

    const people = await authors(4);
    const executor = await member(root, 'EXECUTOR', { cityId: city.id, units });
    const image = await photo('png', 80, 60);
    const send = async (who: number, categoryId: string) => {
      const author = people[who]!;
      const mediaIds = [await photoInCity(author, city.id, image)];
      return (await submitted(author, { objectId: h1, categoryId, mediaIds })).id;
    };
    const workOf = (id: string) =>
      complaintRows<{ version: number; unit_id: string | null; district_id: string }>(
        'SELECT * FROM complaint WHERE id = $1',
        [id],
      ).then(([row]) => row!);
    const [open, closed] = [await send(0, common), await send(1, common)];
    await executor.visitor.post(`/staff/complaints/${open}/take`, { version: 1 }, 200);
    await resolved(executor, closed);
    for (const [id, state] of [
      [open, 'IN_PROGRESS'],
      [closed, 'CLOSED'],
    ] as const) {
      await untilFact(id, state, (await workOf(id)).version);
    }
    const statistics = async () => {
      const path = `/staff/analytics/summary?cityId=${city.id}&districtId=${east}`;
      const answer = await root.get(path, 200);
      const { current, overdueNow } = expectSchema('AnalyticsSummary', await answer.json());
      return { current, overdueNow };
    };
    const facts = async () =>
      Promise.all([open, closed].flatMap((id) => [factOf(id), closingsOf(id)]));
    const read = async () => ({
      ...{ open: await workOf(open), closed: await workOf(closed) },
      ...{ statistics: await statistics(), facts: await facts() },
    });
    const before = await read();
    expect(before.open).toMatchObject({ district_id: east, unit_id: routed(east, common) });

    const { wanted, changes } = await seen(owner.visitor, city, border(city, 500));
    expect(changes.openComplaints).toBe(1);
    await confirm(owner.visitor, city, wanted);
    expect((await publicationEnded(owner.visitor, city)).state).toBe('PUBLISHED');
    expect(await read()).toEqual(before);

    await reopened(people[1]!, closed);
    expect(await workOf(closed)).toMatchObject({
      ...{ district_id: east, unit_id: routed(east, common) },
    });
    expect(await workOf(await send(2, common))).toMatchObject({
      ...{ district_id: west, unit_id: routed(west, common) },
    });
    expect(await workOf(await send(3, onlyEast))).toMatchObject({
      ...{ district_id: west, unit_id: null },
    });
  } finally {
    await endAnalytics();
  }
});

test('stage3-boundary-publish AC-04 AC-07 (no entry of a failed one) ADM-11 D-02 D-03 D-04 G-2 G-4: what may not be published is not, and nothing changes', async () => {
  const { city, west, east } = await cityC();
  const [PA, PB] = [owner.visitor, colleague.visitor];
  const ends = async (
    wanted: Parameters<typeof confirm>[2],
    failureCode: string,
    meanwhile?: () => Promise<unknown>,
  ) => {
    if (meanwhile) {
      await held.beforeStart();
      await confirm(PA, city, wanted);
      await untilState(PB, city, { state: 'PUBLISHING', waitingForImport: true });
      await meanwhile();
    }
    const before = await stored(city.id);
    if (meanwhile) await held.letGo();
    else await confirm(PA, city, wanted);
    expect(await publicationEnded(PA, city)).toMatchObject({ state: 'FAILED', failureCode });
    expect(await stored(city.id)).toEqual(before);
    expect(before.log).toEqual([]);
    expect(before.drafts).toHaveLength(1);
  };
  // H2 would be in no district.
  const outside = await seen(PA, city, {
    [west]: area(0, 0, 500, 400),
    [east]: area(620, 0, 180, 400),
  });
  expect(outside.changes.outside.total).toBeGreaterThan(0);
  await ends(outside.wanted, 'PREVENTED');
  // East keeps its outline and loses its buildings.
  const emptied = await seen(PA, city, border(city, 700));
  expect(emptied.changes).toMatchObject({ outside: { total: 0 }, emptiedDistrictIds: [east] });
  await ends(emptied.wanted, 'PREVENTED');
  // A gap between 520 and 560, where nothing is.
  const gap = { [west]: area(0, 0, 520, 400), [east]: area(560, 0, 240, 400) };
  const gapped = await seen(PA, city, gap);
  expect(gapped.wanted.newProblems).toBe(1);
  expect(gapped.changes.outside.total).toBe(0);
  for (const newProblems of [0, 2]) {
    await ends({ ...gapped.wanted, newProblems }, 'NOT_CONFIRMED');
  }
  await ends(gapped.wanted, 'MAP_CHANGED', async () => {
    const newer = await saveDraft(PB, city, border(city, 500));
    expect(newer.version).toBe(gapped.draft.version + 1);
  });
  const current = await seen(PA, city, gap);
  await ends(current.wanted, 'MAP_CHANGED', () => release(city.id));
  const last = await seen(PA, city, gap);
  await confirm(PA, city, last.wanted);
  expect((await publicationEnded(PA, city)).state).toBe('PUBLISHED');
  const [entry, ...others] = await logEntries(city.id);
  expect(others).toEqual([]);
  expect(entry!.new_value).toMatchObject({ newProblems: 1 });
  expect((await readDraft(PA, city)).problems).toMatchObject({ newTotal: 0 });
});

test('stage3-boundary-publish AC-03 (two at once) AC-05 (a lost session only) AC-07 ADM-10 ADM-11 D-07 G-6 G-7: until the end residents see the old map, and a broken publication leaves it', async () => {
  const { city, west, h1 } = await cityC();
  const [PA, PB] = [owner.visitor, colleague.visitor];
  const { draft, wanted } = await seen(PA, city, border(city, 500));
  const [before, resident] = [await stored(city.id), await asResident(city.id, h1)];

  await held.beforeStart();
  const answers = await Promise.all([PA, PB].map((who) => sendConfirmation(who, city, wanted)));
  expect(answers.map((it) => it.status()).toSorted()).toEqual([202, 409]);
  const refusal = answers.find((it) => it.status() === 409)!;
  expect(await refusal.json()).toMatchObject({
    ...{ code: 'CONFLICT', errors: [{ field: 'mapJob', reason: 'INVALID' }] },
  });
  await held.letGo();
  expect((await publicationEnded(PA, city)).state).toBe('PUBLISHED');
  expect(await logEntries(city.id)).toHaveLength(1);
  expect((await asResident(city.id, h1)).object.districtId).toBe(west);
  expect(resident.object.districtId).not.toBe(west);
  expect(before.log).toEqual([]);

  // Back to the old border, and this time the work is lost.
  const back = await seen(PA, city, border(city, 400));
  expect(back.draft.version).toBeGreaterThan(draft.version);
  const [was, seenThen] = [await stored(city.id), await asResident(city.id, h1)];
  await held.beforeRelease();
  const id = await confirm(PA, city, back.wanted);
  const sessions = () =>
    inGeo<{ pid: number; waits: boolean }>(
      `SELECT pid, wait_event_type = 'Lock' AS waits FROM pg_stat_activity
       WHERE application_name = $1 AND state = 'active'`,
      [`map-update-${id}`],
    );
  const atTheRelease = async () => (await sessions()).some(({ waits }) => waits);
  await expect.poll(atTheRelease, { timeout: 90_000 }).toBe(true);
  expect((await readPublication(PB, city)).publication).toMatchObject({
    ...{ id, state: 'PUBLISHING', confirmedByMe: false },
  });
  expect(await asResident(city.id, h1)).toEqual(seenThen);
  const { name } = await cityNow(root, city.id);
  for (const work of [
    () => sendDraft(PB, city, changeOf(back.draft, border(city, 450)), 503),
    () => sendChange(root, city.id, { name: { ...name, en: 'Renamed' } }, 503),
  ]) {
    const begun = Date.now();
    await work();
    expect(Date.now() - begun).toBeLessThan(4_000);
  }
  for (const { pid } of await sessions()) await inGeo('SELECT pg_terminate_backend($1)', [pid]);
  await held.letGo();
  expect(await publicationEnded(PA, city)).toMatchObject({
    ...{ state: 'FAILED', failureCode: 'INTERNAL' },
  });
  expect(await stored(city.id)).toEqual(was);
  expect(await asResident(city.id, h1)).toEqual(seenThen);

  await confirm(PA, city, back.wanted);
  expect((await publicationEnded(PA, city)).state).toBe('PUBLISHED');
  expect(await logEntries(city.id)).toHaveLength(was.log.length + 1);
  expect((await asResident(city.id, h1)).object.districtId).not.toBe(west);
});
