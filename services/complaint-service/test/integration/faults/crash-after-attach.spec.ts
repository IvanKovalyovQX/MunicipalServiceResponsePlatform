import { randomUUID } from 'node:crypto';
import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { ChildService } from '../child.ts';
import { content, GATEWAY_TOKEN, Harness, problem, resident, TEXT } from '../harness.ts';

const ATTACH = '/internal/media/attachments';
let h: Harness;
let service: ChildService;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.child({ mediaUrl: media.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
});

const secrets: string[] = [];
async function attempt(fail: (sent: Promise<unknown>) => Promise<void>) {
  const r1 = resident();
  const photo = await h.photo(r1);
  const [key, body] = [randomUUID(), content([photo])];
  secrets.push(r1.accountId, key);
  await fail(service.submit(r1, body, key).catch(() => null));
  const { complaint_id: complaintId } = await h.mediaRow(photo);
  expect(complaintId).not.toBeNull();
  expect(await h.rows('SELECT 1 FROM complaint WHERE id = $1', [complaintId])).toEqual([]);
  return { r1, photo, key, body, complaintId };
}
const killed = () => {
  const gate = media.holdAnswer(ATTACH);
  return attempt(async (sent) => {
    await gate.arrived();
    await service.end('SIGKILL');
    gate.discard();
    await sent;
    await service.start();
  });
};
const answerLost = () => {
  media.dropAnswer(ATTACH);
  return attempt(async (sent) => {
    const reply = (await sent) as Awaited<ReturnType<typeof service.submit>>;
    expect([reply.status, problem(reply).code]).toEqual([502, 'UPSTREAM_UNAVAILABLE']);
  });
};

test.each([
  ['the service was killed', killed],
  ['the answer was lost', answerLost],
])('AC-18 CMP-09: attached, then %s: a repeat saves the same complaint', async (_name, fail) => {
  const { r1, photo, key, body, complaintId } = await fail();
  const { status, body: complaint } = await service.repeat(r1, body, key);
  expect([status, complaint.id]).toEqual([201, complaintId]);
  expect(await h.mediaRow(photo)).toMatchObject({ complaint_id: complaintId, expires_at: null });
});

test.each([
  ['the service was killed', killed],
  ['the answer was lost', answerLost],
])('AC-18 CMP-09: attached, then %s: without a repeat the file is free again', async (_n, fail) => {
  const { photo, complaintId } = await fail();
  // Each release waits for an age of ten seconds.
  await h.age(8);
  await vi.waitUntil(async () => (await h.mediaRow(photo)).complaint_id === null, {
    ...{ timeout: 40_000, interval: 100 },
  });
  const left = ((await h.mediaRow(photo)).expires_at?.getTime() ?? 0) - Date.now();
  expect(Math.abs(left - 24 * 3_600_000)).toBeLessThan(60_000);
  await h.age(8);
  await vi.waitUntil(async () => (await h.unfinished()).length === 0, { timeout: 20_000 });
  expect(await h.filesOf(complaintId ?? '')).toEqual([]);
});

test('AC-NFR-01 invariant 8: nothing of this is told by the log of the service', () => {
  expect(service.output).toContain('files released');
  expect(service.output).toContain('submission stopped');
  const tokens = [GATEWAY_TOKEN, h.settings.catalogToken, h.settings.mediaToken];
  for (const secret of [...secrets, ...tokens, 'MARKER-4471', TEXT, 'X-Amz-']) {
    expect(service.output).not.toContain(secret);
  }
});
