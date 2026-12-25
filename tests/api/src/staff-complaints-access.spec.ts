import { CITY_A, CITY_B } from './fixtures/people.ts';
import {
  authors,
  card,
  done,
  member,
  placeOf,
  send,
  STAFF_ACTIONS,
  stored,
  UNKNOWN,
  unitNamed,
  waiting,
  type Member,
  type StaffAction,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

test('AC-01 ROLE-02: a guest and a resident reach no staff route', async () => {
  const unit = await unitNamed('Road');
  const [author] = await authors(1);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, unit);
  const before = await stored(id);
  for (const visitor of [await Visitor.open('servicePortal'), author]) {
    for (const path of ['', '?unrouted=true', '/units', `/${id}`]) {
      const refused = await visitor.get(`/staff/complaints${path}`, 401);
      expect(await refused.json()).toMatchObject({ code: 'UNAUTHENTICATED' });
    }
    for (const action of STAFF_ACTIONS) await send({ visitor }, id, action, { version: 1 }, 401);
  }
  expect(await stored(id)).toEqual(before);
});

test('AC-03 ROLE-02, ROLE-03: outside the unit or city it looks unknown', async ({ root }) => {
  test.setTimeout(180_000);
  const [road, electrical, inB] = await Promise.all([
    unitNamed('Road'),
    unitNamed('Electrical'),
    unitNamed('Road', CITY_B),
  ]);
  const [ex1, ex3, exB, paB, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'EXECUTOR', { units: [electrical] }),
    member(root, 'EXECUTOR', { units: [inB], cityId: CITY_B }),
    member(root, 'PORTAL_ADMIN', { cityId: CITY_B }),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, road);
  const place = await placeOf(electrical);
  const bodies: Record<StaffAction, object> = {
    take: {},
    release: { comment: 'x' },
    transfer: {
      ...{ categoryId: place.categoryId, districtId: electrical.districtId, comment: 'x' },
    },
    reject: { reason: 'SPAM', comment: 'x' },
    close: { evidenceMediaIds: [UNKNOWN] },
  };
  const before = await stored(id);
  /** Without the ID of the request, which is always new. */
  const body = async (answer: ReturnType<typeof send>) => ({
    ...((await (await answer).json()) as object),
    correlationId: null,
  });
  const everyAction = STAFF_ACTIONS.filter((it) => it !== 'take' && it !== 'close');
  const people: [Member, readonly StaffAction[]][] = [
    [ex3, STAFF_ACTIONS],
    [exB, STAFF_ACTIONS],
    [paB, everyAction],
  ];
  for (const [person, actions] of people) {
    const read = (it: string) => person.visitor.get(`/staff/complaints/${it}`, 404);
    const unknown = await body(read(UNKNOWN));
    expect(unknown).toMatchObject({ code: 'NOT_FOUND' });
    expect(await body(read(id))).toEqual(unknown);
    for (const action of actions) {
      const answers = [id, UNKNOWN].map((it) =>
        body(send(person, it, action, { version: 1, ...bodies[action] }, 404)),
      );
      const [real, invented] = await Promise.all(answers);
      expect(real, action).toEqual(invented);
    }
  }
  expect(await stored(id)).toEqual(before);
  // The one it belongs to does see it and may take it.
  expect((await card(ex1, id)).actions).toContain('take');
  await done(ex1, id, 'take');
});

test('AC-05 ROLE-02, ROLE-04: a wrong body and a request of another site', async ({ root }) => {
  const unit = await unitNamed('Road');
  const [ex1, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, unit);
  const before = await stored(id);
  await send(ex1, id, 'take', {}, 400);
  await send(ex1, id, 'take', { version: 1, assigneeId: ex1.id }, 400);
  for (const [header, value] of [
    ['x-msrp-csrf', ''],
    ['origin', 'https://evil.example'],
  ] as const) {
    const path = `/staff/complaints/${id}/take`;
    const refused = await ex1.visitor.call('POST', path, { version: 1 }, 403, {
      [header]: value,
    });
    expect(await refused.json()).toMatchObject({ code: 'CSRF_REJECTED' });
  }
  expect(await stored(id)).toEqual(before);
  await send(ex1, id, 'take', { version: 1 }, 200);
});

test('AC-01 AC-06 PRT-01: lists and units of each role through the gateway', async ({ root }) => {
  const unit = await unitNamed('Road');
  const [ex1, co, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'CONTROLLER'),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, unit);
  const units = async ({ visitor }: Pick<Member, 'visitor'>, query = '') =>
    expectSchema(
      'StaffComplaintUnits',
      await (await visitor.get(`/staff/complaints/units${query}`, 200)).json(),
    ).items.map((it) => it.id);
  expect(await units(ex1)).toEqual([unit.id]);
  expect(await units(co)).toHaveLength(10);
  expect(await units({ visitor: root }, `?cityId=${CITY_B}`)).not.toContain(unit.id);
  for (const visitor of [ex1.visitor, co.visitor, root]) {
    const cityId = visitor === root ? `&cityId=${CITY_A}` : '';
    const response = await visitor.get(
      `/staff/complaints?unitId=${unit.id}&limit=100${cityId}`,
      200,
    );
    expect(response.headers()['cache-control']).toBe('no-store');
    const { items } = expectSchema('StaffComplaintPage', await response.json());
    expect(items.every((it) => it.unit?.id === unit.id)).toBe(true);
    // Everybody of this run shares the unit, so the list may go on. Then the newest is last.
    if (items.length < 100) expect(items.map((it) => it.id)).toContain(id);
  }
  await ex1.visitor.get('/staff/complaints?unrouted=true', 403);
  await co.visitor.get('/staff/complaints?unrouted=true', 200);
});
