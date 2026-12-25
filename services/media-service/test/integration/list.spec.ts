import { randomUUID } from 'node:crypto';
import type { UnattachedMediaPage } from '@msrp/contracts';
import { SERVICE_TOKEN_HEADER, type Actor } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  CITY_B,
  executor,
  Harness,
  HOUR,
  resident,
  TOKENS,
  type Instance,
} from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

const list = (actor: Actor, query = '') => service.as<UnattachedMediaPage>(actor, 'GET', query);
const idsOf = ({ body }: { body: UnattachedMediaPage }) => body.items.map(({ id }) => id);
/** Files are made one after another, with a time that never repeats. */
async function make(actor: Actor, seed: Parameters<Harness['seed']>[1] = {}): Promise<string> {
  h.clock.shiftMs += 1000;
  return h.seed(actor, seed);
}

test('AC-43 CMP-11: own unattached files in every state, newest first', async () => {
  const r1 = resident();
  const uploading = await make(r1, { status: 'UPLOADING' });
  const processing = await make(r1, { status: 'PROCESSING' });
  const ready = await make(r1, { cityId: CITY_B });
  const failed = await make(r1, { status: 'FAILED' });
  const attached = await make(r1);
  await service.attach(r1, [attached], randomUUID());
  await service.remove(r1, await make(r1));
  await make(r1, { expiresAt: new Date(h.clock.now().getTime() - 1) });
  await make(resident());

  const { status, body } = await list(r1);
  expect(status).toBe(200);
  expect(body.nextCursor).toBeNull();
  const common = {
    kind: 'PHOTO',
    size: 1000,
    attached: false,
    expiresAt: expect.any(String) as unknown,
  };
  expect(body.items).toEqual([
    { id: failed, cityId: CITY_A, status: 'FAILED', reason: 'DAMAGED', ...common },
    {
      ...{ id: ready, cityId: CITY_B, status: 'READY', ...common },
      preview: {
        url: expect.stringContaining(ready) as unknown,
        expiresAt: expect.any(String) as unknown,
      },
    },
    { id: processing, cityId: CITY_A, status: 'PROCESSING', ...common },
    { id: uploading, cityId: CITY_A, status: 'UPLOADING', ...common },
  ]);
});

test('AC-43: pages of one give the whole list, also when a file is removed on the way', async () => {
  const actor = resident();
  const files = [await make(actor), await make(actor), await make(actor)].reverse();
  const first = await list(actor, '?limit=1');
  expect(idsOf(first)).toEqual(files.slice(0, 1));
  await service.remove(actor, files[0] ?? '');
  const second = await list(actor, `?limit=1&cursor=${first.body.nextCursor}`);
  expect(idsOf(second)).toEqual(files.slice(1, 2));
  const third = await list(actor, `?limit=1&cursor=${second.body.nextCursor}`);
  expect(idsOf(third)).toEqual(files.slice(2));
  expect(third.body.nextCursor).toBeNull();
});

test('AC-43: files of the same moment are neither lost nor repeated', async () => {
  const actor = resident();
  const files = [await h.seed(actor), await h.seed(actor), await h.seed(actor)];
  await h.rows('UPDATE media SET created_at = $2 WHERE owner_id = $1', [
    ...[actor.accountId, h.clock.now()],
  ]);
  const found: string[] = [];
  let query = '?limit=1';
  for (let page = 0; page < 3; page++) {
    const reply = await list(actor, query);
    found.push(...idsOf(reply));
    query = `?limit=1&cursor=${reply.body.nextCursor}`;
  }
  expect(found.sort()).toEqual(files.sort());
});

test('AC-43: bad paging is refused, and a cursor of somebody else is like an unknown one', async () => {
  const actor = resident();
  const cursor = (id: string) => Buffer.from(id).toString('base64url');
  const foreign = await make(resident());
  for (const query of ['limit=0', 'limit=101', 'cursor=abc', `cursor=${cursor(randomUUID())}`]) {
    expect((await list(actor, `?${query}`)).status, query).toBe(400);
  }
  const answers = [foreign, randomUUID()].map((id) => list(actor, `?cursor=${cursor(id)}`));
  const [one, two] = await Promise.all(answers);
  // Only the ID of the request may differ.
  const known = { ...one?.body, correlationId: null };
  expect(known).toMatchObject({ code: 'VALIDATION_FAILED' });
  expect(known).toEqual({ ...two?.body, correlationId: null });
});

test('AC-43 ROLE-02: executors see their own files; other staff and guests are refused', async () => {
  const id = randomUUID();
  const ex = executor(CITY_A, id);
  const own = await make(ex);
  // The same account ID on the other side is another person.
  await make(resident(id));
  expect(idsOf(await list(ex))).toEqual([own]);
  const controller = { ...ex, role: 'CONTROLLER' } as Actor;
  expect((await list(controller)).status).toBe(403);
  for (const path of ['/api/v1/media', '/api/v1/staff/media']) {
    const headers = { [SERVICE_TOKEN_HEADER]: TOKENS.gateway };
    expect((await service.call('GET', path, headers)).status).toBe(401);
  }
});

test('AC-43: a file disappears from the list the moment it expires', async () => {
  const actor = resident();
  await make(actor);
  expect((await list(actor)).body.items).toHaveLength(1);
  h.clock.shiftMs += 24 * HOUR;
  expect((await list(actor)).body.items).toHaveLength(0);
});
