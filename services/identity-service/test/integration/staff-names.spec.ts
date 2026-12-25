import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, type TestStaff } from './harness.ts';

let h: Harness;
let people: TestStaff[];
beforeAll(async () => {
  h = await Harness.create();
  people = [await h.staff('EXECUTOR'), await h.staff('CONTROLLER')];
});
afterAll(() => h.close());

async function call(path: string, token: string | null, body?: object) {
  const res = await fetch(`${h.url}/internal/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'content-type': 'application/json',
      ...(token !== null && { 'x-msrp-service-token': token }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as { items?: { id: string }[] } };
}
const names = (ids: unknown, token: string | null = h.tokens.complaint) =>
  call('staff/names', token, { ids });

test('AC-65 D-08: names and nothing else, also of a blocked person; unknown IDs are left out', async () => {
  const [executor, controller] = people as [TestStaff, TestStaff];
  await h.rows(`UPDATE staff SET status = 'BLOCKED' WHERE id = '${controller.id}'`);
  const { status, body } = await names([executor.id, controller.id, randomUUID()]);
  expect(status).toBe(200);
  expect(Object.keys(body)).toEqual(['items']);
  expect(body.items).toHaveLength(2);
  expect(body.items).toEqual(
    expect.arrayContaining([
      { id: executor.id, name: 'EXECUTOR' },
      { id: controller.id, name: 'CONTROLLER' },
    ]),
  );
});

test('AC-65: at most 100 different IDs', async () => {
  const id = people[0]?.id ?? '';
  const many = Array.from({ length: 100 }, () => randomUUID());
  expect((await names(many)).status).toBe(200);
  for (const wrong of [[...many, randomUUID()], [], [id, id], ['abc'], id, undefined]) {
    expect((await names(wrong)).status).toBe(400);
  }
});

test('AC-65 ROLE-02: one credential opens the names, and nothing but the names', async () => {
  const id = people[0]?.id ?? '';
  for (const token of [null, 'guess', h.tokens.gateway, h.tokens.notification]) {
    expect((await names([id], token)).status).toBe(401);
  }
  const { complaint } = h.tokens;
  const session = { token: 'x', accountType: 'STAFF', audience: 'complaint-service' };
  expect((await call('sessions/introspect', complaint, session)).status).toBe(401);
  for (const path of [`email-requests/${id}`, `access-requests/${id}/notice`]) {
    expect((await call(path, complaint)).status).toBe(401);
  }
});
