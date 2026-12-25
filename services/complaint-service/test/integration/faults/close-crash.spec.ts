import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { ChildService } from '../child.ts';
import { Harness, portalAdmin, resident, staff } from '../harness.ts';

const ATTACH = '/internal/media/attachments';
let h: Harness;
let service: ChildService;
let media: HttpFaultProxy;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.child({ mediaUrl: media.url });
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'test'; END $$`);
});
afterAll(async () => {
  await h.end();
  await media.down();
});

type Sent = Promise<{ status: number } | null>;
const killAt = async (gate: ReturnType<HttpFaultProxy['holdAnswer']>, send: () => Sent) => {
  const sent = send();
  await gate.arrived();
  expect(await h.attempts()).toHaveLength(1);
  await service.end('SIGKILL');
  gate.discard();
  expect(await sent).toBeNull();
  await service.start();
};
const failures: [string, boolean, (send: () => Sent) => Promise<void>][] = [
  [
    'killed before the files are attached',
    false,
    (send) => killAt(media.holdRequest(ATTACH), send),
  ],
  ['killed before saving', true, (send) => killAt(media.holdAnswer(ATTACH), send)],
  [
    'without the answer of media-service',
    true,
    async (send) => {
      media.dropAnswer(ATTACH);
      expect((await send())?.status).toBe(502);
    },
  ],
  [
    'when the database refuses to save',
    true,
    async (send) => {
      await h.rows(`CREATE TRIGGER fails BEFORE INSERT ON complaint_media
        FOR EACH ROW EXECUTE FUNCTION fail()`);
      expect((await send())?.status).toBe(503);
      await h.rows('DROP TRIGGER fails ON complaint_media');
    },
  ],
];

test.each(failures)(
  'AC-32 LIF-06: a closing that ends %s shows nothing, and can be repeated',
  async (_name, isAttached, fail) => {
    const r1 = resident();
    const id = await h.complaint(service, r1);
    await h.done(service, ex1, id, 'take');
    const photo = await h.photo(ex1);
    const before = await h.trace(id);
    const close = () =>
      service.act(ex1, id, 'close', { version: 2, evidenceMediaIds: [photo] }).catch(() => null);
    await fail(close);

    expect((await h.mediaRow(photo)).complaint_id).toBe(isAttached ? id : null);
    expect(await h.trace(id)).toEqual(before);
    const pages = async () => {
      const [card, own, open] = await Promise.all([
        service.card(ex1, id),
        service.ownPage(r1, id),
        service.page(id),
      ]);
      return [card, own, open].map(({ body }) => [body.status, body.evidence.length]);
    };
    expect(await pages()).toEqual(Array(3).fill(['IN_PROGRESS', 0]));

    expect((await close())?.status).toBe(200);
    expect(await pages()).toEqual(Array(3).fill(['CLOSED', 1]));
    const after = await h.trace(id);
    expect([after.log.length, after.events.length]).toEqual([3, 3]);
    await h.rows('DELETE FROM closing_attempt');
  },
);

test('AC-NFR-02 invariant 8: the log of the service tells no comment, file or person', async () => {
  const id = await h.taken(service, ex1);
  const [comment, photo] = ['MARKER-7788', await h.photo(ex1)];
  await h.done(service, portalAdmin(), id, 'release', { comment });
  await h.done(service, ex1, id, 'take');
  await h.done(service, ex1, id, 'close', { evidenceMediaIds: [photo], comment });
  expect(service.output).toContain('staff action stopped');
  const { catalogToken, mediaToken, identityToken, gatewayToken } = h.settings;
  const tokens = [catalogToken, mediaToken, identityToken, gatewayToken];
  for (const secret of [...tokens, comment, ex1.accountId, 'MARKER-4471', 'X-Amz-']) {
    expect(service.output).not.toContain(secret);
  }
});
