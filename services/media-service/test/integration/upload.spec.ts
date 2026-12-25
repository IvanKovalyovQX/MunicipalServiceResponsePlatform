import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { padJpeg, padMp4, photo, video } from './files.ts';
import { CITY_A, Harness, LIMITS, MINUTE, problem, resident, send } from './harness.ts';
import type { Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

test('AC-03 CMP-03 DF-03: files of exactly the largest sizes are accepted and processed', async () => {
  const actor = resident();
  const largest = padJpeg(await photo('jpg'), LIMITS.maxPhotoBytes);
  expect(await service.process(actor, 'PHOTO', largest)).toMatchObject({ status: 'READY' });
  const longest = padMp4(await video({ name: 'small.mp4' }), LIMITS.maxVideoBytes);
  expect(await service.process(actor, 'VIDEO', longest)).toMatchObject({ status: 'READY' });
});

describe('AC-03 DF-12: storage accepts only what the permission says', () => {
  test.each([0, 999, 1001, 10_485_761])('%i bytes instead of 1000', async (size) => {
    const ticket = await service.ticket(resident(), 'PHOTO', 1000);
    const answer = await send(ticket, Buffer.alloc(size, 1));
    expect(answer.status).toBeGreaterThanOrEqual(400);
    expect(answer.status).toBeLessThan(500);
    expect(await h.objects('upload', ticket.id)).toEqual([]);
  });

  test('another key, bucket, content type or no signature', async () => {
    const ticket = await service.ticket(resident(), 'PHOTO', 1000);
    const bytes = Buffer.alloc(1000, 1);
    const { uploadBucket, resultBucket } = h.settings.storage;
    const other = randomUUID();
    const before = [await h.objects('upload'), await h.objects('result')];
    const refused = [
      await send(ticket, bytes, { key: other }),
      await send(ticket, bytes, { key: `${ticket.id}/1/file` }),
      await send(ticket, bytes, {}, ticket.upload.url.replace(uploadBucket, resultBucket)),
      await send(ticket, bytes, { 'Content-Type': 'text/html' }),
      await send(ticket, bytes, { 'X-Amz-Signature': '0'.repeat(64) }),
      await send(ticket, bytes, { Policy: '' }),
    ];
    for (const { status } of refused) expect([400, 403]).toContain(status);
    expect([await h.objects('upload'), await h.objects('result')]).toEqual(before);
    // The unchanged form still works, so the refusals above were about the changes.
    expect((await send(ticket, bytes)).status).toBe(204);
  });

  test('a changed `bucket` field puts nothing anywhere else', async () => {
    // MinIO ignores this field: only the address names the bucket, and that one is checked above.
    const ticket = await service.ticket(resident(), 'PHOTO', 1000);
    const { resultBucket } = h.settings.storage;
    await send(ticket, Buffer.alloc(1000, 1), { bucket: resultBucket });
    expect(await h.objects('result', ticket.id)).toEqual([]);
    expect([[], [ticket.id]]).toContainEqual(await h.objects('upload', ticket.id));
  });
});

describe('AC-04 CMP-03: bad requests', () => {
  const good = { kind: 'PHOTO', size: 1000, cityId: CITY_A };
  test.each<[string, unknown, string?]>([
    ['size 0', { ...good, size: 0 }, 'size'],
    ['size -1', { ...good, size: -1 }, 'size'],
    ['size 1.5', { ...good, size: 1.5 }, 'size'],
    ['size as text', { ...good, size: '10' }, 'size'],
    ['no kind', { size: 1000, cityId: CITY_A }, 'kind'],
    ['another kind', { ...good, kind: 'AUDIO' }, 'kind'],
    ['a city that is no ID', { ...good, cityId: 'abc' }, 'cityId'],
    ['an unknown city', { ...good, cityId: randomUUID() }, 'cityId'],
    ['an extra field', { ...good, fileName: 'x.jpg' }],
    ['a list', [good]],
    ['no body', undefined],
  ])('%s', async (_name, body, field) => {
    const answer = await service.as(resident(), 'POST', '/uploads', body);
    expect(answer.status).toBe(400);
    expect(problem(answer).code).toBe('VALIDATION_FAILED');
    if (field) expect(problem(answer).errors?.map((it) => it.field)).toEqual([field]);
  });

  test('none of them left a record', async () => {
    const owners = await h.rows('SELECT DISTINCT owner_id FROM media WHERE size IN (0, 10)');
    expect(owners).toEqual([]);
    const [{ count } = { count: '' }] = await h.rows<{ count: string }>(
      'SELECT count(*) FROM media',
    );
    // Two files and six permissions of the tests above.
    expect(count).toBe('8');
  });
});

test('AC-05 DF-12: a permission ends after 15 minutes', async () => {
  const short = await h.instance({ storage: { uploadSeconds: 1 } });
  const bytes = Buffer.alloc(1000, 1);
  const ticket = await short.ticket(resident(), 'PHOTO', 1000);
  await expect
    .poll(async () => (await send(ticket, bytes)).status, { timeout: 10_000, interval: 500 })
    .toBe(403);
  // The form of the product: its own policy names the end.
  const real = await service.ticket(resident(), 'PHOTO', 1000);
  const policy = JSON.parse(Buffer.from(real.upload.fields.Policy ?? '', 'base64').toString()) as {
    expiration: string;
  };
  for (const end of [policy.expiration, real.expiresAt]) {
    expect(Math.abs(Date.parse(end) - Date.now() - 15 * MINUTE)).toBeLessThan(MINUTE);
  }
});

test('AC-05: complete before anything was sent', async () => {
  const actor = resident();
  const ticket = await service.ticket(actor, 'PHOTO', 1000);
  const answer = await service.complete(actor, ticket.id);
  expect(answer.status).toBe(409);
  expect(problem(answer).code).toBe('CONFLICT');
  expect((await service.get(actor, ticket.id)).body.status).toBe('UPLOADING');
});

test('AC-14 D-04: browsers may send the form from both applications', async () => {
  const { upload } = await service.ticket(resident(), 'PHOTO', 1000);
  for (const origin of ['http://localhost:5173', 'http://localhost:5174']) {
    const answer = await fetch(upload.url, {
      method: 'OPTIONS',
      headers: { origin, 'access-control-request-method': 'POST' },
    });
    expect(answer.ok).toBe(true);
    expect(['*', origin]).toContain(answer.headers.get('access-control-allow-origin'));
  }
});
