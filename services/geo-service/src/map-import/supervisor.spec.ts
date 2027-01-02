import { expect, test, vi } from 'vitest';
import type pg from 'pg';
import { JOB_HEAP_MB, jobArguments, jobEnv, publishEnv, readOutcome } from './job-process.ts';
import { takeStaging } from './job-session.ts';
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
  const waiting = {
    ...{ update: 'update-1' as string | null, isHeld: true, isDown: false },
    /** The job ended well, but its last answer was lost. */
    isPublished: false,
    /** Set for a publication of a report that was started long ago. */
    started: null as Date | null,
  };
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
      const { started } = waiting;
      const times = started
        ? { startedAt: started, confirmedAt: now() }
        : { startedAt: now(), confirmedAt: null };
      return id ? { kind: 'update', id, holder, cityId: 'city-a', ...times } : null;
    },
    renew: async (_update, leaseUntil) => {
      await failing();
      calls.push(`lease ${(leaseUntil.getTime() - now().getTime()) / 1_000}`);
      return waiting.isHeld;
    },
    fail: async ({ id }, { code, districts }) => {
      await failing();
      calls.push(['fail', id, code, ...districts.map(({ en }) => en)].join(' '));
      return !waiting.isPublished;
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
  const removeContainers = vi.fn(() => Promise.resolve());
  const supervisor = new Supervisor({
    ...{ queue, start, clock: { now }, removeContainers },
    cleanUp: (kept) => Promise.resolve(void calls.push(`keep ${kept.join()}`)),
  });
  const taken = () => calls.splice(0);
  return {
    ...{ supervisor, start, waiting, taken, removeContainers, now },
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

test('stage3-map-prepare AC-06 stage3-map-publish AC-04 AC-05 (statements only) ADM-01: only the holder of an update that is prepared or published changes it', async () => {
  const texts: [string, unknown[]][] = [];
  const pool = {
    query: (text: string, values: unknown[]) => {
      texts.push([text.replaceAll(/\s+/g, ' ').trim(), values]);
      return Promise.resolve({ rows: [], rowCount: 0 });
    },
  } as unknown as pg.Pool;
  const queue = new PostgresUpdateQueue(pool);
  const now = new Date(START);
  const update = {
    ...{ kind: 'update' as const, id: 'update-1', holder: 'holder-1', cityId: 'city-a' },
    ...{ startedAt: now, confirmedAt: null },
  };
  expect(await queue.take('holder-1', now, now)).toBeNull();
  expect(await queue.renew(update, now)).toBe(false);
  await queue.fail(update, { code: 'INTERNAL', districts: [] }, now);
  await queue.endSessions('update-1');
  expect(await queue.kept(now)).toEqual([]);

  // No update waits, so borders may.
  const [take, , renew, fail, sessions, kept] = texts;
  expect(take?.[0]).toMatch(
    /SET state = CASE state WHEN 'QUEUED' THEN 'PREPARING' ELSE 'PUBLISHING' END, .* WHERE \(state = 'QUEUED' AND started_at > \$3\) OR \(state = 'CONFIRMED' AND confirmed_at > \$4\) RETURNING/,
  );
  expect(take?.[1][2]).toEqual(new Date(START - 60 * 60_000));
  expect(take?.[1][3]).toEqual(new Date(START - 5 * 60_000));
  for (const text of [renew?.[0], fail?.[0]]) {
    expect(text).toMatch(
      /WHERE id = \$1 AND holder = \$2 AND state IN \('PREPARING', 'PUBLISHING'\)$/,
    );
  }
  expect(sessions?.[0]).toMatch(/pg_terminate_backend\(pid\) .* WHERE application_name = \$1/);
  expect(sessions?.[1]).toEqual([jobName('update-1')]);
  // A report that has expired needs its download no longer.
  expect(kept?.[0]).toMatch(
    /state IN \('QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING'\) OR \(state = 'READY' AND finished_at > \$1\) UNION ALL SELECT id FROM osm_import\.boundary_publication WHERE state IN \('CONFIRMED', 'PUBLISHING'\)$/,
  );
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

test('stage3-map-publish AC-04 AC-NFR-01 (with a made-up job) ADM-01: a confirmed update is taken once and counted from its confirmation', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const begin = async () => {
    const it = setUp();
    it.waiting.started = new Date(START - 72 * 3_600_000);
    await it.supervisor.poll();
    it.taken();
    // Once at the start of the process.
    expect(it.removeContainers).toHaveBeenCalledOnce();
    return it;
  };
  const long = await begin();
  long.wait(3_599);
  await long.supervisor.poll();
  expect(long.taken()).toEqual(['lease 60', 'sign']);
  expect(long.removeContainers).toHaveBeenCalledOnce();
  long.wait(1);
  await long.supervisor.poll();
  const ended = ['kill', 'fail update-1 TIMED_OUT', 'sessions update-1'];
  expect(long.taken().slice(0, 3)).toEqual(ended);
  expect(long.removeContainers).toHaveBeenCalledTimes(2);
  await long.supervisor.poll();
  expect(long.start).toHaveBeenCalledOnce();

  const lost = await begin();
  lost.waiting.isHeld = false;
  await lost.supervisor.poll();
  expect(lost.taken().slice(0, 3)).toEqual(['lease 60', 'kill', 'sessions update-1']);
  expect(lost.removeContainers).toHaveBeenCalledTimes(2);

  const stopped = await begin();
  // Docker does not answer, and the rest is still done.
  stopped.removeContainers.mockRejectedValueOnce(new Error('no docker'));
  await stopped.supervisor.stop();
  expect(stopped.taken()).toEqual(['kill', 'fail update-1 INTERRUPTED', 'sessions update-1']);
  errors.mockRestore();
});

test('stage3-map-publish AC-NFR-01 (with a made-up job) ADM-01: without Docker an update is still prepared', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { supervisor, start, removeContainers } = setUp();
  removeContainers.mockRejectedValue(new Error('no docker'));
  await supervisor.poll();
  expect(start).toHaveBeenCalledOnce();
  errors.mockRestore();
});

test('stage3-map-publish AC-NFR-01 (codes only) ADM-01: a failed publication writes one line of codes and IDs', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const told = {
    ...{ kind: 'failed', code: 'INTERNAL', districts: [], message: 'canary-path' },
    reason: { type: 'DatabaseError', code: '23505', detail: 'canary-address' },
  };
  const outcome = readOutcome(told);
  const failed = setUp();
  failed.waiting.started = new Date(START);
  await failed.supervisor.poll();
  await failed.end(outcome);
  expect(errors).toHaveBeenCalledOnce();
  expect(JSON.parse(String(errors.mock.calls[0]?.[0]))).toEqual({
    ...{ service: 'geo-service', level: 'error', message: 'The map was not published' },
    ...{ updateId: 'update-1', cityId: 'city-a', code: 'INTERNAL' },
    error: { type: 'DatabaseError', code: '23505' },
  });
  expect(readOutcome({ ...told, reason: { type: 'canary /Users/x', code: 'a b' } })).toEqual({
    ...{ kind: 'failed', code: 'INTERNAL', districts: [] },
  });

  const unsaved = setUp();
  unsaved.waiting.started = new Date(START);
  await unsaved.supervisor.poll();
  await unsaved.end(readOutcome({ kind: 'done', isUnsaved: true }));
  expect(unsaved.taken()).not.toContain('kill');
  expect(warnings).toHaveBeenCalledOnce();
  expect(String(warnings.mock.calls[0]?.[0])).toContain('No map data was saved');
  errors.mockRestore();
  warnings.mockRestore();
});

test('stage3-map-publish AC-NFR-01 (settings only) ADM-01: what a publication job knows', () => {
  const known = {
    ...{ GEO_DATABASE_URL: 'postgres://geo', PATH: '/bin', HOME: '/home' },
    ...{ S3_ENDPOINT: 'http://storage.invalid', S3_REGION: 'here', TILES_BUCKET: 'tiles' },
    ...{ MAP_S3_ACCESS_KEY: 'map-key', MAP_S3_SECRET_KEY: 'map-secret' },
  };
  const others = {
    ...{ S3_ACCESS_KEY: 'all', S3_SECRET_KEY: 'all', OVERPASS_URL: 'http://source.invalid' },
    ...{ COMPLAINT_GEO_TOKEN: 'token', GEO_GATEWAY_TOKEN: 'token', ASSERTION_PRIVATE_KEY: 'key' },
  };
  const own = { ...known, ...others };
  const given = { ...known, MAP_UPDATE_FOLDER: '/updates/1' };
  expect(publishEnv(own, '/updates/1')).toEqual(given);
  expect(publishEnv({ ...own, DOCKER_HOST: 'unix://x' }, '/updates/1')).toEqual({
    ...{ ...given, DOCKER_HOST: 'unix://x' },
  });
  expect(Object.keys(jobEnv(own, '/updates/1')).toSorted()).toEqual([
    'GEO_DATABASE_URL',
    'MAP_UPDATE_FOLDER',
    'OVERPASS_URL',
    'PATH',
  ]);
});

test('stage3-boundary-publish AC-05 (the log only) ADM-11 G-6: a lost answer of the last statement is no failure', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const told = () =>
    error.mock.calls.map(([line]) => String(line)).filter((it) => it.includes('not published'));
  for (const isPublished of [false, true]) {
    const { supervisor, waiting, end, taken } = setUp();
    Object.assign(waiting, { started: new Date(START), isPublished });
    await supervisor.poll();
    taken();
    await end({ kind: 'failed', code: 'INTERNAL', districts: [] });
    await vi.waitFor(() => expect(taken()).toContain('sessions update-1'));
    expect(told()).toHaveLength(1);
  }
  // The database is away: nobody knows, and the line says exactly that.
  const { supervisor, waiting, end } = setUp();
  waiting.started = new Date(START);
  await supervisor.poll();
  waiting.isDown = true;
  error.mockClear();
  await end({ kind: 'failed', code: 'INTERNAL', districts: [] });
  await vi.waitFor(() => expect(error).toHaveBeenCalledTimes(2));
  expect(told()).toEqual([]);
  expect(JSON.parse(String(error.mock.calls[0]?.[0]))).toMatchObject({
    ...{ message: 'It is not known whether the map was published', code: 'INTERNAL' },
  });
  error.mockRestore();
});

test('stage3-boundary-publish AC-06 AC-05 (statements only) ADM-11 G-3 G-6: borders are taken when no update waits, and every state goes to its own table', async () => {
  const texts: [string, unknown[]][] = [];
  const now = new Date(START);
  const row = { id: 'borders-1', holder: 'h', cityId: 'c', startedAt: now, confirmedAt: now };
  const pool = {
    query: (text: string, values: unknown[]) => {
      const statement = text.replaceAll(/\s+/g, ' ').trim();
      texts.push([statement, values]);
      const isFound = /^UPDATE osm_import\.boundary_publication/.test(statement);
      return Promise.resolve({ rows: isFound ? [row] : [], rowCount: isFound ? 1 : 0 });
    },
  } as unknown as pg.Pool;
  const queue = new PostgresUpdateQueue(pool);
  const taken = await queue.take('h', now, now);
  expect(taken).toEqual({ kind: 'borders', ...row });
  expect(texts[0]?.[0]).toMatch(/^UPDATE osm_import\.map_update/);
  expect(texts[1]?.[0]).toMatch(
    /SET state = 'PUBLISHING', holder = \$1, lease_until = \$2 WHERE state = 'CONFIRMED' AND confirmed_at > \$3 RETURNING/,
  );
  expect(texts[1]?.[1]).toEqual(['h', now, new Date(START - 5 * 60_000)]);
  texts.length = 0;
  expect(await queue.renew(taken!, now)).toBe(true);
  expect(await queue.fail(taken!, { code: 'PREVENTED', districts: [] }, now)).toBe(true);
  for (const [text] of texts) expect(text).toMatch(/^UPDATE osm_import\.boundary_publication SET/);
  expect(texts[1]?.[0]).toMatch(/WHERE id = \$1 AND holder = \$2 AND state = 'PUBLISHING'$/);
  // Another import is running: it is said where the state is read.
  texts.length = 0;
  const locks = [false, true];
  const db = {
    query: (text: string, values: unknown[]) => {
      texts.push([text, values]);
      return Promise.resolve({ rows: /try_advisory/.test(text) ? [{ taken: locks.shift() }] : [] });
    },
  } as unknown as pg.ClientBase;
  await takeStaging(db, taken!, () => Promise.resolve(), 'borders');
  const marks = texts.filter(([text]) => text.includes('waiting_for_import'));
  expect(marks.map(([, values]) => values[2])).toEqual([true, false]);
  for (const [text] of marks) expect(text).toContain('UPDATE osm_import.boundary_publication SET');
  expect(readOutcome({ kind: 'failed', code: 'NOT_CONFIRMED' })).toMatchObject({
    code: 'NOT_CONFIRMED',
  });
});
