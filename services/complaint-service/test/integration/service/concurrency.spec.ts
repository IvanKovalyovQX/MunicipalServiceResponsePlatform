import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, Harness, problem, resident, type Instance } from '../harness.ts';

const FACTS = '/internal/media/query';
const ATTACH = '/internal/media/attachments';
let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  h.catalog.settings.complaintsPerDay = 1000;
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

const saved = (photo: string) =>
  h.rows('SELECT complaint_id FROM complaint_media WHERE media_id = $1', [photo]);

test('AC-16 CMP-09: twice at the same moment, twenty times', async () => {
  const r1 = resident();
  for (let round = 0; round < 20; round++) {
    const photo = await h.photo(r1);
    const [key, body] = [randomUUID(), content([photo])];
    const replies = await Promise.all([1, 2].map(() => service.submit(r1, body, key)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect(replies[0]?.body).toEqual(replies[1]?.body);
    expect(await saved(photo)).toEqual([{ complaint_id: replies[0]?.body.id }]);
  }
});

test('AC-16: the second waits for the first, which is still attaching', async () => {
  const r1 = resident();
  const [key, body] = [randomUUID(), content([await h.photo(r1)])];
  const gate = media.holdRequest(ATTACH);
  const first = service.submit(r1, body, key);
  await gate.arrived();
  const calls = media.calls.length;
  const second = service.submit(r1, body, key);
  // It is waiting: it asks no other service while the first one runs.
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(media.calls).toHaveLength(calls);
  gate.release();
  const [one, two] = await Promise.all([first, second]);
  expect([one.status, two.status]).toEqual([201, 200]);
  expect(two.body).toEqual(one.body);
});

test('AC-16: when the first takes too long, the second is told to repeat', async () => {
  const r1 = resident();
  const [key, body] = [randomUUID(), content([await h.photo(r1)])];
  const gate = media.holdAnswer(ATTACH);
  const first = service.submit(r1, body, key);
  await gate.arrived();
  const blocker = await h.pool.connect();
  await blocker.query('BEGIN');
  await blocker.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [r1.accountId]);
  gate.release();
  const second = await service.submit(r1, body, key);
  await blocker.query('ROLLBACK');
  blocker.release();
  expect([second.status, second.retryAfter, problem(second).code]).toEqual([409, 1, 'CONFLICT']);
  const { status, body: complaint } = await first;
  expect(status).toBe(201);
  expect(await service.submit(r1, body, key)).toMatchObject({ status: 200, body: complaint });
});

test('AC-16 CMP-09: the slower of two finds the files already attached by the other', async () => {
  const r1 = resident();
  const [key, body] = [randomUUID(), content([await h.photo(r1)])];
  const gate = media.holdRequest(FACTS);
  const slow = service.submit(r1, body, key);
  await gate.arrived();
  const quick = await service.submit(r1, body, key);
  expect(quick.status).toBe(201);
  gate.release();
  expect(await slow).toMatchObject({ status: 200, body: quick.body });
});

test('AC-16 CMP-09: the same while the other has not saved yet', async () => {
  const r1 = resident();
  const [key, body] = [randomUUID(), content([await h.photo(r1)])];
  const facts = media.holdRequest(FACTS);
  const slow = service.submit(r1, body, key);
  await facts.arrived();
  const attached = media.holdAnswer(ATTACH);
  const quick = service.submit(r1, body, key);
  await attached.arrived();
  facts.release();
  // Long enough for the slow one to see the files as taken.
  await new Promise((resolve) => setTimeout(resolve, 300));
  attached.release();
  const [one, two] = await Promise.all([quick, slow]);
  expect([one.status, two.status]).toEqual([201, 200]);
  expect(two.body).toEqual(one.body);
});

test('AC-16 CMP-09: the slower of two finds the last place of the day used by the other', async () => {
  const r1 = resident();
  const [key, body] = [randomUUID(), content([await h.photo(r1)])];
  h.catalog.settings.complaintsPerDay = 1;
  // It has seen its files as free, and counts the complaints of the day after that.
  const gate = media.holdAnswer(FACTS);
  const slow = service.submit(r1, body, key);
  await gate.arrived();
  const quick = await service.submit(r1, body, key);
  expect(quick.status).toBe(201);
  gate.release();
  const answer = await slow;
  const other = await service.submit(r1, content([await h.photo(r1)]));
  h.catalog.settings.complaintsPerDay = 1000;
  expect(answer).toMatchObject({ status: 200, body: quick.body });
  expect(other.status).toBe(429);
});

test('AC-16: one key of two residents belongs to two complaints', async () => {
  const people = [resident(), resident()];
  const key = randomUUID();
  const replies = await Promise.all(
    people.map(async (actor) => service.submit(actor, content([await h.photo(actor)]), key)),
  );
  expect(replies.map(({ status }) => status)).toEqual([201, 201]);
  expect(replies[0]?.body.id).not.toBe(replies[1]?.body.id);
});

test('AC-25 CMP-09, D-02: one photo and two keys, twenty times', async () => {
  const r1 = resident();
  const kept: [string, string][] = [];
  for (let round = 0; round < 20; round++) {
    const photo = await h.photo(r1);
    // Both have seen the photo as free.
    const gate = media.holdRequest(ATTACH, 2);
    const sent = [1, 2].map((number) =>
      service.submit(r1, content([photo], { description: `Complaint number ${number}` })),
    );
    await gate.arrived(2);
    gate.release();
    const replies = await Promise.all(sent);
    const winner = replies.find(({ status }) => status === 201);
    const loser = replies.find(({ status }) => status !== 201);
    expect(loser && [loser.status, problem(loser).errors]).toEqual([
      404,
      [{ field: 'mediaIds[0]', reason: 'FILE_UNAVAILABLE' }],
    ]);
    expect(await saved(photo)).toEqual([{ complaint_id: winner?.body.id }]);
    kept.push([photo, winner?.body.id ?? '']);
  }
  // Recovery has gone over everything that is older than this attempt of nobody.
  await h.age(1000);
  await vi.waitUntil(async () => {
    await service.service.recover();
    return (await h.rows(`SELECT 1 FROM submission WHERE state <> 'SAVED'`)).length === 0;
  });
  for (const [photo, complaint_id] of kept) {
    expect(await h.mediaRow(photo)).toMatchObject({ complaint_id, expires_at: null });
  }
});
