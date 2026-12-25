import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import {
  CITY_A,
  CITY_B,
  content,
  Harness,
  K,
  KB,
  O1,
  O2,
  OB,
  problem,
  resident,
  type Instance,
} from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());
let r1 = resident();
beforeEach(() => {
  r1 = resident();
});

/** Sends it, checks that nothing has changed, and returns the answer. */
async function refused(body: ReturnType<typeof content>, files = body.mediaIds, key?: string) {
  const before = await h.state(...files);
  const reply = await service.submit(r1, body, key);
  expect(await h.state(...files)).toEqual(before);
  const { code, errors = [] } = problem(reply);
  return { status: reply.status, code, errors };
}

test('AC-08 ADM-07: a disabled, a foreign and an unknown category', async () => {
  const photo = await h.photo(r1);
  h.catalog.change(K, { enabled: false });
  expect(await refused(content([photo]))).toMatchObject({ status: 422, code: 'CATEGORY_DISABLED' });
  h.catalog.change(K, { enabled: true });
  for (const categoryId of [KB, randomUUID()]) {
    expect(await refused(content([photo], { categoryId }))).toEqual({
      ...{ status: 400, code: 'VALIDATION_FAILED' },
      errors: [{ field: 'categoryId', reason: 'INVALID' }],
    });
  }
});

test('AC-09 CMP-02: an unknown and a hidden object, and a city that is switched off', async () => {
  const photo = await h.photo(r1);
  const unknown = await refused(content([photo], { objectId: randomUUID() }));
  expect(unknown).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  h.geo.change(O2, { status: 'HIDDEN' });
  expect(await refused(content([photo], { objectId: O2 }))).toEqual({
    ...{ status: 409, code: 'CONFLICT' },
    errors: [{ field: 'objectId', reason: 'INVALID' }],
  });
  h.geo.publish(CITY_A);
  const inB = await h.photo(r1, { cityId: CITY_B });
  expect(await refused(content([inB], { objectId: OB }))).toEqual(unknown);
  h.geo.publish(CITY_A, CITY_B);
});

test('AC-05 D-02: failed and unfinished files are named, and the key stays free', async () => {
  const good = await h.photo(r1);
  const failed = await h.photo(r1, { status: 'FAILED' });
  const uploading = await h.photo(r1, { status: 'UPLOADING' });
  const key = randomUUID();
  expect(await refused(content([good, failed, uploading]), undefined, key)).toEqual({
    ...{ status: 409, code: 'CONFLICT' },
    errors: [
      { field: 'mediaIds[1]', reason: 'FILE_FAILED' },
      { field: 'mediaIds[2]', reason: 'FILE_UPLOADING' },
    ],
  });
  expect((await service.submit(r1, content([good]), key)).status).toBe(201);
});

test('AC-06 ROLE-02, PRV-01: every kind of unavailable file gives the same answer', async () => {
  const r2 = resident();
  const good = await h.photo(r1);
  const expired = await h.photo(r1, { expiresAt: new Date(Date.now() - 1000) });
  const removed = await h.photo(r1);
  await h.mediaService.remove(r1, removed);
  const attached = await h.photo(r1);
  await h.mediaService.attach(r1, [attached], randomUUID());
  // The same ID on the staff side is another account.
  const staff = { ...r1, type: 'STAFF', role: 'EXECUTOR', cityId: CITY_A, unitIds: [] } as const;
  const kinds = {
    foreign: await h.photo(r2),
    'of another city': await h.photo(r1, { cityId: CITY_B }),
    'of staff': await h.photo(staff),
    ...{ expired, removed, attached },
  };
  const expected = {
    ...{ status: 404, code: 'NOT_FOUND' },
    errors: [{ field: 'mediaIds[1]', reason: 'FILE_UNAVAILABLE' }],
  };
  for (const [kind, id] of Object.entries(kinds)) {
    expect(await refused(content([good, id])), kind).toEqual(expected);
  }
  expect(await refused(content([good, randomUUID()]), [good])).toEqual(expected);
  // Each bad one is named, and the good one between them is not.
  const both = await refused(content([kinds.foreign, good, kinds.attached]));
  expect(both.errors.map(({ field }) => field)).toEqual(['mediaIds[0]', 'mediaIds[2]']);
});

test('AC-07 CMP-03: the number of photos and videos follows the city', async () => {
  const photos = await Promise.all(Array.from({ length: 6 }, () => h.photo(r1)));
  const videos = [await h.photo(r1, { kind: 'VIDEO' }), await h.photo(r1, { kind: 'VIDEO' })];
  const tooMany = { status: 422, code: 'MEDIA_LIMIT_EXCEEDED' };
  expect(await refused(content(photos))).toMatchObject(tooMany);
  expect(await refused(content(videos))).toMatchObject(tooMany);
  const all = [...photos.slice(0, 5), ...videos.slice(0, 1)];
  const id = await service.submitted(r1, content(all));
  expect((await h.filesOf(id)).map(({ media_id }) => media_id)).toEqual(all);
  expect((await service.ownPage(r1, id)).body.files.map(({ kind }) => kind)).toEqual([
    ...Array.from({ length: 5 }, () => 'PHOTO'),
    'VIDEO',
  ]);
  expect((await service.history(O1)).body.items).toHaveLength(2);
});
