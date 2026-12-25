import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { CITY_A, executor, Harness, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('invariant 1: the fixture cannot close a complaint without processed evidence', async () => {
  const id = await h.complaint(service, resident());
  const staff = executor(CITY_A);
  const who = { staffId: staff.accountId };
  await expect(h.fixture.close(id, { ...who, mediaIds: [await h.photo(staff)] })).rejects.toThrow(
    'INVALID_TRANSITION',
  );
  await h.fixture.take(id, who);
  const processing = await h.photo(staff, { status: 'PROCESSING' });
  await expect(h.fixture.close(id, { ...who, mediaIds: [processing] })).rejects.toThrow(
    'EVIDENCE_REQUIRED',
  );
  const foreign = await h.photo(executor(CITY_A));
  await expect(h.fixture.close(id, { ...who, mediaIds: [foreign] })).rejects.toThrow('FORBIDDEN');
  expect((await service.page(id)).body.status).toBe('IN_PROGRESS');

  const events = await h.count('outbox');
  const ready = await h.photo(staff);
  await h.fixture.close(id, { ...who, mediaIds: [ready] });
  expect((await service.page(id)).body.status).toBe('CLOSED');
  expect(await h.mediaRow(ready)).toMatchObject({ complaint_id: id, purpose: 'EVIDENCE' });
  expect(await h.count('outbox')).toBe(events);
  await expect(h.fixture.take(randomUUID(), who)).rejects.toThrow('No such complaint');
});
