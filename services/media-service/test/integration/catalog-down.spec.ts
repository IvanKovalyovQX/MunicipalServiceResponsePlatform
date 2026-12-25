import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { photo } from './files.ts';
import { executor, Harness, problem, resident, send, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

test.each([
  ['stopped', () => h.catalog.stop(), () => h.catalog.start()],
  [
    'suspended',
    () => Promise.resolve(void (h.catalog.mode = 'hangs')),
    () => Promise.resolve(void (h.catalog.mode = 'answers')),
  ],
])('AC-45 DF-13: only new uploads need the catalog (%s)', async (_name, stop, restore) => {
  const actor = resident();
  const bytes = await photo('png');
  const ticket = await service.ticket(actor, 'PHOTO', bytes.length);
  const unwanted = await service.ticket(actor, 'PHOTO', bytes.length);
  await send(ticket, bytes);
  const [{ count: before } = { count: '' }] = await h.rows<{ count: string }>(
    'SELECT count(*) FROM media',
  );
  await stop();
  try {
    for (const caller of [actor, executor()]) {
      const startedAt = performance.now();
      const answer = await service.request(caller, 'PHOTO', 1000);
      expect([answer.status, problem(answer).code]).toEqual([502, 'UPSTREAM_UNAVAILABLE']);
      expect(performance.now() - startedAt).toBeLessThan(5_000);
    }
    expect(await h.rows('SELECT count(*) FROM media')).toEqual([{ count: before }]);
    expect((await service.complete(actor, ticket.id)).status).toBe(200);
    await service.work('PHOTO');
    expect((await service.get(actor, ticket.id)).body.status).toBe('READY');
    expect((await service.remove(actor, unwanted.id)).status).toBe(204);
    expect((await service.attach(actor, [ticket.id], randomUUID())).status).toBe(200);
  } finally {
    await restore();
  }
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
});
