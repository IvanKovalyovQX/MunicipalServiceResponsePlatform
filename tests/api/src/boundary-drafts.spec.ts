import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
import { LOGS, stackEnv } from '../stack/env.ts';
import {
  addOutlined,
  at,
  block,
  boundaryCity,
  changeOf,
  closeBoundaryCities,
  EAST,
  expectFiles,
  filesOf,
  newestRelease,
  pathOf,
  readDraft,
  release,
  ring,
  saveDraft,
  sendDraft,
  shape,
  WEST,
  withoutFiles,
  type BoundaryCity,
} from './fixtures/boundary-city.ts';
import { building, inGeo, liveRows, mapCity, type MapCity } from './fixtures/map-update.ts';
import { withoutMap } from './fixtures/own-city.ts';
import { rootVisitor, signedInResident } from './fixtures/people.ts';
import { member, UNKNOWN, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { holding } from './fixtures/waiting-city.ts';
import { expectSchema } from './openapi.ts';

/** stage3-boundary-drafts: saving, refusing, versions and limits. One after another: the last reads the logs. */
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let admin: Visitor;
let root: Visitor;
let colleague: Member;
let imported: MapCity | undefined;
const { hold, letGo } = holding(() => stackEnv().GEO_DATABASE_URL);
test.beforeAll(async () => {
  [admin, root] = await Promise.all([rootVisitor('adminPanel'), rootVisitor()]);
  colleague = await member(root, 'PLATFORM_ADMIN');
});
test.afterAll(async () => {
  await letGo();
  if (imported) {
    await inGeo('DELETE FROM boundary_draft_district WHERE city_id = $1', [imported.id]);
    await inGeo('DELETE FROM boundary_draft WHERE city_id = $1', [imported.id]);
    await imported.close();
  }
  await closeBoundaryCities();
});

const wide = shape([block(0, 0, 410, 400)]);
const city = () => boundaryCity(WEST, EAST);
const idsOf = ({ districts: [west, east] }: BoundaryCity) => ({ west: west!, east: east! });
async function refused(
  target: Pick<BoundaryCity, 'path'>,
  body: object,
  status: number,
  wanted: Record<string, unknown>,
) {
  const answer = await sendDraft(admin, target, body, status);
  expect(await answer.json()).toMatchObject(wanted);
}
const conflictOn = (field: string, reason = 'INVALID') => ({
  ...{ code: 'CONFLICT', errors: [{ field, reason }] },
});
const stale = { code: 'VERSION_CONFLICT' };
/** The draft as it is stored, with everything that a refusal must leave. */
const storedDraft = (found: BoundaryDraft) => ({ version: found.version, draft: found.draft });

test('stage3-boundary-drafts AC-01 ADM-11 ROLE-02 D-07 G-13: only a platform admin, in every city with a map', async () => {
  const [open, disabled, waitingToOpen, withSource, mapless] = await Promise.all(
    Array.from({ length: 5 }, city),
  );
  await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [disabled!.id]);
  await inGeo(`UPDATE city SET status = 'DISABLED', awaits_opening = true WHERE id = $1`, [
    waitingToOpen!.id,
  ]);
  await inGeo('UPDATE city SET osm_relation_id = $2, osm_district_level = 7 WHERE id = $1', [
    ...[withSource!.id, 2_000_000_001],
  ]);
  // stage3-boundary-page AC-03 (the newest release, in every state of a city) ADM-02 G-5
  for (const one of [open!, disabled!, waitingToOpen!]) {
    const older = filesOf(await readDraft(admin, one));
    await release(one.id);
    const found = await readDraft(admin, one);
    const newest = await newestRelease(one.id);
    expect(filesOf(found)).toEqual(
      found.districts.map(({ districtId }) =>
        expect.stringMatching(new RegExp(`/${one.id}/${newest}/${districtId}\\.pmtiles$`)),
      ),
    );
    expect(filesOf(found)).not.toEqual(older);
  }
  // The others have no source.
  for (const one of [open!, disabled!, waitingToOpen!, withSource!]) {
    expect((await saveDraft(admin, one, { [idsOf(one).west]: wide })).state).toBe('CURRENT');
  }
  await withoutMap(mapless!.id);
  const body = { version: 0, base: 'a'.repeat(64), districts: [] };
  const unknown = { path: pathOf(UNKNOWN) };
  const noMap = conflictOn('map', 'REQUIRED');
  expect(await (await admin.get(mapless!.path, 409)).json()).toMatchObject(noMap);
  await refused(mapless!, body, 409, noMap);
  await admin.get(unknown.path, 404);
  await refused(unknown, body, 404, { code: 'NOT_FOUND' });

  const staff = await Promise.all(
    (['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const).map((role) => member(root, role)),
  );
  const { visitor: resident } = await signedInResident();
  for (const [visitor, status, code] of [
    ...staff.map((it) => [it.visitor, 403, 'FORBIDDEN'] as const),
    ...[resident, await Visitor.open('adminPanel')].map(
      (it) => [it, 401, 'UNAUTHENTICATED'] as const,
    ),
  ]) {
    for (const { path } of [open!, unknown]) {
      for (const answer of [
        await visitor.get(path, status),
        await sendDraft(visitor, { path }, body, status),
      ]) {
        expect(await answer.json()).toMatchObject({ code });
      }
    }
  }
  const headers = { 'x-msrp-csrf': '' };
  const unsafe = await admin.call('PUT', open!.path, body, 403, headers);
  expect(await unsafe.json()).toMatchObject({ code: 'CSRF_REJECTED' });
});

/** What residents and staff could notice, and what is written down. */
async function everythingLive({ id }: BoundaryCity) {
  const guest = await Visitor.open();
  const texts = [];
  for (const path of [`/cities/${id}/districts`, `/objects/search?cityId=${id}&q=central`]) {
    texts.push(await (await guest.get(path, 200)).text());
  }
  const cities = await guest.json<{ items: { id: string }[] }>(guest.get('/cities?limit=100', 200));
  return {
    ...{ texts, rows: await liveRows(id), city: cities.items.find((it) => it.id === id) },
    log: await inGeo('SELECT * FROM geo_audit_log WHERE city_id = $1', [id]),
  };
}

test('stage3-boundary-drafts AC-03 ADM-11 D-04 D-08 G-4 G-8: a save takes the place of the whole draft, and nothing live changes', async () => {
  const own = await city();
  const { west, east } = idsOf(own);
  const before = await everythingLive(own);
  const exterior: Position[] = [[31.000000049, at(0, 0)[1]], ...block(0, 0, 390, 400).slice(1, 4)];
  const part = block(-100, 0, 20, 20).toReversed();
  const first = await saveDraft(admin, own, {
    [west]: shape([[...exterior, exterior[0]!]], [part]),
    [east]: shape([block(390, 0, 410, 400)]),
  });
  expect(first).toMatchObject({ version: 1, state: 'CURRENT', draft: { savedByMe: true } });
  expect(Date.now() - Date.parse(first.draft!.savedAt)).toBeLessThan(60_000);
  const saved = Object.fromEntries(
    first.draft!.districts.map(({ districtId, outline }) => [districtId, outline.coordinates]),
  );
  expect([saved[west]?.length, saved[east]?.length]).toEqual([2, 1]);
  expect(saved[west]![0]![0]![0]).toEqual([31, 49]);
  // The direction of the second part is turned, and its places are the same.
  expect(new Set(saved[west]![1]![0]!.map(String))).toEqual(new Set(part.map(String)));
  expect(saved[west]![1]![0]).not.toEqual(part);

  const seen = await readDraft(colleague.visitor, own);
  expect(seen).toEqual({ ...first, draft: { ...first.draft, savedByMe: false } });
  const [account] = await inGeo<{ id: string }>(
    'SELECT saved_by AS id FROM boundary_draft WHERE city_id = $1',
    [own.id],
  );
  expect(account?.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(JSON.stringify(seen)).not.toContain(account!.id);

  const second = await saveDraft(admin, own, { [east]: shape([block(390, 0, 410, 400)]) });
  expect(second.version).toBe(2);
  expect(second.draft?.districts.map((it) => it.districtId)).toEqual([east]);
  expect(await everythingLive(own)).toEqual(before);
});

const near = (found: Position | undefined, [x, y]: Position) => {
  expect(Math.abs(found![0] - x)).toBeLessThan(0.000001);
  expect(Math.abs(found![1] - y)).toBeLessThan(0.000001);
};

test('stage3-boundary-drafts AC-04 ADM-03 D-09 G-11: a boundary that crosses or touches itself is refused with its place', async () => {
  const own = await city();
  const { west, east } = idsOf(own);
  const before = await saveDraft(admin, own, { [west]: wide });
  const answerTo = async (outlines: Record<string, Outline>) => {
    const answer = await sendDraft(admin, own, changeOf(before, outlines), 400);
    const problem = expectSchema('Problem', await answer.json());
    expect(problem.code).toBe('VALIDATION_FAILED');
    return problem.errors!;
  };
  const [crossing, hole, ...more] = await answerTo({
    [west]: shape([ring([0, 0], [400, 400], [400, 0], [0, 400])]),
    [east]: shape([block(400, 0, 400, 400), block(900, 100, 50, 50)]),
  });
  expect(more).toEqual([]);
  expect(crossing).toMatchObject({
    ...{ field: 'districts.0.outline', reason: 'SELF_INTERSECTION', districtId: west },
  });
  near(crossing?.place, at(200, 200));
  expect(hole).toMatchObject({
    ...{ field: 'districts.1.outline', reason: 'INVALID', districtId: east },
  });
  expect(hole?.place).toHaveLength(2);

  const [touching, ...others] = await answerTo({
    [west]: shape([ring([0, 0], [400, 0], [400, 400], [200, 0], [0, 400])]),
    [east]: shape([block(390, 0, 410, 400)]),
  });
  expect(others).toEqual([]);
  expect(touching).toMatchObject({ reason: 'SELF_INTERSECTION', districtId: west });
  near(touching?.place, at(200, 0));
  expect(storedDraft(await readDraft(admin, own))).toEqual(storedDraft(before));
});

test('stage3-boundary-drafts AC-05 (districts and one wrong form) ADM-03 D-01 D-09 G-5: other faults are refused', async () => {
  const [own, other] = [await city(), await city()];
  const { west } = idsOf(own);
  const hidden = await addOutlined(own.id, shape([block(800, 0, 100, 100)]));
  await inGeo(`UPDATE district SET status = 'HIDDEN' WHERE id = $1`, [hidden]);
  const before = await saveDraft(admin, own, { [west]: wide });
  for (const districtId of [UNKNOWN, hidden, idsOf(other).west]) {
    await refused(own, changeOf(before, { [west]: wide, [districtId]: EAST }), 400, {
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'districts.1.districtId', reason: 'INVALID', districtId }],
    });
  }
  const polygon = { type: 'Polygon', coordinates: WEST.coordinates[0] } as unknown as Outline;
  await refused(own, changeOf(before, { [west]: polygon }), 400, {
    code: 'VALIDATION_FAILED',
    errors: [{ field: 'districts.0.outline', reason: 'INVALID', districtId: west }],
  });
  expect(storedDraft(await readDraft(admin, own))).toEqual(storedDraft(before));
});

// stage3-boundary-move AC-08 (the refusals only): the same answers stop a save of moved points.
test('stage3-boundary-drafts AC-08 ADM-11 D-04 D-10 G-1 G-10: an older version is refused, also after a reset and a discard', async () => {
  const own = await city();
  const { west, east } = idsOf(own);
  const first = await saveDraft(admin, own, { [west]: wide });
  const older = { version: 0, base: first.base };
  for (const outlines of [{ [east]: wide }, { [west]: wide }, {}]) {
    const answer = await sendDraft(colleague.visitor, own, changeOf(older, outlines), 409);
    expect(await answer.json()).toMatchObject(stale);
  }
  expect(storedDraft(await readDraft(admin, own))).toEqual(storedDraft(first));
  const again = await saveDraft(colleague.visitor, own, { [west]: wide });
  expect([again.version, again.draft?.savedAt]).toEqual([1, first.draft?.savedAt]);

  // As it was given, from another point on, the other way round and with a point on a side.
  const published = first.districts.find((it) => it.districtId === west)!.outline;
  const open = published.coordinates[0]![0]!.slice(0, 4);
  const turned = [...open.slice(2), ...open.slice(0, 2)].toReversed();
  const flat = turned.findIndex((it, index) => it[1] === turned[index + 1]?.[1]);
  const middle: Position = [(turned[flat]![0] + turned[flat + 1]![0]) / 2, turned[flat]![1]];
  const same = [...turned.slice(0, flat + 1), middle, ...turned.slice(flat + 1), turned[0]!];
  const reset = await saveDraft(admin, own, { [west]: shape([same]) });
  expect(reset).toMatchObject({ state: 'NONE', version: 2, problems: { total: 0 } });
  expect(reset).not.toHaveProperty('draft');

  expect((await saveDraft(admin, own, { [east]: shape([block(410, 0, 390, 400)]) })).version).toBe(
    3,
  );
  await refused(own, changeOf(first, { [west]: wide }), 409, stale);
  const discarded = await saveDraft(admin, own, {});
  expect(discarded).toMatchObject({ state: 'NONE', version: 4 });
  expect(discarded).not.toHaveProperty('problems');
  expect(discarded).not.toHaveProperty('draft');
  expect((await saveDraft(admin, own, {})).version).toBe(4);

  const fresh = await city();
  const body = changeOf(await readDraft(admin, fresh), { [idsOf(fresh).west]: wide });
  const answers = await Promise.all(
    [admin, colleague.visitor].map((visitor) => sendDraft(visitor, fresh, body)),
  );
  expect(answers.map((it) => it.status()).toSorted()).toEqual([200, 409]);
  const lost = answers.find((it) => it.status() === 409)!;
  expect(await lost.json()).toMatchObject(stale);
  expect((await readDraft(admin, fresh)).version).toBe(1);
});

const setDistrict = (change: string, id: string, ...values: unknown[]) =>
  inGeo(`UPDATE district SET ${change} WHERE id = $1`, [id, ...values]);
const inEast = (outline: Outline) => (own: BoundaryCity) =>
  setDistrict('boundary = ST_GeomFromGeoJSON($2)', idsOf(own).east, JSON.stringify(outline));
const nameEast = (name: string) => (own: BoundaryCity) =>
  setDistrict(`name = jsonb_set(name, '{en}', to_jsonb($2::text))`, idsOf(own).east, name);
const showEast = (status: string) => (own: BoundaryCity) =>
  setDistrict('status = $2', idsOf(own).east, status);
const extra = new Map<string, string>();
for (const [what, prepare, change, undo] of [
  [
    'added',
    async (own: BoundaryCity) => {
      const id = await addOutlined(own.id, shape([block(800, 0, 100, 100)]));
      extra.set(own.id, id);
      await setDistrict(`status = 'HIDDEN'`, id);
    },
    (own: BoundaryCity) => setDistrict(`status = 'ACTIVE'`, extra.get(own.id)!),
    (own: BoundaryCity) => setDistrict(`status = 'HIDDEN'`, extra.get(own.id)!),
  ],
  ['hidden', undefined, showEast('HIDDEN'), showEast('ACTIVE')],
  ['renamed', nameEast('East before'), nameEast('East after'), nameEast('East before')],
  ['moved', undefined, inEast(shape([block(400, 0, 410, 400)])), inEast(EAST)],
] as const) {
  test(`stage3-boundary-drafts AC-09 (a district ${what}) ADM-11 D-06 G-2 G-9: a draft on other districts is only read and discarded`, async () => {
    const own = await city();
    const { east } = idsOf(own);
    await prepare?.(own);
    const publish = async (work: typeof change) => {
      await work(own);
      await release(own.id);
    };
    const narrow = { [east]: shape([block(410, 0, 390, 400)]) };
    const before = await readDraft(admin, own);
    await publish(change);
    await refused(own, changeOf(before, narrow), 409, conflictOn('base'));
    await publish(undo);
    const draft = await sendDraft(admin, own, changeOf(before, narrow), 200);
    const saved = expectSchema('BoundaryDraft', await draft.json());

    await publish(change);
    const old = await readDraft(admin, own);
    expect(old).toMatchObject({ state: 'OUT_OF_DATE', version: 1 });
    expect(old.base).not.toBe(saved.base);
    expect(old).not.toHaveProperty('problems');
    const shapesOf = (it: BoundaryDraft) => it.draft?.districts.map(({ outline }) => outline);
    expect([old.draft?.savedAt, shapesOf(old)]).toEqual([saved.draft?.savedAt, shapesOf(saved)]);
    expect(withoutFiles(old).districts).not.toEqual(withoutFiles(saved).districts);
    const [hidden] = old.draft!.districts;
    expect(hidden?.districtId).toBe(east);
    await refused(own, changeOf(old, narrow), 409, conflictOn('draft'));

    await publish(undo);
    // Every publication has files of its own, and the draft does not depend on them.
    expect(withoutFiles(await readDraft(admin, own))).toEqual(withoutFiles(saved));
    await publish(change);
    const discarded = await saveDraft(admin, own, {});
    expect(discarded).toMatchObject({ state: 'NONE', version: 2 });
  });
}

test('stage3-boundary-drafts AC-09 (only houses) ADM-11 D-06 G-2: a map with other houses leaves the draft as it is', async () => {
  test.setTimeout(180_000);
  imported = await mapCity();
  const { id, first, west, freeId, serve, command } = imported;
  const target = { id, path: pathOf(id), districts: [] };
  const releases = async () => (await liveRows(id)).releases.length;
  let count = 0;
  const publishWith = async (...numbers: string[]) => {
    const more = numbers.map((it, index) =>
      building(freeId + 50 + index, it, 300, 340 - index * 30),
    );
    const houses = [...first.buildings[west]!, ...more];
    await serve({ ...first, buildings: { ...first.buildings, [west]: houses } });
    await command(true);
    expect(await releases()).toBe(++count);
  };
  await publishWith();
  const before = await readDraft(admin, target);
  const objects = (await liveRows(id)).objects.length;
  await publishWith('10');
  expect((await liveRows(id)).objects.length).toBe(objects + 1);
  const [one] = before.districts;
  // The square of 20 m leaves the shape of the district to the test city.
  const added = (size: number) => ({
    ...{ type: 'MultiPolygon' as const },
    coordinates: [...one!.outline.coordinates, [block(-500, 0, size, size)]],
  });
  const body = changeOf(before, { [one!.districtId]: added(20) });
  const saved = expectSchema(
    'BoundaryDraft',
    await (await sendDraft(admin, target, body, 200)).json(),
  );
  await publishWith('10', '12');
  const now = await readDraft(admin, target);
  expect(withoutFiles(now)).toEqual(withoutFiles(saved));
  // stage3-boundary-page AC-03 (an open and a disabled city) ADM-02 G-5
  await expectFiles(now, id);
  expect(filesOf(now)).not.toEqual(filesOf(saved));
  await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [id]);
  const disabled = await readDraft(admin, target);
  await inGeo(`UPDATE city SET status = 'ACTIVE' WHERE id = $1`, [id]);
  expect(filesOf(disabled)).toEqual(filesOf(now));
  await expectFiles(disabled, id);
  const later = changeOf(saved, { [one!.districtId]: added(30) });
  const answer = await sendDraft(admin, target, later, 200);
  expect(await answer.json()).toMatchObject({ state: 'CURRENT', version: 2, base: before.base });
});

const raw = (body: string | Buffer, more: Record<string, string> = {}) =>
  [
    ...[typeof body === 'string' ? Buffer.from(body) : body, undefined],
    { 'content-type': 'application/json', ...more },
  ] as const;

test('stage3-boundary-drafts AC-NFR-01 ADM-03 ADM-11 D-09: a draft of the largest size is saved and read', async () => {
  const squares = Array.from({ length: 10 }, (_it, index) =>
    shape([block(index * 400, 0, 400, 400)]),
  );
  const own = await boundaryCity(...squares);
  // 1,000 positions each: the north side goes up and down outside the city.
  const outlines = Object.fromEntries(
    own.districts.map((id, index) => {
      const x = index * 400;
      const north = Array.from({ length: 995 }, (_it, step) => {
        return [x + 399.8 - step * 0.4, 401.37 + (step % 2) * 3] as const;
      });
      const places = [[x, 0], [x + 400, 0], [x + 400, 400], ...north, [x, 400]] as const;
      return [id, shape([ring(...places)])];
    }),
  );
  const change = changeOf(await readDraft(admin, own), outlines);
  expect(change.districts.flatMap((it) => it.outline.coordinates[0]![0]!)).toHaveLength(10_000);
  const body = JSON.stringify(change);
  expect(body.length).toBeGreaterThan(200_000);
  expect(body.length).toBeLessThanOrEqual(262_144);
  const answer = await admin.call('PUT', own.path, raw(body)[0], 200, raw(body)[2]);
  const saved = expectSchema('BoundaryDraft', await answer.json());
  expect([saved.draft?.districts.length, saved.problems?.total]).toEqual([10, 0]);
  expect(await readDraft(admin, own)).toEqual(saved);
});

test('stage3-boundary-drafts AC-NFR-02 D-09 G-7: only a saved draft of signed-in staff may be large', async () => {
  const own = await city();
  const body = changeOf(await readDraft(admin, own), { [idsOf(own).west]: wide });
  const padded = (bytes: number) => JSON.stringify(body).padEnd(bytes, ' ');
  const put = (data: string | Buffer, status: number, more = {}, path = own.path, by = admin) => {
    const [sent, , headers] = raw(data, more);
    return by.call('PUT', path, sent, status, headers);
  };
  await put(padded(150_000), 200);
  await put(padded(262_145), 413);
  await put(gzipSync(padded(262_145)), 413, { 'content-encoding': 'gzip' });
  await put(padded(17_000), 413, {}, `/admin/cities/${own.id}`);
  const guest = await Visitor.open('servicePortal');
  const [login, , headers] = raw(padded(17_000));
  await guest.call('POST', '/staff/auth/login', login, 413, headers);
  await put(padded(150_000), 401, {}, own.path, guest);
  await put(padded(262_145), 401, {}, own.path, guest);
});

test('stage3-boundary-drafts AC-NFR-03 (inputs and a busy city) NFR-06 G-5 G-6: nothing ends in a fault, and a save that cannot end changes nothing', async () => {
  const own = await city();
  const before = await saveDraft(admin, own, { [idsOf(own).west]: wide });
  const deep = '['.repeat(100_000) + ']'.repeat(100_000);
  const body = JSON.stringify(changeOf(before, { [idsOf(own).east]: EAST }));
  for (const [text, type] of [
    ...[[deep, 'application/json'] as const, ['{"version":', 'application/json'] as const],
    [`{"version":1,"base":"${before.base}","districts":${deep}}`, 'application/json'] as const,
    ...[[body, 'text/plain'] as const, [body, 'application/octet-stream'] as const],
  ]) {
    const answer = await admin.call('PUT', own.path, Buffer.from(text), undefined, {
      'content-type': type,
    });
    expect([400, 413, 415], `${type} ${text.slice(0, 20)}`).toContain(answer.status());
  }

  await hold('SELECT 1 FROM city WHERE id = $1 FOR UPDATE', [own.id]);
  const narrow = { [idsOf(own).east]: shape([block(410, 0, 390, 400)]) };
  await refused(own, changeOf(before, narrow), 503, { code: 'SERVICE_UNAVAILABLE' });
  expect(await readDraft(admin, own)).toEqual(before);
  await letGo();
  expect(await readDraft(admin, own)).toEqual(before);
  expect((await saveDraft(admin, own, narrow)).version).toBe(2);
});

test('stage3-boundary-drafts AC-NFR-03 (the logs) NFR-06: no log holds a sent coordinate', () => {
  const sent = [at(200, 0), at(900, 100), at(410, 400), at(390, 400), at(-100, 20)].flat();
  for (const file of ['geo-service.log', 'api-gateway.log']) {
    const text = readFileSync(new URL(file, LOGS), 'utf8');
    expect(text, file).toContain('/boundary-draft');
    for (const value of sent.map(String)) {
      if (value.length > 8) expect(text.includes(value), `${file} ${value}`).toBe(false);
    }
  }
});
