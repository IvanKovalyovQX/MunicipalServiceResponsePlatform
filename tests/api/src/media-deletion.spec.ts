import { randomUUID } from 'node:crypto';
import { photo, videoWithEverything } from 'media-service/test-files';
import type { MediaFacts } from '@msrp/contracts/internal';
import {
  accountId,
  attach,
  download,
  internal,
  itemOf,
  linksOf,
  ownRow,
  processed,
  requestUpload,
  rows,
  sentFile,
} from './fixtures/media.ts';
import { signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

test('AC-59 PRV-07 DF-09: a deleted account loses its files and leaves the complaint its own', async () => {
  test.setTimeout(180_000);
  const [{ visitor }, { visitor: neighbour }] = await Promise.all([
    signedInResident(),
    signedInResident(),
  ]);
  const owner = await accountId(visitor, 'resident');
  const [ready, loose, failed, others] = await Promise.all([
    processed(visitor, 'resident', 'PHOTO'),
    processed(visitor, 'resident', 'PHOTO', await photo('jpg')),
    processed(visitor, 'resident', 'PHOTO', Buffer.from('only words')),
    processed(neighbour, 'resident', 'PHOTO'),
  ]);
  expect([ready.status, loose.status, failed.status]).toEqual(['READY', 'READY', 'FAILED']);
  const uploading = await requestUpload(visitor, 'resident', 'PHOTO', 1000);
  const before = await ownRow(others.id);

  const complaintId = randomUUID();
  const video = await sentFile(visitor, 'resident', 'VIDEO', await videoWithEverything());
  await visitor.post(`/media/${video}/complete`, {}, 200);
  expect((await attach(owner, 'resident', complaintId, [ready.id, video])).status).toBe(200);
  expect((await itemOf(visitor, 'resident', video)).status).toBe('PROCESSING');
  const previewOfLoose = loose.preview?.url ?? '';
  await download(previewOfLoose);
  await visitor.call('DELETE', '/me', undefined, 204);

  const attached = [ready.id, video];
  const removed = [loose.id, failed.id, uploading.id];
  const facts = async (mediaIds: string[]) =>
    (await internal<{ items: MediaFacts[] }>('query', { mediaIds })).body.items;
  await expect.poll(() => facts(removed), { timeout: 60_000 }).toEqual([]);
  await expect
    .poll(async () => (await fetch(previewOfLoose)).status, { timeout: 60_000 })
    .toBe(404);
  await expect
    .poll(async () => (await facts(attached)).map(({ status }) => status), { timeout: 60_000 })
    .toEqual(['READY', 'READY']);
  for (const { file, preview } of await linksOf(complaintId, attached)) {
    await download(file?.url);
    await download(preview?.url);
  }
  for (const item of await facts(attached)) expect(item).not.toHaveProperty('ownerId');
  const held = await rows('SELECT 1 FROM media m WHERE m::text LIKE $1', [`%${owner}%`]);
  expect(held).toEqual([]);
  expect((await attach(owner, 'resident', complaintId, [loose.id])).status).toBe(404);
  expect(await ownRow(others.id)).toEqual(before);
  await download((await itemOf(neighbour, 'resident', others.id)).preview?.url);
});
