import type { ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { AdminCity, City } from '@msrp/contracts';
import {
  analyticsRows,
  closingsOf,
  end,
  factOf,
  rebuildFacts,
  startAnalytics,
  stopAnalytics,
  untilFact,
} from './fixtures/analytics.ts';
import { ownCity, unitCount } from './fixtures/own-city.ts';
import { complaintRows, eventsOf, MARKER } from './fixtures/complaints.ts';
import { newestEmail } from './fixtures/mail.ts';
import { accountId } from './fixtures/media.ts';
import { reopened } from './fixtures/moderation.ts';
import { CITY_A, listAll, rootVisitor, signedInResident, unitsOf } from './fixtures/people.ts';
import { remember, remembered } from './fixtures/secrets.ts';
import { authors, done, member, note, UNKNOWN, unitNamed } from './fixtures/staff-work.ts';
import { DEAD, publish, submitAndClose, waiting } from './fixtures/statistics.ts';
import { expect, test } from './fixtures/test.ts';
import { expectSent, reportIn, stateOf, untilWritten, writtenFor } from './fixtures/thresholds.ts';
import { expectSchema } from './openapi.ts';

test.describe.configure({ mode: 'serial' });
let again: ChildProcess | undefined;
test.afterAll(async () => {
  if (again) await end(again);
});

/** Into this queue only: other tests count the events of the usual exchange. */
async function fill(count: number): Promise<void> {
  const one = () => {
    const data = { complaintId: randomUUID(), cityId: CITY_A, districtId: randomUUID() };
    return publish({
      ...{ eventId: randomUUID(), correlationId: randomUUID(), type: 'complaint.created.v1' },
      occurredAt: new Date().toISOString(),
      data: { ...data, categoryId: randomUUID(), unitId: randomUUID() },
    });
  };
  for (let sent = 0; sent < count; sent += 20) {
    await Promise.all(Array.from({ length: Math.min(20, count - sent) }, one));
  }
}

test('stage2-facts AC-NFR-01 stage2-threshold-state AC-09 (a) NFR-06: people notice nothing while the statistics are stopped', async ({
  root,
}) => {
  test.setTimeout(420_000);
  const road = await unitNamed('Road');
  const [executor, { visitor: r1, email }] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    signedInResident(),
  ]);
  const usual = await submitAndClose(r1, executor, note('Repaired'));
  expect(usual.statuses).toEqual([201, 200, 200]);
  await untilFact(usual.id, 'CLOSED', 3);
  // Of the registration, the submission and the closing.
  await newestEmail(email, 3);

  await stopAnalytics();
  await fill(1_000);
  await expect.poll(() => waiting(), { timeout: 60_000 }).toBeGreaterThanOrEqual(1_000);
  const late = await submitAndClose(r1, executor, note('Repaired again'));
  expect(late.statuses).toEqual(usual.statuses);
  // Both emails arrive although nobody has started the service.
  expect((await newestEmail(email, 5)).Subject).toMatch(/вирішено$/);
  expect(await factOf(late.id)).toBeUndefined();

  again = await startAnalytics();
  await untilFact(late.id, 'CLOSED', 3);
  await expect.poll(() => waiting(), { timeout: 240_000 }).toBe(0);
  expect(await closingsOf(late.id)).toHaveLength(1);
  expect(await waiting(DEAD)).toBe(0);
});

test('stage2-facts AC-NFR-02 stage2-threshold-state O-1 ANL-07 invariant 8: the facts hold no text and no person, live and rebuilt', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [executor, admin, { visitor: r1, email }] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'PORTAL_ADMIN'),
    signedInResident(),
  ]);
  const resident = await accountId(r1, 'resident');
  remember('resident ID', resident);
  // The ends make them known to the scan of the logs.
  const texts = {
    close: note('MARKER-CLOSE'),
    reopen: note('MARKER-REOPEN', 'reopening reason'),
    reject: note('MARKER-REJECT'),
  };
  const { id } = await submitAndClose(r1, executor, texts.close);
  await reopened(r1, id, { reason: texts.reopen });
  await done(admin, id, 'reject', { reason: 'SPAM', comment: texts.reject });
  await untilFact(id, 'REJECTED', 5);

  const [stored] = await complaintRows<Record<string, unknown>>(
    'SELECT number, category_id, object_id, description FROM complaint WHERE id = $1',
    [id],
  );
  expect(stored?.description).toContain(MARKER);
  const hidden = [
    ...[MARKER, ...Object.values(texts), email, resident, executor.id, admin.id, 'SPAM'],
    ...[String(stored?.category_id), String(stored?.object_id)],
    // A resident, a member of staff or a secret of any other test of this run.
    ...remembered()
      .filter(({ kind }) => /ID$|^email$|token|^complaint text$/.test(kind))
      .map(({ value }) => value),
  ];
  const everything = async () => {
    const [row] = await analyticsRows<{
      facts: string;
      closings: string;
      rest: string;
      alerts: string;
    }>(
      `SELECT (SELECT string_agg(f::text, ' ') FROM complaint_fact f) AS facts,
         (SELECT string_agg(c::text, ' ') FROM complaint_closing c) AS closings,
         (SELECT string_agg(p::text, ' ') FROM processed_event p) AS rest,
         (SELECT string_agg(o::text, ' ') FROM outbox o)
           || (SELECT string_agg(s::text, ' ') FROM threshold_state s) AS alerts`,
    );
    return row;
  };
  const expectNothingHidden = async () => {
    const { facts = '', closings = '', rest = '', alerts = '' } = (await everything()) ?? {};
    expect(facts).toContain(id);
    expect(closings).toContain(id);
    expect(alerts).toContain('threshold.exceeded.v1');
    const text = [facts, closings, rest, alerts].join(' ');
    // Names no value in the report.
    expect(hidden.filter((value) => text.includes(value)).length).toBe(0);
    // The number is short, so it is looked for as a whole value.
    expect(text.split(/[(), ]/).includes(String(stored?.number))).toBe(false);
  };
  await expectNothingHidden();
  const before = [await factOf(id), await closingsOf(id)];
  expect(rebuildFacts()).toContain('Facts were built again');
  expect([await factOf(id), await closingsOf(id)]).toEqual(before);
  await expectNothingHidden();

  // The same messages as in the queue of the statistics, which is empty now.
  const messages = JSON.stringify(await eventsOf(id));
  expect(messages).toContain('complaint.rejected.v1');
  const people = [MARKER, ...Object.values(texts), email, resident, executor.id, admin.id];
  expect(people.filter((value) => messages.includes(value)).length).toBe(0);
  expect(await waiting(DEAD)).toBe(0);
});

test('stage2-city-statistics AC-04 (stopped service only) NFR-06: stopped statistics answer 502', async ({
  root,
}) => {
  test.setTimeout(180_000);
  const ask = () => root.get(`/staff/analytics/summary?cityId=${CITY_A}`);
  expect((await ask()).status()).toBe(200);
  await stopAnalytics();
  const refused = await ask();
  expect(refused.status()).toBe(502);
  expect(await refused.json()).toMatchObject({ code: 'UPSTREAM_UNAVAILABLE' });
  again = await startAnalytics();
  expect((await ask()).status()).toBe(200);
});

test('stage3-disabled-city AC-01 (the server only) ANL-01 ADM-01 E-07 E-08: the statistics of a disabled city answer, also after a start', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const city = await ownCity();
  try {
    await expect.poll(() => unitCount(city.id), { timeout: 20_000 }).toBe(10);
    const [units, [resident]] = await Promise.all([unitsOf(city.id), authors(1)]);
    if (!resident) throw new Error('No resident');
    const [executor, controller, portalAdmin] = await Promise.all([
      member(root, 'EXECUTOR', { cityId: city.id, units: units.slice(0, 1) }),
      member(root, 'CONTROLLER', { cityId: city.id }),
      member(root, 'PORTAL_ADMIN', { cityId: city.id }),
    ]);
    await untilFact(await reportIn(city, resident, 'Road surfacing', 0), 'OPEN', 1);
    const admin = await rootVisitor('adminPanel');
    const found = (await listAll<AdminCity>(admin, '/admin/cities')).find(
      ({ id }) => id === city.id,
    );
    if (!found) throw new Error('No such city');
    const { version, name, timezone } = found;
    const body = { version, name, timezone, enabled: false };
    await admin.call('PUT', `/admin/cities/${city.id}`, body, 200);
    const listed = (await listAll<City>(admin, '/cities')).map(({ id }) => id);
    expect(listed).toContain(CITY_A);
    expect(listed).not.toContain(city.id);

    // So that nothing is remembered from the time when the city was on the public list.
    await stopAnalytics();
    again = await startAnalytics();
    const path = '/staff/analytics/summary';
    const ofCity = `${path}?cityId=${city.id}`;
    for (const [visitor, target] of [
      [controller.visitor, path],
      [portalAdmin.visitor, path],
      [root, ofCity],
    ] as const) {
      const answer = await visitor.get(target, 200);
      const summary = expectSchema('AnalyticsSummary', await answer.json());
      expect(summary).toMatchObject({ cityId: city.id, timezone: 'Europe/Kyiv' });
      expect(summary.current?.submitted).toBe(1);
      const { districts = [], departments = [] } = summary.breakdown ?? {};
      expect(districts.map((it) => it.name?.en)).toContain('District 1');
      expect(departments.map((it) => it.name?.en)).toContain('Road service');
    }
    const refused = await executor.visitor.get(path, 403);
    expect(await refused.json()).toMatchObject({ code: 'FORBIDDEN' });
    const unknown = await root.get(`${path}?cityId=${UNKNOWN}`, 404);
    expect(await unknown.json()).toMatchObject({ code: 'NOT_FOUND' });
  } finally {
    await city.close();
  }
});

test('stage2-threshold-state AC-06 D-02 D-11: neither a restart nor a rebuild reports a unit again', async () => {
  test.setTimeout(300_000);
  const city = await ownCity();
  try {
    await expect.poll(() => unitCount(city.id), { timeout: 20_000 }).toBe(10);
    const [resident] = await authors(1);
    if (!resident) throw new Error('No resident');
    const ids: string[] = [];
    for (const category of ['Road surfacing', 'Electrical problems']) {
      for (const index of [0, 1]) ids.push(await reportIn(city, resident, category, index));
    }
    const units: string[] = [];
    for (const id of ids) {
      await untilFact(id, 'OPEN', 1);
      units.push((await factOf(id))?.unit_id ?? '');
    }
    expect(new Set(units).size).toBe(4);
    const [first = '', second = '', third = '', fourth = ''] = units;
    /** The only complaint of its unit, so the unit goes above. The next check shows that it ran. */
    const passDeadline = async (index: number) => {
      const text = `UPDATE complaint SET due_at = now() - interval '1 second' WHERE id = $1`;
      await complaintRows(text, [ids[index]]);
      await untilWritten(units[index] ?? '', 1);
    };
    const reported = (unitIds: string[]) =>
      Promise.all(unitIds.map(async (id) => [await stateOf(id), await writtenFor(id)]));

    await passDeadline(0);
    await passDeadline(1);
    const before = await reported([first, second]);
    expect(before.map(([state]) => state)).toMatchObject([
      ...[{ is_exceeded: true }, { is_exceeded: true }],
    ]);
    await stopAnalytics();
    again = await startAnalytics();
    await passDeadline(2);
    expect(await reported([first, second])).toEqual(before);

    const three = await reported([first, second, third]);
    expect(rebuildFacts()).toContain('Facts were built again');
    await passDeadline(3);
    expect(await reported([first, second, third])).toEqual(three);
    expect(await writtenFor(fourth)).toHaveLength(1);
    await expectSent(city.id);
  } finally {
    await city.close();
  }
});
