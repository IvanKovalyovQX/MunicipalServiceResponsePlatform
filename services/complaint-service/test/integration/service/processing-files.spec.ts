import type { MediaKind } from '@msrp/contracts';
import { padJpeg, photo, testSignature } from 'media-service/test-files';
import { OwnScanner } from 'media-service/test-scanner';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { content, Harness, resident, type Actor, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
let scanner: OwnScanner;
beforeAll(async () => {
  scanner = await OwnScanner.start();
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: scanner.port } } });
  service = await h.running();
  await scanner.stop();
});
afterAll(async () => {
  await h.end();
  await scanner.remove();
});

const upload = (actor: Actor, bytes: Buffer, kind: MediaKind = 'PHOTO') =>
  h.mediaService.upload(actor, kind, bytes);

test('AC-04 AC-38 CMP-02, D-02: results come after submitting, and a failure changes nothing else', async () => {
  const r1 = resident();
  const good = await photo('jpg');
  const infected = padJpeg(good, good.length + 100, testSignature());
  const fine = await service.submitted(r1, content([await upload(r1, good)]));
  const all = await service.submitted(
    r1,
    content([await upload(r1, infected), await upload(r1, infected)]),
  );
  const some = await service.submitted(
    r1,
    content([await upload(r1, infected), await upload(r1, good)]),
  );
  const facts = () =>
    h.rows('SELECT id, status, unit_id, due_at, version FROM complaint ORDER BY id');
  const before = await facts();
  const statuses = async (id: string) =>
    (await service.ownPage(r1, id)).body.files.map(({ status }) => status);
  expect(await statuses(fine)).toEqual(['PROCESSING']);
  expect((await service.own(r1)).body.items.map(({ failedFiles }) => failedFiles)).toEqual([
    ...['NONE', 'NONE', 'NONE'],
  ]);

  await scanner.startAgain();
  await vi.waitUntil(
    async () =>
      (await h.rows(`SELECT 1 FROM complaint_media WHERE status = 'PROCESSING'`)).length === 0,
    { timeout: 50_000, interval: 200 },
  );
  expect(await statuses(fine)).toEqual(['READY']);
  const list = (await service.own(r1)).body.items;
  expect(new Map(list.map(({ id, failedFiles }) => [id, failedFiles]))).toEqual(
    new Map([
      [some, 'SOME'],
      [all, 'ALL'],
      [fine, 'NONE'],
    ]),
  );
  const { files } = (await service.ownPage(r1, some)).body;
  expect(files).toMatchObject([
    { status: 'FAILED', reason: 'UNSAFE' },
    { status: 'READY', file: {}, preview: {} },
  ]);
  expect(files[0]).not.toHaveProperty('file');
  expect(await facts()).toEqual(before);
});
