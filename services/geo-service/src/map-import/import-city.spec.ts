import type pg from 'pg';
import { expect, test } from 'vitest';
import { importCity } from './import-city.ts';

const city = { id: 'city-a', name: { uk: 'Альфа', en: 'Alpha' }, timezone: 'Europe/Kyiv' };

/** The newest release is the one that is there once the lock is held. */
async function run(
  atLock: string | null,
  options: { publish: boolean; decidedOn: string | null | undefined },
) {
  const asked: string[] = [];
  const query = (text: string) => {
    asked.push(text);
    return Promise.resolve({
      rows: text.includes('FROM map_release') && atLock ? [{ id: atLock }] : [],
    });
  };
  const result = await importCity({ query } as unknown as pg.Client, city, [], options).then(
    () => 'ended',
    (error: unknown) => (error as Error).message,
  );
  return { asked, result };
}
// What comes after the check, because this data is empty.
const WENT_ON = 'The data has no districts';

test('stage3-map-publish AC-09 (statements only) ADM-01 D-08: a command that waited does not replace a map published meanwhile', async () => {
  for (const [atLock, decidedOn] of [
    ['release-2', 'release-1'],
    ['release-1', null],
  ] as const) {
    const { asked, result } = await run(atLock, { publish: true, decidedOn });
    expect(result).toMatch(/^The map was published while this command waited/);
    // Read only after the lock, and nothing was staged.
    expect(asked).toHaveLength(2);
    expect(asked[0]).toContain('pg_advisory_lock');
    expect(asked[1]).toContain('FROM map_release');
  }
  expect((await run('release-1', { publish: true, decidedOn: 'release-1' })).result).toBe(WENT_ON);
  expect((await run(null, { publish: true, decidedOn: null })).result).toBe(WENT_ON);
  // A report alone changes nothing that residents see, and the seed decides nothing before.
  expect((await run('release-2', { publish: false, decidedOn: 'release-1' })).result).toBe(WENT_ON);
  expect((await run('release-2', { publish: true, decidedOn: undefined })).result).toBe(WENT_ON);
});
