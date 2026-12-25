import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Harness, portalAdmin, staff, type Instance } from '../harness.ts';

const ATTACH = '/internal/media/attachments';
let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
const [ex1, pa] = [staff(), portalAdmin()];
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

/** Held until the caller has given up. */
async function closeLate(meanwhile: (id: string) => Promise<void>) {
  const id = await h.taken(service, ex1);
  const photo = await h.photo(ex1);
  const gate = media.holdRequest(ATTACH);
  const sent = service.act(ex1, id, 'close', { version: 2, evidenceMediaIds: [photo] });
  await gate.arrived();
  await meanwhile(id);
  expect((await sent).status).toBe(502);
  const deliver = async () => {
    gate.release();
    await vi.waitUntil(async () => (await h.mediaRow(photo)).complaint_id === id);
  };
  return { id, photo, deliver };
}

test('AC-36 LIF-04: returned while the files are on their way, the complaint stays waiting', async () => {
  const { id, photo, deliver } = await closeLate((it) =>
    h.done(service, pa, it, 'release', { comment: 'x' }),
  );
  await deliver();
  expect((await h.trace(id)).complaint).toMatchObject({ status: 'OPEN', assignee_id: null });
  const card = (await service.card(pa, id)).body;
  expect([card.evidence, card.log.length]).toEqual([[], 3]);
  await service.service.releaseEvidence();
  // Its number is still free, so the files wait with it.
  expect((await h.mediaRow(photo)).complaint_id).toBe(id);
  await h.rows('DELETE FROM closing_attempt');
});

test('AC-36 LIF-04: rejected meanwhile, files that arrive after the first release are freed', async () => {
  const { id, photo, deliver } = await closeLate((it) =>
    h.done(service, pa, it, 'reject', { reason: 'SPAM', comment: 'x' }),
  );
  await service.service.releaseEvidence();
  expect(media.callsTo('/internal/media/releases')).toHaveLength(1);
  await deliver();
  expect((await h.trace(id)).complaint.status).toBe('REJECTED');
  expect((await service.card(pa, id)).body.evidence).toEqual([]);
  await h.ageReleases(11);
  await service.service.releaseEvidence();
  expect((await h.mediaRow(photo)).complaint_id).toBeNull();
  expect(await h.attempts()).toEqual([]);
});

test.each([
  [
    'returned to the queue',
    409,
    (id: string) => h.done(service, pa, id, 'release', { comment: 'x' }),
  ],
  [
    'blocked',
    403,
    (_id: string, person: ReturnType<typeof staff>) =>
      service.service.receiveStaff(h.access(person, { revision: 2, active: false })),
  ],
] as const)(
  'AC-36 AC-44: %s between attaching and saving, nothing is closed',
  async (_what, status, meanwhile) => {
    const person = staff();
    const id = await h.taken(service, person);
    const photo = await h.photo(person);
    const gate = media.holdAnswer(ATTACH);
    const sent = service.act(person, id, 'close', { version: 2, evidenceMediaIds: [photo] });
    await gate.arrived();
    await meanwhile(id, person);
    gate.release();
    expect((await sent).status).toBe(status);
    const { complaint, log } = await h.trace(id);
    expect(complaint).toMatchObject({ status: 'OPEN', assignee_id: null });
    expect(log.map(({ action }) => action)).not.toContain('close');
    expect((await h.filesOf(id)).map(({ media_id }) => media_id)).not.toContain(photo);
    // The files wait for a repeat, or for the end of the complaint.
    expect((await h.mediaRow(photo)).complaint_id).toBe(id);
    expect((await h.attempts()).map(({ media_ids }) => media_ids)).toContainEqual([photo]);
  },
);
