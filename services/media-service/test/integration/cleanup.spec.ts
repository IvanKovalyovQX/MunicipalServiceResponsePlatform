import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, HOUR, MINUTE, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());
const ago = (ms: number) => new Date(Date.now() - ms);

test('AC-57 DF-10 LIF-09: only expired files without a complaint are removed', async () => {
  const actor = resident();
  const expired: string[] = [];
  const kept: string[] = [];
  for (const status of ['UPLOADING', 'PROCESSING', 'READY', 'FAILED'] as const) {
    expired.push(await h.seed(actor, { status, expiresAt: ago(1000) }));
  }
  kept.push(await h.seed(actor, { expiresAt: ago(-MINUTE) }));
  for (const isFailed of [false, true]) {
    const id = await h.seed(actor);
    await service.attach(actor, [id], randomUUID());
    if (isFailed) {
      await h.rows(
        `UPDATE media SET status = 'FAILED', reason = 'DAMAGED', file_key = NULL,
           preview_key = NULL WHERE id = $1`,
        [id],
      );
    }
    await h.set(id, 'created_at', ago(30 * 24 * HOUR));
    kept.push(id);
  }
  await service.service.upkeep.cleanUp();
  for (const id of expired) {
    expect((await service.get(actor, id)).status).toBe(404);
    expect(await h.objectsOf(id)).toEqual([]);
  }
  for (const id of kept) expect((await service.get(actor, id)).status).toBe(200);
  expect(await h.objectsOf(kept[0] ?? '')).toHaveLength(2);
  expect(await h.objectsOf(kept[1] ?? '')).toHaveLength(2);
});

test('DF-10: more files than one step takes are all removed', async () => {
  const actor = resident();
  const ids: string[] = [];
  for (let count = 0; count < 120; count++) {
    ids.push(await h.seed(actor, { status: 'FAILED', expiresAt: ago(1000) }));
  }
  await service.service.upkeep.cleanUp();
  const left = await h.rows('SELECT 1 FROM media WHERE id = ANY ($1) AND deleted_at IS NULL', [
    ids,
  ]);
  expect(left).toEqual([]);
});

test('AC-58 DF-07 DF-10: cleanup and attaching at the same moment, 20 times', async () => {
  const actor = resident();
  const seen = new Set<number>();
  for (let round = 0; round < 20; round++) {
    const id = await h.seed(actor, { expiresAt: new Date(Date.now() + 40) });
    // From well before the end to a little after it.
    await new Promise((resolve) => setTimeout(resolve, 20 + round));
    const [answer] = await Promise.all([
      service.attach(actor, [id], randomUUID()),
      service.service.upkeep.cleanUp(),
    ]);
    seen.add(answer.status);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await service.service.upkeep.cleanUp();
    const row = await h.row(id);
    if (answer.status === 200) {
      expect(row).toMatchObject({ deleted_at: null, expires_at: null });
      expect(await h.objectsOf(id)).toHaveLength(2);
    } else {
      expect(answer.status).toBe(404);
      expect(row).toMatchObject({ complaint_id: null, file_key: null });
      expect(row.deleted_at).not.toBeNull();
      expect(await h.objectsOf(id)).toEqual([]);
    }
  }
  // The rounds are spread so that both happen; otherwise the test shows nothing.
  expect([...seen].sort()).toEqual([200, 404]);
});

test('AC-38 DF-06 DF-10: processing ends after 24 hours', async () => {
  const actor = resident();
  const attached = await h.seed(actor, { status: 'PROCESSING' });
  const loose = await h.seed(actor, { status: 'PROCESSING' });
  const recent = await h.seed(actor, { status: 'PROCESSING' });
  await service.attach(actor, [attached], randomUUID());
  await h.set(attached, 'completed_at', ago(24 * HOUR + MINUTE));
  await h.set(loose, 'completed_at', ago(24 * HOUR + MINUTE));
  await h.set(loose, 'expires_at', ago(1000));
  await h.set(recent, 'completed_at', ago(23 * HOUR));
  await service.service.upkeep.sweep();
  await service.service.upkeep.cleanUp();
  expect((await service.get(actor, attached)).body).toMatchObject({
    ...{ status: 'FAILED', reason: 'PROCESSING_FAILED', attached: true },
  });
  expect(await h.objectsOf(attached)).toEqual([]);
  expect((await service.get(actor, loose)).status).toBe(404);
  expect((await service.get(actor, recent)).body.status).toBe('PROCESSING');
  expect(await h.events()).toMatchObject([
    {
      type: 'media.failed.v1',
      payload: { mediaId: attached, reason: 'PROCESSING_FAILED' },
    },
  ]);
});
