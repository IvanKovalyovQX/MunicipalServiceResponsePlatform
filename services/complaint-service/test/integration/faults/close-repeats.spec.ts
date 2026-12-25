import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Client, Harness, problem, staff, type Instance } from '../harness.ts';

const ATTACH = '/internal/media/attachments';
const RELEASE = '/internal/media/releases';
let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
let front: HttpFaultProxy;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
  front = await new HttpFaultProxy(service.url).up();
});
afterAll(async () => {
  await h.end();
  await media.down();
  await front.down();
});

/** Everything that the job would ever do. */
async function finishJob() {
  await service.service.releaseEvidence();
  await h.ageReleases(60);
  await service.service.releaseEvidence();
  expect(await h.attempts()).toEqual([]);
}
const isEvidence = async (photo: string, id: string) => {
  const { complaint_id, purpose, expires_at } = await h.mediaRow(photo);
  return complaint_id === id && purpose === 'EVIDENCE' && expires_at === null;
};

test('AC-31 CMP-09 DF-01: the same closing twice at once, and again, happens once', async () => {
  const id = await h.taken(service, ex1);
  const photo = await h.photo(ex1);
  const close = () =>
    service.act(ex1, id, 'close', { version: 2, evidenceMediaIds: [photo], comment: 'x' });
  const gate = media.holdRequest(ATTACH, 2);
  const both = [close(), close()];
  await gate.arrived(2);
  gate.release();
  const answers = [...(await Promise.all(both)), await close()];
  await media.down();
  await h.catalog.stop();
  answers.push(await close());
  await h.catalog.start();
  await media.up();
  for (const { status, body } of answers) {
    expect([status, body]).toEqual([200, { id, status: 'CLOSED', version: 3 }]);
  }
  const { log, events } = await h.trace(id);
  expect([log.length, events.length]).toEqual([3, 3]);
  const releases = media.callsTo(RELEASE).length;
  await finishJob();
  expect(media.callsTo(RELEASE)).toHaveLength(releases);
  expect(await isEvidence(photo, id)).toBe(true);
  expect((await service.page(id)).body.evidence).toHaveLength(1);
});

test('AC-31 CMP-09: a closing whose answer was lost is answered by the repeat', async () => {
  const id = await h.taken(service, ex1);
  const body = { version: 2, evidenceMediaIds: [await h.photo(ex1)] };
  const client = new Client(front.url);
  front.dropAnswer(`/api/v1/staff/complaints/${id}/close`);
  await expect(client.act(ex1, id, 'close', body)).rejects.toThrow();
  const saved = await h.trace(id);
  expect(saved.complaint.status).toBe('CLOSED');
  expect((await client.act(ex1, id, 'close', body)).status).toBe(200);
  expect(await h.trace(id)).toEqual(saved);
});

test('S1 I2: of two closings with different files one wins, and keeps its file', async () => {
  const id = await h.taken(service, ex1);
  const photos = [await h.photo(ex1), await h.photo(ex1)];
  const gate = media.holdRequest(ATTACH, 2);
  const both = photos.map((photo) =>
    service.act(ex1, id, 'close', { version: 2, evidenceMediaIds: [photo] }),
  );
  await gate.arrived(2);
  gate.release();
  const answers = await Promise.all(both);
  const winner = answers.findIndex(({ status }) => status === 200);
  const loser = answers[1 - winner];
  if (!loser) throw new Error('Nobody won');
  expect([loser.status, problem(loser).code]).toEqual([409, 'VERSION_CONFLICT']);
  const [won, lost] = [photos[winner] ?? '', photos[1 - winner] ?? ''];
  await finishJob();
  expect(await isEvidence(won, id)).toBe(true);
  expect(await h.mediaRow(lost)).toMatchObject({ complaint_id: null, purpose: null });
  expect((await service.page(id)).body.evidence).toHaveLength(1);
});
