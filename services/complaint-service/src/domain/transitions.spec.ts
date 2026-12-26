import { describe, expect, test } from 'vitest';
import type { Actor, Complaint, ComplaintStatus, MediaFile } from './complaint.ts';
import {
  at,
  AUTHOR,
  complaint,
  EXECUTOR,
  file,
  NOW,
  PORTAL_ADMIN,
  ROAD,
  seconds,
  SETTINGS,
  SNAPSHOT,
} from './fixtures.ts';
import { addHours } from './settings.ts';
import { canReopen, markOverdue, transition, type Action, type Command } from './transitions.ts';

type Transfer = Extract<Command, { action: 'transfer' }>;
const LIGHT = { uk: 'Освітлення', en: 'Lighting' };
const EAST = { uk: 'Східний район', en: 'East District' };
const TRANSFER: Transfer = {
  action: 'transfer',
  category: { id: 'category-2', name: LIGHT, isEnabled: true },
  district: { id: 'district', name: SNAPSHOT.districtName },
  fromDistrictName: SNAPSHOT.districtName,
  unitId: 'unit-2',
  comment: ' Wrong department ',
};
const SAME_CATEGORY = { id: 'category', name: ROAD, isEnabled: true };
const COMMANDS: Record<Action, Command> = {
  take: { action: 'take' },
  release: { action: 'release' },
  return: { action: 'return', comment: 'On holiday' },
  transfer: TRANSFER,
  reject: { action: 'reject', reason: 'SPAM', comment: 'Advertising' },
  close: { action: 'close', evidence: [file()] },
  reopen: { action: 'reopen', reason: 'Broken again' },
};
const STAFF_B: Actor = { ...EXECUTOR, id: 'other' };
const CONTROLLER: Actor = { ...EXECUTOR, role: 'CONTROLLER' };
const PLATFORM_ADMIN: Actor = { ...EXECUTOR, role: 'PLATFORM_ADMIN' };
const SYSTEM: Actor = { type: 'SYSTEM' };

/** Everything else is done by an executor. */
const DOERS: Partial<Record<Action, Actor>> = { reopen: AUTHOR, return: PORTAL_ADMIN };

interface Options {
  actor?: Actor;
  now?: Date;
  expectedVersion?: number;
}
function run(from: Complaint, command: Command, options: Options = {}) {
  const actor = options.actor ?? DOERS[command.action] ?? EXECUTOR;
  return transition(from, command, {
    actor,
    expectedVersion: options.expectedVersion ?? from.version,
    settings: SETTINGS,
    clock: at(options.now ?? NOW),
  });
}

const NOTHING: Record<Action, '-'> = {
  take: '-',
  release: '-',
  return: '-',
  transfer: '-',
  reject: '-',
  close: '-',
  reopen: '-',
};

/** The table from TESTING.md. A dash is a forbidden transition. */
const TABLE: Record<ComplaintStatus, Record<Action, ComplaintStatus | '-'>> = {
  OPEN: {
    take: 'IN_PROGRESS',
    release: '-',
    return: '-',
    transfer: 'OPEN',
    reject: 'REJECTED',
    close: '-',
    reopen: '-',
  },
  IN_PROGRESS: {
    take: '-',
    release: 'OPEN',
    return: 'OPEN',
    transfer: 'OPEN',
    reject: 'REJECTED',
    close: 'CLOSED',
    reopen: '-',
  },
  CLOSED: { ...NOTHING, reopen: 'OPEN' },
  REJECTED: NOTHING,
};
const cases = Object.entries(TABLE).flatMap(([from, actions]) =>
  Object.entries(actions).map(([action, to]) => ({
    from: from as ComplaintStatus,
    action: action as Action,
    to,
  })),
);

describe('LIF: status transitions', () => {
  test.each(cases)('$from, $action → $to', ({ from, action, to }) => {
    const before = complaint(from);
    if (to === '-') {
      expect(() => run(before, COMMANDS[action])).toThrow('INVALID_TRANSITION');
      return;
    }
    const { complaint: after, log } = run(before, COMMANDS[action]);
    expect(after).toMatchObject({ status: to, version: before.version + 1 });
    // LIF-10: who, when and what changed.
    expect(log).toMatchObject({ action, fromStatus: from, toStatus: to, createdAt: NOW });
    // PRV-07: a resident is never named. Of staff only the ID is kept.
    const { id } = action === 'return' ? PORTAL_ADMIN : EXECUTOR;
    expect(log.actor).toEqual(action === 'reopen' ? { type: 'RESIDENT' } : { type: 'STAFF', id });
    expect(log.payload.version).toBe(after.version);
  });
});

describe('taking and releasing', () => {
  test('LIF-03, STF-06: the executor becomes the assignee, with the access of that moment', () => {
    const actor = { ...EXECUTOR, revision: 7 };
    const { complaint: taken } = run(complaint('OPEN'), COMMANDS.take, { actor });
    expect(taken).toMatchObject({ assigneeId: 'executor', assigneeRevision: 7 });
  });

  test.each([PORTAL_ADMIN, CONTROLLER, PLATFORM_ADMIN, SYSTEM])(
    'ROLE-01: only an executor can take: %o',
    (actor) => {
      expect(() => run(complaint('OPEN'), COMMANDS.take, { actor })).toThrow('FORBIDDEN');
    },
  );

  test('LIF-04: the second executor with the same version gets a conflict', () => {
    const open = complaint('OPEN');
    const { complaint: taken } = run(open, COMMANDS.take);
    const second = { actor: STAFF_B, expectedVersion: open.version };
    expect(() => run(taken, COMMANDS.take, second)).toThrow('VERSION_CONFLICT');
  });

  test('LIF-02: an unrouted complaint cannot be taken', () => {
    expect(() => run(complaint('OPEN', { unitId: null }), COMMANDS.take)).toThrow('FORBIDDEN');
  });

  test('STF-06: the system can release a complaint, but another executor cannot', () => {
    const taken = complaint('IN_PROGRESS');
    const command: Command = { action: 'release', cause: 'BLOCKED' };
    const { complaint: released, log } = run(taken, command, { actor: SYSTEM });
    expect(released).toMatchObject({ assigneeId: null, assigneeRevision: null });
    expect(log).toMatchObject({ actor: SYSTEM, payload: { cause: 'BLOCKED' } });
    expect(() => run(taken, COMMANDS.release, { actor: STAFF_B })).toThrow('FORBIDDEN');
  });

  test.each([
    [' Not mine ', 'Not mine'],
    ['  ', null],
    [undefined, null],
  ])('LIF-10: a release with the comment %j is logged with %j', (comment, kept) => {
    const command: Command = { action: 'release', ...(comment !== undefined && { comment }) };
    expect(run(complaint('IN_PROGRESS'), command).log.payload).toMatchObject({ comment: kept });
  });

  test('AC-18, STF-06: a portal admin returns a complaint, and has to say why', () => {
    const taken = complaint('IN_PROGRESS');
    const { complaint: returned, log } = run(taken, COMMANDS.return);
    expect(returned).toMatchObject({ assigneeId: null, assigneeRevision: null });
    expect(log.payload).toMatchObject({ assigneeId: 'executor', comment: 'On holiday' });
    expect(() => run(taken, { action: 'return', comment: ' ' })).toThrow('VALIDATION_FAILED');
    for (const actor of [EXECUTOR, CONTROLLER, PLATFORM_ADMIN, SYSTEM, AUTHOR]) {
      expect(() => run(taken, COMMANDS.return, { actor })).toThrow('FORBIDDEN');
    }
  });
});

const UPLOADING = file({ id: 'b', status: 'UPLOADING' });
const PROCESSING = file({ id: 'b', status: 'PROCESSING' });
const FAILED = file({ id: 'b', status: 'FAILED' });

describe('closing', () => {
  const close = (evidence: MediaFile[], actor: Actor = EXECUTOR) =>
    run(complaint('IN_PROGRESS'), { action: 'close', evidence }, { actor });

  test('LIF-05: closes with processed evidence', () => {
    const { complaint: closed, log } = close([file({ id: 'a' }), file()]);
    expect(closed).toMatchObject({ closedAt: NOW, resolutionNo: 1 });
    expect(log.payload).toMatchObject({ resolutionNo: 1, evidenceMediaIds: ['a', 'media'] });
  });

  test.each([
    ['Fixed', 'Fixed'],
    [' ', null],
    [undefined, null],
  ])('OI-03: a closing comment %j is kept as %j', (comment, kept) => {
    const command: Command = { action: 'close', evidence: [file()], comment };
    expect(run(complaint('IN_PROGRESS'), command).complaint.closingComment).toBe(kept);
  });

  test.each<{ name: string; evidence: MediaFile[] }>([
    { name: 'no files', evidence: [] },
    { name: 'an uploading file', evidence: [file({ status: 'UPLOADING' })] },
    { name: 'an unprocessed file', evidence: [file({ status: 'PROCESSING' })] },
    { name: 'a corrupted file', evidence: [file({ status: 'FAILED' })] },
    // T-2: an unfinished file can still fail, and would then prove nothing.
    { name: 'an uploading file beside a ready one', evidence: [file(), UPLOADING] },
    { name: 'an unprocessed file beside a ready one', evidence: [file(), PROCESSING] },
    { name: 'a corrupted file beside a ready one', evidence: [file(), FAILED] },
  ])('LIF-06: refuses to close with $name', ({ evidence }) => {
    expect(() => close(evidence)).toThrow('EVIDENCE_REQUIRED');
  });

  test("LIF-05: refuses someone else's evidence, even beside a valid file", () => {
    expect(() => close([file(), file({ ownerId: 'other' })])).toThrow('FORBIDDEN');
  });

  test.each([STAFF_B, PORTAL_ADMIN, AUTHOR, SYSTEM])(
    'LIF-05: only the assignee can close: %o',
    (actor) => {
      expect(() => close([file()], actor)).toThrow('FORBIDDEN');
    },
  );

  test('LIF-05: evidence has the same file limits as a complaint', () => {
    expect(() => close(Array<MediaFile>(6).fill(file()))).toThrow('MEDIA_LIMIT_EXCEEDED');
  });
});

describe('transferring and rejecting', () => {
  test('HIS-06, LIF-07: a rejection keeps its reason, both names and the comment', () => {
    const { complaint: rejected, log } = run(complaint('OPEN'), {
      ...{ action: 'reject', reason: 'DUPLICATE', comment: ' Same as another ' },
    });
    expect(rejected.rejection).toEqual({
      code: 'DUPLICATE',
      name: { uk: 'Дублікат', en: 'Duplicate' },
      comment: 'Same as another',
    });
    expect(log.payload).toEqual({ reason: 'DUPLICATE', comment: 'Same as another', version: 4 });
  });

  test('LIF-08: a transfer changes the unit and keeps the deadline and priority', () => {
    const before = complaint('IN_PROGRESS', { isPriority: true });
    const { complaint: after, log } = run(before, COMMANDS.transfer, { now: addHours(NOW, 48) });
    expect(after).toMatchObject({
      categoryId: 'category-2',
      categoryName: LIGHT,
      unitId: 'unit-2',
      assigneeId: null,
      assigneeRevision: null,
      isPriority: true,
      dueAt: before.dueAt,
      slaStartedAt: before.slaStartedAt,
    });
    const districtName = SNAPSHOT.districtName;
    expect(log.payload).toEqual({
      from: {
        ...{ categoryId: 'category', categoryName: ROAD, unitId: 'unit' },
        ...{ districtId: 'district', districtName },
      },
      to: {
        ...{ categoryId: 'category-2', categoryName: LIGHT, unitId: 'unit-2' },
        ...{ districtId: 'district', districtName },
      },
      comment: 'Wrong department',
      version: 4,
    });
  });

  test('LIF-08: a new district alone is enough, also in a category that was disabled since', () => {
    const command: Transfer = {
      ...TRANSFER,
      category: { ...SAME_CATEGORY, isEnabled: false },
      district: { id: 'district-2', name: EAST },
    };
    expect(run(complaint('OPEN'), command).complaint).toMatchObject({
      ...{ categoryId: 'category', districtId: 'district-2', unitId: 'unit-2' },
      // The object did not move.
      objectSnapshot: SNAPSHOT,
    });
  });

  test('AC-24, LIF-02, LIF-08: an unrouted complaint is sent on as it is once it has a unit', () => {
    const unrouted = complaint('OPEN', { unitId: null });
    const command: Transfer = { ...TRANSFER, category: SAME_CATEGORY };
    const { complaint: sent } = run(unrouted, command, { actor: PORTAL_ADMIN });
    expect(sent).toMatchObject({ categoryId: 'category', unitId: 'unit-2', status: 'OPEN' });
    const nowhere = { ...command, unitId: null };
    expect(() => run(unrouted, nowhere, { actor: PORTAL_ADMIN })).toThrow('NO_DEPARTMENT');
  });

  test('LIF-08: never into a disabled category or to a place without a unit', () => {
    const disabled = { ...TRANSFER, category: { ...TRANSFER.category, isEnabled: false } };
    expect(() => run(complaint('OPEN'), disabled)).toThrow('CATEGORY_DISABLED');
    const nowhere = { ...TRANSFER, unitId: null };
    expect(() => run(complaint('OPEN'), nowhere)).toThrow('NO_DEPARTMENT');
  });

  test.each([COMMANDS.transfer, COMMANDS.reject])(
    'ROLE-05: who can $action a waiting complaint and one in progress',
    (command) => {
      for (const actor of [EXECUTOR, STAFF_B, PORTAL_ADMIN]) {
        expect(run(complaint('OPEN'), command, { actor }).complaint.version).toBe(4);
      }
      for (const actor of [EXECUTOR, PORTAL_ADMIN]) {
        expect(run(complaint('IN_PROGRESS'), command, { actor }).complaint.version).toBe(4);
      }
      const colleague = { actor: STAFF_B };
      expect(() => run(complaint('IN_PROGRESS'), command, colleague)).toThrow('FORBIDDEN');
      for (const actor of [CONTROLLER, PLATFORM_ADMIN, SYSTEM]) {
        expect(() => run(complaint('OPEN'), command, { actor })).toThrow('FORBIDDEN');
      }
    },
  );

  test.each<{ name: string; command: Command }>([
    {
      name: 'a transfer that changes nothing',
      command: { ...TRANSFER, category: SAME_CATEGORY },
    },
    { name: 'a transfer without a comment', command: { ...TRANSFER, comment: ' ' } },
    {
      name: 'a rejection without a comment',
      command: { action: 'reject', reason: 'SPAM', comment: '' },
    },
    {
      name: 'an unknown reason',
      command: { action: 'reject', reason: 'LAZY', comment: 'Comment' },
    },
    { name: 'a comment that is too long', command: { ...TRANSFER, comment: 'a'.repeat(1001) } },
  ])('LIF-07, LIF-08: refuses $name', ({ command }) => {
    expect(() => run(complaint('OPEN'), command)).toThrow('VALIDATION_FAILED');
  });

  test.each([COMMANDS.take, COMMANDS.transfer, COMMANDS.reject])(
    'a resident cannot $action',
    (command) => {
      expect(() => run(complaint('OPEN'), command, { actor: AUTHOR })).toThrow('FORBIDDEN');
    },
  );
});

describe('reopening', () => {
  const windowEnd = addHours(NOW, SETTINGS.reopenWindowHours);
  const closed = complaint('CLOSED', { isPriority: true, closingComment: 'Fixed' });

  test.each([seconds(windowEnd, -1), windowEnd])('LIF-09: is allowed until %o', (now) => {
    expect(canReopen(closed, now)).toBe(true);
    expect(run(closed, COMMANDS.reopen, { now }).complaint.status).toBe('OPEN');
  });
  test('LIF-09: is refused 1 s after the window', () => {
    const now = seconds(windowEnd, 1);
    expect(() => run(closed, COMMANDS.reopen, { now })).toThrow('REOPEN_WINDOW_EXPIRED');
    expect(canReopen(closed, now)).toBe(false);
  });

  test('stage1-moderation AC-21 LIF-09: closing fixes the end, whatever the setting is later', () => {
    const done = run(complaint('IN_PROGRESS'), COMMANDS.close).complaint;
    expect(done.reopenUntil).toEqual(windowEnd);
    const ends = addHours(NOW, 1);
    const early = complaint('CLOSED', { reopenUntil: ends });
    expect(run(early, COMMANDS.reopen, { now: ends }).complaint.status).toBe('OPEN');
    const late = { now: seconds(ends, 1) };
    expect(() => run(early, COMMANDS.reopen, late)).toThrow('REOPEN_WINDOW_EXPIRED');
  });

  test('stage1-moderation AC-22 DF-10: without a stored end the present setting decides', () => {
    const old = complaint('CLOSED', { reopenUntil: null });
    expect(run(old, COMMANDS.reopen, { now: windowEnd }).complaint.status).toBe('OPEN');
    const late = { now: seconds(windowEnd, 1) };
    expect(() => run(old, COMMANDS.reopen, late)).toThrow('REOPEN_WINDOW_EXPIRED');
    // Only the server can tell, so the author may ask (known limit of spec 6).
    expect(canReopen(old, late.now)).toBe(true);
  });

  test('stage1-moderation AC-17 D-15, DF-8: the unit, category and moderation stay', () => {
    const { complaint: after, log } = run(closed, COMMANDS.reopen);
    const { unitId, categoryId, districtId, moderationStatus, moderationVersion } = closed;
    expect(after).toMatchObject({
      ...{ unitId, categoryId, districtId, moderationStatus, moderationVersion },
      reopenUntil: null,
    });
    expect(log.payload).toEqual({
      ...{ reason: 'Broken again', closedAt: NOW.toISOString(), version: after.version },
    });
  });

  test.each([
    ['nothing', '', 'REQUIRED'],
    ['spaces', '  ', 'REQUIRED'],
    ['1001 characters', 'a'.repeat(1001), 'TOO_LONG'],
    ['U+0000', 'a\0', 'INVALID'],
    ['half of an emoji', 'a\ud83d', 'INVALID'],
  ])('stage1-moderation AC-19 LIF-09: refuses %s as the reason', (_name, reason, problem) => {
    expect(() => run(closed, { action: 'reopen', reason })).toThrow(
      expect.objectContaining({ code: 'VALIDATION_FAILED', field: 'reason', reason: problem }),
    );
  });
  test('stage1-moderation AC-19: 1000 characters are enough room, an emoji is one', () => {
    const reason = '🚧'.repeat(1000);
    const { log } = run(closed, { action: 'reopen', reason: ` ${reason}\n` });
    expect(log.payload.reason).toBe(reason);
  });

  test('SLA-04: restarts the deadline, removes the priority and keeps the resolution number', () => {
    const now = addHours(NOW, 24);
    expect(run(closed, COMMANDS.reopen, { now }).complaint).toMatchObject({
      isPriority: false,
      assigneeId: null,
      closedAt: null,
      closingComment: null,
      slaStartedAt: now,
      dueAt: addHours(now, SETTINGS.resolutionHours),
      resolutionNo: 1,
    });
  });

  test('LIF-09: only the author can reopen, and must give a reason', () => {
    const stranger: Actor = { type: 'RESIDENT', id: 'other' };
    expect(() => run(closed, COMMANDS.reopen, { actor: stranger })).toThrow('FORBIDDEN');
    expect(() => run(closed, COMMANDS.reopen, { actor: EXECUTOR })).toThrow('FORBIDDEN');
    expect(() => run(closed, { action: 'reopen', reason: ' ' })).toThrow('VALIDATION_FAILED');
  });
});

describe('stage1-deadline AC-01 AC-04 SLA-02: priority', () => {
  const { dueAt } = complaint('OPEN');

  test('starts exactly at the deadline', () => {
    expect(markOverdue(complaint('OPEN'), at(seconds(dueAt, -1)))).toBeNull();
    for (const now of [dueAt, seconds(dueAt, 1)]) {
      const change = markOverdue(complaint('IN_PROGRESS'), at(now));
      expect(change?.complaint).toMatchObject({
        isPriority: true,
        status: 'IN_PROGRESS',
        // stage1-deadline D-01: nobody's next action is refused because of the deadline.
        version: 3,
      });
      // Everything else stays, and the entry can never be taken for a repeated action.
      expect(change?.complaint).toEqual(complaint('IN_PROGRESS', { isPriority: true }));
      expect(change?.log).toEqual({
        ...{ complaintId: change?.complaint.id, action: 'overdue', actor: SYSTEM, payload: {} },
        ...{ fromStatus: 'IN_PROGRESS', toStatus: 'IN_PROGRESS', createdAt: now },
      });
    }
  });

  test('is set once and only for active complaints', () => {
    expect(markOverdue(complaint('OPEN', { isPriority: true }), at(dueAt))).toBeNull();
    expect(markOverdue(complaint('CLOSED'), at(dueAt))).toBeNull();
    expect(markOverdue(complaint('REJECTED'), at(dueAt))).toBeNull();
  });
});
