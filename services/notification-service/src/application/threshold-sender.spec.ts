import { randomUUID } from 'node:crypto';
import type { StaffContact } from '@msrp/contracts/internal';
import { afterEach, expect, test, vi } from 'vitest';
import { DeliveryError } from '../domain/delivery-error.ts';
import type { ThresholdDelivery, ThresholdNotice, UnitName } from '../domain/threshold-email.ts';
import type { Mailer, Outcome } from './ports.ts';
import { receiveThresholdEvent } from './receive-threshold-event.ts';
import type {
  ControllerSource,
  NewThresholdNotice,
  ThresholdStore,
  UnitSource,
} from './threshold-ports.ts';
import { ThresholdSender } from './threshold-sender.ts';

const PREFIX = 'stage2-threshold-email';
const START = Date.parse('2026-12-24T12:00:00Z');
const [SECOND, MINUTE, HOUR] = [1_000, 60_000, 3_600_000];
const [C1, C2] = ['c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002'];
const NAME: UnitName = { uk: 'Дороги, Північний', en: 'Roads, North' };
const PEOPLE: Record<string, StaffContact> = {
  [C1]: { email: 'c1@example.test', locale: 'uk' },
  [C2]: { email: 'c2@example.test', locale: 'en' },
};

type Row<T> = T & { status: string; nextAttemptAt: Date };
type Delivery = Omit<ThresholdDelivery, 'staffId'> & { staffId: string | null };

/** The tables, with the rules of the real ones: an event once, and no person once it is over. */
class MemoryStore implements ThresholdStore {
  readonly notices: Row<ThresholdNotice>[] = [];
  readonly deliveries: (Row<Delivery> & { sentAt?: Date })[] = [];
  /** Set to make the next save of an email fail, after the email was handled. */
  failSave = false;

  add(notice: NewThresholdNotice) {
    if (!this.notices.some(({ eventId }) => eventId === notice.eventId)) {
      const { createdAt: nextAttemptAt } = notice;
      this.notices.push({ ...notice, attempts: 0, status: 'PENDING', nextAttemptAt });
    }
    return Promise.resolve();
  }
  async nextNotice(now: Date, handle: Parameters<ThresholdStore['nextNotice']>[1]) {
    const due = dueIn(this.notices, now);
    if (!due) return false;
    const outcome = await handle({ ...due });
    Object.assign(due, outcome);
    if (outcome.status !== 'EXPANDED') return true;
    for (const staffId of outcome.staffIds) {
      const waiting = { attempts: 0, status: 'PENDING', nextAttemptAt: now };
      this.deliveries.push({ ...due, ...waiting, id: randomUUID(), staffId });
    }
    return true;
  }
  async nextDelivery(now: Date, handle: (delivery: ThresholdDelivery) => Promise<Outcome>) {
    const due = dueIn(this.deliveries, now);
    if (!due?.staffId) return false;
    const outcome = await handle({ ...due, staffId: due.staffId });
    if (this.failSave) {
      this.failSave = false;
      throw new Error('connection lost');
    }
    Object.assign(due, outcome, outcome.status !== 'PENDING' && { staffId: null });
    return true;
  }
}
const dueIn = <T extends { status: string; nextAttemptAt: Date }>(rows: T[], now: Date) =>
  rows
    .filter(({ status, nextAttemptAt }) => status === 'PENDING' && nextAttemptAt <= now)
    .sort((one, two) => one.nextAttemptAt.getTime() - two.nextAttemptAt.getTime())[0];

const running = new Set<ThresholdSender>();
afterEach(async () => {
  await Promise.all([...running].map((sender) => sender.stop()));
  running.clear();
});

/** The sender with doubles, on a clock that only the test moves. */
function suite(recipients = [C1]) {
  let now = START;
  const clock = { now: () => new Date(now) };
  const store = new MemoryStore();
  const lines: { level: string; message: string; fields: Record<string, unknown> }[] = [];
  const calls: string[] = [];
  const sources = {
    recipients: vi.fn<ControllerSource['recipients']>(() => Promise.resolve(recipients)),
    contact: vi.fn((it: ThresholdDelivery) =>
      Promise.resolve<StaffContact | null>(PEOPLE[it.staffId] ?? null),
    ),
    name: vi.fn<UnitSource['name']>(() => Promise.resolve(NAME)),
    send: vi.fn<Mailer['send']>(() => Promise.resolve()),
  };
  const recorded =
    <A extends unknown[], R>(name: string, source: (...args: A) => R) =>
    (...args: A) => {
      calls.push(name);
      return source(...args);
    };
  const sender = new ThresholdSender({
    store,
    controllers: {
      recipients: recorded('recipients', sources.recipients),
      contact: recorded('contact', sources.contact),
    },
    units: { name: recorded('name', sources.name) },
    mailer: { send: recorded('send', sources.send) },
    ...{ servicePortalUrl: 'http://portal.test', clock, pollMs: 1 },
    log: (level, message, fields = {}) => void lines.push({ level, message, fields }),
  });
  running.add(sender);
  const receive = (extra: { occurredAt?: string; eventId?: string } = {}) =>
    receiveThresholdEvent(
      {
        ...{ eventId: randomUUID(), correlationId: randomUUID() },
        ...{ occurredAt: new Date(START).toISOString(), type: 'threshold.exceeded.v1' },
        data: {
          ...{ cityId: randomUUID(), districtId: randomUUID(), departmentId: randomUUID() },
          ...{ unitId: randomUUID(), active: 4, overdue: 1, thresholdPercent: 20 },
        },
        ...extra,
      },
      store,
      clock,
    );
  return {
    ...{ store, lines, calls, sender, receive, ...sources },
    at: (ms: number) => void (now = START + ms),
    sentTo: () => sources.send.mock.calls.map(([{ to }]) => to),
    linesOf: (message: string) => lines.filter((line) => line.message === message),
  };
}
type Suite = ReturnType<typeof suite>;
/** Until every row that is due at this moment was handled. */
const settled = ({ store }: Suite, ms: number) =>
  vi.waitFor(() => {
    const now = new Date(START + ms);
    expect(dueIn(store.notices, now) ?? dueIn(store.deliveries, now)).toBeUndefined();
  });
const RETRY = 'threshold email not sent, will retry';
const GIVEN = 'threshold email given to its recipients';
const NOT_NEEDED = 'threshold email no longer needed, not sent';
const GAVE_UP = 'threshold email not sent within the retry limit';

test(`${PREFIX} AC-01 AC-06 NOT-04 D-03: one email for each recipient of an event, and one line`, async () => {
  const s = suite([C1, C2]);
  const eventId = randomUUID();
  await s.receive({ eventId });
  await s.receive({ eventId });
  s.sender.start();
  await settled(s, 0);
  expect(s.sentTo().sort()).toEqual(['c1@example.test', 'c2@example.test']);
  expect(s.store.deliveries.map(({ status, staffId }) => [status, staffId])).toEqual([
    ['SENT', null],
    ['SENT', null],
  ]);
  // The Message-ID is the row, so that every attempt has the same.
  expect(s.send.mock.calls.map(([{ id }]) => id)).toEqual(s.store.deliveries.map(({ id }) => id));
  const [notice] = s.store.notices;
  expect(s.linesOf(GIVEN)).toEqual([
    {
      ...{ level: 'info', message: GIVEN },
      fields: {
        ...{ eventId, correlationId: notice?.correlationId },
        ...{ cityId: notice?.cityId, recipients: 2 },
      },
    },
  ]);
  // Again after it was finished.
  await s.receive({ eventId });
  await settled(s, 0);
  expect(s.send).toHaveBeenCalledTimes(2);
});

test(`${PREFIX} AC-06 (a) D-05: a city without a controller gets no email and is not asked again`, async () => {
  const s = suite([]);
  await s.receive();
  s.sender.start();
  await vi.waitFor(() => expect(s.linesOf(GIVEN)).toHaveLength(1));
  expect(s.linesOf(GIVEN)[0]?.fields).toMatchObject({ recipients: 0 });
  s.recipients.mockResolvedValue([C1]);
  s.at(25 * HOUR);
  // A later event proves that the worker went on.
  await s.receive();
  await vi.waitFor(() => expect(s.sentTo()).toEqual(['c1@example.test']));
  expect(s.recipients).toHaveBeenCalledTimes(2);
  expect(s.store.notices.map(({ status }) => status)).toEqual(['EXPANDED', 'EXPANDED']);
});

/** One delivery whose first attempt failed at the mail server. */
async function afterFailure() {
  const s = suite();
  s.send.mockRejectedValueOnce(new Error('refused'));
  await s.receive();
  s.sender.start();
  await vi.waitFor(() => expect(s.linesOf(RETRY)).toHaveLength(1));
  await settled(s, 0);
  expect(s.store.deliveries).toMatchObject([{ status: 'PENDING', staffId: C1, attempts: 1 }]);
  s.calls.length = 0;
  return s;
}
const again = async (s: Suite) => {
  s.at(30 * SECOND);
  await settled(s, 30 * SECOND);
};

test.each([
  { when: '410', isCatalogDown: false },
  { when: '410 while the names cannot be read', isCatalogDown: true },
])(`${PREFIX} AC-04 NOT-07 D-01: $when before the next attempt ends the email`, async (it) => {
  const s = await afterFailure();
  s.contact.mockResolvedValue(null);
  if (it.isCatalogDown) s.name.mockRejectedValue(new DeliveryError('CATALOG_UNAVAILABLE'));
  await again(s);
  expect(s.store.deliveries).toMatchObject([{ status: 'CANCELLED', staffId: null }]);
  expect(s.calls).toEqual(['contact']);
  const { eventId, correlationId, id: deliveryId } = s.store.deliveries[0]!;
  expect(s.linesOf(NOT_NEEDED)).toEqual([
    { level: 'info', message: NOT_NEEDED, fields: { eventId, correlationId, deliveryId } },
  ]);
});

test(`${PREFIX} AC-04 NOT-08: a new address and language are used at the next attempt`, async () => {
  const s = await afterFailure();
  s.contact.mockResolvedValue({ email: 'new@example.test', locale: 'en' });
  await again(s);
  expect(s.calls).toEqual(['contact', 'name', 'send']);
  expect(s.send.mock.lastCall?.[0]).toMatchObject({
    ...{ to: 'new@example.test', subject: 'Overdue threshold exceeded: Roads, North' },
  });
});

test.each(['IDENTITY_404', 'IDENTITY_401', 'IDENTITY_503', 'IDENTITY_UNAVAILABLE'])(
  `${PREFIX} AC-04 (faults): %s is a failed attempt, never "do not send"`,
  async (code) => {
    const s = await afterFailure();
    s.contact.mockRejectedValueOnce(new DeliveryError(code));
    await again(s);
    expect(s.calls).toEqual(['contact']);
    expect(s.store.deliveries).toMatchObject([
      { status: 'PENDING', staffId: C1, attempts: 2, errorCode: code },
    ]);
    // After it recovered: exactly one email.
    s.at(90 * SECOND);
    await settled(s, 90 * SECOND);
    expect(s.store.deliveries).toMatchObject([{ status: 'SENT', staffId: null }]);
    expect(s.sentTo()).toEqual(['c1@example.test', 'c1@example.test']);
  },
);

/** Moves the clock to each planned attempt until none is left. Returns the times of all attempts. */
async function untilOver(s: Suite, row: () => { status: string; nextAttemptAt: Date } | undefined) {
  const times = [0];
  for (;;) {
    const next = row();
    if (next?.status !== 'PENDING') return times;
    const ms = next.nextAttemptAt.getTime() - START;
    times.push(ms);
    s.at(ms);
    await settled(s, ms);
  }
}
/** 30 s doubling to 5 minutes for an hour, then hourly, and the last at 24 hours. */
function expectSchedule(times: number[]): void {
  const inFirstHour = times.filter((ms) => ms < HOUR);
  const pauses = inFirstHour.slice(1).map((ms, index) => ms - inFirstHour[index]!);
  expect(pauses.slice(0, 5)).toEqual([30 * SECOND, MINUTE, 2 * MINUTE, 4 * MINUTE, 5 * MINUTE]);
  expect(new Set(pauses.slice(4))).toEqual(new Set([5 * MINUTE]));
  const later = times.slice(inFirstHour.length);
  expect(new Set(later.slice(1, -1).map((ms, index) => ms - later[index]!))).toEqual(
    new Set([HOUR]),
  );
  expect(times.at(-1)).toBe(24 * HOUR);
}

test(`${PREFIX} AC-05 NOT-07 D-08: one refused recipient is retried for 24 hours, the other is not repeated`, async () => {
  const s = suite([C1, C2]);
  s.send.mockImplementation(({ to }) =>
    to === 'c2@example.test' ? Promise.reject(new Error('refused')) : Promise.resolve(),
  );
  await s.receive();
  s.sender.start();
  await vi.waitFor(() => expect(s.store.deliveries).toHaveLength(2));
  await settled(s, 0);
  expect(s.store.deliveries.map(({ status }) => status)).toEqual(['SENT', 'PENDING']);
  const times = await untilOver(s, () => s.store.deliveries[1]);
  expectSchedule(times);
  expect(s.store.deliveries[1]).toMatchObject({ status: 'FAILED', staffId: null });
  expect(s.sentTo().filter((to) => to === 'c1@example.test')).toHaveLength(1);
  expect(s.sentTo().filter((to) => to === 'c2@example.test')).toHaveLength(times.length);
  const { eventId, correlationId, id: deliveryId } = s.store.deliveries[1]!;
  expect(s.linesOf(GAVE_UP)).toEqual([
    { level: 'error', message: GAVE_UP, fields: { eventId, correlationId, deliveryId } },
  ]);
});

test(`${PREFIX} AC-05 (recipients): the list is retried in the same way, and then given up`, async () => {
  const s = suite();
  s.recipients.mockRejectedValue(new DeliveryError('IDENTITY_404'));
  await s.receive();
  s.sender.start();
  await vi.waitFor(() => expect(s.linesOf(RETRY)).toHaveLength(1));
  await settled(s, 0);
  const times = await untilOver(s, () => s.store.notices[0]);
  expectSchedule(times);
  expect(s.recipients).toHaveBeenCalledTimes(times.length);
  expect(s.store.notices).toMatchObject([{ status: 'FAILED', errorCode: 'IDENTITY_404' }]);
  const { eventId, correlationId } = s.store.notices[0]!;
  expect(s.linesOf(GAVE_UP)).toEqual([
    { level: 'error', message: GAVE_UP, fields: { eventId, correlationId } },
  ]);
  expect(s.linesOf(RETRY)[0]?.fields).toEqual({
    ...{ eventId, correlationId, attempts: 1, code: 'IDENTITY_404' },
    error: expect.anything() as unknown,
  });
  expect(s.send).not.toHaveBeenCalled();
});

test(`${PREFIX} AC-05 (late): the first attempt is always made, also about an old event`, async () => {
  const s = suite();
  await s.receive({ occurredAt: new Date(START - 72 * HOUR).toISOString() });
  // And however late the row is read.
  s.at(30 * HOUR);
  s.sender.start();
  await vi.waitFor(() => expect(s.sentTo()).toEqual(['c1@example.test']));
  // A waiting email past the limit is given up without another attempt.
  const late = await afterFailure();
  late.at(24 * HOUR + 1);
  await settled(late, 24 * HOUR + 1);
  expect(late.store.deliveries).toMatchObject([{ status: 'FAILED', staffId: null, attempts: 1 }]);
  expect(late.calls).toEqual([]);
});

test.each(['CATALOG_503', 'UNKNOWN_UNIT'])(
  `${PREFIX} AC-06 (b, c) D-02: with %s nothing is sent, and one email once the name is known`,
  async (code) => {
    const s = suite();
    s.name.mockRejectedValueOnce(new DeliveryError(code));
    await s.receive();
    s.sender.start();
    await vi.waitFor(() => expect(s.linesOf(RETRY)).toHaveLength(1));
    await settled(s, 0);
    expect(s.send).not.toHaveBeenCalled();
    expect(s.store.deliveries).toMatchObject([{ status: 'PENDING', staffId: C1 }]);
    expect(s.linesOf(RETRY)[0]?.fields).toMatchObject({ code, attempts: 1 });
    await again(s);
    expect(s.send).toHaveBeenCalledTimes(1);
    expect(s.send.mock.lastCall?.[0].subject).toContain(NAME.uk);
  },
);

test(`${PREFIX} AC-08 D-09: one worker, so no two rows are handled at once`, async () => {
  const s = suite();
  let [busy, most] = [0, 0];
  const slowly = async <T>(value: T) => {
    most = Math.max(most, ++busy);
    await new Promise((resolve) => setTimeout(resolve, 5));
    busy -= 1;
    return value;
  };
  s.recipients.mockImplementation(() => slowly([C1]));
  s.contact.mockImplementation(() => slowly(PEOPLE[C1]!));
  await Promise.all([s.receive(), s.receive(), s.receive()]);
  s.sender.start();
  await vi.waitFor(() => expect(s.sentTo()).toHaveLength(3));
  expect(most).toBe(1);
});

test(`${PREFIX} AC-05 NOT-07: an email that was sent but not saved is not sent again`, async () => {
  const s = suite();
  s.store.failSave = true;
  await s.receive();
  s.sender.start();
  await vi.waitFor(() => expect(s.store.deliveries).toMatchObject([{ status: 'SENT' }]), 5_000);
  expect(s.send).toHaveBeenCalledTimes(1);
  expect(s.store.deliveries[0]?.sentAt).toEqual(new Date(START));
  expect(s.lines.map(({ message }) => message)).toEqual([
    GIVEN,
    'threshold email tables unavailable',
  ]);
  expect(Object.keys(s.lines[1]!.fields)).toEqual(['error']);
});

test(`${PREFIX} AC-NFR-01: a refusal that names the recipient leaves nothing of it in the log`, async () => {
  const s = suite();
  const refused = Object.assign(new Error(`550 ${PEOPLE[C1]!.email} ${C1} ${NAME.uk}`), {
    ...{ code: 'EENVELOPE', rejected: [PEOPLE[C1]!.email], response: PEOPLE[C1]!.email },
  });
  s.send.mockRejectedValueOnce(refused);
  await s.receive();
  s.sender.start();
  await vi.waitFor(() => expect(s.linesOf(RETRY)).toHaveLength(1));
  const [line] = s.linesOf(RETRY);
  expect(Object.keys(line!.fields).sort()).toEqual(
    ['attempts', 'code', 'correlationId', 'deliveryId', 'error', 'eventId'].sort(),
  );
  expect(line?.fields.code).toBe('EENVELOPE');
  const all = JSON.stringify(s.lines);
  for (const secret of ['c1@', 'example.test', C1, 'Дороги', 'Roads'])
    expect(all).not.toContain(secret);
});
