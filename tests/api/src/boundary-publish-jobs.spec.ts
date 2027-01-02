import { PORTS, stackEnv } from '../stack/env.ts';
import {
  boundaryCity,
  closeBoundaryCities,
  EAST,
  pathOf as draftPathOf,
  readDraft,
  release,
  saveDraft,
  WEST,
  type BoundaryCity,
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
import { addObject } from './fixtures/boundary-changes.ts';
import {
  cancel,
  ended,
  inGeo,
  liveRows,
  mapCity,
  pathOf,
  publish,
  readUpdate,
  report,
  secondEdition,
  start,
  type MapCity,
} from './fixtures/map-update.ts';
import { linkTo, newRelation, refused } from './fixtures/new-city.ts';
import { withoutMap } from './fixtures/own-city.ts';
import { rootVisitor, signedInResident } from './fixtures/people.ts';
import { member, UNKNOWN } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

/** stage3-boundary-publish: who may publish borders, and one map job at a time on the platform. */
test.describe.configure({ mode: 'serial', timeout: 240_000 });
const held = publicationHold();
const MAP_JOB = { code: 'CONFLICT', errors: [{ field: 'mapJob', reason: 'INVALID' }] };

let admin: Visitor;
let colleague: Visitor;
/** With a map from the stand-in, so both can also be updated. */
let first: MapCity;
let second: MapCity;
test.beforeAll(async () => {
  admin = await rootVisitor('adminPanel');
  const root = await rootVisitor();
  colleague = (await member(root, 'PLATFORM_ADMIN')).visitor;
  [first, second] = await Promise.all([mapCity(), mapCity()]);
  for (const city of [first, second]) {
    await city.serve(city.first);
    await city.command(true);
  }
  await expect.poll(async () => (await readUpdate(admin, first.id)).processAnswers).toBe(true);
});
test.afterEach(held.letGo);
test.afterAll(async () => {
  for (const { id } of [first, second]) {
    const { update } = await readUpdate(admin, id);
    if (update) await cancel(admin, id, update.id);
  }
  await Promise.all([first.close(), second.close()]);
  await closeBoundaryCities();
});

const publications = (cityId: string) =>
  inGeo('SELECT id, state FROM osm_import.boundary_publication WHERE city_id = $1', [cityId]);
const stored = async (cityId: string) => ({
  ...(await liveRows(cityId)),
  drafts: await draftRows(cityId),
  ...{ log: await logEntries(cityId), publications: await publications(cityId) },
});
/** A city with a house on the side that changes, and a saved draft. */
async function drafted() {
  const city = await boundaryCity(WEST, EAST);
  const [, east] = city.districts as [string, string];
  await addObject(city.id, east, { box: [420, 100, 20, 20] });
  await addObject(city.id, east, { box: [650, 100, 20, 20] });
  return { city, ...(await seen(admin, city, border(city, 500))) };
}
/** The districts of a city of the command, West first, as a city with borders to draw. */
async function withBorders({ id, name }: MapCity): Promise<BoundaryCity> {
  const rows = await inGeo<{ id: string }>(
    `SELECT id FROM district WHERE city_id = $1 AND status = 'ACTIVE'
     ORDER BY ST_XMin(boundary)`,
    [id],
  );
  expect(rows, name).toHaveLength(2);
  return { id, path: draftPathOf(id), districts: rows.map((it) => it.id) };
}
const refuses = async (
  answer: Awaited<ReturnType<Visitor['post']>>,
  body: Record<string, unknown>,
  status = 409,
) => {
  expect(answer.status(), await answer.text()).toBe(status);
  expect(await answer.json()).toMatchObject(body);
};

test('stage3-boundary-publish AC-03 (without a silent process) ADM-11 ROLE-02 D-11 D-12 G-2 G-7 G-11: only a platform admin confirms, and only what is there now', async () => {
  const { city, draft, wanted } = await drafted();
  const before = await stored(city.id);
  expect(before.publications).toEqual([]);
  const path = `${city.path}/publication`;
  const root = await rootVisitor();
  const staff = await Promise.all(
    (['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const).map((role) => member(root, role)),
  );
  const { visitor: resident } = await signedInResident();
  for (const [visitor, status] of [
    ...staff.map((it) => [it.visitor, 403] as const),
    ...[resident, await Visitor.open('adminPanel')].map((it) => [it, 401] as const),
  ]) {
    for (const target of [path, `${draftPathOf(UNKNOWN)}/publication`]) {
      await visitor.get(target, status);
      await visitor.post(target, wanted, status);
    }
  }
  const noCsrf = await admin.call('POST', path, wanted, 403, { 'x-msrp-csrf': '' });
  expect(await noCsrf.json()).toMatchObject({ code: 'CSRF_REJECTED' });
  const direct = `http://localhost:${PORTS.geo}/api/v1${path}`;
  for (const headers of [{}, { 'x-msrp-service-token': stackEnv().GEO_GATEWAY_TOKEN }]) {
    const answers = [
      await fetch(direct, { headers }),
      await fetch(direct, {
        ...{ method: 'POST', body: JSON.stringify(wanted) },
        headers: { ...headers, 'content-type': 'application/json' },
      }),
    ];
    expect(answers.map((it) => it.status)).toEqual([401, 401]);
  }

  const unknown = { path: draftPathOf(UNKNOWN) };
  await refuses(await sendConfirmation(admin, unknown, wanted), { code: 'NOT_FOUND' }, 404);
  await admin.get(`${unknown.path}/publication`, 404);
  const without = (key: keyof typeof wanted) =>
    Object.fromEntries(Object.entries(wanted).filter(([name]) => name !== key));
  const keys = Object.keys(wanted) as (keyof typeof wanted)[];
  for (const [body, field, reason] of [
    ...keys.map((key) => [without(key), key, 'REQUIRED'] as const),
    [{ ...wanted, newProblems: -1 }, 'newProblems', 'INVALID'] as const,
    [{ ...wanted, releaseId: 'x' }, 'releaseId', 'INVALID'] as const,
  ]) {
    const error = { code: 'VALIDATION_FAILED', errors: [{ field, reason }] };
    await refuses(await sendConfirmation(admin, city, body), error, 400);
  }
  await sendConfirmation(admin, city, { ...wanted, force: true }, 400);

  const conflictOn = (field: string, reason = 'INVALID') => ({
    ...{ code: 'CONFLICT', errors: [{ field, reason }] },
  });
  for (const [over, body] of [
    [{ version: wanted.version - 1 }, { code: 'VERSION_CONFLICT' }],
    [{ base: 'f'.repeat(64) }, conflictOn('base')],
    [{ releaseId: UNKNOWN }, conflictOn('releaseId')],
  ] as const) {
    await refuses(await sendConfirmation(admin, city, { ...wanted, ...over }), body);
  }
  const empty = await boundaryCity(WEST, EAST);
  const none = await readDraft(admin, empty);
  const nothing = { ...wanted, version: none.version, base: none.base };
  await refuses(await sendConfirmation(admin, empty, nothing), conflictOn('draft', 'REQUIRED'));
  await withoutMap(empty.id);
  await refuses(await sendConfirmation(admin, empty, nothing), conflictOn('map', 'REQUIRED'));

  // A map update that waits for its data, in another city.
  await second.serve(second.first, { isHeld: true });
  const { update } = await start(admin, second.id);
  try {
    const begun = Date.now();
    await refuses(await sendConfirmation(admin, city, wanted), MAP_JOB);
    expect(Date.now() - begun).toBeLessThan(5_000);
    const state = await readPublication(colleague, city);
    expect(state).toMatchObject({
      ...{ processAnswers: true, otherJob: { cityId: second.id } },
      otherJob: { name: { en: `City ${second.name}` } },
    });
    expect(state.publication).toBeUndefined();
  } finally {
    await cancel(admin, second.id, update!.id, 200);
    await second.serve(second.first);
  }
  expect(await stored(city.id)).toEqual(before);
  expect(await stored(empty.id)).toMatchObject({ publications: [], log: [] });
  // The same is accepted when nothing is wrong, also for a disabled city.
  await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [city.id]);
  const now = await readDraft(admin, city);
  expect({ version: now.version, base: now.base }).toEqual({
    ...{ version: draft.version, base: draft.base },
  });
  await confirm(admin, city, wanted);
  expect((await publicationEnded(admin, city)).state).toBe('PUBLISHED');
});

test('stage3-boundary-publish AC-06 ADM-01 ADM-11 D-11 G-3: while borders are published no map update starts or is published, and the report is out of date afterwards', async () => {
  const city = await withBorders(first);
  await first.serve(secondEdition(first));
  const [updateId] = await report(admin, first.id);
  await first.serve(first.first);
  const { wanted, changes } = await seen(admin, city, border(city, 380));
  expect(changes.outside.total).toBe(0);
  expect((await readPublication(admin, city)).reportWaits).toBe(true);
  const other = await withBorders(second);
  const theirs = await seen(admin, other, border(other, 380));

  await held.beforeStart();
  await confirm(admin, city, wanted);
  await untilState(colleague, city, {
    ...{ state: 'PUBLISHING', waitingForImport: true, confirmedByMe: false },
  });
  const noUpdate = async () => {
    for (const { id } of [first, second]) {
      await refuses(await admin.post(pathOf(id), {}), { code: 'CONFLICT' });
    }
    const body = { reviewed: true };
    await refuses(await publish(admin, first.id, updateId, body), { code: 'CONFLICT' });
  };
  await noUpdate();
  const source = { boundary: linkTo(newRelation()), districtLevel: 9 };
  await refused(admin, first.id, { source }, 'source');
  await refuses(await sendConfirmation(admin, other, theirs.wanted), MAP_JOB);
  expect(await readUpdate(colleague, first.id)).toMatchObject({
    ...{ bordersPublishing: true, update: { id: updateId } },
  });
  const elsewhere = await readUpdate(colleague, second.id);
  expect(elsewhere.runningElsewhere).toMatchObject({
    ...{ cityId: first.id, name: { en: `City ${first.name}` } },
  });
  expect(elsewhere.bordersPublishing ?? false).toBe(false);
  expect((await readPublication(colleague, other)).otherJob).toMatchObject({ cityId: first.id });
  await held.letGo();
  expect((await publicationEnded(admin, city)).state).toBe('PUBLISHED');

  const after = await readUpdate(admin, first.id);
  expect(after.bordersPublishing ?? false).toBe(false);
  expect(after.update).toMatchObject({ id: updateId, state: 'OUT_OF_DATE' });
  await refuses(await publish(admin, first.id, updateId, { reviewed: true }), { code: 'CONFLICT' });
  expect((await readPublication(admin, city)).reportWaits).toBe(false);
  const { update } = await start(admin, first.id);
  expect((await ended(admin, first.id)).state).toBe('READY');
  await cancel(admin, first.id, update!.id, 200);
});

test('stage3-boundary-publish AC-06 (two at once and dead jobs, the process running) ADM-01 ADM-11 G-3: of two map jobs one is accepted, and a dead one blocks nobody', async () => {
  const { city, wanted } = await drafted();
  const [confirmed, started] = await Promise.all([
    sendConfirmation(admin, city, wanted),
    colleague.post(pathOf(second.id), {}),
  ]);
  expect([confirmed.status(), started.status()].toSorted()).toEqual([202, 409]);
  if (confirmed.status() === 202) {
    expect((await publicationEnded(admin, city)).state).toBe('PUBLISHED');
  } else {
    const { id } = await ended(admin, second.id);
    await cancel(admin, second.id, id, 200);
  }

  const dead = [
    [`state = 'CONFIRMED', holder = NULL, lease_until = NULL`, 6],
    [`state = 'PUBLISHING', holder = gen_random_uuid(), lease_until = now() - interval '1 s'`, 10],
  ] as const;
  for (const [set, minutes] of dead) {
    const own = await drafted();
    await held.beforeStart();
    await confirm(admin, own.city, own.wanted);
    await untilState(admin, own.city, { state: 'PUBLISHING', waitingForImport: true });
    // The job notices that the row is no longer its own, and ends without a word.
    const rows = await inGeo(
      `UPDATE osm_import.boundary_publication
       SET ${set}, waiting_for_import = false, confirmed_at = now() - $2 * interval '1 minute'
       WHERE city_id = $1 RETURNING id`,
      [own.city.id, minutes],
    );
    expect(rows).toHaveLength(1);
    await held.letGo();
    const { publication, otherJob } = await readPublication(admin, own.city);
    expect(publication).toMatchObject({ state: 'FAILED', failureCode: 'INTERRUPTED' });
    expect(otherJob).toBeUndefined();

    const next = await drafted();
    expect((await readPublication(admin, next.city)).otherJob).toBeUndefined();
    await confirm(admin, next.city, next.wanted);
    expect((await publicationEnded(admin, next.city)).state).toBe('PUBLISHED');
    const { update } = await start(admin, second.id);
    await ended(admin, second.id);
    await cancel(admin, second.id, update!.id, 200);
    expect(await logEntries(own.city.id)).toEqual([]);
  }
});

test('stage3-boundary-publish AC-04 (a newer map only) ADM-11 G-2: a confirmation of an older map is refused', async () => {
  const { city, wanted } = await drafted();
  await release(city.id);
  await refuses(await sendConfirmation(admin, city, wanted), {
    ...{ code: 'CONFLICT', errors: [{ field: 'releaseId', reason: 'INVALID' }] },
  });
  expect(await publications(city.id)).toEqual([]);
  await saveDraft(admin, city, border(city, 450));
});
