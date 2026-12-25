import { brokerTarget, HttpFaultProxy, TcpProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, K, O1, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
let broker: TcpProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  broker = await new TcpProxy(brokerTarget()).up();
  const rabbitUrl = h.media.vhost.url(broker.port);
  service = await h.running({ mediaUrl: media.url, rabbitUrl });
});
afterAll(async () => {
  await h.end();
  await media.down();
  await broker.down();
});

test('AC-44 NFR-06: everything can be read while other services are down', async () => {
  const r1 = resident();
  // One whose files are public, and one of which the public sees evidence only.
  const approved = await h.complaint(service, r1);
  await h.rows(`UPDATE complaint SET moderation_status = 'APPROVED' WHERE id = $1`, [approved]);
  const closed = await h.complaint(service, r1);
  await h.close(closed);
  const ids = [approved, closed];
  const lists = async () => ({
    history: await service.history(O1),
    own: await service.own(r1),
    similar: await service.similar(r1, `?objectId=${O1}&categoryId=${K}`),
  });
  const pages = async () => {
    const open = await Promise.all(ids.map((id) => service.page(id)));
    const own = await Promise.all(ids.map((id) => service.ownPage(r1, id)));
    return [...open, ...own].map(({ status, body }) => ({
      status,
      isUnavailable: body.filesUnavailable,
      files: body.files.length + body.evidence.length,
      links: JSON.stringify(body).match(/X-Amz-Signature/g)?.length ?? 0,
    }));
  };
  const before = { lists: await lists(), pages: await pages() };
  expect(before.pages).toEqual([
    { status: 200, isUnavailable: false, files: 1, links: 2 },
    { status: 200, isUnavailable: false, files: 1, links: 2 },
    { status: 200, isUnavailable: false, files: 1, links: 2 },
    { status: 200, isUnavailable: false, files: 2, links: 4 },
  ]);

  for (const other of [h.geo, h.catalog]) {
    await other.stop();
    expect({ lists: await lists(), pages: await pages() }).toEqual(before);
    await other.start();
  }
  await broker.down();
  expect({ lists: await lists(), pages: await pages() }).toEqual(before);
  await broker.up();

  const withoutLinks = before.pages.map((page) => ({ ...page, isUnavailable: true, links: 0 }));
  await media.down();
  expect(await lists()).toEqual(before.lists);
  expect(await pages()).toEqual(withoutLinks);
  await media.up();
  // Slower than the limit is the same as down, and the page does not wait for it.
  media.delayRequest('/internal/media/links', 5_000);
  const startedAt = performance.now();
  expect(await pages()).toEqual(withoutLinks);
  expect(performance.now() - startedAt).toBeLessThan(4_000);
  media.clear();
  expect(await pages()).toEqual(before.pages);
});

test('NFR-06: without its database the service answers 503', async () => {
  const databaseUrl = 'postgres://nobody:nothing@127.0.0.1:1/none';
  const nowhere = await h.instance({ databaseUrl });
  expect((await nowhere.history(O1)).status).toBe(503);
  expect((await nowhere.own(resident())).status).toBe(503);
  expect((await nowhere.call('GET', '/health/ready', {})).status).toBe(503);
  expect((await nowhere.call('GET', '/health/live', {})).status).toBe(200);
});
