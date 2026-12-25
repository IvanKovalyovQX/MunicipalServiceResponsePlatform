import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER, type Actor } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  content,
  executor,
  GATEWAY_TOKEN,
  Harness,
  K,
  O1,
  problem,
  resident,
  type Instance,
} from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

const routes = (id: string, photo: string): [string, string, unknown?][] => [
  ['POST', '/complaints', content([photo])],
  ['GET', '/me/complaints'],
  ['GET', `/me/complaints/${id}`],
  ['GET', `/me/similar-complaints?objectId=${O1}&categoryId=${K}`],
  ['GET', `/complaints/${id}/subscription`],
  ['PUT', `/complaints/${id}/subscription`],
  ['DELETE', `/complaints/${id}/subscription`],
];

test('AC-36 AC-55 ROLE-02, ROLE-04: routes of an account need a resident for this service', async () => {
  const [author, r2] = [resident(), resident()];
  const id = await h.complaint(service, author);
  await service.subscribe(r2, id);
  const photo = await h.photo(r2);
  const before = await h.state(photo);
  const token = { [SERVICE_TOKEN_HEADER]: GATEWAY_TOKEN };
  for (const [method, path, body] of routes(id, photo)) {
    const name = `${method} ${path}`;
    const call = (headers: Record<string, string>) =>
      service.call(method, `/api/v1${path}`, headers, body);
    expect((await call({})).status, name).toBe(401);
    expect((await call(token)).status, name).toBe(401);
    expect((await call({ ...token, [ASSERTION_HEADER]: 'forged.forged' })).status, name).toBe(401);
    const as = async (actor: Actor, options = {}) =>
      (await service.as(actor, method, path, { body, ...options })).status;
    expect(await as(r2, { audience: 'media-service' }), name).toBe(401);
    expect(await as(executor(CITY_A)), name).toBe(401);
    expect(await as({ ...r2, emailConfirmed: false } as Actor), name).toBe(403);
    expect(await as(r2, { headers: { [SERVICE_TOKEN_HEADER]: 'guess' } }), name).toBe(401);
  }
  expect(await h.state(photo)).toEqual(before);
  expect((await service.subscription(r2, id)).body.subscribed).toBe(true);
});

test('AC-55: public routes open for the gateway only', async () => {
  const id = await h.complaint(service, resident());
  for (const path of [`/complaints/${id}`, `/objects/${O1}/complaints`]) {
    for (const headers of [{}, { [SERVICE_TOKEN_HEADER]: 'guess' }] as Record<string, string>[]) {
      const reply = await service.call('GET', `/api/v1${path}`, headers);
      expect([reply.status, problem(reply).code], path).toEqual([401, 'UNAUTHENTICATED']);
    }
  }
  expect((await service.call('GET', '/health/live', {})).status).toBe(200);
  expect((await service.call('GET', '/health/ready', {})).status).toBe(200);
});

test('AC-36 ROLE-02, PRV-01: a complaint of somebody else looks like an unknown one', async () => {
  const [r1, r2] = [resident(), resident()];
  const id = await h.complaint(service, r1);
  const answers = await Promise.all(
    [id, O1].map(async (it) => {
      const { status, body } = await service.ownPage(r2, it);
      return { status, body: { ...body, correlationId: null } };
    }),
  );
  expect(answers[0]?.status).toBe(404);
  expect(answers[0]).toEqual(answers[1]);
  expect((await service.ownPage(r1, id)).status).toBe(200);
  expect((await service.ownPage(r1, 'abc')).status).toBe(400);
});
