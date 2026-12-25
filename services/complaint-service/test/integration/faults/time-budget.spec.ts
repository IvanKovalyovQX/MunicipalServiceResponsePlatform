import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { content, Harness, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let proxies: Record<'geo' | 'catalog' | 'media', HttpFaultProxy>;
beforeAll(async () => {
  h = await Harness.create();
  proxies = {
    geo: await new HttpFaultProxy(h.geo.url).up(),
    catalog: await new HttpFaultProxy(h.catalog.url).up(),
    media: await new HttpFaultProxy(h.mediaService.url).up(),
  };
  service = await h.instance({
    ...{ geoUrl: proxies.geo.url, catalogUrl: proxies.catalog.url, mediaUrl: proxies.media.url },
  });
});
afterAll(async () => {
  await h.end();
  await Promise.all(Object.values(proxies).map((proxy) => proxy.down()));
});

async function timed(key: string = randomUUID()) {
  const r1 = resident();
  const body = content([await h.photo(r1)]);
  const startedAt = performance.now();
  const { status } = await service.submit(r1, body, key);
  return { status, ms: performance.now() - startedAt, again: () => service.submit(r1, body, key) };
}

test('AC-22 CMP-09: with every call 0.6 s slower the complaint is saved within 5 s', async () => {
  for (const proxy of Object.values(proxies)) proxy.delayRequest('', 600);
  const { status, ms } = await timed();
  for (const proxy of Object.values(proxies)) proxy.clear();
  expect(status).toBe(201);
  expect(ms).toBeGreaterThan(1_800);
  expect(ms).toBeLessThan(5_000);
});

test.each(['geo', 'catalog', 'media'] as const)(
  'AC-22 CMP-09: with %s 3 s slower the answer is 502 within 5 s',
  async (name) => {
    const before = await h.count('complaint');
    proxies[name].delayRequest('', 3_000);
    const { status, ms, again } = await timed();
    proxies[name].clear();
    expect(status).toBe(502);
    expect(ms).toBeLessThan(5_000);
    // Also after the slow calls have arrived.
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    expect(await h.count('complaint')).toBe(before);
    expect((await again()).status).toBe(201);
  },
);

test('AC-22 spec 4.3: saving does not start later than 4 s, and a repeat goes on', async () => {
  const before = await h.count('complaint');
  for (const proxy of Object.values(proxies)) proxy.delayRequest('', 1_400);
  const { status, ms, again } = await timed();
  for (const proxy of Object.values(proxies)) proxy.clear();
  expect(status).toBe(502);
  expect(ms).toBeLessThan(5_000);
  expect(await h.count('complaint')).toBe(before);
  expect((await again()).status).toBe(201);
});

test('AC-22 spec 4.3: a database that blocks while saving does not delay the answer', async () => {
  const before = await h.count('complaint');
  proxies.media.delayRequest('', 1_200);
  // Two statements wait one after another, so a limit for each of them would not be enough.
  await h.rows(`
    CREATE FUNCTION slow() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN PERFORM pg_sleep(1.6); RETURN NEW; END $$;
    CREATE TRIGGER slow_complaint BEFORE INSERT ON complaint FOR EACH ROW EXECUTE FUNCTION slow();
    CREATE TRIGGER slow_log BEFORE INSERT ON complaint_log FOR EACH ROW EXECUTE FUNCTION slow()`);
  const { status, ms, again } = await timed();
  proxies.media.clear();
  await h.rows(`
    DROP TRIGGER slow_complaint ON complaint; DROP TRIGGER slow_log ON complaint_log;
    DROP FUNCTION slow`);
  expect(status).toBe(503);
  expect(ms).toBeLessThan(5_000);
  expect(await h.count('complaint')).toBe(before);
  expect((await again()).status).toBe(201);
});
