import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, REASON, type Instance } from '../../harness.ts';
import { linked, Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-24 D-16 CMP-09: the same reopening is told the same, whatever happened since', async () => {
  const { id, author } = await given.c();
  const body = { version: await h.version(id), reason: REASON };
  const send = () => service.reopen(author, id, body);
  const row = await h.hold(id);
  const both = [send(), send()];
  await row.waiting(2);
  await row.release();
  const answers = await Promise.all(both);
  await h.done(service, given.ex1, id, 'take');
  const saved = await h.trace(id);
  answers.push(await service.reopen(author, id, { ...body, reason: ` ${REASON}\n` }));
  h.clock.set(new Date(Date.now() + 8 * 24 * 3_600_000));
  answers.push(await send());

  // A new reopening needs the catalog, so it shows that the catalog is really away.
  const other = await given.c();
  await h.catalog.stop();
  answers.push(await send());
  expect((await h.reopen(service, other.author, other.id)).status).toBe(502);
  await h.catalog.start();
  h.clock.set(null);
  for (const { status, body: answer } of answers) {
    expect([status, answer]).toEqual([200, { id, status: 'OPEN', version: body.version + 1 }]);
  }
  const late = await service.reopen(author, id, { ...body, reason: 'Another' });
  expect([late.status, problem(late).code]).toEqual([409, 'VERSION_CONFLICT']);
  expect(await h.trace(id)).toEqual(saved);
  expect(saved.log.filter(({ action }) => action === 'reopen')).toHaveLength(1);
  const events = saved.events.filter(({ type }) => type === 'complaint.reopened.v1');
  expect(events).toHaveLength(1);
});

test('AC-25 D-16: an old request does not undo a second closing', async () => {
  const { id, author } = await given.c();
  const body = { version: await h.version(id), reason: REASON };
  const first = await service.reopen(author, id, body);
  expect(first.status).toBe(200);
  const e2 = await h.closed(service, given.ex1, id);
  const saved = await h.trace(id);
  expect(await service.reopen(author, id, body)).toEqual(first);
  const other = await service.reopen(author, id, { ...body, reason: 'Another' });
  expect([other.status, problem(other).code]).toEqual([409, 'VERSION_CONFLICT']);
  expect(await h.trace(id)).toEqual(saved);
  const { status, evidence } = (await service.page(id)).body;
  expect([status, linked(evidence)]).toEqual(['CLOSED', [e2]]);
});
