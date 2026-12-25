import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import {
  DISTRICT,
  Harness,
  KE,
  portalAdmin,
  resident,
  staff,
  UNIT_E,
  type Actor,
  type Instance,
} from '../harness.ts';

const ATTACH = '/internal/media/attachments';
const RELEASE = '/internal/media/releases';
let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
const [ex1, ex2] = [staff(), staff()];
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
});
beforeEach(() => void (media.calls.length = 0));
afterAll(async () => {
  await h.end();
  await media.down();
});

const runJob = () => service.service.releaseEvidence();
async function failAfterAttaching(actor: Actor, id: string, photos: string[]) {
  media.dropAnswer(ATTACH);
  const reply = await h.act(service, actor, id, 'close', { evidenceMediaIds: photos });
  expect(reply.status).toBe(502);
  for (const photo of photos) {
    expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: id, purpose: 'EVIDENCE' });
  }
}
async function expectFree(photo: string) {
  const { complaint_id, expires_at } = await h.mediaRow(photo);
  expect(complaint_id).toBeNull();
  const left = (expires_at?.getTime() ?? 0) - Date.now();
  expect(Math.abs(left - 24 * 3_600_000)).toBeLessThan(60_000);
}
const evidenceUrls = async (id: string, author: Actor) => {
  const pages = await Promise.all([
    service.page(id),
    service.ownPage(author, id),
    service.card(portalAdmin(), id),
  ]);
  return pages.map(({ body }) => JSON.stringify(body.evidence));
};

test('AC-33 invariant 1: a colleague closes, and only the own file proves it', async () => {
  const r1 = resident();
  const id = await h.complaint(service, r1);
  await h.done(service, ex1, id, 'take');
  const [x, y] = [await h.photo(ex1), await h.photo(ex2)];
  await failAfterAttaching(ex1, id, [x]);
  await h.done(service, ex1, id, 'release');
  await h.done(service, ex2, id, 'take');
  await h.done(service, ex2, id, 'close', { evidenceMediaIds: [y] });
  for (const evidence of await evidenceUrls(id, r1)) {
    expect(evidence).toContain(y);
    expect(evidence).not.toContain(x);
  }
  await runJob();
  await expectFree(x);
  // Once more later, and then the record is gone.
  expect(await h.attempts()).toHaveLength(1);
  await runJob();
  expect(media.callsTo(RELEASE)).toHaveLength(1);
  await h.ageReleases(11);
  await runJob();
  expect(media.callsTo(RELEASE)).toHaveLength(2);
  expect(await h.attempts()).toEqual([]);
  expect(await h.mediaRow(y)).toMatchObject({ complaint_id: id, expires_at: null });
  // The file can prove another closing.
  const next = await h.taken(service, ex1);
  await h.done(service, ex1, next, 'close', { evidenceMediaIds: [x] });
});

test('AC-34 invariant 1: a release that arrives late, twice, never takes evidence', async () => {
  const r1 = resident();
  const id = await h.complaint(service, r1);
  await h.done(service, ex1, id, 'take');
  const [x, z] = [await h.photo(ex1), await h.photo(ex1)];
  await failAfterAttaching(ex1, id, [x, z]);
  const gate = media.holdRequest(RELEASE);
  // Nothing is released while this closing can still be tried again.
  await runJob();
  expect(media.callsTo(RELEASE)).toEqual([]);
  await h.done(service, ex1, id, 'close', { evidenceMediaIds: [x] });
  const running = runJob();
  await gate.arrived();
  await running;
  const [call] = media.callsTo(RELEASE);
  if (!call) throw new Error('Nothing was released');
  expect(JSON.parse(call.body)).toEqual({
    ...{ complaintId: id, purpose: 'EVIDENCE', resolutionNo: 1, mediaIds: [z] },
  });
  // The caller has given up, so the record is still there.
  expect(await h.attempts()).toMatchObject([{ released_at: null }]);
  expect((await h.mediaRow(z)).complaint_id).toBe(id);

  const headers = {
    [SERVICE_TOKEN_HEADER]: h.settings.mediaToken,
    'content-type': 'application/json',
  };
  gate.release();
  for (let round = 0; round < 2; round++) {
    const sent = { method: 'POST', headers, body: call.body };
    expect((await fetch(`${h.mediaService.url}${RELEASE}`, sent)).status).toBe(204);
  }
  await expectFree(z);
  expect(await h.mediaRow(x)).toMatchObject({ complaint_id: id, expires_at: null });
  const [file] = (await service.page(id)).body.evidence;
  expect(file?.file?.url).toContain(x);
  expect((await fetch(file?.file?.url ?? '')).status).toBe(200);
  await runJob();
  await h.ageReleases(11);
  await runJob();
  expect(await h.attempts()).toEqual([]);
});

test('AC-35 invariant 1: while the complaint is active the files stay, and nobody sees them', async () => {
  const r1 = resident();
  const id = await h.complaint(service, r1);
  await h.done(service, ex1, id, 'take');
  const x = await h.photo(ex1);
  await failAfterAttaching(ex1, id, [x]);
  const check = async () => {
    for (let round = 0; round < 3; round++) {
      await h.rows(`UPDATE closing_attempt SET created_at = created_at - interval '1 day'`);
      await runJob();
    }
    expect(media.callsTo(RELEASE)).toEqual([]);
    expect(await h.mediaRow(x)).toMatchObject({ complaint_id: id, expires_at: null });
    const own = await h.mediaService.as(ex1, 'GET', '');
    expect(own.status).toBe(200);
    expect(JSON.stringify(own.body)).not.toContain(x);
    expect((await h.mediaService.remove(ex1, x)).status).toBe(409);
    expect(await evidenceUrls(id, r1)).toEqual(['[]', '[]', '[]']);
    expect(JSON.stringify((await service.card(portalAdmin(), id)).body)).not.toContain(x);
  };
  await check();
  const move = { categoryId: KE, districtId: DISTRICT, comment: 'x' };
  await h.done(service, ex1, id, 'transfer', move);
  await check();

  // Rejected, no closing can need them any more.
  const reject = { reason: 'SPAM', comment: 'x' };
  await h.done(service, staff({ unitIds: [UNIT_E] }), id, 'reject', reject);
  await runJob();
  await expectFree(x);
  await h.ageReleases(11);
  await runJob();
});

test('S4 invariant 1: two instances do the same work without harm', async () => {
  const other = await h.instance({ mediaUrl: media.url });
  const id = await h.taken(service, ex1);
  const [x, z] = [await h.photo(ex1), await h.photo(ex1)];
  await failAfterAttaching(ex1, id, [x, z]);
  await h.done(service, ex1, id, 'close', { evidenceMediaIds: [x] });
  const both = () => {
    const gate = media.holdRequest(RELEASE, 2);
    const jobs = [runJob(), other.service.releaseEvidence()];
    return { jobs, gate };
  };
  for (let round = 0; round < 2; round++) {
    const { jobs, gate } = both();
    await gate.arrived(2);
    gate.release();
    await Promise.all(jobs);
    await h.ageReleases(11);
  }
  expect(await h.attempts()).toEqual([]);
  await expectFree(z);
  expect(await h.mediaRow(x)).toMatchObject({ complaint_id: id, expires_at: null });
});
