import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
  CITY_B,
  DISTRICT,
  event,
  Harness,
  K,
  resident,
  staff,
  UNIT,
  type Instance,
} from '../../harness.ts';
import { expectMarkedAt, submittedAt } from '../../overdue-support.ts';

const SUBMITTED = '2026-12-26T12:20:00Z';
const DEADLINE = '2027-01-09T12:20:00Z';
let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  // For the deleted account. Its own run at the start finds nothing yet.
  service = await h.running();
});
afterAll(() => h.end());

const runAt = async (time: string) => {
  h.clock.set(time);
  await service.service.markOverdue();
  h.clock.set(null);
};

test('AC-01 SLA-01 SLA-02 D-01 D-09: every active complaint is marked from its exact deadline', async () => {
  const ex1 = staff();
  const submit = (author = resident()) => submittedAt(h, service, SUBMITTED, { author });
  const [w1, w2, closed, rejected] = [
    await submit(),
    await submit(),
    await submit(),
    await submit(),
  ];
  await h.done(service, ex1, w2, 'take');
  await h.closed(service, ex1, closed);
  await h.done(service, ex1, rejected, 'reject', { reason: 'SPAM', comment: 'x' });
  h.catalog.route(K, DISTRICT, null);
  const unrouted = await submit();
  h.catalog.route(K, DISTRICT, UNIT);
  const author = resident();
  const orphan = await submit(author);
  const deleted = event('citizen.deleted.v1', { citizenId: author.accountId });
  await h.publish(deleted);
  await vi.waitUntil(() => h.isProcessed(deleted.eventId), { timeout: 10_000 });
  // Its city is switched off, and the service knows it.
  expect((await service.page(w1)).status).toBe(200);
  h.geo.publish(CITY_B);
  await service.service.syncCities();
  expect((await service.page(w1)).status).toBe(404);

  const active = [w1, w2, unrouted, orphan];
  const all = [...active, closed, rejected];
  const before = await Promise.all(all.map((id) => h.trace(id)));
  expect(before.map(({ complaint: it }) => [it.status, it.unit_id, it.moderation_status])).toEqual([
    ['OPEN', UNIT, 'PENDING'],
    ['IN_PROGRESS', UNIT, 'PENDING'],
    ['OPEN', null, 'PENDING'],
    ['OPEN', UNIT, 'PENDING'],
    ['CLOSED', UNIT, 'PENDING'],
    ['REJECTED', UNIT, 'PENDING'],
  ]);
  expect(before[3]?.complaint.author_id).toBeNull();
  for (const { complaint } of before) expect(complaint.due_at).toEqual(new Date(DEADLINE));

  await runAt('2027-01-09T12:19:59Z');
  expect(await Promise.all(all.map((id) => h.trace(id)))).toEqual(before);

  await runAt(DEADLINE);
  for (const [index, id] of active.entries()) {
    const old = before[index];
    if (!old) throw new Error('No trace');
    await expectMarkedAt(h, id, old, DEADLINE);
  }
  expect(await h.trace(closed)).toEqual(before[4]);
  expect(await h.trace(rejected)).toEqual(before[5]);
});
