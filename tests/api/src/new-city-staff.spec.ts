import type {
  AdminCategoryRouting,
  AdminUnit,
  AnalyticsSummary,
  ModerationPage,
  StaffAccount,
  StaffComplaintPage,
  StaffComplaintUnits,
  StaffRole,
  Unit,
} from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import { innerUrl, stackEnv } from '../stack/env.ts';
import { needAnalytics } from './fixtures/analytics.ts';
import { photoInCity, query, submitted } from './fixtures/complaints.ts';
import { inCity, listAdminUnits } from './fixtures/city-pages.ts';
import { expectHidden, inner, prepared } from './fixtures/hidden-city.ts';
import { emailsTo } from './fixtures/mail.ts';
import { inGeo, serveData } from './fixtures/map-update.ts';
import { accountId } from './fixtures/media.ts';
import { changed } from './fixtures/new-city.ts';
import {
  accountOf,
  CITY_A,
  enrol,
  expectNoEmailTo,
  listAll,
  newAddress,
  pendingRequest,
  requestAccess,
  rootVisitor,
  setFirstPassword,
  signedInResident,
  STAFF_PASSWORD,
  unitsOf,
} from './fixtures/people.ts';
import { card, done, member, UNKNOWN, unitNamed, waiting } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import {
  catalogHold,
  closeAll,
  fullData,
  holding,
  moved,
  newMapCity,
  publishMap,
} from './fixtures/waiting-city.ts';
import { expectSchema } from './openapi.ts';

/**
 * stage3-new-city-staff. W has its first map and is not opened, N has no map, and D was open and is
 * disabled. One after another: one map update runs at a time on the platform, and the tests follow
 * W up to its opening. identity-service remembers names and marks for 5 minutes, and a save for a
 * city ends that, so nothing here waits for a mark to go.
 */
test.describe.configure({ mode: 'serial', timeout: 180_000 });

/** The stack synchronises every second. */
const SOON = { timeout: 30_000, intervals: [300] };
const made: string[] = [];
const edition = fullData();
let admin: Visitor;
let root: Visitor;
let guest: Visitor;
let W: { id: string; relation: number };
let N: { id: string };
let D: { id: string };
let controllerOfD: Visitor;
let endAnalytics: (() => Promise<void>) | undefined;

interface Person {
  readonly id: string;
  readonly email: string;
  readonly visitor: Visitor;
}
let executor: Person;
let controller: Person;
let portalAdmin: Person;

const NO_FIGURES = {
  ...{ submitted: 0, closed: 0, rejected: 0, onTime: 0, reopened: 0, resolutionSeconds: 0 },
};

const { holdCatalogRow, letGo } = catalogHold();
const identity = holding(() => stackEnv().IDENTITY_DATABASE_URL);
const inIdentity = <T extends object>(text: string, values: unknown[]) =>
  query<T & Record<string, unknown>>(stackEnv().IDENTITY_DATABASE_URL, text, values);

const statusOf = async (path: string, by = guest) => (await by.get(path)).status();
const unitsIn = (id: string) => listAdminUnits(admin, id);
const activeIn = async (id: string) => (await unitsIn(id)).filter((unit) => unit.districtActive);

const roleAt = (id: string) => `/staff/accounts/${id}/role`;
const give = (by: Visitor, id: string, body: object, expected: number) =>
  by.call('PUT', roleAt(id), body, expected);
const executorOf = (...units: readonly { readonly id: string }[]) => ({
  ...{ role: 'EXECUTOR', cityId: W.id },
  unitIds: units.map(({ id }) => id),
});
/** Everything that a refused change must leave as it was. */
const savedOf = (id: string) =>
  inIdentity(
    `SELECT to_jsonb(s) AS staff,
       (SELECT jsonb_agg(r ORDER BY r.unit_id) FROM staff_role r WHERE r.staff_id = s.id) AS roles,
       (SELECT count(*)::int FROM staff_audit_log a WHERE a.subject_id = s.id) AS audit,
       (SELECT count(*)::int FROM outbox o WHERE o::text LIKE '%' || s.id || '%') AS events
     FROM staff s WHERE id = $1`,
    [id],
  );
async function refused(by: Visitor, id: string, body: object, status: number): Promise<unknown> {
  const before = await savedOf(id);
  const answer = await give(by, id, body, status);
  expect(await savedOf(id)).toEqual(before);
  return answer.json();
}
const invalid = (field: string) => ({
  ...{ code: 'VALIDATION_FAILED', errors: [{ field, reason: 'INVALID' }] },
});
const meOf = async (visitor: Visitor) =>
  expectSchema('StaffMe', await (await visitor.get('/staff/me', 200)).json());
const accountsFor = (visitor: Visitor) => listAll<StaffAccount>(visitor, '/staff/accounts');
const accountNow = async (id: string) =>
  (await accountsFor(root)).find((account) => account.id === id)!;

test.beforeAll(async () => {
  test.setTimeout(240_000);
  endAnalytics = await needAnalytics();
  [admin, root] = await Promise.all([rootVisitor('adminPanel'), rootVisitor()]);
  guest = await Visitor.open();
  N = await newMapCity(admin, made, fullData());
  D = await newMapCity(admin, made, fullData());
  await publishMap(admin, D.id);
  await changed(admin, D.id, { enabled: true });
  await expect.poll(() => statusOf(`/cities/${D.id}/units`), SOON).toBe(200);
  controllerOfD = (await member(root, 'CONTROLLER', { cityId: D.id })).visitor;
  await changed(admin, D.id, { enabled: false });
  await expect.poll(() => statusOf(`/cities/${D.id}/units`), SOON).toBe(404);

  W = await newMapCity(admin, made, edition);
  await publishMap(admin, W.id);
  await expect.poll(() => statusOf(inCity(W.id, 'categories'), admin), SOON).toBe(200);
});
test.afterEach(async () => {
  await Promise.all([letGo(), identity.letGo()]);
});
test.afterAll(async () => {
  await endAnalytics?.();
  await closeAll(admin, made);
});

test('stage3-new-city-staff AC-03 AC-04 ADM-01 STF-01 D-01 D-04: nobody outside the staff service learns of a city that waits', async () => {
  const [unit] = await unitsIn(W.id);
  const addresses: string[] = [];
  for (const role of ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN'] as const) {
    const answers = [];
    for (const cityId of [W.id, UNKNOWN]) {
      const visitor = await Visitor.open('servicePortal');
      const email = newAddress('staff');
      addresses.push(email);
      const answer = await visitor.post('/staff/access-requests', {
        ...{ name: 'Petro Koval', role, locale: 'uk', cityId, email },
        ...(role === 'EXECUTOR' && { unitIds: [unit!.id] }),
      });
      const { code, errors } = (await answer.json()) as { code: string; errors: unknown };
      answers.push({ status: answer.status(), code, errors });
    }
    expect(answers[0], role).toMatchObject({ status: 400, ...invalid('cityId') });
    expect(answers[0], role).toEqual(answers[1]);
  }
  const rows = await inIdentity('SELECT 1 FROM access_request WHERE email = ANY($1)', [addresses]);
  expect(rows).toEqual([]);
  await expectNoEmailTo(addresses[0]!);
  for (const address of addresses) expect(await emailsTo(address)).toEqual([]);

  await expectHidden(guest, W.id);
  const env = stackEnv();
  const listed = (await prepared(env.GEO_IDENTITY_TOKEN)).map(({ id }) => id);
  expect(listed).toContain(W.id);
  for (const { id } of [N, D]) expect(listed).not.toContain(id);

  const read = async (cityId: string, token: string) => {
    const answer = await fetch(`${innerUrl('catalog')}/internal/cities/${cityId}/units`, {
      headers: { 'x-msrp-service-token': token },
    });
    const { items = [] } = (await answer.json()) as { items?: { active: boolean }[] };
    return { status: answer.status, active: items.map(({ active }) => active) };
  };
  const own = env.CATALOG_IDENTITY_TOKEN;
  expect(await read(W.id, own)).toEqual({ status: 200, active: Array(10).fill(true) });
  expect((await read(N.id, own)).status).toBe(404);
  for (const token of [env.CATALOG_COMPLAINT_TOKEN, env.CATALOG_NOTIFICATION_TOKEN]) {
    expect((await read(W.id, token)).status).toBe(404);
    expect((await read(CITY_A, token)).status).toBe(200);
  }
  expect(await read(D.id, own)).toEqual({ status: 200, active: Array(10).fill(false) });
  const ofD = new Map((await inner(D.id)).map(({ read: name, status }) => [name, status]));
  expect([ofD.get('units'), ofD.get('filters')]).toEqual([200, 200]);
});

test('stage3-new-city-staff AC-01 STF-02 STF-03 ADM-01 D-01: requests of an open city are approved into the one that waits', async () => {
  const [unit] = await unitsIn(W.id);
  const approved = async (role: StaffRole): Promise<Person> => {
    const email = await requestAccess({ role, cityId: CITY_A });
    const visitor = await Visitor.open('servicePortal');
    await visitor.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 401);
    const request = await pendingRequest(root, email);
    expect(request.city?.id).toBe(CITY_A);
    const unitIds = role === 'EXECUTOR' ? [unit!.id] : [];
    const body = { decision: 'APPROVE', role, cityId: W.id, unitIds };
    const answer = await root.post(`/staff/access-requests/${request.id}/decision`, body, 200);
    const shown = expectSchema('AccessRequest', await answer.json());
    const scope = {
      ...{ role, city: { id: W.id, enabled: false, awaitsOpening: true } },
      units: unitIds.map((id) => ({ id, state: 'ACTIVE' })),
    };
    expect(shown).toMatchObject({ status: 'APPROVED', ...scope });
    const account = await accountOf(root, email);
    expect(account).toMatchObject(scope);

    const [saved] = await inIdentity<{ audit: number; events: number }>(
      `SELECT
         (SELECT count(*)::int FROM staff_audit_log
          WHERE subject_id = $1 AND action = 'APPROVE') AS audit,
         (SELECT count(*)::int FROM outbox
          WHERE type = 'staff.access-decided.v1' AND outbox::text LIKE '%' || $1 || '%') AS events`,
      [request.id],
    );
    expect(saved).toEqual({ audit: 1, events: 1 });
    // The link comes with the email about the approval.
    await setFirstPassword(email);
    const person = await enrol(email, STAFF_PASSWORD);
    expect(await accountId(person.visitor, 'staff')).toBe(account.id);
    return { id: account.id, email, visitor: person.visitor };
  };
  executor = await approved('EXECUTOR');
  controller = await approved('CONTROLLER');
  portalAdmin = await approved('PORTAL_ADMIN');
});

test('stage3-new-city-counts AC-08 (the answers) ADM-01 D-05: a platform admin reads what the numbers of the opening are made from', async () => {
  const path = `/admin/cities/${W.id}/routing-rules`;
  const routing = await listAll<AdminCategoryRouting>(root, path);
  const units = routing
    .filter(({ enabled }) => enabled)
    .flatMap(({ rules }) => rules.flatMap(({ unit }) => (unit?.active ? [unit.id] : [])));
  const account = (await accountsFor(root)).find(({ id }) => id === executor.id);
  expect(account).toMatchObject({ role: 'EXECUTOR', status: 'ACTIVE' });
  const [held] = account!.units;
  expect(held).toBeDefined();
  expect(units).toContain(held!.id);
});

test('stage3-new-city-staff AC-02 ROLE-02 STF-03 D-02: before the opening only a platform admin gives roles there', async () => {
  const [first, second, third] = await unitsIn(W.id);
  const forbidden = { code: 'FORBIDDEN' };
  const ofCityA = await member(root, 'PORTAL_ADMIN');
  for (const by of [portalAdmin.visitor, ofCityA.visitor, controller.visitor]) {
    expect(await refused(by, controller.id, executorOf(first!), 403)).toMatchObject(forbidden);
    expect(await refused(by, executor.id, executorOf(second!), 403)).toMatchObject(forbidden);
  }

  const listed = (await accountsFor(portalAdmin.visitor)).map(({ id }) => id);
  expect(listed.toSorted()).toEqual([executor.id, controller.id].toSorted());
  for (const action of ['block', 'unblock', '2fa-reset']) {
    await portalAdmin.visitor.post(`/staff/accounts/${executor.id}/${action}`, {}, 200);
  }
  const { visitor } = await enrol(executor.email, STAFF_PASSWORD);
  executor = { ...executor, visitor };

  // The one who decides loses the right while the change waits for its turn.
  const other = await member(root, 'PLATFORM_ADMIN');
  await give(other.visitor, executor.id, executorOf(first!, second!), 200);
  const before = await savedOf(executor.id);
  await identity.hold(`SELECT pg_advisory_xact_lock(hashtextextended('platform-admins', 0))`);
  const pending = other.visitor.call('PUT', roleAt(executor.id), executorOf(third!));
  await expect
    .poll(
      async () =>
        (
          await inIdentity(
            `SELECT 1 FROM pg_locks l JOIN pg_database d ON d.oid = l.database
             WHERE d.datname = current_database() AND l.locktype = 'advisory' AND NOT l.granted`,
            [],
          )
        ).length,
      SOON,
    )
    .toBe(1);
  await inIdentity(
    `UPDATE staff_role SET role = 'PORTAL_ADMIN', city_id = $2 WHERE staff_id = $1`,
    [...[other.id, W.id]],
  );
  await identity.letGo();
  const answer = await pending;
  expect([answer.status(), await answer.json()]).toMatchObject([403, forbidden]);
  expect(await savedOf(executor.id)).toEqual(before);
});

test('stage3-new-city-staff AC-05 STF-03 STF-06 D-03 D-07: a person is moved into the city, and what cannot be saved is refused', async () => {
  const unitOfA = await unitNamed('Road');
  const mover = await member(root, 'EXECUTOR', { units: [unitOfA] });
  const { visitor: author } = await signedInResident();
  const complaintId = await waiting(author, unitOfA);
  await done(mover, complaintId, 'take');
  expect(await card({ visitor: root }, complaintId)).toMatchObject({ status: 'IN_PROGRESS' });
  const [unit] = await unitsIn(W.id);
  await give(root, mover.id, executorOf(unit!), 200);
  await expect
    .poll(async () => (await card({ visitor: root }, complaintId)).status, SOON)
    .toBe('OPEN');
  expect(await card({ visitor: root }, complaintId)).toMatchObject({ assigned: 'NONE' });
  expect(await accountNow(mover.id)).toMatchObject({
    ...{ role: 'EXECUTOR', city: { id: W.id, awaitsOpening: true } },
    units: [{ id: unit!.id, state: 'ACTIVE' }],
  });

  for (const { id: cityId } of [N, D]) {
    for (const role of ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN']) {
      const body = { role, cityId, ...(role === 'EXECUTOR' && { unitIds: [unit!.id] }) };
      expect(await refused(root, executor.id, body, 400)).toMatchObject(invalid('cityId'));
    }
  }
  expect(await refused(root, executor.id, executorOf(unitOfA), 400)).toMatchObject(
    invalid('unitIds'),
  );
});

test('stage3-new-city-staff AC-08 ADM-01 D-04 D-05: staff sign in before the opening, and see nothing of other cities', async () => {
  const people = [executor, controller, portalAdmin].map(({ visitor }) => visitor);
  for (const visitor of people) {
    expect((await meOf(visitor)).city).toMatchObject({
      ...{ id: W.id, enabled: false, awaitsOpening: true },
    });
  }
  const own = (await meOf(executor.visitor)).units;
  expect(own.length).toBeGreaterThan(0);
  for (const { name, state } of own) {
    expect(state).toBe('ACTIVE');
    expect(name?.uk).toMatch(/^.+, .+$/);
  }
  const ofD = (await meOf(controllerOfD)).city;
  expect(ofD).toMatchObject({ id: D.id, enabled: false });
  expect(ofD).not.toHaveProperty('awaitsOpening');

  const { visitor: author } = await signedInResident();
  const elsewhere = (await submitted(author)).id;
  await card({ visitor: root }, elsewhere);
  for (const visitor of people) {
    const { items } = await visitor.json<StaffComplaintPage>(visitor.get('/staff/complaints', 200));
    expect(items).toEqual([]);
    expect(
      await visitor.json<StaffComplaintUnits>(visitor.get('/staff/complaints/units', 200)),
    ).toEqual({ items: [], categories: [], districts: [] });
    const codes = [];
    for (const id of [elsewhere, UNKNOWN]) {
      const answer = await visitor.get(`/staff/complaints/${id}`, 404);
      codes.push(((await answer.json()) as { code: string }).code);
    }
    expect(codes[0]).toBe(codes[1]);
  }
  const { visitor: portal } = portalAdmin;
  for (const path of ['/staff/complaints?unrouted=true', '/staff/moderation']) {
    const { items } = await portal.json<ModerationPage>(portal.get(path, 200));
    expect(items).toEqual([]);
  }
  for (const visitor of [controller.visitor, portal]) {
    const summary = await visitor.json<AnalyticsSummary>(
      visitor.get('/staff/analytics/summary', 200),
    );
    expect(summary).toMatchObject({
      ...{ cityId: W.id, breakdown: null, current: NO_FIGURES, previous: NO_FIGURES },
      overdueNow: { active: 0, overdue: 0 },
    });
  }
  const shown = await accountNow(executor.id);
  expect(shown.units.map(({ id, name }) => [id, name])).toEqual(
    own.map(({ id, name }) => [id, name]),
  );
});

test('stage3-new-city-staff AC-07 AC-02 ADM-04 ADM-06 D-02 D-05: roles outlast a second map and the opening', async () => {
  const [west, east] = edition.districts;
  const named = (units: readonly AdminUnit[], name: string) =>
    units.filter((unit) => unit.districtName.uk === name);
  const before = await unitsIn(W.id);
  const [inWest, inEast] = [west, east].map((it) => named(before, it!.tags!.name!)[0]!);
  await give(root, executor.id, executorOf(inWest!, inEast!), 200);

  // East is gone, and there is another district on other ground.
  const third = { ...moved(east!), tags: { ...east!.tags, name: 'Новий район' } };
  await serveData(W.relation, {
    ...edition,
    districts: [west!, third],
    buildings: {
      [west!.id]: edition.buildings[west!.id]!,
      [third.id]: edition.buildings[east!.id]!.map(moved),
    },
  });
  await publishMap(admin, W.id);
  await expect.poll(async () => (await unitsIn(W.id)).length, SOON).toBe(15);
  const added = named(await activeIn(W.id), 'Новий район');
  expect(added).toHaveLength(5);

  const stateOf = async (id: string) =>
    (await accountNow(executor.id)).units.find((unit) => unit.id === id)?.state;
  await expect.poll(() => stateOf(inEast!.id), SOON).toBe('INACTIVE');
  expect(await stateOf(inWest!.id)).toBe('ACTIVE');
  await give(root, executor.id, executorOf(inWest!, inEast!, added[0]!), 200);
  expect(await refused(root, controller.id, executorOf(inEast!), 400)).toMatchObject(
    invalid('unitIds'),
  );

  /** Names and states of a city change with the opening; the roles do not. */
  const rolesNow = async () =>
    (await accountsFor(root))
      .filter(({ city }) => city?.id === W.id)
      .map(({ id, role, units }) => ({ id, role, units: units.map((unit) => unit.id).toSorted() }))
      .toSorted((a, b) => a.id.localeCompare(b.id));
  const roles = await rolesNow();
  expect(roles.length).toBeGreaterThanOrEqual(4);

  await holdCatalogRow(W.id);
  await changed(admin, W.id, { enabled: true });
  // The catalog has heard of the opening and cannot note it yet.
  const held = `SELECT 1 FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock'`;
  await expect
    .poll(async () => (await query(stackEnv().CATALOG_DATABASE_URL, held, [])).length, SOON)
    .toBeGreaterThan(0);
  expect(await statusOf(`/cities/${W.id}/districts`)).toBe(200);
  expect(await statusOf(`/cities/${W.id}/units`)).toBe(404);
  const wanted = executorOf(inWest!, inEast!, added[0]!, added[1]!);
  await give(root, executor.id, wanted, 200);
  await letGo();
  await expect.poll(() => statusOf(`/cities/${W.id}/units`), SOON).toBe(200);
  expect(await rolesNow()).toEqual(
    roles.map((it) => (it.id === executor.id ? { ...it, units: wanted.unitIds.toSorted() } : it)),
  );

  // Now the portal admin of the city gives roles there.
  await give(portalAdmin.visitor, executor.id, executorOf(...added), 200);
  const [house] = await inGeo<{ id: string }>(
    `SELECT id FROM geo_object WHERE city_id = $1 AND type = 'BUILDING' AND district_id = $2
     ORDER BY id LIMIT 1`,
    [W.id, added[0]!.districtId],
  );
  const { visitor: author } = await signedInResident();
  const ofCity = (await unitsOf(W.id)).map(({ id }: Unit) => id);
  expect(ofCity).toEqual(expect.arrayContaining(added.map(({ id }) => id)));
  const mediaIds = [await photoInCity(author, W.id, await photo('png', 80, 60))];
  const { id: complaintId } = await submitted(author, {
    ...{ cityId: W.id, objectId: house!.id, mediaIds },
  });
  const shown = await card({ visitor: root }, complaintId);
  expect(added.map(({ id }) => id)).toContain(shown.unit?.id);
  await expect
    .poll(() => statusOf(`/staff/complaints/${complaintId}`, executor.visitor), SOON)
    .toBe(200);
  await done(executor, complaintId, 'take');
  expect(await card({ visitor: root }, complaintId)).toMatchObject({ status: 'IN_PROGRESS' });
});
