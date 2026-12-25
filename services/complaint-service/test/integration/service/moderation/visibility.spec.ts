import { afterAll, beforeAll, expect, test } from 'vitest';
import { HttpFaultProxy } from '@msrp/test-kit';
import { Harness, TEXT, type Instance } from '../../harness.ts';
import { linked, Prepared, publicView } from '../../prepared.ts';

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

type Case = ['SHOW' | 'HIDE', boolean, boolean, string | undefined];
const cases: Case[] = [
  ['SHOW', false, false, undefined],
  ['HIDE', false, false, 'DESCRIPTION'],
  ['SHOW', true, false, 'FILES'],
  ['HIDE', true, false, 'DESCRIPTION_AND_FILES'],
  ['HIDE', true, true, 'ALL'],
  ['SHOW', true, true, 'ALL_FILES'],
];

test.each(cases)(
  'AC-04 AC-05 PRV-04 D-14: text %s, first file hidden: %s, second: %s',
  async (text, isFirstHidden, isSecondHidden, note) => {
    const { id, author, f1, f2 } = await given.w();
    const before = await h.trace(id);
    const files = [
      { id: f1, hidden: isFirstHidden },
      { id: f2, hidden: isSecondHidden },
    ];
    const reply = await h.decide(service, given.pa, id, { text, files });
    expect([reply.status, reply.body]).toEqual([200, { id, moderationVersion: 1 }]);
    // Only the decision itself has changed.
    const { moderation_status: status, ...after } = (await h.trace(id)).complaint;
    expect(status).not.toBe('PENDING');
    expect({ ...after, moderation_version: 0 }).toEqual({
      ...{ ...before.complaint, moderation_status: undefined },
    });
    const waiting = (await service.waitingList(given.pa)).body.items;
    expect(waiting.map((it) => it.id)).not.toContain(id);

    media.calls.length = 0;
    const seen = await publicView(service, id);
    const shown = files.filter(({ hidden }) => !hidden).map((file) => file.id);
    expect(seen.files).toEqual(shown);
    for (const { file, preview } of seen.page.files) {
      for (const link of [file, preview]) expect((await fetch(link?.url ?? '')).status).toBe(200);
    }
    for (const answer of [seen.page, seen.item, seen.similar]) {
      expect(answer?.description).toBe(text === 'SHOW' ? TEXT : undefined);
      expect(answer?.notShown).toEqual(note && { content: note });
    }
    // Not even asked for.
    const asked = JSON.stringify(media.callsTo('/internal/media/links').map(({ body }) => body));
    for (const file of files) expect(asked.includes(file.id)).toBe(!file.hidden);
    expect(seen.all).not.toMatch(/moderat|comment|"reason"/i);

    const own = (await service.ownPage(author, id)).body;
    const card = (await service.card(given.ex1, id)).body;
    for (const answer of [own, card]) {
      expect([answer.description, linked(answer.files)]).toEqual([TEXT, [f1, f2]]);
    }
  },
);
