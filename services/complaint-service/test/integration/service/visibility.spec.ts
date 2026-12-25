import { randomUUID } from 'node:crypto';
import type { ComplaintFile } from '@msrp/contracts';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  content,
  Harness,
  K,
  O1,
  problem,
  resident,
  TEXT,
  type Instance,
  type Reply,
} from '../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

const moderate = (id: string, moderation: string) =>
  h.rows('UPDATE complaint SET moderation_status = $2 WHERE id = $1', [id, moderation]);
const hide = (mediaId: string, isHidden: boolean) =>
  h.rows('UPDATE complaint_media SET is_hidden = $2 WHERE media_id = $1', [mediaId, isHidden]);
/** The files behind the links, all of which have to open. */
async function opened(files: readonly ComplaintFile[]): Promise<string[]> {
  const ids = [];
  for (const { file, preview } of files) {
    for (const link of [file, preview]) expect((await fetch(link?.url ?? '')).status).toBe(200);
    ids.push(new URL(file?.url ?? '').pathname.split('/')[2] ?? '');
  }
  return ids;
}

test('AC-30 PRV-02, PRV-06: what the public sees follows the moderator', async () => {
  const r1 = resident();
  const [p1, p2] = [await h.photo(r1), await h.photo(r1)];
  const id = await service.submitted(r1, content([p1, p2]));
  const evidence = await h.close(id);
  const cases: [string, string[], string | undefined, string[], string[]][] = [
    ['PENDING', [], undefined, [], [evidence]],
    ['APPROVED', [], TEXT, [p1, p2], [evidence]],
    ['TEXT_HIDDEN', [], undefined, [p1, p2], [evidence]],
    ['APPROVED', [p1], TEXT, [p2], [evidence]],
    ['TEXT_HIDDEN', [p2], undefined, [p1], [evidence]],
    ['APPROVED', [evidence], TEXT, [p1, p2], []],
    ['PENDING', [evidence], undefined, [], []],
    ['APPROVED', [p1, p2, evidence], TEXT, [], []],
  ];
  for (const [moderation, hidden, text, files, shownEvidence] of cases) {
    const name = `${moderation}, ${hidden.length} hidden`;
    await moderate(id, moderation);
    for (const file of [p1, p2, evidence]) await hide(file, hidden.includes(file));
    media.calls.splice(0);
    const { body } = await service.page(id);
    expect(body.description, name).toBe(text);
    expect(await opened(body.files), name).toEqual(files);
    expect(await opened(body.evidence), name).toEqual(shownEvidence);
    expect(body.filesUnavailable, name).toBe(false);
    // Not even asked for.
    const isAsked = media.callsTo('/internal/media/links').length > 0;
    expect(isAsked, name).toBe(files.length + shownEvidence.length > 0);
    for (const file of hidden) expect(JSON.stringify(body), name).not.toContain(file);

    const [item] = (await service.history(O1)).body.items;
    expect([item?.description, item?.evidenceCount], name).toEqual([text, shownEvidence.length]);

    const own = (await service.ownPage(r1, id)).body;
    expect(own.description, name).toBe(TEXT);
    expect(await opened(own.files), name).toEqual([p1, p2]);
    expect(await opened(own.evidence), name).toEqual([evidence]);
  }
});

test('AC-31 HIS-07: a rejected complaint is unknown to everybody but its author', async () => {
  const [r1, r2] = [resident(), resident()];
  const objectId = h.geo.addObject();
  const id = await h.complaint(service, r1, { objectId });
  await h.reject(id);
  expect((await service.history(objectId)).body.items).toEqual([]);
  const query = `?objectId=${objectId}&categoryId=${K}`;
  for (const actor of [r1, r2]) {
    expect((await service.similar(actor, query)).body.items).toEqual([]);
  }
  const unknown = randomUUID();
  const calls: ((it: string) => Promise<Reply<unknown>>)[] = [
    (it) => service.page(it),
    (it) => service.subscription(r2, it),
    (it) => service.subscription(r1, it),
    (it) => service.subscribe(r2, it),
    (it) => service.subscribe(r1, it),
  ];
  for (const call of calls) {
    const [rejected, missing] = await Promise.all([call(id), call(unknown)]);
    expect(rejected.status).toBe(404);
    expect({ ...problem(rejected), correlationId: null }).toEqual({
      ...problem(missing),
      correlationId: null,
    });
  }
  expect((await service.own(r1)).body.items.map((it) => it.id)).toEqual([id]);
  expect((await service.ownPage(r1, id)).status).toBe(200);
});
