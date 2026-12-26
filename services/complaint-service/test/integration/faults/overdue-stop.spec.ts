import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { ChildService } from '../child.ts';
import { Harness, staff } from '../harness.ts';
import {
  ALL_ONCE,
  closeGate,
  installGate,
  MARKED,
  seedOverdue,
  tally,
  untilWaiting,
  UNTOUCHED,
} from '../overdue-support.ts';

let h: Harness;
let service: ChildService | undefined;
let open: () => Promise<void> = () => Promise.resolve();
beforeAll(async () => {
  h = await Harness.create();
  await installGate(h);
});
afterEach(() => open());
afterAll(() => h.end());

const counts = (output: string) =>
  output
    .split('\n')
    .filter((line) => line.includes(MARKED))
    .map((line) => (JSON.parse(line) as { count: number }).count);
/** Its first run waits inside the first batch, holding a hundred complaints. */
async function startedInsideRun(): Promise<ChildService> {
  open = await closeGate(h);
  if (service) await service.start();
  else service = await h.child();
  await untilWaiting(h, 1);
  return service;
}

test('AC-NFR-02 SLA-02 D-07: a stop finishes the batch, and the next start does the rest', async () => {
  const ids = await seedOverdue(h, 250);
  const child = await startedInsideRun();
  expect(await tally(h)).toEqual({ [UNTOUCHED]: 250 });
  // Staff go on working meanwhile.
  expect((await child.act(staff(), ids.at(-1) ?? '', 'take', { version: 1 })).status).toBe(200);

  const ended = child.end('SIGTERM');
  // It has understood the signal when it takes no more requests.
  await vi.waitUntil(() =>
    fetch(`${child.url}/health/ready`).then(
      () => false,
      () => true,
    ),
  );
  await open();
  await ended;
  expect(await tally(h)).toEqual({ [ALL_ONCE]: 100, [UNTOUCHED]: 150 });
  expect(counts(child.output)).toEqual([100]);

  await child.start();
  await vi.waitUntil(async () => (await tally(h))[ALL_ONCE] === 250, { timeout: 20_000 });
  await vi.waitUntil(() => counts(child.output).length === 2);
  expect(counts(child.output)).toEqual([100, 150]);
  await child.end('SIGTERM');
});

test('AC-NFR-02 4.5: a killed process leaves nothing half marked', async () => {
  const before = await tally(h);
  await seedOverdue(h, 150);
  const child = await startedInsideRun();
  await child.end('SIGKILL');
  await open();
  // The database has given up what the lost connections were doing.
  await vi.waitUntil(async () => {
    const others = `SELECT 1 FROM pg_stat_activity WHERE datname = current_database()
      AND state <> 'idle' AND pid <> pg_backend_pid()`;
    return (await h.rows(others)).length === 0;
  });
  expect(await tally(h)).toEqual({ ...before, [UNTOUCHED]: 150 });
  await child.start();
  await vi.waitUntil(async () => (await tally(h))[UNTOUCHED] === undefined, { timeout: 20_000 });
  expect(await tally(h)).toEqual({ [ALL_ONCE]: 400 });
});
