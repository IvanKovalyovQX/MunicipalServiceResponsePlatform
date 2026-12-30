import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { allRows } from './support/compare.ts';
import { findIn } from './support/needles.ts';
import { checkedSet } from './support/restored.ts';
import {
  addF,
  factsIn,
  factsOfF,
  NO_FACTS,
  StatisticsService,
  type DataF,
} from './support/statistics.ts';
import { World, type Case, type Target } from './support/world.ts';

let world: World;
let source: Case;
let target: Target;
let f: DataF;
let set: string;
const NOT_FINISHED = 'Not finished: 0 accounts still linked, 0 files still processing';

beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  source = await world.case();
  f = await addF(source);
  set = await checkedSet(source);
  target = await world.target(source);
  const { code, output } = await target.restore(set);
  expect(code, output).toBe(0);
});
afterAll(() => world?.close());

/** Runs `verify` on the target and proves that it changed nothing. */
async function verify() {
  const before = await allRows(target.data.urls);
  const { code, output } = await target.run(['verify', '--set', set]);
  expect(await allRows(target.data.urls)).toEqual(before);
  if (code !== 0) expect(output).not.toContain('Verified');
  expect(findIn('the output', output, world.needles)).toEqual([]);
  return { code, output };
}

test('AC-08 (c) AC-09 (a) D-02: a reading that was cut off is not finished, and the next start ends it', async () => {
  const service = await StatisticsService.beside(target);
  try {
    service.history.pageSize = 5;
    await service.start(target, 2);
    await expect
      .poll(async () => (await factsIn(target.data.sql)).complaints.length)
      .toBeGreaterThan(0);
    await service.stop('SIGKILL');
    service.history.pageSize = 500;
    expect(await factsIn(target.data.sql)).toMatchObject({ isComplete: false, isRead: false });
    const early = await verify();
    expect(early.output).toContain(`${NOT_FINISHED}, the statistics are still being built.`);
    expect(early.code).toBe(1);

    await service.start(target);
    expect(await factsIn(target.data.sql)).toEqual({
      ...{ ...NO_FACTS, complaints: factsOfF(f), closings: 3, isComplete: true, isRead: true },
    });
    expect((await verify()).code).toBe(0);
  } finally {
    await service.close();
  }
});

test('AC-09 (b) D-10: all facts are right', async () => {
  const { code, output } = await verify();
  expect(output).toContain(
    'Verified: 0 deleted accounts are unlinked, no file hangs, the statistics agree with 5 complaints',
  );
  expect(code).toBe(0);
});

/** Both databases are afterwards as they were. */
async function changed(change: () => Promise<unknown>, work: () => Promise<unknown>) {
  const names = (['analytics', 'complaint'] as const).map((name) => `${target.name}_${name}`);
  const copy = (from: string, to: string) =>
    world.administer(`CREATE DATABASE ${to} TEMPLATE ${from}`);
  for (const name of names) await copy(name, `kept_${name}`);
  try {
    await change();
    await work();
  } finally {
    for (const name of names) {
      await world.administer(`DROP DATABASE ${name}`);
      await copy(`kept_${name}`, name);
      await world.administer(`DROP DATABASE kept_${name}`);
    }
  }
}

const other = randomUUID();
const analytics = (text: string, values: unknown[] = []) =>
  target.data.sql('analytics', text, values);
const COPY = (table: string) => `INSERT INTO ${table} SELECT (jsonb_populate_record(t,
  jsonb_build_object('complaint_id', $2::uuid))).* FROM ${table} t WHERE complaint_id = $1`;

const differences: [string, () => Promise<unknown>, () => string][] = [
  [
    'the state of one fact is another',
    () => analytics(`UPDATE complaint_fact SET state = 'REJECTED' WHERE complaint_id = $1`, [f.c1]),
    () => f.c1,
  ],
  [
    'one closing of C4 is gone',
    () =>
      analytics('DELETE FROM complaint_closing WHERE complaint_id = $1 AND resolution_no = 1', [
        f.c4,
      ]),
    () => f.c4,
  ],
  [
    'one closing has another time',
    () =>
      analytics(
        `UPDATE complaint_closing SET closed_at = closed_at + interval '1 ms' WHERE complaint_id = $1`,
        [f.c3],
      ),
    () => f.c3,
  ],
  [
    'one fact is gone',
    () => analytics('DELETE FROM complaint_fact WHERE complaint_id = $1', [f.c2]),
    () => f.c2,
  ],
  [
    'one fact does not know its submission',
    () =>
      analytics('UPDATE complaint_fact SET submitted_at = NULL WHERE complaint_id = $1', [f.c2]),
    () => f.c2,
  ],
  [
    'one fact is of no complaint',
    () => analytics(COPY('complaint_fact'), [f.c1, other]),
    () => other,
  ],
  [
    'one complaint has no event of its submission',
    () =>
      target.data.sql(
        'complaint',
        `INSERT INTO complaint SELECT (jsonb_populate_record(c,
           jsonb_build_object('id', $2::uuid, 'number', 999999))).* FROM complaint c WHERE id = $1`,
        [f.c1, other],
      ),
    () => other,
  ],
];
test.each(differences)('AC-09 (c) D-10: not finished when %s', async (_, change, id) => {
  await changed(change, async () => {
    const { code, output } = await verify();
    expect(output).toContain(
      `${NOT_FINISHED}, statistics differ or are missing for 1 complaints. Start the services and run this again in a few minutes`,
    );
    expect(output).toContain(`  complaint ${id()}`);
    expect(code).toBe(1);
  });
  expect((await verify()).code).toBe(0);
});

test('AC-09 (c) D-10: more than twenty complaints are counted, not all listed', async () => {
  const add = async () => {
    for (let index = 0; index < 22; index++) {
      await analytics(COPY('complaint_fact'), [f.c1, randomUUID()]);
    }
  };
  await changed(add, async () => {
    const { code, output } = await verify();
    expect(output).toContain('statistics differ or are missing for 22 complaints');
    expect(output.match(/^ {2}complaint /gm)).toHaveLength(20);
    expect(output).toContain('  and 2 more');
    expect(code).toBe(1);
  });
});

test('AC-09 (d) B-3: a refused event warns with the number of complaints that differ, and blocks nothing', async () => {
  const refuse = async () => {
    // As a wrong clock would have written it. Only this one event is refused.
    await target.data.sql(
      'complaint',
      `UPDATE outbox SET payload = payload || '{"dueAt": "2026-02-30T00:00:00Z"}'
       WHERE type = 'complaint.closed.v1' AND payload ->> 'complaintId' = $1`,
      [f.c3],
    );
    const service = await StatisticsService.beside(target);
    try {
      // The command says with exit code 1 that the history is not complete.
      await service.rebuild(1);
      expect(service.output).toContain('dueAt is no real time');
      expect(findIn('the log', service.output, world.needles)).toEqual([]);
    } finally {
      await service.close();
    }
    expect(await factsIn(target.data.sql)).toMatchObject({ isComplete: false, isRead: true });
    await analytics('DELETE FROM complaint_fact WHERE complaint_id = $1', [f.c1]);
  };
  await changed(refuse, async () => {
    const { code, output } = await verify();
    expect(output).toContain(
      'WARNING: the statistics are incomplete: analytics-service refused events of the history. Statistics differ or are missing for 2 complaints. Its log names the event IDs',
    );
    expect(output).toMatch(/^Verified: 0 deleted accounts are unlinked, no file hangs$/m);
    expect(code).toBe(0);
  });
});
