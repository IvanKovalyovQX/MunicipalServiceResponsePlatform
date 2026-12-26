import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, ago, expectRefused, logged, PRIVATE, refusalOf, text } from './admin-support.ts';
import { A, B, Harness, type Instance } from './harness.ts';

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

const INVALID = [400, 'VALIDATION_FAILED'];
const CONFLICT = [409, 'CONFLICT'];
const STALE = [409, 'VERSION_CONFLICT'];

test('stage1-admin-reasons AC-04 D-06: each wrong name is refused at its field and stores nothing', async () => {
  await pl.changedReason('Duplicate', { enabled: false });
  const spam = await pl.seeReason('Spam');
  const long = 'a'.repeat(81);
  const cases: [unknown, unknown[]][] = [
    [{ name: text('Інше', '') }, [...INVALID, 'name.en REQUIRED']],
    [{ name: text('Інше', 'a') }, [...INVALID, 'name.en TOO_SHORT']],
    [{ name: text('Інше', long) }, [...INVALID, 'name.en TOO_LONG']],
    [{ name: text(' ', long) }, [...INVALID, 'name.uk REQUIRED', 'name.en TOO_LONG']],
    [{ name: { uk: 'Інше', en: 5 } }, [...INVALID, 'name.en INVALID']],
    [{ name: { uk: 'Інше', en: 'Oth\u0007er' } }, [...INVALID, 'name.en INVALID']],
    [{ name: { uk: 'Інше', en: 'Other', de: 'Andere' } }, [...INVALID, 'name INVALID']],
    [{}, [...INVALID, 'name.uk REQUIRED', 'name.en REQUIRED']],
    [{ name: PRIVATE, code: 'OTHER' }, INVALID],
    ['text', INVALID],
    [{ name: text('  СПАМ ', 'Other') }, [...CONFLICT, 'name.uk REUSED']],
    // A disabled one counts too.
    [{ name: text('Інше', 'duplicate') }, [...CONFLICT, 'name.en REUSED']],
    [{ name: text('Спам', 'Duplicate') }, [...CONFLICT, 'name.uk REUSED', 'name.en REUSED']],
  ];
  for (const [body, refusal] of cases) {
    await expectRefused(h, () => pl.postReason(body), refusal);
  }
  const { name, enabled, version } = spam;
  const changes: [unknown, unknown[]][] = [
    [
      { enabled, version, name: { ...name, en: 'not a MUNICIPAL problem' } },
      [...CONFLICT, 'name.en REUSED'],
    ],
    [{ name, enabled }, [...INVALID, 'version REQUIRED']],
    [{ name, version }, [...INVALID, 'enabled REQUIRED']],
    [
      { name: text('', 'a'), enabled: 'no', version: 0 },
      [
        ...[...INVALID, 'version INVALID', 'enabled INVALID'],
        ...['name.uk REQUIRED', 'name.en TOO_SHORT'],
      ],
    ],
    [{ name, enabled, version, code: 'SPAM' }, INVALID],
  ];
  for (const [body, refusal] of changes) {
    await expectRefused(h, () => pl.putReason(spam.id, body), refusal);
  }
  expect((await pl.postReason({ name: text('Інше', 'Other') })).status).toBe(201);
});

test('stage1-admin-reasons AC-04 D-06 D-07: exact limits and extra spaces are stored cleaned; city B is separate', async () => {
  const names = [text('аб', 'ab'), text('я'.repeat(80), 'z'.repeat(80))];
  for (const name of names) {
    expect(await pl.addedReason(name)).toMatchObject({ name, enabled: true, version: 1 });
  }
  const cleaned = await pl.addedReason(text('  Приватна   ділянка  ', '  Private   plot  '));
  expect(cleaned.name).toEqual(text('Приватна ділянка', 'Private plot'));
  expect((await pl.allReasons()).slice(4).map(({ name }) => name)).toEqual([
    ...[...names, cleaned.name],
  ]);
  expect(await pl.allReasons(B)).toHaveLength(4);
  for (const name of names) await pl.addedReason(name, B);
  // Its own other language does not stand in the way of a change.
  const renamed = await pl.changedReason('ab', { name: text('аб', 'abc') });
  expect(renamed).toMatchObject({ name: text('аб', 'abc'), version: 2 });
});

test('stage1-admin-reasons AC-07 D-02: disabling the last enabled reason is refused, also beside a new name', async () => {
  for (const name of ['Not a municipal problem', 'Duplicate', 'Insufficient information']) {
    await pl.changedReason(name, { enabled: false });
  }
  const { id, name, version } = await pl.seeReason('Spam');
  expect((await pl.allReasons()).map(({ enabled }) => enabled)).toEqual([
    true,
    false,
    false,
    false,
  ]);
  const LAST = [...CONFLICT, 'enabled INVALID'];
  const disable = { name, version, enabled: false };
  await expectRefused(h, () => pl.putReason(id, disable), LAST);
  await expectRefused(h, () => pl.putReason(id, { ...disable, name: PRIVATE }), LAST);
  expect((await service.reasons()).body.items).toEqual([{ code: 'SPAM', name }]);
  // An enabled reason of another city does not help, one of this city does.
  expect((await pl.seeReason('Duplicate', B)).enabled).toBe(true);
  await pl.changedReason('Duplicate', { enabled: true });
  expect((await pl.putReason(id, disable)).status).toBe(200);
});

test('stage1-admin-reasons AC-07 spec 4.4: a city with none enabled can rename, enable and add', async () => {
  const none = () =>
    h.rows(`UPDATE rejection_reason SET status = 'DISABLED' WHERE city_id = $1`, [A]);
  await none();
  expect((await service.reasons()).body.items).toEqual([]);
  expect(await pl.allReasons()).toHaveLength(4);
  const renamed = await pl.changedReason('Spam', { name: text('Реклама', 'Advertising') });
  expect(renamed).toMatchObject({ enabled: false, version: 2 });
  expect(await pl.changedReason('Advertising', { enabled: true })).toMatchObject({ enabled: true });
  await none();
  expect(await pl.addedReason()).toMatchObject({ enabled: true });
});

test('stage1-admin-reasons AC-08 D-10: stale, unchanged and unknown changes write nothing', async () => {
  const seen = await pl.seeReason('Spam');
  const { id, ...content } = seen;
  await pl.changedReason('Spam', { name: text('Реклама', 'Unsolicited advertising') });
  const now = await pl.seeReason('Unsolicited advertising');
  const junk = { ...content, name: text('Мотлох', 'Junk') };
  await expectRefused(h, () => pl.putReason(id, junk), STALE);
  // Stale also when it equals what is stored.
  const same = { name: now.name, enabled: now.enabled };
  await expectRefused(h, () => pl.putReason(id, { ...same, version: 1 }), STALE);
  const before = await h.snapshot();
  const { status, body } = await pl.putReason(id, { ...same, version: 2 });
  expect([status, body]).toEqual([200, now]);
  expect(await h.snapshot()).toEqual(before);
  await expectRefused(h, () => pl.putReason(A, junk), [404, 'NOT_FOUND']);
  await expectRefused(h, () => pl.putReason('not-an-id', junk), INVALID);
  expect((await pl.putReason(id, { ...junk, version: 2 })).status).toBe(200);
});

test('stage1-admin-reasons AC-10 ADM-10: one record for each saved change, none for a refused one', async () => {
  const times = [ago(5_000), ago(4_000), ago(3_000), ago(2_000)];
  const at = <T>(index: number, work: () => Promise<T>) => {
    h.clock.set(times[index] ?? null);
    return work().finally(() => h.clock.set(null));
  };
  const plot = text('Приватна ділянка', 'Private plot');
  const { id } = await at(0, () => pl.addedReason());
  await at(1, () => pl.changedReason('Private property', { name: plot }));
  await at(2, () => pl.changedReason('Private plot', { enabled: false }));
  await at(3, () => pl.changedReason('Private plot', { enabled: true }));
  await pl.changedReason('Private plot', {});
  expect(refusalOf(await pl.postReason({ name: plot })).slice(0, 2)).toEqual(CONFLICT);
  const stale = await pl.putReason(id, { name: PRIVATE, enabled: true, version: 1 });
  expect(refusalOf(stale)).toEqual(STALE);

  const wanted = [
    ['created', null, { name: PRIVATE, enabled: true }],
    ['updated', { name: PRIVATE, enabled: true }, { name: plot, enabled: true }],
    ['disabled', { name: plot, enabled: true }, { name: plot, enabled: false }],
    ['enabled', { name: plot, enabled: false }, { name: plot, enabled: true }],
  ];
  expect(await h.rows('SELECT * FROM catalog_audit_log ORDER BY created_at')).toEqual(
    wanted.map(([action, old_value, new_value], index) => ({
      ...{ id: expect.any(String) as string, actor_id: pl.actor.accountId, city_id: A },
      ...{ entity_type: 'REJECTION_REASON', entity_id: id, action, old_value, new_value },
      created_at: times[index],
    })),
  );
});

test('stage1-admin-reasons AC-10 invariant 7: without the record nothing changes', async () => {
  const { id, version, name } = await pl.seeReason('Duplicate');
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'no record'; END $$`);
  await h.rows(`CREATE TRIGGER fail BEFORE INSERT ON catalog_audit_log
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const sends = [
    () => pl.postReason({ name: PRIVATE }),
    () => pl.putReason(id, { name, version, enabled: false }),
  ];
  for (const send of sends) {
    await logged(() => expectRefused(h, send, [503, 'SERVICE_UNAVAILABLE']));
  }
  await h.rows('DROP TRIGGER fail ON catalog_audit_log');
  const statuses = [];
  for (const send of sends) statuses.push((await send()).status);
  expect(statuses).toEqual([201, 200]);
});
