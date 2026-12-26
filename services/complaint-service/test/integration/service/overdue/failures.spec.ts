import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, type Instance } from '../../harness.ts';
import {
  ALL_ONCE,
  installGate,
  MARKED,
  marks,
  ONCE,
  seedOverdue,
  tally,
  UNTOUCHED,
  watchLog,
} from '../../overdue-support.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-06 SLA-02 D-06 D-13: one that fails does not stop the others, and is tried again', async () => {
  await installGate(h);
  const [first = ''] = await seedOverdue(h, 250);
  const before = await h.trace(first);
  // The name is late in the alphabet, so the entry has already been written down as seen.
  await h.rows(`CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'test'; END $$`);
  await h.rows(`CREATE TRIGGER refuses BEFORE INSERT ON complaint_log
    FOR EACH ROW WHEN (NEW.complaint_id = '${first}') EXECUTE FUNCTION refuse()`);
  const log = watchLog();
  try {
    await service.service.markOverdue();
    expect(await tally(h)).toEqual({ [ALL_ONCE]: 249, [UNTOUCHED]: 1 });
    expect(await h.trace(first)).toEqual(before);
    const sizes = await h.rows<{ n: number }>(
      'SELECT count(*)::int AS n FROM seen GROUP BY transaction',
    );
    expect(sizes.map(({ n }) => n).sort((x, y) => x - y)).toEqual([50, 99, 100]);
    const line = { service: 'complaint-service' };
    expect(log.take()).toEqual([
      {
        ...{ ...line, level: 'error', message: 'complaint not marked as overdue' },
        ...{ complaintId: first, error: expect.anything() as unknown },
      },
      { ...line, level: 'info', message: MARKED, count: 249 },
    ]);

    await h.rows('DROP TRIGGER refuses ON complaint_log');
    await service.service.markOverdue();
    expect(await marks(h, first)).toEqual(ONCE);
    expect(log.take()).toEqual([{ ...line, level: 'info', message: MARKED, count: 1 }]);

    await service.service.markOverdue();
    expect(log.take()).toEqual([]);
    expect(await tally(h)).toEqual({ [ALL_ONCE]: 250 });
  } finally {
    log.stop();
  }
});
