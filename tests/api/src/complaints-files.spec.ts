import { randomUUID } from 'node:crypto';
import { photo, video } from 'media-service/test-files';
import { contentOf, photoInCity, send, stateOf, submitted } from './fixtures/complaints.ts';
import { ownRow, processed, rows, sentFile } from './fixtures/media.ts';
import { CITY_B, signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

test.setTimeout(240_000);
const idOf = async (made: Promise<{ id: string }>) => (await made).id;

test('AC-05 CMP-04, D-02: failed and unfinished files are named', async () => {
  const { visitor } = await signedInResident();
  const [ready, failed, uploading] = await Promise.all([
    idOf(processed(visitor, 'resident', 'PHOTO')),
    idOf(processed(visitor, 'resident', 'PHOTO', Buffer.from('only words'))),
    sentFile(visitor, 'resident'),
  ]);
  const body = await contentOf(visitor, { mediaIds: [ready, failed, uploading] });
  const before = [await stateOf(visitor), await ownRow(ready)];
  const key = randomUUID();
  const refused = await send(visitor, body, key);
  expect(refused.status()).toBe(409);
  expect(await refused.json()).toMatchObject({
    code: 'CONFLICT',
    errors: [
      { field: 'mediaIds[1]', reason: 'FILE_FAILED' },
      { field: 'mediaIds[2]', reason: 'FILE_UPLOADING' },
    ],
  });
  expect([await stateOf(visitor), await ownRow(ready)]).toEqual(before);
  expect((await send(visitor, { ...body, mediaIds: [ready] }, key)).status()).toBe(201);
});

test('AC-06 ROLE-02, PRV-01: six kinds of unavailable files look the same', async () => {
  const [{ visitor }, { visitor: other }] = await Promise.all([
    signedInResident(),
    signedInResident(),
  ]);
  const own = () => idOf(processed(visitor, 'resident', 'PHOTO'));
  const [good, foreign, removed, expired, attached, inB] = await Promise.all([
    own(),
    idOf(processed(other, 'resident', 'PHOTO')),
    own(),
    own(),
    own(),
    photo('png', 80, 60).then((bytes) => photoInCity(visitor, CITY_B, bytes)),
  ]);
  await visitor.call('DELETE', `/media/${removed}`, undefined, 204);
  await submitted(visitor, { mediaIds: [attached] });
  // The regular cleaning may remove it at any moment, which changes nothing here.
  await rows(`UPDATE media SET expires_at = now() - interval '1 second' WHERE id = $1`, [expired]);
  const body = await contentOf(visitor, { mediaIds: [good] });
  const read = async () => [await stateOf(visitor), await ownRow(good), await ownRow(foreign)];
  const before = await read();
  const kinds = { foreign, inB, removed, expired, attached, unknown: randomUUID() };
  for (const [kind, id] of Object.entries(kinds)) {
    const refused = await send(visitor, { ...body, mediaIds: [good, id] });
    const answer = { ...((await refused.json()) as object), correlationId: null };
    expect([refused.status(), answer], kind).toEqual([
      404,
      {
        ...{ type: 'about:blank', title: expect.any(String), status: 404, code: 'NOT_FOUND' },
        ...{ correlationId: null, errors: [{ field: 'mediaIds[1]', reason: 'FILE_UNAVAILABLE' }] },
      },
    ]);
  }
  expect(await read()).toEqual(before);
});

test('AC-07 CMP-03: five photos and one video, not more', async () => {
  const { visitor } = await signedInResident();
  const film = await video({ name: 'two-limits.mp4', seconds: 1 });
  const all = await Promise.all([
    ...Array.from({ length: 6 }, () => idOf(processed(visitor, 'resident', 'PHOTO'))),
    ...Array.from({ length: 2 }, () => idOf(processed(visitor, 'resident', 'VIDEO', film))),
  ]);
  const [photos, videos] = [all.slice(0, 6), all.slice(6)];
  const body = await contentOf(visitor, { mediaIds: photos });
  for (const mediaIds of [photos, videos]) {
    const refused = await send(visitor, { ...body, mediaIds });
    expect(refused.status()).toBe(422);
    expect(await refused.json()).toMatchObject({ code: 'MEDIA_LIMIT_EXCEEDED' });
  }
  const mediaIds = [...photos.slice(0, 5), ...videos.slice(0, 1)];
  expect((await send(visitor, { ...body, mediaIds })).status()).toBe(201);
});
