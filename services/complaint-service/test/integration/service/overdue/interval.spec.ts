import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { freePort } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { ChildService } from '../../child.ts';
import { Harness, resident, type Instance } from '../../harness.ts';
import { marks, NEVER, ONCE } from '../../overdue-support.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

/** The program with the value as an `.env` would give it. Empty counts as not set. */
async function withSetting(value: string): Promise<ChildService> {
  const child = new ChildService(h.settingsWith({ port: await freePort(30_000, 39_000) }), {
    COMPLAINT_OVERDUE_SECONDS: value,
  });
  await child.start();
  return child;
}

test('stage2-facts AC-08 (the job only) SLA-02 D-06: without the setting a passed deadline is found within a minute', async () => {
  const [early, id] = [
    await h.complaint(service, resident()),
    await h.complaint(service, resident()),
  ];
  const pass = (complaint: string) =>
    h.rows('UPDATE complaint SET due_at = now() WHERE id = $1', [complaint]);
  await pass(early);
  const program = await withSetting('');
  try {
    // The job of the start finds the early one. Only a later job can find the other.
    await vi.waitFor(async () => expect(await marks(h, early)).toEqual(ONCE), 15_000);
    expect(await marks(h, id)).toEqual(NEVER);
    await pass(id);
    const start = Date.now();
    await vi.waitFor(async () => expect(await marks(h, id)).toEqual(ONCE), {
      ...{ timeout: 90_000, interval: 250 },
    });
    // Not by the job of the start.
    expect(Date.now() - start).toBeGreaterThan(20_000);
    expect(program.output).not.toContain('COMPLAINT_OVERDUE_SECONDS');
  } finally {
    await program.end();
  }
}, 120_000);

test('stage2-facts AC-08 (300 and 601) D-06 Q-1: an older setting works and is named, a longer one is refused', async () => {
  const program = await withSetting('300');
  await program.end();
  const lines = program.output.split('\n').filter((line) => line.includes('OVERDUE_SECONDS'));
  expect(lines).toHaveLength(1);
  expect(JSON.parse(lines[0] ?? '')).toMatchObject({
    message: 'COMPLAINT_OVERDUE_SECONDS is 300, 240 is used',
  });

  const refused = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: fileURLToPath(new URL('../../../..', import.meta.url)),
    env: { ...program.environment(), COMPLAINT_OVERDUE_SECONDS: '601' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let output = '';
  refused.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  const [code] = (await once(refused, 'close')) as [number | null];
  expect(code).not.toBe(0);
  expect(output).toContain('COMPLAINT_OVERDUE_SECONDS must be at most 600');
});
