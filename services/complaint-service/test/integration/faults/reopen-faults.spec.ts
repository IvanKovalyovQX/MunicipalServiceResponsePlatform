import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Client, Harness, REASON, type Instance } from '../harness.ts';
import { loseNextCommitAnswer } from '../lost-commit.ts';
import { Prepared } from '../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
let front: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
  front = await new HttpFaultProxy(service.url).up();
});
afterAll(async () => {
  await front.down();
  await h.end();
});

async function prepared() {
  const { id, author } = await given.c();
  const body = { version: await h.version(id), reason: REASON };
  const send = (client: Client = service) => client.reopen(author, id, body);
  /** The same request again: told as the first time, and nothing happens twice. */
  const expectOnce = async () => {
    const { status, body: answer } = await send();
    expect([status, answer]).toEqual([200, { id, status: 'OPEN', version: body.version + 1 }]);
    const { complaint, log, events } = await h.trace(id);
    expect(complaint).toMatchObject({ status: 'OPEN', version: body.version + 1 });
    expect(log.filter(({ action }) => action === 'reopen')).toHaveLength(1);
    const told = events.filter(({ type }) => type === 'complaint.reopened.v1');
    expect(told).toHaveLength(1);
  };
  return { id, send, expectOnce };
}

test('AC-26 CMP-09: the answer gets lost on the way to the author', async () => {
  const { id, send, expectOnce } = await prepared();
  const gate = front.holdAnswer(`/api/v1/complaints/${id}/reopen`);
  const lost = send(new Client(front.url)).then(
    () => 'answered',
    () => 'lost',
  );
  await gate.arrived();
  expect((await h.trace(id)).complaint.status).toBe('OPEN');
  gate.discard();
  expect(await lost).toBe('lost');
  await expectOnce();
});

test('AC-26 CMP-09: the database commits, and its answer gets lost', async () => {
  const { id, send, expectOnce } = await prepared();
  loseNextCommitAnswer(service, 'UPDATE complaint SET');
  expect((await send()).status).toBe(503);
  expect((await h.trace(id)).complaint.status).toBe('OPEN');
  await expectOnce();
});

test('AC-26 invariant 6: without its event a reopening is not saved', async () => {
  const { id, send, expectOnce } = await prepared();
  // The sequence keeps its value after a rollback, which shows that the trigger was reached.
  await h.rows('CREATE SEQUENCE reached');
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN PERFORM nextval('reached'); RAISE EXCEPTION 'test'; END $$`);
  const before = await h.trace(id);
  await h.rows(`CREATE TRIGGER fails BEFORE INSERT ON outbox
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const { status } = await send();
  await h.rows('DROP TRIGGER fails ON outbox');
  expect(status).toBe(503);
  expect(await h.rows('SELECT is_called FROM reached')).toEqual([{ is_called: true }]);
  expect(await h.trace(id)).toEqual(before);
  await expectOnce();
});
