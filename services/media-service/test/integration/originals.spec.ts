import { createHash } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { padJpeg, photo, photoWithEverything, testSignature } from './files.ts';
import { Harness, resident, send, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

test('AC-23 D-01 PRV-05: the upload is gone as soon as the file has its final status', async () => {
  const actor = resident();
  const good = await service.process(actor, 'PHOTO', await photoWithEverything());
  const bad = await service.process(actor, 'PHOTO', Buffer.from('just a text'));
  expect([good.status, bad.status]).toEqual(['READY', 'FAILED']);
  expect(await h.objects('upload')).toEqual([]);
  expect(await h.objects('result')).toEqual([`${good.id}/1/file`, `${good.id}/1/preview`]);
  for (const { id } of [good, bad]) expect(await h.row(id)).toMatchObject({ original_key: null });
});

test('AC-24 DF-12: a permission used again after the end leaves nothing', async () => {
  const actor = resident();
  const [first, second] = [await photo('jpg'), await photo('jpg', 640, 480)];
  const bytes = padJpeg(first, 60_000);
  const again = padJpeg(second, 60_000);
  const tickets = [];
  for (const content of [bytes, Buffer.alloc(60_000, 1), bytes, bytes]) {
    const ticket = await service.ticket(actor, 'PHOTO', 60_000);
    expect((await send(ticket, content)).status).toBe(204);
    tickets.push(ticket);
  }
  const [ready, failed, removed, expired] = tickets.map(({ id }) => id) as [
    string,
    string,
    string,
    string,
  ];
  for (const id of [ready, failed]) await service.complete(actor, id);
  await service.work('PHOTO');
  await service.remove(actor, removed);
  await h.set(expired, 'expires_at', new Date(Date.now() - 1000));
  await service.service.upkeep.cleanUp();
  const states = async () => [
    (await service.get(actor, ready)).body.status,
    (await service.get(actor, failed)).body.status,
    (await service.get(actor, removed)).status,
    (await service.get(actor, expired)).status,
  ];
  expect(await states()).toEqual(['READY', 'FAILED', 404, 404]);
  const result = await h.read(`${ready}/1/file`);

  for (const ticket of tickets) expect((await send(ticket, again)).status).toBe(204);
  expect(await h.objects('upload')).toHaveLength(4);
  await service.service.upkeep.sweep();
  expect(await h.objects('upload')).toEqual([]);

  await h.set(ready, 'upload_expires_at', new Date(Date.now() - 1000));
  await h.put('upload', ready, again);
  await service.service.upkeep.sweep();
  expect(await h.objects('upload')).toEqual([]);
  expect(await states()).toEqual(['READY', 'FAILED', 404, 404]);
  expect((await h.read(`${ready}/1/file`)).equals(result)).toBe(true);
});

test('AC-67 PRV-05 DF-06: a file replaced during processing changes nothing', async () => {
  const actor = resident();
  const first = padJpeg(await photo('jpg'), 60_000);
  const second = padJpeg(await photo('jpg', 640, 480), 60_000, testSignature());
  const ticket = await service.ticket(actor, 'PHOTO', 60_000);
  await send(ticket, first);
  await service.complete(actor, ticket.id);

  // Stops the job right after it has taken its copy.
  const { storage } = service.service;
  const download = storage.download.bind(storage);
  storage.download = async (...args) => {
    const copy = await download(...args);
    expect((await send(ticket, second)).status).toBe(204);
    return copy;
  };
  await service.work('PHOTO');
  storage.download = download;

  expect((await service.get(actor, ticket.id)).body.status).toBe('READY');
  const checksum = createHash('sha256').update(first).digest('hex');
  expect(await h.row(ticket.id)).toMatchObject({ checksum });
  await service.service.upkeep.sweep();
  expect(await h.objects('upload', ticket.id)).toEqual([]);
});
