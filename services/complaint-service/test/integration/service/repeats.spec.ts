import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, K, KE, O1, O2, problem, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

test('AC-14 CMP-09, DF-04: a repeat gives the first complaint, whatever has changed', async () => {
  const r1 = resident();
  const photos = [await h.photo(r1), await h.photo(r1)];
  const [key, body] = [randomUUID(), content(photos)];
  const first = await service.submit(r1, body, key);
  expect(first.status).toBe(201);
  const before = await h.state(...photos);
  const again = async (name: string, other = body) => {
    const reply = await service.submit(r1, other, key);
    expect([reply.status, reply.body], name).toEqual([200, first.body]);
  };
  await again('at once');
  await again('files in another order', content([...photos].reverse()));
  await again('spaces around the text', { ...body, description: ` ${body.description} ` });
  h.catalog.settings.complaintsPerDay = 1;
  await again('after the limit');
  h.catalog.change(K, { enabled: false });
  await again('a disabled category');
  h.geo.change(O1, { status: 'HIDDEN' });
  await again('a hidden object');
  await Promise.all([h.geo.stop(), h.catalog.stop(), media.down()]);
  await again('nothing else running');
  expect(await h.state(...photos)).toEqual(before);
  await Promise.all([h.geo.start(), h.catalog.start(), media.up()]);
  h.catalog.settings.complaintsPerDay = 10;
  h.catalog.change(K, { enabled: true });
  h.geo.change(O1, { status: 'ACTIVE' });
});

test('AC-15 CMP-09, DF-04: the key with other content is refused', async () => {
  const r1 = resident();
  const [photo, other] = [await h.photo(r1), await h.photo(r1)];
  const key = randomUUID();
  const { body: first } = await service.submit(r1, content([photo]), key);
  const before = await h.state(photo, other);
  for (const over of [
    { description: 'Quite another description' },
    { categoryId: KE },
    { objectId: O2 },
    { mediaIds: [other] },
    { mediaIds: [photo, other] },
  ]) {
    const reply = await service.submit(r1, content([photo], over), key);
    expect([reply.status, problem(reply).code]).toEqual([409, 'CONFLICT']);
    expect(problem(reply).errors).toEqual([{ field: 'Idempotency-Key', reason: 'REUSED' }]);
    expect(reply.retryAfter).toBeNull();
  }
  expect(await h.state(photo, other)).toEqual(before);
  expect((await service.submit(r1, content([photo]), key)).body).toEqual(first);
});
