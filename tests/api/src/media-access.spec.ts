import { randomUUID } from 'node:crypto';
import {
  base,
  ownRow,
  processed,
  requestUpload,
  rows,
  sentFile,
  type Side,
} from './fixtures/media.ts';
import { accountOf, activeStaff, CITY_A, CITY_B, signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

const CALLS = [
  ['GET', ''],
  ['POST', '/complete'],
  ['DELETE', ''],
] as const;

test('AC-10 ROLE-02 PRV-01: a file of somebody else looks like an unknown one', async ({
  root,
}) => {
  test.setTimeout(120_000);
  const executor = (cityId: string) =>
    activeStaff(root, { role: 'EXECUTOR', cityId }).then(({ visitor }) => visitor);
  const [r1, r2] = await Promise.all([signedInResident(), signedInResident()]);
  const [exA, exA2, exB] = await Promise.all([
    executor(CITY_A),
    executor(CITY_A),
    executor(CITY_B),
  ]);
  const own = [
    (await processed(r1.visitor, 'resident', 'PHOTO')).id,
    (await processed(exA, 'staff', 'PHOTO')).id,
  ] as const;
  const [ofResident, ofStaff] = own;
  const before = await Promise.all(own.map(ownRow));
  expect(before.map((row) => row?.status)).toEqual(['READY', 'READY']);

  /** Everything a caller can see, without what differs between any two requests. */
  const ask = async (visitor: Visitor, side: Side, id: string) => {
    const answers = [];
    for (const [method, action] of CALLS) {
      const data = method === 'POST' ? {} : undefined;
      const response = await visitor.call(method, `${base(side)}/${id}${action}`, data);
      const body = JSON.parse((await response.text()).replaceAll(id, 'ID')) as Record<
        string,
        unknown
      >;
      answers.push({
        status: response.status(),
        code: body.code,
        body: { ...body, correlationId: null },
      });
    }
    return answers;
  };
  const cases: [Visitor, Side, string][] = [
    [r2.visitor, 'resident', ofResident],
    [r2.visitor, 'resident', ofStaff],
    [r1.visitor, 'resident', ofStaff],
    [exA, 'staff', ofResident],
    ...[exA2, exB].flatMap((visitor): [Visitor, Side, string][] => [
      [visitor, 'staff', ofStaff],
      [visitor, 'staff', ofResident],
    ]),
  ];
  for (const [visitor, side, id] of cases) {
    const answers = await ask(visitor, side, id);
    expect(answers).toEqual(await ask(visitor, side, randomUUID()));
    for (const { status, code } of answers) expect([status, code]).toEqual([404, 'NOT_FOUND']);
    const other = side === 'staff' ? 'resident' : 'staff';
    for (const { status } of await ask(visitor, other, id)) expect(status).toBe(401);
  }
  expect(await Promise.all(own.map(ownRow))).toEqual(before);
});

test('AC-09 ROLE-02: requests of other sites change nothing', async ({ root }) => {
  const staff = await activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A });
  const people = [
    ['resident', (await signedInResident()).visitor],
    ['staff', staff.visitor],
  ] as const;
  for (const [side, visitor] of people) {
    const id = await sentFile(visitor, side);
    const count = () => rows('SELECT count(*) FROM media WHERE owner_id = $1', [owner]);
    const before = await ownRow(id);
    const owner = before?.owner_id;
    const total = await count();
    const wish = { kind: 'PHOTO', size: 10, ...(side === 'resident' && { cityId: CITY_A }) };
    const foreign: Record<string, string>[] = [
      { 'x-msrp-csrf': '' },
      { origin: 'https://evil.example' },
    ];
    for (const headers of foreign) {
      for (const [method, path, body] of [
        ['POST', '/uploads', wish],
        ['POST', `/${id}/complete`, {}],
        ['DELETE', `/${id}`, undefined],
      ] as const) {
        const refused = await visitor.call(method, base(side) + path, body, 403, headers);
        expect(await refused.json()).toMatchObject({ code: 'CSRF_REJECTED' });
      }
    }
    expect(await ownRow(id)).toEqual(before);
    expect(await count()).toEqual(total);
  }
});

test('AC-09 STF-06: a blocked session ends at once', async ({ root }) => {
  const { visitor, email } = await activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A });
  const { id } = await requestUpload(visitor, 'staff', 'PHOTO', 10);
  const before = await ownRow(id);
  const account = await accountOf(root, email);
  await root.post(`/staff/accounts/${account.id}/block`, {}, 200);
  await visitor.post('/staff/media/uploads', { kind: 'PHOTO', size: 10 }, 401);
  for (const [method, action] of CALLS) {
    const data = method === 'POST' ? {} : undefined;
    await visitor.call(method, `/staff/media/${id}${action}`, data, 401);
  }
  expect(await ownRow(id)).toEqual(before);
});
