import { randomUUID } from 'node:crypto';
import type { SubmitComplaint } from '@msrp/contracts';
import { HttpFaultProxy, type Gate } from '@msrp/test-kit';
import type { Actor } from '@msrp/service-kit';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { content, Harness, problem, resident, type Instance } from '../harness.ts';

const ATTACH = '/internal/media/attachments';
const RELEASE = '/internal/media/releases';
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
afterEach(() => {
  h.catalog.settings.complaintsPerDay = 10;
  media.calls.splice(0);
});

type Submit = () => ReturnType<Instance['submit']>;
/** Attached, but the answer was lost. */
async function unfinished(submit: Submit) {
  media.dropAnswer(ATTACH);
  expect((await submit()).status).toBe(502);
}
const refused = async (submit: Submit) => {
  const reply = await submit();
  expect([reply.status, problem(reply).code]).toEqual([429, 'DAILY_LIMIT_REACHED']);
};

/** Each ends with a release that nobody waits for any more, but that is still on its way. */
const ways: [string, (submit: Submit, hold: () => void) => Promise<void>][] = [
  [
    'recovery sent it',
    async (submit, hold) => {
      await unfinished(submit);
      await h.age(11);
      hold();
      await service.service.recover();
    },
  ],
  [
    'a refused repeat sent it',
    async (submit, hold) => {
      await unfinished(submit);
      h.catalog.settings.complaintsPerDay = 0;
      hold();
      await refused(submit);
    },
  ],
  [
    'a refused first request sent it',
    async (submit, hold) => {
      h.catalog.settings.complaintsPerDay = 1;
      const attached = media.holdAnswer(ATTACH);
      hold();
      const sent = submit();
      await attached.arrived();
      // Another complaint of the same resident takes the only place of the day.
      await h.complaint(service, actor);
      attached.release();
      await refused(submitted(sent));
    },
  ],
];
let actor: Actor;
const submitted = (sent: ReturnType<Submit>) => () => sent;

test.each(ways)(
  'AC-18 AC-24 CMP-09: a late release (%s) never frees the file of a saved complaint',
  async (_name, prepare) => {
    actor = resident();
    const photo = await h.photo(actor);
    const [key, body]: [string, SubmitComplaint] = [randomUUID(), content([photo])];
    const submit = () => service.submit(actor, body, key);
    let gate: Gate | undefined;
    await prepare(submit, () => (gate = media.holdRequest(RELEASE)));
    const { complaint_id: first } = await h.mediaRow(photo);
    expect(first).not.toBeNull();
    expect(media.callsTo(RELEASE)).toHaveLength(1);
    h.catalog.settings.complaintsPerDay = 10;

    // The release may arrive at any moment, so nothing may be saved with this file yet.
    const early = await submit();
    expect([early.status, problem(early).errors]).toEqual([
      404,
      [{ field: 'mediaIds[0]', reason: 'FILE_UNAVAILABLE' }],
    ]);
    gate?.release();
    await vi.waitUntil(async () => (await h.mediaRow(photo)).complaint_id === null);

    const saved = await submit();
    expect(saved.status).toBe(201);
    expect(saved.body.id).not.toBe(first);
    for (let run = 0; run < 2; run++) {
      await h.age(11);
      await service.service.recover();
    }
    expect(await h.unfinished()).toEqual([]);
    expect(await h.mediaRow(photo)).toMatchObject({
      ...{ complaint_id: saved.body.id, expires_at: null },
    });
  },
);
