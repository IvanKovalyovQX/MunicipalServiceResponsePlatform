import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { CANARY } from './support/data-d.ts';
import { findIn } from './support/needles.ts';
import { checkedSet } from './support/restored.ts';
import { World, type Case } from './support/world.ts';

let world: World;
let source: Case;
beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  source = await world.case();
});
afterAll(() => world?.close());

const serverLog = () => {
  const { stdout, stderr } = spawnSync('docker', ['logs', world.postgres.id], { encoding: 'utf8' });
  return stdout + stderr;
};

test('AC-NFR-01 invariant 8: a failure while an account is erased shows no address', async () => {
  const { sql } = source.data;
  await sql(
    'identity',
    `CREATE FUNCTION bk_stop() RETURNS trigger LANGUAGE plpgsql AS
     'BEGIN RAISE EXCEPTION ''cannot change %'', OLD.email; END'`,
  );
  await sql(
    'identity',
    'CREATE TRIGGER bk_stop BEFORE UPDATE ON citizen FOR EACH ROW EXECUTE FUNCTION bk_stop()',
  );
  const set = await checkedSet(source);
  await sql('identity', 'ALTER TABLE citizen DISABLE TRIGGER bk_stop');
  await sql(
    'identity',
    'UPDATE citizen SET deleted_at = now(), email = NULL, locale = NULL, created_at = NULL',
  );
  expect((await source.run('create')).code).toBe(0);
  const target = await world.target(source);
  const running = await target.startRestore(set);
  const { code, output } = await running.done;
  expect(output).toContain('erasing deleted accounts and ending sessions');
  expect(output).toContain('The restore is not finished');
  expect(code).toBe(1);
  expect(findIn('the output', output, world.needles)).toEqual([]);
  expect(findIn('the log', serverLog(), world.needles)).toEqual([]);
  // The search can find: the same error over an ordinary connection does reach the log.
  await sql(
    'identity',
    `INSERT INTO citizen (id, email, locale, created_at) VALUES (gen_random_uuid(), $1, 'uk', now())`,
    [CANARY.email],
  );
  await sql('identity', 'ALTER TABLE citizen ENABLE TRIGGER bk_stop');
  await expect(
    sql('identity', `UPDATE citizen SET locale = 'en' WHERE email IS NOT NULL`),
  ).rejects.toThrow('cannot change');
  expect(findIn('the log', serverLog(), world.needles)).toEqual(['email in the log']);
});

test('AC-NFR-01 5.4: a password with an unencoded special character is refused without a piece of it', async () => {
  const password = `${randomBytes(6).toString('hex')}/${randomBytes(6).toString('hex')}@${randomBytes(6).toString('hex')}`;
  const url = `postgres://user:${password}@127.0.0.1:${world.postgres.port}/identity`;
  const target = await world.target(source);
  const [set = ''] = await source.sets();
  for (const [command, options] of [
    [['restore', '--set', set], { input: `${set}\n` }],
    [['verify', '--set', set], {}],
    [['create'], {}],
  ] as const) {
    // The guard of the tests reads addresses too, so this one goes the way of the env file.
    const running = await target.start(command, {
      ...options,
      env: { IDENTITY_DATABASE_URL: undefined },
      envFile: `${target.envFileWith()}IDENTITY_DATABASE_URL='${url}'\n`,
      isBrokenAddress: true,
    });
    const { code, output } = await running.done;
    expect(output).toContain('IDENTITY_DATABASE_URL');
    expect(output).toContain('Is a special character of the password not encoded?');
    expect(code).toBe(2);
    const seen =
      output + (await running.shim.calls()).join('\n') + (await running.shim.environments());
    for (const text of [password, encodeURIComponent(password)]) {
      for (let index = 0; index + 6 <= text.length; index++) {
        expect(seen).not.toContain(text.slice(index, index + 6));
      }
    }
  }
});
