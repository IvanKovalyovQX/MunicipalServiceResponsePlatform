import { expect, test, vi } from 'vitest';
import type pg from 'pg';
import { JOB_HEAP_MB, jobArguments, jobEnv, readOutcome } from './job-process.ts';
import { JOB_DATABASE_LIMITS, jobName } from './job.ts';
import {
  Supervisor,
  type JobOutcome,
  type RunningJob,
  type TakenUpdate,
  type UpdateQueue,
} from './supervisor.ts';
import { PostgresUpdateQueue } from './update-queue.ts';

const START = Date.parse('2027-01-10T10:00:00Z');

function setUp() {
  let seconds = 0;
  const calls: string[] = [];
  const now = () => new Date(START + seconds * 1_000);
  const waiting = { update: 'update-1' as string | null, isHeld: true, isDown: false };
  let end: (outcome: JobOutcome) => void = () => undefined;
  const failing = () =>
    waiting.isDown ? Promise.reject(new Error('no database')) : Promise.resolve();
  const queue: UpdateQueue = {
    sign: async () => {
      await failing();
      calls.push('sign');
    },
    take: async (holder) => {
      const id = waiting.update;
      waiting.update = null;
      await failing();
      return id ? { id, holder, startedAt: now() } : null;
    },
    renew: async (_update, leaseUntil) => {
      await failing();
      calls.push(`lease ${(leaseUntil.getTime() - now().getTime()) / 1_000}`);
      return waiting.isHeld;
    },
    fail: async ({ id }, { code, districts }) => {
      await failing();
      calls.push(['fail', id, code, ...districts.map(({ en }) => en)].join(' '));
    },
    endSessions: async (id) => {
      await failing();
      calls.push(`sessions ${id}`);
    },
    kept: () => Promise.resolve(['update-9']),
  };
  const start = vi.fn<(update: TakenUpdate) => RunningJob>(() => ({
    outcome: new Promise<JobOutcome>((resolve) => {
      end = resolve;
    }),
    kill: () => void calls.push('kill'),
  }));
  const supervisor = new Supervisor({
    ...{ queue, start, clock: { now } },
    cleanUp: (kept) => Promise.resolve(void calls.push(`keep ${kept.join()}`)),
  });
  const taken = () => calls.splice(0);
  return {
    ...{ supervisor, start, waiting, taken },
    wait: (more: number) => {
      seconds += more;
    },
    end: async (outcome: JobOutcome) => {
      end(outcome);
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

test('stage3-map-prepare AC-06 AC-NFR-01 (with a made-up job) ADM-01: one job runs, and each round is a sign of life and a new lease', async () => {
  const { supervisor, start, waiting, taken, wait, end } = setUp();
  await supervisor.poll();
  expect(taken()).toEqual(['sign', 'keep update-9']);
  expect(start).toHaveBeenCalledOnce();
  expect(start.mock.calls[0]?.[0]).toMatchObject({ id: 'update-1' });

  waiting.update = 'update-2';
  wait(2);
  await supervisor.poll();
  expect(taken()).toEqual(['lease 60', 'sign']);
  expect(start).toHaveBeenCalledOnce();

  await end({ kind: 'done' });
  expect(taken()).toEqual([]);
  await supervisor.poll();
  expect(start.mock.calls[1]?.[0]).toMatchObject({ id: 'update-2' });
});

test('stage3-map-prepare AC-06 (with a made-up job) ADM-01: cancel, 60 minutes, a stop and a silent end stop the job for good', async () => {
  const cancelled = setUp();
  await cancelled.supervisor.poll();
  cancelled.taken();
  cancelled.waiting.isHeld = false;
  await cancelled.supervisor.poll();
  expect(cancelled.taken()).toEqual([
    'lease 60',
    'kill',
    'sessions update-1',
    'sign',
    'keep update-9',
  ]);
  // The job ends because it was killed. That is no second failure.
  await cancelled.end(null);
  expect(cancelled.taken()).toEqual([]);
  expect(cancelled.start).toHaveBeenCalledOnce();

  const long = setUp();
  await long.supervisor.poll();
  long.taken();
  long.wait(3_599);
  await long.supervisor.poll();
  expect(long.taken()).toEqual(['lease 60', 'sign']);
  long.wait(1);
  await long.supervisor.poll();
  expect(long.taken().slice(0, 3)).toEqual([
    'kill',
    'fail update-1 TIMED_OUT',
    'sessions update-1',
  ]);

  const stopped = setUp();
  await stopped.supervisor.poll();
  stopped.taken();
  await stopped.supervisor.stop();
  expect(stopped.taken()).toEqual(['kill', 'fail update-1 INTERRUPTED', 'sessions update-1']);

  const east = { uk: 'Східний', en: 'East' };
  for (const [outcome, line] of [
    [null, 'fail update-1 INTERNAL'],
    [
      { kind: 'failed', code: 'DISTRICT_EMPTIED', districts: [east] },
      'fail update-1 DISTRICT_EMPTIED East',
    ],
  ] as const) {
    const silent = setUp();
    await silent.supervisor.poll();
    silent.taken();
    await silent.end(outcome);
    expect(silent.taken()).toEqual(['kill', line, 'sessions update-1']);
    await silent.supervisor.poll();
    expect(silent.start).toHaveBeenCalledOnce();
  }
});

test('stage3-map-prepare AC-06 (with a made-up job) ADM-01: without the database a job lives no longer than its lease', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { supervisor, waiting, taken, wait } = setUp();
  await supervisor.poll();
  taken();
  waiting.isDown = true;
  wait(59);
  await supervisor.poll();
  expect(taken()).toEqual([]);
  wait(1);
  await supervisor.poll();
  expect(taken()).toEqual(['kill']);
  waiting.isDown = false;
  await supervisor.poll();
  expect(taken()).toContain('sign');
  expect(errors.mock.calls.join()).not.toContain('no database');
  errors.mockRestore();
});

test('stage3-map-prepare AC-06 (statements only) ADM-01: only the holder of an update that is prepared changes it', async () => {
  const texts: [string, unknown[]][] = [];
  const pool = {
    query: (text: string, values: unknown[]) => {
      texts.push([text.replaceAll(/\s+/g, ' ').trim(), values]);
      return Promise.resolve({ rows: [], rowCount: 0 });
    },
  } as unknown as pg.Pool;
  const queue = new PostgresUpdateQueue(pool);
  const now = new Date(START);
  const update = { id: 'update-1', holder: 'holder-1', startedAt: now };
  expect(await queue.take('holder-1', now, now)).toBeNull();
  expect(await queue.renew(update, now)).toBe(false);
  await queue.fail(update, { code: 'INTERNAL', districts: [] }, now);
  await queue.endSessions('update-1');
  expect(await queue.kept(now)).toEqual([]);

  const [take, renew, fail, sessions, kept] = texts;
  expect(take?.[0]).toMatch(
    /SET state = 'PREPARING', .* WHERE state = 'QUEUED' AND started_at > \$3/,
  );
  expect(take?.[1][2]).toEqual(new Date(START - 60 * 60_000));
  for (const text of [renew?.[0], fail?.[0]]) {
    expect(text).toMatch(/WHERE id = \$1 AND holder = \$2 AND state = 'PREPARING'$/);
  }
  expect(sessions?.[0]).toMatch(/pg_terminate_backend\(pid\) .* WHERE application_name = \$1/);
  expect(sessions?.[1]).toEqual([jobName('update-1')]);
  // A report that has expired needs its download no longer.
  expect(kept?.[0]).toMatch(/state = 'READY' AND finished_at > \$1/);
  expect(kept?.[1]).toEqual([new Date(START - 168 * 3_600_000)]);
});

test('stage3-map-prepare AC-NFR-01 (settings of a job only) ADM-01: a job knows the database, the source and its folder, and has limits', () => {
  const own = {
    ...{ GEO_DATABASE_URL: 'postgres://geo', OVERPASS_URL: 'http://source.invalid', PATH: '/bin' },
    ...{ S3_SECRET_KEY: 's3', DOCKER_HOST: 'docker', GEO_GATEWAY_TOKEN: 'token', HOME: '/home' },
  };
  expect(jobEnv(own, '/updates/1')).toEqual({
    ...{ GEO_DATABASE_URL: 'postgres://geo', OVERPASS_URL: 'http://source.invalid', PATH: '/bin' },
    MAP_UPDATE_FOLDER: '/updates/1',
  });
  expect(JOB_HEAP_MB).toBe(4_096);
  // A settings file here would bring back all that `jobEnv` left out.
  expect(jobArguments().join(' ')).toMatch(/^--import \S+tsx\S* --max-old-space-size=4096$/);
  expect(JOB_DATABASE_LIMITS).toEqual({
    ...{ statement_timeout: 600_000, transaction_timeout: 3_600_000 },
    client_connection_check_interval: 5_000,
  });
  expect(jobName('11111111-1111-4111-8111-111111111111').length).toBeLessThan(64);

  expect(readOutcome({ kind: 'done' })).toEqual({ kind: 'done' });
  expect(readOutcome({ kind: 'failed', code: 'NO_DISTRICTS' })).toMatchObject({ districts: [] });
  for (const wrong of [null, 'done', {}, { kind: 'failed', code: 'what the source wrote' }]) {
    expect(readOutcome(wrong)).toBeNull();
  }
});
