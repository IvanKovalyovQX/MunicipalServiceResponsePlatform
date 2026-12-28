import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { photo, video } from './files.ts';
import { CITY_A, Harness, MINUTE, resident, TOKENS, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

test('AC-54 DF-08 PRV-06: links and facts for one complaint', async () => {
  const actor = resident();
  const ready = await h.seed(actor);
  const processing = await h.seed(actor, { status: 'PROCESSING' });
  const failed = await h.seed(actor, { status: 'PROCESSING' });
  const loose = await h.seed(actor);
  const c1 = randomUUID();
  const ids = [ready, processing, failed];
  await service.attach(actor, ids, c1);
  await h.rows(`UPDATE media SET status = 'FAILED', reason = 'DAMAGED' WHERE id = $1`, [failed]);

  const { status, body } = await service.links(c1, ids);
  expect(status).toBe(200);
  expect(
    body.items.map(({ id, status, file, preview }) => [id, status, !!file, !!preview]),
  ).toEqual([
    [ready, 'READY', true, true],
    [processing, 'PROCESSING', false, false],
    [failed, 'FAILED', false, false],
  ]);
  expect((await service.links(randomUUID(), [ready])).status).toBe(404);
  expect((await service.links(c1, [...ids, loose])).status).toBe(404);

  const facts = await service.facts([...ids, loose, randomUUID()]);
  const common = { kind: 'PHOTO', size: 1000, ownerType: 'RESIDENT', ownerId: actor.accountId };
  const attachment = { complaintId: c1, purpose: 'REPORT' };
  expect(facts.body.items).toEqual([
    { id: ready, status: 'READY', cityId: CITY_A, ...common, attachment },
    { id: processing, status: 'PROCESSING', cityId: CITY_A, ...common, attachment },
    { id: failed, status: 'FAILED', reason: 'DAMAGED', cityId: CITY_A, ...common, attachment },
    { id: loose, status: 'READY', cityId: CITY_A, ...common },
  ]);
});

describe('AC-55 DF-08: a link opens one object for ten minutes', () => {
  test('content types, end and tampering', async () => {
    const actor = resident();
    const picture = (await service.process(actor, 'PHOTO', await photo('jpg'))).id;
    const film = (await service.process(actor, 'VIDEO', await video({ name: 'small.mp4' }))).id;
    const own = (await service.get(actor, picture)).body.preview;
    const c1 = randomUUID();
    await service.attach(actor, [picture, film], c1);
    const linksAt = async (minutesAgo: number) => {
      h.clock.shiftMs = -minutesAgo * MINUTE;
      const { items } = (await service.links(c1, [picture, film])).body;
      h.clock.shiftMs = 0;
      return items.flatMap(({ file, preview }) => [file, preview]);
    };
    const statuses = (links: ({ url: string } | undefined)[]) =>
      Promise.all(links.map(async (it) => (await fetch(it?.url ?? '')).status));

    const links = [...(await linksAt(0)), own];
    const types = await Promise.all(
      links.map(async (it) => (await fetch(it?.url ?? '')).headers.get('content-type')),
    );
    const jpeg = 'image/jpeg';
    expect(types).toEqual([jpeg, jpeg, 'video/mp4', jpeg, jpeg]);
    for (const it of links) {
      const left = Date.parse(it?.expiresAt ?? '') - Date.now();
      expect(Math.abs(left - 600_000)).toBeLessThan(30_000);
    }
    expect(await statuses(await linksAt(9))).toEqual([200, 200, 200, 200]);
    expect(await statuses(await linksAt(11))).toEqual([403, 403, 403, 403]);

    // Another key with the signature of this one.
    const [first = { url: '' }] = links;
    const [firstKey = '', other = ''] = [`${picture}/1/file`, `${film}/1/file`];
    expect(first.url).toContain(firstKey);
    expect((await fetch(first.url.replace(firstKey, other))).status).toBe(403);
  });

  test('stage1-missed-checks AC-06 D-09 PRV-06: a browser is told to keep no copy, also of older files', async () => {
    const actor = resident();
    // Stored without any cache header, like every file from before the header was added.
    const older = await h.seed(actor);
    const picture = (await service.process(actor, 'PHOTO', await photo('jpg'))).id;
    const film = (await service.process(actor, 'VIDEO', await video({ name: 'small.mp4' }))).id;
    const own = (await service.get(actor, picture)).body.preview;
    const c1 = randomUUID();
    const ids = [older, picture, film];
    await service.attach(actor, ids, c1);
    const { items } = (await service.links(c1, ids)).body;
    const links = [...items.flatMap(({ file, preview }) => [file, preview]), own];
    expect(links).toHaveLength(7);

    for (const it of links) {
      const answer = await fetch(it?.url ?? '');
      expect(answer.status).toBe(200);
      expect(answer.headers.get('cache-control')).toBe('no-store');
    }
    // A player asks for parts of a video.
    const [file = { url: '' }] = items.flatMap(({ id, file }) =>
      id === film && file ? [file] : [],
    );
    const part = await fetch(file.url, { headers: { range: 'bytes=0-9' } });
    expect([part.status, part.headers.get('cache-control')]).toEqual([206, 'no-store']);
  });

  test('without a signature storage shows and takes nothing', async () => {
    const id = await h.seed(resident());
    const { endpoint, uploadBucket, resultBucket } = h.settings.storage;
    await h.put('upload', id, Buffer.from('upload'));
    const addresses = [
      ...[`${uploadBucket}/${id}`, `${resultBucket}/${id}/1/file`],
      ...[`${uploadBucket}/`, `${resultBucket}/`, `${resultBucket}/?list-type=2`],
    ];
    for (const address of addresses) {
      expect((await fetch(`${endpoint}/${address}`)).status, address).toBe(403);
    }
    for (const method of ['PUT', 'DELETE']) {
      for (const address of [`${uploadBucket}/${id}`, `${resultBucket}/${id}/1/file`]) {
        const answer = await fetch(`${endpoint}/${address}`, {
          ...{ method, ...(method === 'PUT' && { body: 'x' }) },
        });
        expect(answer.status, address).toBe(403);
      }
    }
    expect((await h.read(`${id}/1/file`)).toString()).toBe('file');
  });

  test('H6: an upload is never linked, whatever its status', async () => {
    const actor = resident();
    for (const status of ['UPLOADING', 'PROCESSING', 'READY', 'FAILED'] as const) {
      const id = await h.seed(actor, { status });
      expect(JSON.stringify((await service.get(actor, id)).body)).not.toContain(
        h.settings.storage.uploadBucket,
      );
    }
  });
});

test('AC-48 DF-08: internal routes open only for complaint-service', async () => {
  const id = await h.seed(resident());
  const bodies = {
    query: { mediaIds: [id] },
    links: { complaintId: randomUUID(), mediaIds: [id] },
    releases: { complaintId: randomUUID(), purpose: 'REPORT', mediaIds: [id] },
    attachments: { complaintId: randomUUID(), purpose: 'REPORT', mediaIds: [id] },
  };
  for (const [path, body] of Object.entries(bodies)) {
    for (const token of ['', TOKENS.gateway, 'catalog-token']) {
      expect((await service.internal(path, body, token)).status, path).toBe(401);
    }
  }
  expect((await service.internal('query', bodies.query)).status).toBe(200);
});
