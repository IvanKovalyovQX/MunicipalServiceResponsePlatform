import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { executor, Harness, HOUR, MINUTE, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

test('AC-53 DF-19 CMP-04: files come back when a complaint was not saved', async () => {
  const [actor, staff] = [resident(), executor()];
  const files = [await h.seed(actor), await h.seed(actor)];
  const evidence = await h.seed(staff);
  const [c1, c2] = [randomUUID(), randomUUID()];
  await service.attach(actor, files, c1);
  await service.attach(staff, [evidence], c1);
  const rows = () => Promise.all([...files, evidence].map((id) => h.row(id)));

  const before = await rows();
  expect((await service.release(files, c2)).status).toBe(204);
  const wrong = { purpose: 'EVIDENCE', resolutionNo: 2 };
  expect((await service.release([evidence], c1, wrong)).status).toBe(204);
  expect(await rows()).toEqual(before);

  expect((await service.release(files, c1)).status).toBe(204);
  for (const id of files) {
    const { body } = await service.get(actor, id);
    expect(body).toMatchObject({ attached: false, status: 'READY' });
    expect(body.preview?.url).toBeTruthy();
    const left = Date.parse(body.expiresAt ?? '') - Date.now();
    expect(Math.abs(left - 24 * HOUR)).toBeLessThan(MINUTE);
    expect(await h.objectsOf(id)).toHaveLength(2);
  }
  const released = await rows();
  h.clock.shiftMs = MINUTE;
  expect((await service.release(files, c1)).status).toBe(204);
  h.clock.shiftMs = 0;
  expect(await rows()).toEqual(released);
  expect((await service.attach(actor, files.slice(0, 1), c2)).status).toBe(200);
});

test('AC-53 DF-04: released files count towards the 30 places again', async () => {
  const actor = resident();
  const complaintId = randomUUID();
  const files: string[] = [];
  for (let count = 0; count < 30; count++) files.push(await h.seed(actor));
  await service.attach(actor, files, complaintId);
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
  await service.release(files, complaintId);
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(429);
});

test('AC-53 OI-08 PRV-07: a file whose account is gone is removed with its objects', async () => {
  const actor = resident();
  const id = await h.seed(actor);
  const complaintId = randomUUID();
  await service.attach(actor, [id], complaintId);
  await service.service.store.deleteOwner(randomUUID(), actor.accountId, new Date());
  expect(await h.objectsOf(id)).toHaveLength(2);
  expect((await service.release([id], complaintId)).status).toBe(204);
  expect(await h.objectsOf(id)).toEqual([]);
  expect((await service.facts([id])).body.items).toEqual([]);
  // Repeated after the removal, it still is no error.
  expect((await service.release([id], complaintId)).status).toBe(204);
});
