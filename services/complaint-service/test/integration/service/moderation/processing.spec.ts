import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { OwnScanner } from 'media-service/test-scanner';
import { photo } from 'media-service/test-files';
import { content, Harness, problem, resident, type Instance } from '../../harness.ts';
import { expectUndecided, Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
let scanner: OwnScanner;
beforeAll(async () => {
  scanner = await OwnScanner.start();
  h = await Harness.create({ settings: { scanner: { host: '127.0.0.1', port: scanner.port } } });
  service = await h.running();
  given = new Prepared(h, service);
  await scanner.stop();
});
afterAll(async () => {
  await h.end();
  await scanner.remove();
});

const show = (...ids: string[]) => ({
  text: 'SHOW',
  files: ids.map((id) => ({ id, hidden: false })),
});

test('AC-07 DF-3 PRV-02: nothing is decided while a file is processed, except evidence', async () => {
  const r1 = resident();
  const [f1, f2] = [await h.photo(r1), await h.photo(r1)];
  const f3 = await h.mediaService.upload(r1, 'PHOTO', await photo('jpg'));
  const id = await service.submitted(r1, content([f1, f2, f3]));
  const e1 = await h.closed(service, given.ex1, id);
  const decide = (body: object) => h.decide(service, given.pa, id, body);

  const before = await h.trace(id);
  for (const files of [[f1, f2], [f1, f2, f3], [f1]]) {
    const reply = await decide(show(...files));
    expect([reply.status, problem(reply).code]).toEqual([409, 'CONFLICT']);
    expect(problem(reply).errors).toEqual([{ field: 'files', reason: 'FILE_PROCESSING' }]);
  }
  expect(await h.trace(id)).toEqual(before);

  const hide = { files: [{ id: e1, hidden: true }], comment: 'На фото видно людину' };
  expect((await decide(hide)).body).toEqual({ id, moderationVersion: 1 });
  const isWaiting = async () =>
    (await service.waitingList(given.pa)).body.items.find((it) => it.id === id);
  expect(await isWaiting()).toMatchObject({ filesProcessing: true });

  await scanner.startAgain();
  const isReady = async () =>
    (await h.filesOf(id)).some((it) => it.media_id === f3 && it.status === 'READY');
  await vi.waitUntil(isReady, { timeout: 50_000, interval: 100 });
  expect(await isWaiting()).toMatchObject({ filesProcessing: false });
  const refused = await decide(show(f1, f2));
  expect([refused.status, problem(refused).errors]).toEqual([
    400,
    [{ field: 'files', reason: 'REQUIRED' }],
  ]);
  await expectUndecided(service, id, f1, f2, f3);

  expect((await decide(show(f1, f2, f3))).status).toBe(200);
  const seen = await publicView(service, id);
  expect([seen.files, seen.evidence]).toEqual([[f1, f2, f3], []]);
  expect(seen.page.notShown).toEqual({ evidence: 'ALL' });
});

test('AC-08 CMP-02: a failed file is not named, and holds nothing up', async () => {
  const [r1, r2] = [resident(), resident()];
  const f1 = await h.photo(r1);
  // Nothing scans them yet, so they can be submitted.
  await scanner.stop();
  const broken = (await photo('jpg')).subarray(0, 200);
  const x = await h.mediaService.upload(r1, 'PHOTO', broken);
  const y = await h.mediaService.upload(r2, 'PHOTO', broken);
  const some = await service.submitted(r1, content([f1, x]));
  const none = await service.submitted(r2, content([y]));
  await scanner.startAgain();
  for (const [id, file] of [
    [some, x],
    [none, y],
  ] as const) {
    const hasFailed = async () =>
      (await h.filesOf(id)).some((it) => it.media_id === file && it.status === 'FAILED');
    await vi.waitUntil(hasFailed, { timeout: 50_000, interval: 100 });
  }
  const before = await h.trace(some);
  const refused = await h.decide(service, given.pa, some, show(f1, x));
  expect([refused.status, problem(refused).errors?.map(({ field }) => field)]).toEqual([
    400,
    ['files[1]'],
  ]);
  expect(await h.trace(some)).toEqual(before);

  await h.decided(service, given.pa, some, show(f1));
  await h.decided(service, given.pa, none, { text: 'SHOW' });
  const [first, second] = [await publicView(service, some), await publicView(service, none)];
  expect([first.files, second.files]).toEqual([[f1], []]);
  for (const { page, all } of [first, second]) {
    expect(page.notShown).toBeUndefined();
    expect(all).not.toContain('FAILED');
    for (const failed of [x, y]) expect(all).not.toContain(failed);
  }
});
