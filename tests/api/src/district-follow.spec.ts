import { randomInt } from 'node:crypto';
import type { City, District, GeoObject } from '@msrp/contracts';
import { PORTS, stackEnv } from '../stack/env.ts';
import { addObject, area } from './fixtures/boundary-changes.ts';
import {
  boundaryCity,
  changeOf,
  closeBoundaryCities,
  EAST,
  pathOf as draftPathOf,
  readDraft,
  saveDraft,
  sendDraft,
  WEST,
} from './fixtures/boundary-city.ts';
import {
  confirm,
  draftRows,
  publicationEnded,
  publicationHold,
  seen,
  untilState,
} from './fixtures/boundary-publish.ts';
import {
  editedOf,
  expectWaits,
  follow,
  followable,
  followedCity,
  followEntries,
  followPath,
  markEdited,
  rowOf,
  withHouse,
  type FollowedCity,
} from './fixtures/district-follow.ts';
import {
  cancel,
  ended,
  firstEdition,
  inGeo,
  liveRows,
  publish,
  readUpdate,
  report,
  requests,
  serveData,
  start,
} from './fixtures/map-update.ts';
import { cityLog } from './fixtures/new-city.ts';
import { withoutMap } from './fixtures/own-city.ts';
import { listAll, rootVisitor, signedInResident } from './fixtures/people.ts';
import { member, UNKNOWN, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

/**
 * stage3-district-follow: what a request that a district follows OpenStreetMap again does and who
 * may make it. It is refused while any map job runs, so nothing else runs here.
 */
test.describe.configure({ mode: 'serial', timeout: 240_000 });
const held = publicationHold();

let root: Visitor;
let owner: Member;
let colleague: Member;
const mapCities: FollowedCity[] = [];
test.beforeAll(async () => {
  root = await rootVisitor();
  [owner, colleague] = await Promise.all([
    member(root, 'PLATFORM_ADMIN'),
    member(root, 'PLATFORM_ADMIN'),
  ]);
});
test.afterEach(held.letGo);
test.afterAll(async () => {
  for (const city of mapCities) {
    const { update } = await readUpdate(owner.visitor, city.id);
    if (update) await cancel(owner.visitor, city.id, update.id);
    await city.close();
  }
  await closeBoundaryCities();
});

const jobs = (cityId: string) =>
  inGeo<{ row: string }>(
    `SELECT u::text AS row FROM osm_import.map_update u WHERE city_id = $1
     UNION ALL SELECT p::text FROM osm_import.boundary_publication p WHERE city_id = $1`,
    [cityId],
  );
/** Everything that a refused request leaves as it was. */
const stored = async (cityId: string) => ({
  ...(await liveRows(cityId)),
  ...{ drafts: await draftRows(cityId), log: await cityLog(cityId), jobs: await jobs(cityId) },
});
/** Two edited districts with a house in each. */
async function edited() {
  const city = await followable(await boundaryCity(WEST, EAST));
  const [west, east] = city.districts as [string, string];
  await addObject(city.id, west, { box: [100, 100, 20, 20] });
  const { id: house } = await addObject(city.id, east, { box: [650, 100, 20, 20] });
  return { ...city, west, east, house };
}
const conflictOn = (field: string, reason = 'INVALID') => ({
  ...{ code: 'CONFLICT', errors: [{ field, reason }] },
});
const send = async (cityId: string, districtId: string, body: object) => {
  const begun = Date.now();
  const answer = await owner.visitor.call('PUT', followPath(cityId, districtId), body);
  expect(Date.now() - begun).toBeLessThan(5_000);
  return answer;
};
/** Refused in time, and the city is as it was. */
async function refuses(
  cityId: string,
  districtId: string,
  body: object,
  expected: Record<string, unknown>,
  status = 409,
) {
  const before = await stored(cityId);
  const answer = await send(cityId, districtId, body);
  expect([answer.status(), await answer.json()]).toEqual([
    status,
    expect.objectContaining(expected),
  ]);
  expect(await stored(cityId)).toEqual(before);
}
const versionOf = async (cityId: string, districtId: string) =>
  (await rowOf(cityId, districtId)).version;

test('stage3-district-follow AC-02 ADM-02 ROLE-02: only a platform admin may ask, also in a city that is not open', async () => {
  const city = await edited();
  const version = await versionOf(city.id, city.east);
  const wanted = { follow: true, version };
  const path = followPath(city.id, city.east);
  const before = await stored(city.id);

  const staff = await Promise.all(
    (['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const).map((role) => member(root, role)),
  );
  const { visitor: resident } = await signedInResident();
  for (const [visitor, status] of [
    ...staff.map((it) => [it.visitor, 403] as const),
    ...[resident, await Visitor.open('adminPanel')].map((it) => [it, 401] as const),
  ]) {
    // The role comes first, so nobody learns which cities and districts there are.
    for (const target of [path, followPath(UNKNOWN, UNKNOWN)]) {
      await visitor.call('PUT', target, wanted, status);
    }
  }
  const noCsrf = await owner.visitor.call('PUT', path, wanted, 403, { 'x-msrp-csrf': '' });
  expect(await noCsrf.json()).toMatchObject({ code: 'CSRF_REJECTED' });
  for (const headers of [{}, { 'x-msrp-service-token': stackEnv().GEO_GATEWAY_TOKEN }]) {
    const direct = await fetch(`http://localhost:${PORTS.geo}/api/v1${path}`, {
      ...{ method: 'PUT', body: JSON.stringify(wanted) },
      headers: { ...headers, 'content-type': 'application/json' },
    });
    expect(direct.status).toBe(401);
  }

  const invalid = (field: string, reason: string) => ({
    ...{ code: 'VALIDATION_FAILED', errors: [{ field, reason }] },
  });
  for (const [body, expected] of [
    [{ version }, invalid('follow', 'REQUIRED')],
    [{ follow: true }, invalid('version', 'REQUIRED')],
    [{ follow: 'true', version }, invalid('follow', 'INVALID')],
    [{ follow: true, version: 1.5 }, invalid('version', 'INVALID')],
    [{ ...wanted, force: true }, {}],
  ] as const) {
    await refuses(city.id, city.east, body, expected, 400);
  }
  for (const target of [followPath('x', city.east), followPath(city.id, 'x')]) {
    await owner.visitor.call('PUT', target, wanted, 400);
  }
  expect(await stored(city.id)).toEqual(before);

  await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [city.id]);
  await owner.visitor.call('PUT', path, wanted, 204);
  await withoutMap(city.id);
  await owner.visitor.call('PUT', path, { follow: false, version: version + 1 }, 204);
  await owner.visitor.call('PUT', path, { follow: true, version: version + 2 }, 204);
  const { city: state, releases } = await liveRows(city.id);
  expect([state, releases]).toEqual([{ ...before.city, status: 'DISABLED' }, []]);
});

test('stage3-district-follow AC-03 (without a publication that runs) ADM-04 G-5 G-6 G-13: every other refusal says why and changes nothing', async () => {
  const city = await edited();
  const other = await edited();
  const { west, east } = city;
  const version = await versionOf(city.id, east);
  const wanted = { follow: true, version };
  const notFound = { code: 'NOT_FOUND' };

  await refuses(city.id, UNKNOWN, wanted, notFound, 404);
  await refuses(city.id, other.east, wanted, notFound, 404);
  expect((await send(UNKNOWN, east, wanted)).status()).toBe(404);
  await inGeo(`UPDATE district SET status = 'HIDDEN' WHERE id = $1`, [east]);
  await refuses(city.id, east, wanted, notFound, 404);
  await inGeo(`UPDATE district SET status = 'ACTIVE' WHERE id = $1`, [east]);

  // A colleague published a new border after the page was read.
  await inGeo('UPDATE district SET version = version + 1 WHERE id = $1', [east]);
  await refuses(city.id, east, wanted, { code: 'VERSION_CONFLICT' });
  const now = { follow: true, version: version + 1 };
  await refuses(city.id, east, { ...now, follow: false }, conflictOn('district'));

  const without = async (change: string, expected: Record<string, unknown>) => {
    const [row] = await inGeo<{ osm_id: string }>('SELECT osm_id FROM district WHERE id = $1', [
      east,
    ]);
    await inGeo(`UPDATE district SET ${change} WHERE id = $1`, [east]);
    await refuses(city.id, east, now, expected);
    await inGeo('UPDATE district SET osm_id = $2 WHERE id = $1', [east, row!.osm_id]);
    await markEdited(east);
  };
  await without('manually_edited_at = NULL', conflictOn('district'));
  await without('osm_id = NULL', conflictOn('osmId', 'REQUIRED'));
  const source = (relation: number | null, level: number | null) =>
    inGeo('UPDATE city SET osm_relation_id = $2, osm_district_level = $3 WHERE id = $1', [
      ...[city.id, relation, level],
    ]);
  await source(null, null);
  await refuses(city.id, east, now, conflictOn('source', 'REQUIRED'));
  await source(city.relation, 7);

  await saveDraft(colleague.visitor, city, { [east]: area(400, 10, 400, 390) });
  expect((await readDraft(owner.visitor, city)).state).toBe('CURRENT');
  await refuses(city.id, east, now, conflictOn('draft'));
  await inGeo(`UPDATE district SET name = name || '{"en": "Other name"}' WHERE id = $1`, [west]);
  expect((await readDraft(owner.visitor, city)).state).toBe('OUT_OF_DATE');
  await refuses(city.id, east, now, conflictOn('draft'));

  // A map update of the other city waits for its data.
  const edition = firstEdition(randomInt(10_000_000, 2_000_000_000));
  await serveData(other.relation, edition, { isHeld: true });
  const { update } = await start(owner.visitor, other.id);
  const theirs = { follow: true, version: await versionOf(other.id, other.east) };
  try {
    await refuses(city.id, west, { follow: true, version: 1 }, conflictOn('mapJob'));
    const answer = await send(other.id, other.east, theirs);
    expect([answer.status(), await answer.json()]).toEqual([
      ...[409, expect.objectContaining(conflictOn('mapJob'))],
    ]);
  } finally {
    await cancel(owner.visitor, other.id, update!.id, 200);
    await serveData(other.relation, edition);
  }

  // A publication of borders that died without a word refuses nobody.
  await inGeo(
    `INSERT INTO osm_import.boundary_publication (city_id, id, state, draft_version, base,
       release_id, new_problems, confirmed_by, confirmed_at, holder, lease_until)
     VALUES ($1, gen_random_uuid(), 'PUBLISHING', 1, 'x', gen_random_uuid(), 0, $2,
       now() - interval '10 minutes', gen_random_uuid(), now() - interval '1 second')`,
    [other.id, owner.id],
  );
  await follow(owner.visitor, other.id, other.east);
});

test('stage3-district-follow AC-01 AC-03 (two at once) AC-09 (without a report) AC-10 (without an update) ADM-02 ADM-04 ADM-10 D-02 D-05 G-4 G-5 G-6 G-9: a request changes nothing that anybody sees, and the log keeps it', async () => {
  // 50 m between West and East, and North is 150 m from East.
  const city = await followable(
    await boundaryCity(area(0, 0, 450, 400), area(500, 0, 300, 400), area(500, 550, 300, 300)),
  );
  const [west, east, north] = city.districts as [string, string, string];
  const { id: house } = await addObject(city.id, east, { box: [650, 100, 20, 20] });
  const guest = await Visitor.open();
  const residents = async () => ({
    city: (await listAll<City>(guest, '/cities')).find(({ id }) => id === city.id),
    districts: await listAll<District>(guest, `/cities/${city.id}/districts`),
    house: await guest.json<GeoObject>(guest.get(`/objects/${house}`, 200)),
  });
  const [PA, PB] = [owner.visitor, colleague.visitor];
  const draft = await saveDraft(PB, city, { [west]: area(10, 0, 440, 400) });
  const change = changeOf(draft, { [west]: area(20, 0, 430, 400) });
  const editedNow = (id: string) => editedOf(PA, city.id, id);

  const version = await versionOf(city.id, east);
  expect(await editedNow(east)).toEqual({ version, canFollow: true, neighbourIds: [west] });
  expect(await editedNow(west)).toMatchObject({ canFollow: true, neighbourIds: [east] });
  expect(await editedNow(north)).toMatchObject({ canFollow: true, neighbourIds: [] });
  const [before, seenBefore] = [await liveRows(city.id), await residents()];
  const eastBefore = await rowOf(city.id, east);
  const asked = (await requests()).length;

  const body = { follow: true, version };
  const both = await Promise.all([1, 2].map(() => send(city.id, east, body)));
  expect(both.map((it) => it.status()).toSorted()).toEqual([204, 409]);
  const loser = both.find((it) => it.status() === 409)!;
  expect(await loser.json()).toMatchObject({ code: 'VERSION_CONFLICT' });

  const eastAfter = await rowOf(city.id, east);
  const requested = eastAfter.requested_at!;
  expect(eastAfter).toEqual({ ...eastBefore, version: version + 1, requested_at: requested });
  expect(requested.getTime()).toBeGreaterThan(eastBefore.edited_at!.getTime());
  const after = await liveRows(city.id);
  const others = (rows: readonly string[]) => rows.filter((row) => !row.includes(east));
  expect({ ...after, districts: others(after.districts) }).toEqual({
    ...{ ...before, districts: others(before.districts) },
  });
  expect(await residents()).toEqual(seenBefore);
  expect([await jobs(city.id), (await requests()).length]).toEqual([[], asked]);
  const again = await readDraft(PB, city);
  expect([again.state, again.version, again.base]).toEqual(['CURRENT', draft.version, draft.base]);
  await sendDraft(PB, city, change, 200);

  expect(await editedNow(east)).toEqual({
    ...{ version: version + 1, canFollow: true, neighbourIds: [west] },
    followRequestedAt: requested.toISOString(),
  });
  // One that waits is no edited neighbour any more.
  expect(await editedNow(west)).toMatchObject({ neighbourIds: [] });
  await inGeo('UPDATE district SET osm_id = NULL WHERE id = $1', [west]);
  expect(await editedNow(west)).toMatchObject({ canFollow: false });
  await inGeo('UPDATE city SET osm_relation_id = NULL, osm_district_level = NULL WHERE id = $1', [
    city.id,
  ]);
  expect(await editedNow(north)).toMatchObject({ canFollow: false });
  await inGeo('UPDATE city SET osm_relation_id = $2, osm_district_level = 7 WHERE id = $1', [
    ...[city.id, city.relation],
  ]);
  await inGeo('UPDATE district SET manually_edited_at = NULL WHERE id = $1', [north]);
  expect(await editedNow(north)).toBeUndefined();

  await follow(PA, city.id, east, false);
  await follow(PA, city.id, east);
  const last = await rowOf(city.id, east);
  const log = await cityLog(city.id);
  const state = (at: Date | null) => ({
    ...{ districtId: east, name: eastBefore.name },
    manuallyEditedAt: eastBefore.edited_at!.toISOString(),
    followRequestedAt: at?.toISOString() ?? null,
  });
  const entry = (action: string, from: Date | null, to: Date | null) => ({
    ...{ actor_id: owner.id, action: `DISTRICT_FOLLOW_${action}` },
    ...{ old_value: state(from), new_value: state(to) },
  });
  expect(log).toEqual([
    entry('REQUESTED', null, requested),
    entry('WITHDRAWN', requested, null),
    entry('REQUESTED', null, last.requested_at),
  ]);
  for (const statement of [
    `UPDATE geo_audit_log SET action = 'X' WHERE city_id = $1`,
    'DELETE FROM geo_audit_log WHERE city_id = $1',
  ]) {
    await expect(inGeo(statement, [city.id])).rejects.toThrow();
  }
  expect(await cityLog(city.id)).toEqual(log);
});

test('stage3-district-follow AC-03 (a publication that runs) AC-08 (publications of borders) ADM-02 ADM-04 G-5 G-11: only a new border of the district ends its request, and the next update keeps that border', async () => {
  const city = await followedCity();
  mapCities.push(city);
  const { id, westId, eastId } = city;
  const [PA, PB] = [owner.visitor, colleague.visitor];
  const drawn = { id, path: draftPathOf(id), districts: [westId, eastId] };
  await expect.poll(async () => (await readUpdate(PA, id)).processAnswers).toBe(true);
  await follow(PA, id, eastId);

  const outer = await seen(PB, drawn, { [westId]: area(10, 0, 490, 400) });
  await confirm(PB, drawn, outer.wanted);
  expect((await publicationEnded(PB, drawn)).state).toBe('PUBLISHED');
  expect(await rowOf(id, westId)).toMatchObject({ from: 10, to: 500 });
  await expectWaits(PA, id, eastId, true);

  const moved = await seen(PB, drawn, { [eastId]: area(520, 0, 280, 400) });
  const [west, east] = [await versionOf(id, westId), await versionOf(id, eastId)];
  await held.beforeRelease();
  await confirm(PB, drawn, moved.wanted);
  await untilState(PA, drawn, { state: 'PUBLISHING' });
  // Now it holds the city too, which a request must not wait for.
  const waiting = () =>
    inGeo(`SELECT pid FROM pg_locks WHERE relation = 'map_release'::regclass AND NOT granted`).then(
      ({ length }) => length,
    );
  await expect.poll(waiting, { timeout: 60_000, intervals: [200] }).toBe(1);
  const entries = await followEntries(id);
  for (const [districtId, body] of [
    [westId, { follow: true, version: west }],
    [eastId, { follow: false, version: east }],
  ] as const) {
    const answer = await send(id, districtId, body);
    expect([answer.status(), await answer.json()]).toEqual([
      ...[409, expect.objectContaining(conflictOn('mapJob'))],
    ]);
  }
  expect([await versionOf(id, westId), await versionOf(id, eastId)]).toEqual([west, east]);
  expect(await followEntries(id)).toEqual(entries);
  await held.letGo();
  expect((await publicationEnded(PB, drawn)).state).toBe('PUBLISHED');
  await expectWaits(PA, id, eastId, false);
  const version = await versionOf(id, eastId);
  await refuses(id, eastId, { follow: false, version }, conflictOn('district'));

  await city.answer(withHouse(city, city.osm, '1'));
  const [updateId, found] = await report(PA, id);
  expect(found.districts.filter((it) => it.follows)).toEqual([]);
  await publish(PA, id, updateId, { reviewed: true }, 202);
  expect((await ended(PA, id)).state).toBe('PUBLISHED');
  expect(await rowOf(id, eastId)).toMatchObject({
    from: 520,
    to: 800,
    edited_at: expect.any(Date),
  });
});
