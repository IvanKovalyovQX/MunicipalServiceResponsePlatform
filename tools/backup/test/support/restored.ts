import { expect } from 'vitest';
import { DATABASES } from '../../src/domain/databases.ts';
import { databasesOf } from './compare.ts';
import { docker } from './containers.ts';
import { MIGRATE, withPool } from './data-d.ts';
import { checkContainers, type Case, type Target, type World } from './world.ts';

/** A set of this system that has passed its check. */
export async function checkedSet(it: Case): Promise<string> {
  for (const command of ['create', 'check']) {
    const { code, output } = await it.run(command);
    expect(code, output).toBe(0);
  }
  return (await it.sets()).at(-1) ?? '';
}

/** What restores have left on the server: the marker, temporary and closed databases. */
export const leftOn = async (world: World) =>
  (await databasesOf(world.postgres.url('postgres'))).filter((it) =>
    /msrp_restore|closed/.test(it),
  );

const refusals = async (target: Target, work: (url: string) => Promise<unknown>) => {
  const tried = await Promise.allSettled(DATABASES.map((name) => work(target.data.urls[name])));
  return tried.filter(({ status }) => status === 'rejected').length;
};
/** The platform cannot be started on an unfinished restore: neither a client nor a migration. */
export async function expectClosed(target: Target): Promise<void> {
  expect(
    await refusals(target, (url) => withPool(url, (pool) => pool.query('SELECT 1'))),
  ).toBeGreaterThan(0);
  const tried = await Promise.allSettled(
    DATABASES.map((name) => MIGRATE[name](target.data.urls[name])),
  );
  expect(tried.filter(({ status }) => status === 'rejected').length).toBeGreaterThan(0);
}

/** Programs with this name in the container of the server. */
export const programsOf = async (world: World, name: string) =>
  Number(
    await docker(
      ...['exec', world.postgres.id, 'sh', '-c'],
      `for p in /proc/[0-9]*; do tr '\\0' ' ' < $p/cmdline 2>/dev/null; echo; done | grep -c '^[^ ]*${name} ' || true`,
    ),
  );

export async function expectNothingLeft(target: Target): Promise<void> {
  expect(await leftOn(target.world)).toEqual([]);
  expect(await programsOf(target.world, 'pg_restore')).toBe(0);
  expect(await checkContainers(await target.folderId())).toEqual([]);
}
