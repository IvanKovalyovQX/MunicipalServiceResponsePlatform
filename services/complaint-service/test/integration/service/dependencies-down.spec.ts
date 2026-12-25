import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, problem, resident, type Instance } from '../harness.ts';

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

const outages: [string, () => Promise<unknown> | void, () => Promise<unknown> | void][] = [
  ['catalog-service stopped', () => h.catalog.stop(), () => h.catalog.start()],
  [
    'its database refused',
    () => void (h.catalog.mode = 'fails'),
    () => void (h.catalog.mode = 'answers'),
  ],
  ['a setting missing', () => void (h.catalog.status = 503), () => void (h.catalog.status = 200)],
  [
    'the city unknown to it',
    () => void (h.catalog.status = 404),
    () => void (h.catalog.status = 200),
  ],
  ['geo-service stopped', () => h.geo.stop(), () => h.geo.start()],
  ['geo-service failing', () => void (h.geo.mode = 'fails'), () => void (h.geo.mode = 'answers')],
  ['media-service stopped', () => media.down(), () => media.up()],
];
test.each(outages)(
  'AC-12 CMP-09: %s saves nothing, and the repeat succeeds',
  async (_name, begin, end) => {
    const r1 = resident();
    const photo = await h.photo(r1);
    const [key, body] = [randomUUID(), content([photo])];
    const before = await h.state(photo);
    await begin();
    const startedAt = performance.now();
    const reply = await service.submit(r1, body, key);
    expect(performance.now() - startedAt).toBeLessThan(5_000);
    await end();
    expect([reply.status, problem(reply).code]).toEqual([502, 'UPSTREAM_UNAVAILABLE']);
    expect(await h.state(photo)).toEqual(before);
    expect((await service.submit(r1, body, key)).status).toBe(201);
  },
);
