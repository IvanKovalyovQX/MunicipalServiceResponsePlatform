import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { HttpFaultProxy } from '@msrp/test-kit';
import { Harness, type Instance } from '../../harness.ts';
import { linked, Prepared } from '../../prepared.ts';

const LINKS = '/internal/media/links';
let h: Harness;
let service: Instance;
let given: Prepared;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
  given = new Prepared(h, service);
});
afterAll(async () => {
  await h.end();
  await media.down();
});

test('AC-31 R-1 W-04: more than 100 files have their links, or none has', async () => {
  const { ex1 } = given;
  const { id, author } = await given.shown(given.w());
  const rounds: string[][] = [];
  for (let round = 0; round < 18; round++) {
    const kinds = ['PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'PHOTO', 'VIDEO'] as const;
    const files = await Promise.all(kinds.map((kind) => h.photo(ex1, { kind })));
    await h.done(service, ex1, id, 'take');
    await h.done(service, ex1, id, 'close', { evidenceMediaIds: files });
    rounds.unshift(files);
    if (round < 17) await h.reopened(service, author, id);
  }
  const reads = [
    () => service.page(id),
    () => service.ownPage(author, id),
    () => service.card(ex1, id),
  ];
  for (const read of reads) {
    media.calls.length = 0;
    const startedAt = performance.now();
    const { status, body } = await read();
    expect(performance.now() - startedAt).toBeLessThan(5_000);
    expect([status, body.filesUnavailable]).toEqual([200, false]);
    const [current, ...earlier] = rounds;
    expect(linked(body.evidence)).toEqual(current);
    expect(body.earlierEvidence?.map(({ files }) => linked(files))).toEqual(earlier);
    expect(linked(body.files)).toHaveLength(2);
    const sizes = media.callsTo(LINKS).map((call) => {
      return (JSON.parse(call.body) as { mediaIds: string[] }).mediaIds.length;
    });
    expect(sizes.sort()).toEqual([10, 100]);
    const files = [body.evidence, ...(body.earlierEvidence ?? []).map((it) => it.files)].flat();
    const opened = await Promise.all(files.map(async ({ file }) => fetch(file?.url ?? '')));
    expect(opened.every((it) => it.status === 200)).toBe(true);
  }

  for (const read of reads) {
    media.calls.length = 0;
    media.dropAnswer(LINKS);
    const startedAt = performance.now();
    const { status, body } = await read();
    expect(performance.now() - startedAt).toBeLessThan(5_000);
    // The answer does not wait for the other call, and the next read must not meet it.
    await vi.waitUntil(() => media.callsTo(LINKS).every((call) => call.status === 200));
    expect(media.callsTo(LINKS)).toHaveLength(2);
    expect([status, body.filesUnavailable]).toEqual([200, true]);
    const text = JSON.stringify(body);
    expect(text).not.toContain('"url"');
    expect(body.earlierEvidence).toHaveLength(17);
  }
});
