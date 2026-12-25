import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-40 CMP-06, DF-22: joining and leaving', async () => {
  const [r1, r2] = [resident(), resident()];
  const c = await h.complaint(service, r2);
  const own = await h.complaint(service, r1);
  const [d, e] = [await h.complaint(service, r2), await h.complaint(service, r2)];
  expect((await service.subscribe(r1, d)).status).toBe(204);
  await h.close(d);
  await h.close(e);
  const [complaints, events] = [await h.count('complaint'), await h.count('outbox')];
  const joined = () =>
    h.rows('SELECT complaint_id FROM complaint_subscriber WHERE citizen_id = $1', [r1.accountId]);

  expect((await service.subscribe(r1, c)).status).toBe(204);
  expect((await service.subscribe(r1, c)).status).toBe(204);
  const both = await Promise.all([service.subscribe(r1, c), service.subscribe(r1, c)]);
  expect(both.map(({ status }) => status)).toEqual([204, 204]);
  expect(await joined()).toHaveLength(2);
  expect((await service.subscription(r1, c)).body).toEqual({ own: false, subscribed: true });
  expect((await service.subscription(r1, own)).body).toEqual({ own: true, subscribed: false });

  for (const id of [own, e]) {
    const refused = await service.subscribe(r1, id);
    expect([refused.status, problem(refused).code]).toEqual([409, 'CONFLICT']);
  }
  expect((await service.subscribe(r1, randomUUID())).status).toBe(404);
  expect((await service.subscribe(r1, 'abc')).status).toBe(400);
  expect(await joined()).toHaveLength(2);

  for (const id of [c, c, d, e, own, randomUUID()]) {
    expect((await service.unsubscribe(r1, id)).status).toBe(204);
  }
  expect(await joined()).toEqual([]);
  expect((await service.subscription(r1, c)).body).toEqual({ own: false, subscribed: false });
  expect([await h.count('complaint'), await h.count('outbox')]).toEqual([complaints, events]);
});
