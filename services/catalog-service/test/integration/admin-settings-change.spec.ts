import type { CitySettings } from '@msrp/contracts';
import type { Actor } from '@msrp/service-kit';
import { afterEach, beforeEach, expect, test } from 'vitest';
import {
  Admin,
  ago,
  expectRefused,
  INITIAL,
  logged,
  refusalOf,
  staffActor,
  type CallOptions,
} from './admin-support.ts';
import { A, B, cities, Harness, TOKENS, WEST, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const UNKNOWN = 'aaaaaaaa-0000-4000-8000-00000000dead';
const GONE = [404, 'NOT_FOUND'];
const STALE = [409, 'VERSION_CONFLICT'];
const wrong = (...errors: string[]) => [400, 'VALIDATION_FAILED', ...errors];
const change = (over: object, seen: object = INITIAL) => ({
  seen,
  wanted: { ...INITIAL, ...over },
});
const without = (field: keyof CitySettings) =>
  Object.fromEntries(Object.entries(INITIAL).filter(([name]) => name !== field));
const store = (key: string, value: number) =>
  h.rows('UPDATE setting SET value = $1 WHERE key = $2 AND city_id = $3', [value, key, A]);
const stored = (cityId = A) =>
  h.rows<{ key: string; value: number; updated_by: string | null; updated_at: Date; row: string }>(
    `SELECT key, value, updated_by, updated_at, xmin::text AS row FROM setting
     WHERE city_id = $1 ORDER BY key`,
    [cityId],
  );
const records = () => h.rows('SELECT * FROM catalog_audit_log ORDER BY created_at');

const staffOf = (role: 'EXECUTOR' | 'CONTROLLER' | 'PORTAL_ADMIN') =>
  staffActor({ role, cityId: A });
const resident: Actor = {
  ...{ type: 'RESIDENT' as const, accountId: A, emailConfirmed: true, sessionId: A },
  sessionStartedAt: '2026-12-26T00:00:00.000Z',
};
const SIGN_IN = [401, 'UNAUTHENTICATED'];
const NOT_ALLOWED = [403, 'FORBIDDEN'];
const callers: [string, CallOptions, unknown[]][] = [
  ['nobody', { actor: null }, SIGN_IN],
  ['a resident', { actor: resident }, SIGN_IN],
  ['an executor', { actor: staffOf('EXECUTOR') }, NOT_ALLOWED],
  ['a controller', { actor: staffOf('CONTROLLER') }, NOT_ALLOWED],
  ['a portal admin', { actor: staffOf('PORTAL_ADMIN') }, NOT_ALLOWED],
  ['an admin with an assertion for another service', { audience: 'complaint-service' }, SIGN_IN],
  ['an admin without a service credential', { token: null }, SIGN_IN],
  ['an admin through identity-service', { token: TOKENS.identity }, SIGN_IN],
];
test('stage1-admin-settings AC-01 ROLE-02: only a platform admin, and only in a published city', async () => {
  const path = `/cities/${A}/settings`;
  const wanted = change({ resolutionHours: 720 });
  const before = await h.snapshot();
  for (const [who, options, refusal] of callers) {
    expect(refusalOf(await pl.call('GET', path, undefined, options)), who).toEqual(refusal);
    expect(refusalOf(await pl.call('PUT', path, wanted, options)), who).toEqual(refusal);
  }
  for (const cityId of [UNKNOWN, 'abc']) {
    const refusal = cityId === UNKNOWN ? GONE : wrong();
    expect(refusalOf(await pl.settings(cityId))).toEqual(refusal);
    expect(refusalOf(await pl.putSettings(wanted, cityId))).toEqual(refusal);
  }
  expect(await h.snapshot()).toEqual(before);
  const saved = await pl.putSettings(wanted);
  expect(saved).toEqual({ status: 200, body: wanted.wanted, cacheControl: 'no-store' });

  h.geo.cities = cities().slice(1);
  await h.sync(service);
  expect(refusalOf(await pl.settings())).toEqual(GONE);
  await expectRefused(h, () => pl.putSettings(change({}, wanted.wanted)), GONE);
});

test('stage1-admin-settings AC-03 D-17: both ends of the ranges are saved and used by the next request', async () => {
  const { id } = await pl.see('Road surfacing');
  const most: CitySettings = {
    ...{ resolutionHours: 8760, reopenWindowHours: 2160, complaintsPerDay: 100 },
    ...{ maxPhotos: 20, maxPhotoBytes: 52_428_800, maxVideos: 5, maxVideoBytes: 268_435_456 },
  };
  const least: CitySettings = {
    ...{ resolutionHours: 24, reopenWindowHours: 24, complaintsPerDay: 1 },
    ...{ maxPhotos: 1, maxPhotoBytes: 1_048_576, maxVideos: 1, maxVideoBytes: 1_048_576 },
  };
  const other = await stored(B);
  let seen = INITIAL;
  for (const wanted of [most, least]) {
    // The readers have answered with the old values before.
    expect((await service.limits()).body.complaintsPerDay).toBe(seen.complaintsPerDay);
    const at = ago(wanted === most ? 9_000 : 5_000);
    h.clock.set(at);
    expect((await pl.putSettings({ seen, wanted })).body).toEqual(wanted);
    h.clock.set(null);
    const { resolutionHours, reopenWindowHours, ...limits } = wanted;
    const { complaintsPerDay, ...files } = limits;
    expect((await service.limits()).body).toEqual(limits);
    expect((await service.fileLimits()).body).toMatchObject(files);
    expect((await service.rules(id, WEST)).body).toMatchObject({
      ...{ resolutionHours, reopenWindowHours, complaintsPerDay },
      ...{ maxPhotos: files.maxPhotos, maxVideos: files.maxVideos },
    });
    expect(await pl.seeSettings()).toEqual(wanted);
    // The number of videos was 1 before and after the second save too.
    const now = await stored();
    expect(now.map(({ updated_by }) => updated_by)).toEqual(now.map(() => pl.actor.accountId));
    expect(now.map(({ updated_at }) => updated_at)).toEqual(now.map(() => at));
    seen = wanted;
  }
  const before = await h.snapshot();
  expect((await pl.putSettings({ seen: least, wanted: least })).body).toEqual(least);
  expect(await h.snapshot()).toEqual(before);
  expect(await stored(B)).toEqual(other);
});

test('stage1-admin-settings AC-04 D-02 D-08: one wrong value and nothing is saved', async () => {
  const outside: [keyof CitySettings, unknown[]][] = [
    ['resolutionHours', [0, 8784, 25]],
    ['reopenWindowHours', [0, 2184]],
    ['complaintsPerDay', [0, 101]],
    ['maxPhotos', [0, 21, -1, 2.5, '3', null]],
    ['maxPhotoBytes', [0, 53_477_376, 1_572_864]],
    ['maxVideos', [0, 6]],
    ['maxVideoBytes', [0, 269_484_032, 2_147_483_648]],
  ];
  const beside = (field: keyof CitySettings) =>
    field === 'complaintsPerDay' ? { maxPhotos: 6 } : { complaintsPerDay: 20 };
  const refused = (body: unknown, ...errors: string[]) =>
    expectRefused(h, () => pl.putSettings(body), wrong(...errors));
  for (const [field, values] of outside) {
    for (const value of values) {
      await refused(change({ ...beside(field), [field]: value }), `wanted.${field} INVALID`);
    }
  }
  const two = { ...{ complaintsPerDay: 20 }, ...{ maxPhotos: 21, maxVideos: 6 } };
  await refused(change(two), 'wanted.maxPhotos INVALID', 'wanted.maxVideos INVALID');
  const { wanted } = change({ complaintsPerDay: 20 });
  await refused({ seen: INITIAL, wanted: without('maxVideos') }, 'wanted.maxVideos REQUIRED');
  await refused({ wanted }, 'seen REQUIRED');
  await refused({ seen: INITIAL }, 'wanted REQUIRED');
  await refused({ seen: [], wanted: 'x' }, 'seen INVALID', 'wanted INVALID');
  await refused({ seen: without('maxPhotos'), wanted }, 'seen.maxPhotos REQUIRED');
  await refused({ seen: INITIAL, wanted, version: 1 });
  await refused({ seen: INITIAL, wanted: { ...wanted, name: 'x' } });
  await refused([]);
  // The valid part of all those calls, alone.
  expect((await pl.putSettings({ seen: INITIAL, wanted })).body).toEqual(wanted);
  expect((await pl.seeSettings()).complaintsPerDay).toBe(20);
});

test('stage1-admin-settings AC-02 AC-10 D-12: an odd stored value stays when another one is saved', async () => {
  await store('resolution_hours', 36);
  await store('max_photo_bytes', 1_500_000);
  await store('complaints_per_day', 500);
  const seen = await pl.seeSettings();
  expect(seen).toMatchObject({ resolutionHours: 36, maxPhotoBytes: 1_500_000 });
  const before = await stored();
  const wanted = { ...seen, reopenWindowHours: 240 };
  expect((await pl.putSettings({ seen, wanted })).body).toEqual(wanted);
  // `row` changes with every write, so the other six were not written.
  expect(await stored()).toEqual(
    before.map((it) =>
      it.key === 'reopen_window_hours'
        ? {
            ...{ ...it, value: 240, updated_by: pl.actor.accountId },
            ...{ updated_at: expect.any(Date) as Date, row: expect.any(String) as string },
          }
        : it,
    ),
  );
  expect(await records()).toMatchObject([
    { old_value: { reopenWindowHours: 168 }, new_value: { reopenWindowHours: 240 } },
  ]);
  // Once it is changed it must be allowed.
  const odd = { seen: wanted, wanted: { ...wanted, resolutionHours: 37 } };
  await expectRefused(h, () => pl.putSettings(odd), wrong('wanted.resolutionHours INVALID'));
  await pl.savedSettings({ resolutionHours: 48 });
});

test('stage1-admin-settings AC-09 D-10: a save after somebody else is refused', async () => {
  const first = await pl.savedSettings({ resolutionHours: 720 });
  expect(await pl.seeSettings()).toEqual(first);
  const refused = (over: object) =>
    expectRefused(h, () => pl.putSettings({ seen: INITIAL, wanted: { ...first, ...over } }), STALE);
  await refused({ complaintsPerDay: 20 });
  // Said first, also for a wrong value and for what is stored already.
  await refused({ complaintsPerDay: 0 });
  await refused({});
  const again = { seen: first, wanted: { ...first, complaintsPerDay: 20 } };
  expect((await pl.putSettings(again)).body).toEqual(again.wanted);
});

test('stage1-admin-settings AC-10 ADM-10 D-11: one record with the changed settings only', async () => {
  const at = ago(5_000);
  h.clock.set(at);
  const over = { resolutionHours: 720, maxPhotoBytes: 20_971_520 };
  const saved = await pl.savedSettings(over);
  h.clock.set(null);
  await pl.savedSettings({});
  expect((await pl.putSettings({ seen: saved, wanted: { ...saved, maxPhotos: 0 } })).status).toBe(
    400,
  );
  expect((await pl.putSettings(change({ maxPhotos: 6 }))).status).toBe(409);
  expect(await records()).toEqual([
    {
      ...{ id: expect.any(String) as string, actor_id: pl.actor.accountId, city_id: A },
      ...{ entity_type: 'SETTINGS', entity_id: A, action: 'changed', created_at: at },
      old_value: { resolutionHours: 336, maxPhotoBytes: 10_485_760 },
      new_value: over,
    },
  ]);
});

test('stage1-admin-settings AC-10 invariant 7: without its record no setting changes', async () => {
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'no record'; END $$`);
  await h.rows(`CREATE TRIGGER fail BEFORE INSERT ON catalog_audit_log
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const send = () => pl.putSettings(change({ resolutionHours: 720, maxPhotos: 6 }));
  await logged(() => expectRefused(h, send, [503, 'SERVICE_UNAVAILABLE']));
  await h.rows('DROP TRIGGER fail ON catalog_audit_log');
  expect((await send()).status).toBe(200);
});
