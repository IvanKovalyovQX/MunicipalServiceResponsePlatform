import { createHash } from 'node:crypto';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { AdminCity, City, District, GeoObject, MapReport } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import pg from 'pg';
import { PORTS, stackEnv } from '../stack/env.ts';
import {
  asStaff,
  categoryIn,
  closeAs,
  complaintRows,
  contentOf,
  photoInCity,
  send,
  submitted,
} from './fixtures/complaints.ts';
import { search } from './fixtures/map.ts';
import {
  cancel,
  effectsOf,
  ended,
  houseOf,
  inGeo,
  liveRows,
  mapCity,
  pathOf,
  publish,
  readUpdate,
  report,
  requests,
  secondEdition,
  withoutEast,
  type MapCity,
} from './fixtures/map-update.ts';
import { ownCity, type OwnCity } from './fixtures/own-city.ts';
import { listAll, rootVisitor, unitsOf } from './fixtures/people.ts';
import { authors, member, UNKNOWN, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

/**
 * stage3-map-publish. One after another: an update is the only one on the platform, and a
 * publication that is held here keeps everybody else from publishing.
 */
test.describe.configure({ mode: 'serial', timeout: 180_000 });
const SOON = { timeout: 30_000 };

let admin: Visitor;
let colleague: Member;
let executor: Member;
let guest: Visitor;
let city: MapCity;
/** Its report waits while the map of the first one is published. */
let second: MapCity;
let third: OwnCity;
/** Complaints about house 8, a house that stays and houses of East. */
let complaints: { waiting: string; taken: string; closed: string; staying: string };
let house8: string;
let house1: string;

interface Work {
  unit_id: string;
  district_id: string;
  status: string;
  due_at: Date;
}
const workOf = (id: string) =>
  complaintRows<Work & Record<string, unknown>>(
    'SELECT unit_id, district_id, status, due_at FROM complaint WHERE id = $1',
    [id],
  );
const logOf = (cityId: string) =>
  inGeo<{ actor_id: string; old_value: Side; new_value: Side & Counts }>(
    `SELECT actor_id, entity_type, entity_id, city_id, old_value, new_value FROM geo_audit_log
     WHERE city_id = $1 AND action = 'MAP_PUBLISHED' ORDER BY created_at`,
    [cityId],
  );
type PerType = Record<'BUILDING' | 'STREET_SEGMENT' | 'AREA', number>;
interface Side {
  releaseId: string;
  publishedAt: string;
  dataDate: string | null;
  objects: PerType;
  districts: { uk: string; en: string }[];
}
type Counts = Record<'added' | 'changed' | 'hidden' | 'returned', PerType> & {
  updateId: string;
  confirmedAt: string;
  notDrawn: number;
};

/** What residents get about the city. */
async function residentsSee() {
  const [cities, districts] = await Promise.all([
    listAll<City>(guest, '/cities'),
    listAll<District>(guest, `/cities/${city.id}/districts`),
  ]);
  const objects = await Promise.all(
    [house1, house8].map((id) => guest.json<GeoObject>(guest.get(`/objects/${id}`, 200))),
  );
  const found = await search(guest.api, 'Центральна 8', { cityId: city.id });
  return { city: cities.find(({ id }) => id === city.id), districts, objects, found };
}
/** The names of the files of the saved download, each with its content. */
async function savedData(): Promise<Record<string, string>> {
  const names = (await readdir(city.saved)).sort();
  const entries = names.map(async (name) => {
    const hash = createHash('sha256').update(await readFile(`${city.saved}/${name}`));
    return [name, hash.digest('hex')] as const;
  });
  return Object.fromEntries(await Promise.all(entries));
}
const markOf = async () =>
  JSON.parse(await readFile(`${city.saved}/release.json`, 'utf8')) as Record<string, string>;
const newestRelease = async () => {
  const [found] = await inGeo<{ id: string; update_id: string | null; data_version: number }>(
    `SELECT id, update_id, data_version FROM map_release WHERE city_id = $1
     ORDER BY published_at DESC LIMIT 1`,
    [city.id],
  );
  return found!;
};
const sum = (found: MapReport, pick: (it: MapReport['objects'][number]) => number) =>
  found.objects.reduce((total, it) => total + pick(it), 0);

test.beforeAll(async () => {
  test.setTimeout(240_000);
  [admin, guest] = await Promise.all([rootVisitor('adminPanel'), Visitor.open()]);
  city = await mapCity();
  second = await mapCity();
  third = await ownCity();
  for (const one of [city, second]) {
    await one.serve(one.first);
    await one.command(true);
  }
  await inGeo('UPDATE city SET osm_relation_id = 1, osm_district_level = 7 WHERE id = $1', [
    third.id,
  ]);
  await expect.poll(async () => (await readUpdate(admin, city.id)).processAnswers).toBe(true);
  // Five departments in two districts, as soon as the catalog has read the city.
  await expect
    .poll(
      () =>
        unitsOf(city.id).then(
          (it) => it.length,
          () => 0,
        ),
      SOON,
    )
    .toBe(10);

  const root = await rootVisitor();
  colleague = await member(root, 'PLATFORM_ADMIN');
  executor = await member(root, 'EXECUTOR', { cityId: city.id, units: await unitsOf(city.id) });
  [house8, house1] = [await houseOf(city.id, '8'), await houseOf(city.id, '1')];
  const people = await authors(3);
  const category = await categoryIn(guest, city.id);
  const about = async (number: number, objectId: string) => {
    const author = people[number % people.length]!;
    const mediaIds = [await photoInCity(author, city.id, await photo('png', 80, 60))];
    return (await submitted(author, { objectId, categoryId: category, mediaIds })).id;
  };
  const waiting = await about(0, house8);
  const taken = await about(1, house8);
  const closed = await about(2, house8);
  const staying = await about(0, await houseOf(city.id, '3'));
  for (const [index, number] of ['41', '44', '45'].entries()) {
    await about(index, await houseOf(city.id, number));
  }
  await asStaff((fixture) => fixture.take(taken, { staffId: executor.id }));
  await closeAs(executor.visitor, closed);
  complaints = { waiting, taken, closed, staying };
});
test.afterAll(async () => {
  await holder?.end();
  for (const id of [city.id, second.id, third.id]) {
    const { update } = await readUpdate(admin, id);
    if (update) await cancel(admin, id, update.id);
  }
  await Promise.all([city.close(), second.close(), third.close()]);
});

/** Keeps every publication from ending. Reading goes on. */
let holder: pg.Client | undefined;
async function hold(): Promise<void> {
  holder = new pg.Client({ connectionString: stackEnv().GEO_DATABASE_URL });
  // The database may end the session before the test does.
  holder.on('error', () => undefined);
  await holder.connect();
  await holder.query(`BEGIN; SET LOCAL lock_timeout = '10s';
    SET LOCAL idle_in_transaction_session_timeout = '90s';
    LOCK TABLE map_release IN EXCLUSIVE MODE`);
}
async function letGo(): Promise<void> {
  const client = holder;
  holder = undefined;
  await client?.end();
}
test.afterEach(letGo);
/** The session of the job, when everything is done but the new release. */
async function heldSession(updateId: string): Promise<number> {
  let pid = 0;
  await expect
    .poll(
      async () => {
        const [found] = await inGeo<{ pid: number }>(
          `SELECT a.pid FROM pg_stat_activity a JOIN pg_locks l ON l.pid = a.pid
           WHERE a.application_name = $1 AND l.relation = 'map_release'::regclass
             AND NOT l.granted`,
          [`map-update-${updateId}`],
        );
        pid = found?.pid ?? 0;
        return pid;
      },
      { timeout: 60_000, intervals: [200] },
    )
    .toBeGreaterThan(0);
  return pid;
}

test('stage3-map-publish AC-07 AC-04 (up to date) ADM-04: the figures of each report', async () => {
  await city.serve(secondEdition(city));
  const [first] = await report(admin, city.id);
  expect(await effectsOf(admin, city.id, first)).toEqual({ openOnHidden: 2, districts: [] });
  await cancel(admin, city.id, first, 200);
  // There is nothing to count for an update that has ended.
  await admin.get(`${pathOf(city.id)}/${first}/effects`, 409);

  await city.serve(withoutEast(city));
  const [gone] = await report(admin, city.id);
  expect(await effectsOf(admin, city.id, gone)).toEqual({
    openOnHidden: 3,
    districts: [{ name: { uk: 'Східний район', en: 'East District' }, openComplaints: 3 }],
  });
  await cancel(admin, city.id, gone, 200);

  await city.serve(city.first);
  const [same, found] = await report(admin, city.id);
  expect(found.upToDate).toBe(true);
  await publish(admin, city.id, same, {}, 409);
  expect((await readUpdate(admin, city.id)).update?.state).toBe('READY');
});

test('stage3-map-publish AC-06 (the server only) AC-01 AC-03 (another import before the confirmation) ADM-01 D-05: a report with a warning, and refusals that change nothing', async () => {
  const before = await liveRows(city.id);
  await city.serve(withoutEast(city));
  const [id] = await report(admin, city.id);
  const { update } = await readUpdate(admin, city.id);
  expect(update?.warnings).toContainEqual({
    ...{ kind: 'DISTRICT_DISAPPEARS', district: { uk: 'Східний район', en: 'East District' } },
  });
  expect(update?.warnings).toContainEqual({ kind: 'MANY_HIDDEN', type: 'BUILDING' });
  const path = `${pathOf(city.id)}/${id}/publish`;
  const reviewed = { reviewed: true };
  for (const body of [{}, { reviewed: false }]) {
    const refused = await admin.post(path, body, 409);
    expect(await refused.json()).toMatchObject({ code: 'CONFLICT' });
  }
  const isReady = async (after: string) =>
    expect((await readUpdate(admin, city.id)).update, after).toMatchObject({ id, state: 'READY' });
  await isReady('not reviewed');
  await guest.post(path, reviewed, 401);
  await isReady('guest');
  await executor.visitor.post(path, reviewed, 403);
  await isReady('executor');
  await admin.call('POST', path, reviewed, 403, { 'x-msrp-csrf': '' });
  await isReady('without the header');
  await admin.post(path, { reviewed: 'yes' }, 400);
  await isReady('wrong body');
  await publish(admin, city.id, UNKNOWN, reviewed, 404);
  await publish(admin, UNKNOWN, id, reviewed, 404);
  await isReady('unknown');
  const direct = await fetch(`http://localhost:${PORTS.geo}/api/v1${path}`, {
    ...{ method: 'POST', body: JSON.stringify(reviewed) },
    headers: { 'content-type': 'application/json' },
  });
  expect(direct.status).toBe(401);
  await isReady('direct call');

  // Somebody looks at other data with the command.
  await city.serve(city.first);
  await city.command(false);
  await publish(admin, city.id, id, reviewed, 409);
  expect((await readUpdate(admin, city.id)).update?.state).toBe('OUT_OF_DATE');
  expect(await liveRows(city.id)).toEqual(before);
  expect(await logOf(city.id)).toEqual([]);
});

test('stage3-map-publish AC-05 AC-04 (one at a time) ADM-01: a held publication changes nothing and blocks only its city', async () => {
  await second.serve(secondEdition(second));
  const [other] = await report(admin, second.id);
  await city.serve(city.first);
  await city.command(true);
  await city.serve(secondEdition(city));
  const [id] = await report(admin, city.id);
  const [rows, seen, files] = [await liveRows(city.id), await residentsSee(), await savedData()];

  await hold();
  const answers = await Promise.all([1, 2].map(() => publish(admin, city.id, id)));
  expect(answers.map((it) => it.status()).sort()).toEqual([202, 409]);
  const confirmed = answers.find((it) => it.status() === 202)!;
  expect(await confirmed.json()).toMatchObject({
    update: { id, state: 'CONFIRMED', confirmedByMe: true },
  });
  const pid = await heldSession(id);

  expect((await readUpdate(admin, city.id)).update).toMatchObject({ id, state: 'PUBLISHING' });
  await cancel(admin, city.id, id, 409);
  await admin.post(pathOf(third.id), {}, 409);
  await publish(admin, second.id, other, {}, 409);
  expect((await readUpdate(admin, second.id)).runningElsewhere?.cityId).toBe(city.id);
  expect(await residentsSee()).toEqual(seen);
  await cancel(admin, second.id, other, 200);
  const own = (await listAll<AdminCity>(admin, '/admin/cities')).find((it) => it.id === city.id)!;
  const body = { version: own.version, timezone: own.timezone, enabled: own.enabled };
  const asked = Date.now();
  const name = { uk: 'Інша назва', en: 'Another name' };
  await admin.call('PUT', `/admin/cities/${city.id}`, { ...body, name }, 503);
  expect(Date.now() - asked).toBeLessThan(4_000);

  await inGeo('SELECT pg_terminate_backend($1)', [pid]);
  expect(await ended(admin, city.id)).toMatchObject({
    ...{ id, state: 'FAILED', failure: { code: 'INTERNAL' } },
  });
  await letGo();
  expect(await liveRows(city.id)).toEqual(rows);
  expect(await residentsSee()).toEqual(seen);
  expect(await savedData()).toEqual(files);
  expect(await logOf(city.id)).toEqual([]);
});

test('stage3-map-publish AC-02 AC-08 AC-09 (the saved data) ADM-01 ADM-10: exactly the report is published', async () => {
  const [id, found] = await report(admin, city.id);
  await writeFile(`${city.saved}/buildings-1.json`, '{"elements":[]}');
  const asked = (await requests()).length;
  const seen = await residentsSee();
  const before = new Map((await rowsOf()).map((row) => [row.id, row]));
  const work = await Promise.all([complaints.waiting, complaints.taken].map(workOf));
  const old = await newestRelease();

  const answer = await publish(colleague.visitor, city.id, id, {}, 202);
  expect(await answer.json()).toMatchObject({ update: { state: 'CONFIRMED' } });
  const published = await ended(admin, city.id);
  expect(published).toMatchObject({ id, state: 'PUBLISHED', confirmedByMe: false, notDrawn: 0 });
  expect((await requests()).length).toBe(asked);
  await cancel(admin, city.id, id, 409);

  const after = new Map((await rowsOf()).map((row) => [row.id, row]));
  const isHidden = (key: string) =>
    before.get(key)?.status === 'ACTIVE' && after.get(key)?.status === 'HIDDEN';
  const updated = [...before.keys()].filter(
    (key) => !isHidden(key) && before.get(key)?.row !== after.get(key)?.row,
  );
  expect([...after.keys()].filter((key) => !before.has(key))).toHaveLength(
    sum(found, (it) => it.added),
  );
  expect([...before.keys()].filter(isHidden)).toEqual([house8]);
  expect(sum(found, (it) => it.hidden)).toBe(1);
  expect(updated).toHaveLength(sum(found, (it) => it.changed + it.returned));
  expect(await houseOf(city.id, '1А')).toBe(house1);

  expect(await (await guest.get(`/objects/${house8}`, 200)).json()).toMatchObject({
    status: 'HIDDEN',
  });
  const [author] = await authors(1);
  const wish = {
    ...{ objectId: house8, categoryId: await categoryIn(guest, city.id) },
    mediaIds: [await photoInCity(author!, city.id, await photo('png', 80, 60))],
  };
  const refused = await send(author!, await contentOf(author!, wish));
  expect(refused.status()).toBe(409);
  expect(await refused.json()).toMatchObject({ errors: [{ field: 'objectId' }] });
  expect(await Promise.all([complaints.waiting, complaints.taken].map(workOf))).toEqual(work);
  const { items } = await search(guest.api, 'Центральна 10', { cityId: city.id });
  expect(items.map(({ id: object }) => object)).toContain(await houseOf(city.id, '10'));
  const now = await residentsSee();
  const release = await newestRelease();
  expect(release.update_id).toBe(id);
  expect(now.city?.tilesUrl).toContain(release.id);
  expect(seen.city?.tilesUrl).toContain(old.id);
  for (const { tilesUrl } of [seen.city!, now.city!, ...seen.districts, ...now.districts]) {
    expect((await fetch(tilesUrl, { method: 'HEAD' })).status, tilesUrl).toBe(200);
  }

  const log = await logOf(city.id);
  expect(log).toHaveLength(1);
  const perType = (pick: (it: MapReport['objects'][number]) => number) =>
    Object.fromEntries(found.objects.map((it) => [it.type, pick(it)]));
  const names = [
    { uk: 'Західний район', en: 'West District' },
    { uk: 'Східний район', en: 'East District' },
  ];
  const [entry] = log;
  const { old_value, new_value } = entry!;
  for (const value of [old_value, new_value]) {
    expect(value.districts.toSorted((a, b) => b.en.localeCompare(a.en))).toEqual(names);
    expect(new Date(value.publishedAt).getTime()).toBeGreaterThan(0);
  }
  expect(entry).toMatchObject({
    ...{ actor_id: colleague.id, entity_type: 'CITY', entity_id: city.id },
    old_value: { releaseId: old.id, objects: perType((it) => it.now) },
    new_value: {
      ...{ releaseId: release.id, updateId: id, dataDate: '2027-01-01T06:00:00.000Z' },
      ...{ objects: perType((it) => it.after), added: perType((it) => it.added), notDrawn: 0 },
      ...{ changed: perType((it) => it.changed), hidden: perType((it) => it.hidden) },
      returned: perType((it) => it.returned),
    },
  });
  const side = ['dataDate', 'districts', 'objects', 'publishedAt', 'releaseId'];
  expect(Object.keys(old_value).sort()).toEqual(side);
  expect(Object.keys(new_value).sort()).toEqual(
    [
      ...[...side, 'updateId', 'confirmedAt', 'added', 'changed', 'hidden', 'returned'],
      'notDrawn',
    ].sort(),
  );

  await expect
    .poll(async () => (await markOf().catch(() => undefined))?.releaseId, SOON)
    .toBe(release.id);
  await expect
    .poll(async () => (await readdir(city.saved)).includes('buildings-1.json'))
    .toBe(false);
});
const rowsOf = () =>
  inGeo<{ id: string; status: string; row: string }>(
    'SELECT id, status, o::text AS row FROM geo_object o WHERE city_id = $1',
    [city.id],
  );

test('stage3-map-publish AC-09 ADM-01 D-08: the command and the update of a new version keep the published data', async () => {
  const ids = async () => (await rowsOf()).map(({ id, status }) => `${id} ${status}`).sort();
  const published = await ids();
  const { update_id: updateId } = await newestRelease();
  const asked = (await requests()).length;
  const byHand = await city.run(['--publish']);
  expect(byHand.code, byHand.output).toBe(0);
  const again = await newestRelease();
  expect([again.update_id, (await markOf()).releaseId]).toEqual([updateId, again.id]);
  expect(await ids()).toEqual(published);

  const makeOld = () =>
    inGeo('UPDATE map_release SET data_version = 1 WHERE city_id = $1', [city.id]);
  await makeOld();
  const automatic = await city.run(['--publish', '--if-missing']);
  expect(automatic.code, automatic.output).toBe(0);
  const renewed = await newestRelease();
  expect(renewed.id).not.toBe(again.id);
  expect(renewed.data_version).toBeGreaterThan(1);
  expect(renewed.update_id).toBe(updateId);
  expect(await ids()).toEqual(published);

  // Nobody knows any more what the saved data is.
  await rm(`${city.saved}/release.json`);
  await makeOld();
  const live = await liveRows(city.id);
  const advice = /data is not saved here.*--publish --refresh/s;
  const skipped = await city.run(['--publish', '--if-missing']);
  expect([skipped.code, skipped.output]).toEqual([0, expect.stringMatching(advice)]);
  expect(skipped.output).toContain('WARNING');
  const refused = await city.run(['--publish']);
  expect([refused.code, refused.output]).toEqual([1, expect.stringMatching(advice)]);
  expect(await liveRows(city.id)).toEqual(live);
  expect((await requests()).length).toBe(asked);

  await city.serve(secondEdition(city));
  await city.command(true);
  const fresh = await newestRelease();
  expect([fresh.update_id, (await markOf()).releaseId]).toEqual([null, fresh.id]);
  expect((await requests()).length).toBeGreaterThan(asked);
  expect(await ids()).toEqual(published);
});

test('stage3-map-publish AC-02 (a disabled city) AC-06 (with the tick) ADM-01 D-04: a district goes, and the city stays disabled', async () => {
  const enabled = (await listAll<AdminCity>(admin, '/admin/cities')).find(
    (it) => it.id === city.id,
  )!;
  const { version, name, timezone } = enabled;
  const body = { version, name, timezone, enabled: false };
  await admin.call('PUT', `/admin/cities/${city.id}`, body, 200);
  await city.serve(withoutEast(city));
  const [id, found] = await report(admin, city.id);
  const open = await complaintRows(
    `SELECT id, unit_id, district_id, status, due_at FROM complaint WHERE city_id = $1 ORDER BY id`,
    [city.id],
  );
  expect(open).toHaveLength(7);
  await publish(admin, city.id, id, {}, 409);
  const answer = await publish(admin, city.id, id, { reviewed: true }, 202);
  expect(await answer.json()).toMatchObject({ enabled: false });
  const end = await ended(admin, city.id);
  expect(end).toMatchObject({ state: 'PUBLISHED', confirmedByMe: true });

  const districts = await inGeo('SELECT name, status FROM district WHERE city_id = $1', [city.id]);
  expect(districts).toContainEqual(
    expect.objectContaining({
      ...{ name: { uk: 'Східний район', en: 'East District' }, status: 'HIDDEN' },
    }),
  );
  const active = (await rowsOf()).filter(({ status }) => status === 'ACTIVE');
  expect(active).toHaveLength(sum(found, (it) => it.after));
  expect(active.map(({ id: object }) => object)).toContain(house8);
  const after = await complaintRows(
    `SELECT id, unit_id, district_id, status, due_at FROM complaint WHERE city_id = $1 ORDER BY id`,
    [city.id],
  );
  expect(after).toEqual(open);
  expect((await readUpdate(admin, city.id)).enabled).toBe(false);
  expect((await listAll<City>(guest, '/cities')).map((it) => it.id)).not.toContain(city.id);
  expect(await logOf(city.id)).toHaveLength(2);
});
