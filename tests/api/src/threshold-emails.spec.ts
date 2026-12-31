import { randomUUID } from 'node:crypto';
import type { AdminDepartment } from '@msrp/contracts';
import { url } from '../stack/env.ts';
import { linksIn, newestEmail } from './fixtures/mail.ts';
import { accountId } from './fixtures/media.ts';
import { ownCity, renameDistrict, showDistrict, type OwnCity } from './fixtures/own-city.ts';
import { rootVisitor, signedInResident } from './fixtures/people.ts';
import { member, UNKNOWN, unitNamed } from './fixtures/staff-work.ts';
import { apply, partsOf, submitAndClose, type Parts } from './fixtures/statistics.ts';
import { expect, test } from './fixtures/test.ts';
import {
  alertsTo,
  askControllers,
  deliveriesOf,
  eventsOf,
  linesAbout,
  noticesOf,
  PATIENCE,
  person,
  publishAlert,
  unitsFor,
  untilAlerts,
  untilExpanded,
  type Person,
} from './fixtures/threshold-emails.ts';
import { UnitComplaints } from './fixtures/thresholds.ts';
import type { Visitor } from './fixtures/visitor.ts';

/**
 * One after another, in cities of their own. "No email" is said only when the recipients of the
 * event are written, or after a later email of the same city has arrived: there is one sender.
 */
test.describe.configure({ mode: 'serial', timeout: 240_000 });

const U = { uk: 'Дороги, Північний', en: 'Roads, North' };
let admin: Visitor;
let [city, other, lonely]: (OwnCity | undefined)[] = [];
let parts: Parts;
let u: UnitComplaints;
let c1: Person;
let c2: Person;
/** Staff who get no email about city A, by who they are. */
let others: Record<string, Person>;
const idOf = (own: OwnCity | undefined) => own?.id ?? '';
const complaintsOf = (department: keyof Parts['departments'], district: 'North' | 'South') => {
  const districtId = parts.districts[district];
  const unitId = parts.unit(parts.departments[department], districtId);
  return new UnitComplaints({ cityId: idOf(city), districtId, unitId });
};

test.beforeAll(async ({ root }) => {
  [admin, city, other, lonely] = await Promise.all([
    rootVisitor('adminPanel'),
    ownCity(),
    ownCity(),
    ownCity(),
  ]);
  const cityId = city.id;
  parts = await partsOf(city);
  u = complaintsOf('Roads', 'North');
  const { unitId } = u.place;
  await renameDistrict(parts.districts.North, { uk: 'Північний', en: 'North' });
  const departments = await admin.json<{ items: AdminDepartment[] }>(
    admin.get(`/admin/cities/${cityId}/departments`, 200),
  );
  const roads = departments.items.find(({ id }) => id === parts.departments.Roads);
  const name = { uk: 'Дороги', en: 'Roads' };
  const path = `/admin/departments/${parts.departments.Roads}`;
  await admin.call('PUT', path, { name, version: roads?.version }, 200);
  await expect
    .poll(async () => (await unitsFor(cityId)).find(({ id }) => id === unitId)?.name, PATIENCE)
    .toEqual(U);

  // Before the first crossing: who comes later gets nothing about it.
  const controller = { role: 'CONTROLLER', cityId } as const;
  const [first, second, blocked, unproven, executor, portalAdmin, elsewhere] = await Promise.all([
    person(root, controller),
    person(root, { ...controller, locale: 'en' }),
    person(root, controller),
    person(root, controller, { hasPassword: false }),
    person(root, { role: 'EXECUTOR', cityId, unitIds: [unitId] }),
    person(root, { role: 'PORTAL_ADMIN', cityId }),
    person(root, { role: 'CONTROLLER', cityId: other.id }),
  ]);
  await root.post(`/staff/accounts/${blocked.id}/block`, {}, 200);
  [c1, c2] = [first, second];
  others = { blocked, unproven, executor, portalAdmin, elsewhere };
});
test.afterAll(async () => {
  for (const own of [city, other, lonely]) await own?.close();
});

test('stage2-threshold-email AC-02 (the reads) NOT-04 D-01 D-04: only active controllers with a password, and only in their city', async ({
  root,
}) => {
  const list = await askControllers(`${idOf(city)}/controllers`);
  expect(list.status).toBe(200);
  expect(list.headers.get('cache-control')).toBe('no-store');
  const body = (await list.json()) as { staffIds: string[] };
  expect(body).toEqual({ staffIds: expect.any(Array) as string[] });
  expect(body.staffIds.sort()).toEqual([c1.id, c2.id].sort());
  const empty = await askControllers(`${idOf(lonely)}/controllers`);
  expect([empty.status, await empty.json()]).toEqual([200, { staffIds: [] }]);

  const contact = (id: string, cityId = idOf(city)) =>
    askControllers(`${cityId}/controllers/${id}/contact`);
  for (const [{ id, email }, locale] of [
    [c1, 'uk'],
    [c2, 'en'],
  ] as const) {
    const answer = await contact(id);
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual({ email, locale });
  }
  const { visitor: resident } = await signedInResident();
  const nobody = {
    ...Object.fromEntries(Object.entries(others).map(([who, { id }]) => [who, id])),
    'platform admin': await accountId(root, 'staff'),
    resident: await accountId(resident, 'resident'),
    unknown: UNKNOWN,
  };
  for (const [who, id] of Object.entries(nobody)) {
    const answer = await contact(id);
    expect(answer.status, who).toBe(410);
    expect(await answer.text(), who).not.toContain('@');
  }
  // The person is a controller, but of the other city only.
  expect((await contact(others.elsewhere?.id ?? '', idOf(other))).status).toBe(200);
  expect((await contact(c1.id, idOf(other))).status).toBe(410);
  for (const wrong of ['x/controllers', `x/controllers/${c1.id}/contact`]) {
    expect((await askControllers(wrong)).status, wrong).toBe(400);
  }
  expect((await contact('x')).status).toBe(400);
});

test('stage2-threshold-email AC-01 AC-02 AC-03 ANL-05 NOT-04 NOT-08 NOT-06 API-21: each controller gets one email in their language', async () => {
  await apply(u.add(4));
  await apply([u.overdue(0)]);
  for (const [to, locale, texts] of [
    [
      c1,
      'uk',
      [
        `Перевищено поріг прострочення: ${U.uk}`,
        `Підрозділ: ${U.uk}\nПрострочено серед активних: 25,0% (1 з 4)\nПоріг: 20%`,
      ],
    ],
    [
      c2,
      'en',
      [
        `Overdue threshold exceeded: ${U.en}`,
        `Unit: ${U.en}\nOverdue among active: 25.0% (1 of 4)\nThreshold: 20%`,
      ],
    ],
  ] as const) {
    const [email] = await untilAlerts(to, 1);
    expect(email?.Subject).toBe(texts[0]);
    const text = email?.Text.replaceAll('\r\n', '\n') ?? '';
    expect(text).toContain(`\n${texts[1]}\n`);
    expect(email && linksIn(email)).toEqual([`${url('servicePortal')}/statistics`]);
    expect(email?.HTML).toContain(`<html lang="${locale}">`);
    for (const { id, email: address, name } of [c1, c2, ...Object.values(others)]) {
      for (const value of [id, address, name, u.place.unitId, u.place.cityId]) {
        expect(text.includes(value) || email?.HTML.includes(value)).toBe(false);
      }
    }
  }
  const [event] = await eventsOf(idOf(city));
  const sent = await deliveriesOf(event?.eventId ?? '');
  expect(sent.map(({ status, staff_id }) => [status, staff_id])).toEqual([
    ['SENT', null],
    ['SENT', null],
  ]);
  const given = linesAbout(event?.eventId ?? '').filter(({ level }) => level === 'info');
  expect(given).toEqual([
    {
      ...{ service: 'notification-service', level: 'info', eventId: event?.eventId },
      ...{ message: 'threshold email given to its recipients', cityId: idOf(city), recipients: 2 },
      correlationId: expect.any(String) as unknown,
    },
  ]);

  const later = complaintsOf('Lighting', 'North');
  await apply(later.add(1));
  await apply([later.overdue(0)]);
  await Promise.all([untilAlerts(c1, 2), untilAlerts(c2, 2)]);
  for (const [who, someone] of Object.entries(others)) {
    expect(await alertsTo(someone), who).toEqual([]);
  }
});

test('stage2-threshold-email AC-01 (again) ANL-05 NOT-07: nothing for a second complaint or a repeated event, one more after it was normal', async () => {
  const [event] = await eventsOf(idOf(city));
  if (!event) throw new Error('There was no event');
  await apply([u.overdue(1)]);
  await publishAlert(event);
  await apply([u.closed(0), u.closed(1)]);
  const states = async () =>
    (await eventsOf(idOf(city))).filter((it) => it.unitId === event.unitId);
  // The rise is noticed only when a check has seen the unit normal in between.
  const normal = complaintsOf('Lighting', 'South');
  await apply(normal.add(1));
  await apply([normal.overdue(0)]);
  await Promise.all([untilAlerts(c1, 3), untilAlerts(c2, 3)]);
  expect(await states()).toHaveLength(1);
  expect(await alertsTo(c1, U.uk)).toHaveLength(1);

  await apply([u.overdue(2)]);
  await Promise.all([untilAlerts(c1, 2, U.uk), untilAlerts(c2, 2, U.en)]);
  const both = await states();
  expect(both).toHaveLength(2);
  const notices = (await noticesOf(idOf(city))).filter((it) => it.unit_id === event.unitId);
  expect(notices.map((it) => it.event_id).sort()).toEqual(both.map((it) => it.eventId).sort());
  for (const { eventId } of both) expect(await deliveriesOf(eventId)).toHaveLength(2);
  expect(await alertsTo(c1)).toHaveLength(4);
});

test('stage2-threshold-email AC-06 (a) D-05 D-11: a city without a controller gets no email, and none later', async ({
  root,
}) => {
  const cityId = idOf(lonely);
  await partsOf(lonely!);
  const [one, two] = await unitsFor(cityId);
  const first = { eventId: randomUUID(), cityId, unitId: one?.id ?? '' };
  await publishAlert(first);
  await untilExpanded(cityId, first.eventId);
  await expect.poll(() => linesAbout(first.eventId).length).toBe(1);
  expect(linesAbout(first.eventId)).toMatchObject([
    { level: 'info', message: 'threshold email given to its recipients', recipients: 0 },
  ]);
  const late = await person(root, { role: 'CONTROLLER', cityId });
  await publishAlert({ eventId: randomUUID(), cityId, unitId: two?.id ?? '' });
  const [email] = await untilAlerts(late, 1);
  expect(email?.Subject).toBe(`Перевищено поріг прострочення: ${two?.name.uk}`);
  expect(await deliveriesOf(first.eventId)).toEqual([]);
});

test('stage2-threshold-email AC-06 (b) AC-08 AC-05 (a hidden district) NFR-06 NOT-07 D-12: an alert that fails holds up no other email', async ({
  root,
}) => {
  const cityId = idOf(city);
  const failing = { eventId: randomUUID(), cityId, unitId: UNKNOWN };
  await publishAlert(failing);
  await untilExpanded(cityId, failing.eventId);
  const waiting = async () =>
    (await deliveriesOf(failing.eventId)).map((it) => [it.status, it.last_error_code]);
  const unknown = ['PENDING', 'UNKNOWN_UNIT'];
  await expect.poll(waiting, PATIENCE).toEqual([unknown, unknown]);
  expect(linesAbout(failing.eventId).filter(({ level }) => level === 'warn')).toContainEqual(
    expect.objectContaining({
      ...{ message: 'threshold email not sent, will retry', code: 'UNKNOWN_UNIT', attempts: 1 },
    }),
  );

  const [author, executor] = await Promise.all([
    signedInResident(),
    member(root, 'EXECUTOR', { units: [await unitNamed('Road')] }),
  ]);
  const { statuses } = await submitAndClose(author.visitor, executor, 'Repaired');
  expect(statuses).toEqual([201, 200, 200]);
  expect((await newestEmail(author.email, 3)).Subject).toMatch(/^Ваше звернення № \d+ вирішено$/);
  await author.visitor.post('/auth/password/forgot', { email: author.email }, 202);
  expect((await newestEmail(author.email, 4)).Subject).toBe('Відновлення пароля');
  expect(await waiting()).toEqual([unknown, unknown]);

  const hidden = complaintsOf('Parks', 'South').place;
  await showDistrict(hidden.districtId, false);
  const seen = async () => (await unitsFor(cityId)).find(({ id }) => id === hidden.unitId);
  await expect.poll(async () => (await seen())?.active, PATIENCE).toBe(false);
  await publishAlert({ eventId: randomUUID(), cityId, unitId: hidden.unitId });
  await untilAlerts(c1, 1, (await seen())?.name.uk);
  // Neither the failing one nor anything else came with an ID in place of a name.
  for (const { Subject } of await alertsTo(c1)) expect(Subject).not.toContain(UNKNOWN);
  expect(await alertsTo(c1)).toHaveLength(5);
});

test('stage2-threshold-email AC-NFR-01 ANL-07: rows and log lines of these emails name nobody and no unit', async () => {
  const notices = [...(await noticesOf(idOf(city))), ...(await noticesOf(idOf(lonely)))];
  expect(notices.length).toBeGreaterThanOrEqual(7);
  const deliveries = (
    await Promise.all(notices.map(({ event_id }) => deliveriesOf(event_id)))
  ).flat();
  const over = deliveries.filter(({ status }) => status !== 'PENDING');
  expect(over.length).toBeGreaterThanOrEqual(11);
  expect(over.filter(({ staff_id }) => staff_id !== null)).toEqual([]);
  const people = [c1, c2, ...Object.values(others)];
  const names = ['@', 'Дороги', 'Північний', 'Roads', ...people.map(({ name }) => name)];
  const lines = notices.flatMap(({ event_id }) => linesAbout(event_id));
  expect(lines.length).toBeGreaterThanOrEqual(8);
  const stored = JSON.stringify([notices, deliveries]);
  // The paths of the program in an error can hold an "@", so addresses are looked for in whole.
  const logged = JSON.stringify(lines);
  for (const value of names) expect(stored.includes(value), value).toBe(false);
  for (const value of [...names.slice(1), 'example.test', ...people.map(({ id }) => id)]) {
    expect(logged.includes(value), value).toBe(false);
  }
  const common = ['service', 'level', 'message', 'eventId', 'correlationId'];
  const extra: Record<string, string[]> = {
    'threshold email given to its recipients': ['cityId', 'recipients'],
    'threshold email not sent, will retry': ['deliveryId', 'attempts', 'code', 'error'],
  };
  for (const line of lines) {
    const keys = [...common, ...(extra[String(line.message)] ?? [])].sort();
    expect(Object.keys(line).sort()).toEqual(keys);
  }
});
