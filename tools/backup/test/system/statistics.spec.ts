import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { until } from '../support/containers.ts';
import type { Result } from '../support/run.ts';
import { CITY, Scenario, sqlOf } from '../support/scenario.ts';
import { factsIn, factsOfF, NO_FACTS, type DataF } from '../support/statistics.ts';
import type { Side } from '../support/system.ts';

let it: Scenario;
let target: Side;
let f: DataF;
let set: string;
let refused: Result;
let result: Result;
let early: Result;
let spoiled: Awaited<ReturnType<typeof factsIn>>;

/** "F" of the criteria by what people do in the running platform. */
async function makeF(): Promise<DataF> {
  const { people } = it;
  const author = await people.resident('author');
  const ids: string[] = [];
  for (const name of ['C1', 'C2', 'C3', 'C4', 'C5']) {
    ids.push((await it.complaint(author, `The complaint ${name} of the criteria`)).id);
  }
  const [c1 = '', c2 = '', c3 = '', c4 = '', c5 = ''] = ids;
  const unitIds = [await it.unitOf(c1)];
  const executor = await people.staff(it.root, 'EXECUTOR', { cityId: CITY, unitIds });
  const close = async (id: string) => {
    await people.act(executor, id, 'take');
    const evidence = await people.file(executor, await it.photo(), {});
    await people.act(executor, id, 'close', { evidenceMediaIds: [evidence] });
  };
  for (const id of [c2, c5]) await people.act(executor, id, 'take');
  for (const id of [c3, c4]) await close(id);
  const { version } = await author.visitor.do<{ version: number }>(
    ...([200, 'GET', `/me/complaints/${c4}`] as const),
  );
  await author.visitor.do(200, 'POST', `/complaints/${c4}/reopen`, {
    ...{ version, reason: 'It is broken again since this morning' },
  });
  await close(c4);
  await people.act(executor, c5, 'reject', { reason: 'SPAM', comment: 'Sent for the second time' });
  return { c1, c2, c3, c4, c5 };
}

beforeAll(async () => {
  it = await Scenario.build();
  f = await makeF();
  const right = { complaints: factsOfF(f), closings: 3 };
  await until(
    'the facts of the source',
    async () => {
      const found = await factsIn(it.sql);
      return found.isComplete && found.closings === 3 && found.complaints.length === 5;
    },
    60_000,
  );
  await it.source.processes.stop('analytics');
  expect(await factsIn(it.sql)).toMatchObject(right);
  // What the backup saves is wrong in every way that a later reading could not take back.
  await it.sql(
    'analytics',
    `UPDATE complaint_fact SET state = 'REJECTED', state_version = 9 WHERE complaint_id = $1`,
    [f.c1],
  );
  await it.sql(
    'analytics',
    `INSERT INTO complaint_fact SELECT (jsonb_populate_record(t,
       jsonb_build_object('complaint_id', $2::uuid))).* FROM complaint_fact t WHERE complaint_id = $1`,
    [f.c2, randomUUID()],
  );
  spoiled = await factsIn(it.sql);
  set = await it.backup();
  await it.loseSource();

  target = await it.target('dst');
  // The real service on the empty system: it waits for its tables.
  await target.processes.start('analytics');
  refused = await it.restore(target, set);
  await target.processes.stop('analytics');
  result = await it.restore(target, set);
  early = await it.tool(target, ['verify', '--set', set]);
}, 600_000);
afterAll(() => it?.close());

test('AC-07 (a) D-09: the running analytics-service alone stops a restore', () => {
  const { ANALYTICS_SERVICE_PORT: port } = target.env;
  expect(refused.output).toMatch(/^Refused: the platform is running \(/m);
  expect(refused.output).toContain('1 consumers on analytics.complaints');
  expect(refused.output).toContain(`port ${port}`);
  expect(refused.output).not.toContain('Type the name');
  expect(refused.code).toBe(2);
});

test('AC-04 D-02 D-05 D-06: after a restore the facts are those of the restored complaints, with no step by hand', async () => {
  expect(spoiled.complaints).toHaveLength(6);
  expect(spoiled).toMatchObject({ isComplete: true, isRead: true });
  expect(result.code, result.output).toBe(0);
  const steps = result.output.slice(result.output.indexOf('Next, as BACKUP.md says:')).split('\n');
  expect(steps.slice(1, 5).map((line) => line.trim())).toEqual([
    '1. pnpm dev (not env:start)',
    `2. pnpm backup:verify --set ${set}, until it says "Verified"`,
    '3. The checks of the admins, before anybody else gets the address',
    '4. pnpm backup:create and pnpm backup:check, at once',
  ]);
  expect(early.output).toContain('the statistics are still being built');
  expect(early.code).toBe(1);
  const sql = sqlOf(target);
  expect(await factsIn(sql)).toEqual(NO_FACTS);

  await target.processes.startAll();
  const output = await until(
    'verify says "Verified"',
    async () => {
      const late = await it.tool(target, ['verify', '--set', set]);
      return late.code === 0 && late.output;
    },
    300_000,
  );
  expect(output).toContain('the statistics agree with 5 complaints');
  expect(await factsIn(sql)).toMatchObject({
    ...{ complaints: factsOfF(f), closings: 3, isComplete: true, isRead: true },
  });
}, 360_000);
