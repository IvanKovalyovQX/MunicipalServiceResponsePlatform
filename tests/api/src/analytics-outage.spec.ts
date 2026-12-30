import type { ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { ANALYTICS_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { management } from '@msrp/test-kit';
import { VHOST } from '../stack/env.ts';
import {
  analyticsRows,
  closingsOf,
  end,
  factOf,
  rebuildFacts,
  startAnalytics,
  stopAnalytics,
  untilFact,
} from './fixtures/analytics.ts';
import { complaintRows, contentOf, eventsOf, MARKER, send } from './fixtures/complaints.ts';
import { newestEmail } from './fixtures/mail.ts';
import { accountId } from './fixtures/media.ts';
import { reopened } from './fixtures/moderation.ts';
import { CITY_A, signedInResident } from './fixtures/people.ts';
import { remember, remembered } from './fixtures/secrets.ts';
import {
  done,
  evidence,
  member,
  note,
  placeOf,
  send as act,
  unitNamed,
  type Member,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

test.describe.configure({ mode: 'serial' });
const { name: QUEUE, deadLetterName: DEAD } = ANALYTICS_COMPLAINTS_QUEUE;
let again: ChildProcess | undefined;
test.afterAll(async () => {
  if (again) await end(again);
});

/** The broker counts now and then, not at each message. */
const waiting = async (queue = QUEUE) => {
  const answer = await management('GET', `queues/${VHOST}/${queue}`);
  return ((await answer.json()) as { messages?: number }).messages ?? 0;
};
/** Into this queue only: other tests count the events of the usual exchange. */
async function fill(count: number): Promise<void> {
  const one = () => {
    const data = { complaintId: randomUUID(), cityId: CITY_A, districtId: randomUUID() };
    const event = {
      ...{ eventId: randomUUID(), correlationId: randomUUID(), type: 'complaint.created.v1' },
      occurredAt: new Date().toISOString(),
      data: { ...data, categoryId: randomUUID(), unitId: randomUUID() },
    };
    return management('POST', `exchanges/${VHOST}/amq.default/publish`, {
      ...{ routing_key: QUEUE, payload: JSON.stringify(event), payload_encoding: 'string' },
      properties: { delivery_mode: 2 },
    });
  };
  for (let sent = 0; sent < count; sent += 20) {
    await Promise.all(Array.from({ length: Math.min(20, count - sent) }, one));
  }
}

/** Submits and closes one complaint. Returns the statuses of the answers. */
async function submitAndClose(author: Visitor, executor: Member, comment: string) {
  const place = await placeOf(await unitNamed('Road'));
  const sent = await send(author, await contentOf(author, place));
  const { id } = (await sent.json()) as { id: string };
  const taken = await act(executor, id, 'take', { version: 1 });
  const evidenceMediaIds = [await evidence(executor)];
  const closed = await act(executor, id, 'close', { version: 2, evidenceMediaIds, comment });
  return { id, statuses: [sent.status(), taken.status(), closed.status()] };
}

test('stage2-facts AC-NFR-01 NFR-06: people notice nothing while the statistics are stopped', async ({
  root,
}) => {
  test.setTimeout(420_000);
  const road = await unitNamed('Road');
  const [executor, { visitor: r1, email }] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    signedInResident(),
  ]);
  const usual = await submitAndClose(r1, executor, note('Repaired'));
  expect(usual.statuses).toEqual([201, 200, 200]);
  await untilFact(usual.id, 'CLOSED', 3);
  // Of the registration, the submission and the closing.
  await newestEmail(email, 3);

  await stopAnalytics();
  await fill(1_000);
  await expect.poll(() => waiting(), { timeout: 60_000 }).toBeGreaterThanOrEqual(1_000);
  const late = await submitAndClose(r1, executor, note('Repaired again'));
  expect(late.statuses).toEqual(usual.statuses);
  // Both emails arrive although nobody has started the service.
  expect((await newestEmail(email, 5)).Subject).toMatch(/вирішено$/);
  expect(await factOf(late.id)).toBeUndefined();

  again = await startAnalytics();
  await untilFact(late.id, 'CLOSED', 3);
  await expect.poll(() => waiting(), { timeout: 240_000 }).toBe(0);
  expect(await closingsOf(late.id)).toHaveLength(1);
  expect(await waiting(DEAD)).toBe(0);
});

test('stage2-facts AC-NFR-02 ANL-07 invariant 8: the facts hold no text and no person, live and rebuilt', async ({
  root,
}) => {
  test.setTimeout(240_000);
  const road = await unitNamed('Road');
  const [executor, admin, { visitor: r1, email }] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    member(root, 'PORTAL_ADMIN'),
    signedInResident(),
  ]);
  const resident = await accountId(r1, 'resident');
  remember('resident ID', resident);
  // The ends make them known to the scan of the logs.
  const texts = {
    close: note('MARKER-CLOSE'),
    reopen: note('MARKER-REOPEN', 'reopening reason'),
    reject: note('MARKER-REJECT'),
  };
  const { id } = await submitAndClose(r1, executor, texts.close);
  await reopened(r1, id, { reason: texts.reopen });
  await done(admin, id, 'reject', { reason: 'SPAM', comment: texts.reject });
  await untilFact(id, 'REJECTED', 5);

  const [stored] = await complaintRows<Record<string, unknown>>(
    'SELECT number, category_id, object_id, description FROM complaint WHERE id = $1',
    [id],
  );
  expect(stored?.description).toContain(MARKER);
  const hidden = [
    ...[MARKER, ...Object.values(texts), email, resident, executor.id, admin.id, 'SPAM'],
    ...[String(stored?.category_id), String(stored?.object_id)],
    // A resident, a member of staff or a secret of any other test of this run.
    ...remembered()
      .filter(({ kind }) => /ID$|^email$|token|^complaint text$/.test(kind))
      .map(({ value }) => value),
  ];
  const everything = async () => {
    const [row] = await analyticsRows<{ facts: string; closings: string; rest: string }>(
      `SELECT (SELECT string_agg(f::text, ' ') FROM complaint_fact f) AS facts,
         (SELECT string_agg(c::text, ' ') FROM complaint_closing c) AS closings,
         (SELECT string_agg(p::text, ' ') FROM processed_event p) AS rest`,
    );
    return row;
  };
  const expectNothingHidden = async () => {
    const { facts = '', closings = '', rest = '' } = (await everything()) ?? {};
    expect(facts).toContain(id);
    expect(closings).toContain(id);
    const text = [facts, closings, rest].join(' ');
    // Names no value in the report.
    expect(hidden.filter((value) => text.includes(value)).length).toBe(0);
    // The number is short, so it is looked for as a whole value.
    expect(text.split(/[(), ]/).includes(String(stored?.number))).toBe(false);
  };
  await expectNothingHidden();
  const before = [await factOf(id), await closingsOf(id)];
  expect(rebuildFacts()).toContain('Facts were built again');
  expect([await factOf(id), await closingsOf(id)]).toEqual(before);
  await expectNothingHidden();

  // The same messages as in the queue of the statistics, which is empty now.
  const messages = JSON.stringify(await eventsOf(id));
  expect(messages).toContain('complaint.rejected.v1');
  const people = [MARKER, ...Object.values(texts), email, resident, executor.id, admin.id];
  expect(people.filter((value) => messages.includes(value)).length).toBe(0);
  expect(await waiting(DEAD)).toBe(0);
});
