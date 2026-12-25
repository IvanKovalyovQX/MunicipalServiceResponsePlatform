import { describe, expect, test } from 'vitest';
import type { Actor, Complaint, ComplaintStatus, MediaFile } from './complaint.ts';
import { at, AUTHOR, complaint, EXECUTOR, file, NOW, seconds, SETTINGS } from './fixtures.ts';
import { addHours } from './settings.ts';
import { markOverdue, transition, type Action, type Command } from './transitions.ts';

const COMMANDS: Record<Action, Command> = {
  take: { action: 'take' },
  release: { action: 'release' },
  transfer: {
    action: 'transfer',
    categoryId: 'category-2',
    districtId: 'district',
    unitId: 'unit-2',
    comment: 'Wrong department',
  },
  reject: { action: 'reject', reason: 'SPAM', comment: 'Advertising' },
  close: { action: 'close', evidence: [file()] },
  reopen: { action: 'reopen', reason: 'Broken again' },
};
const STAFF_B: Actor = { type: 'STAFF', id: 'other' };
const SYSTEM: Actor = { type: 'SYSTEM' };

interface Options {
  actor?: Actor;
  now?: Date;
  expectedVersion?: number;
}
function run(from: Complaint, command: Command, options: Options = {}) {
  const actor = options.actor ?? (command.action === 'reopen' ? AUTHOR : EXECUTOR);
  return transition(from, command, {
    actor,
    expectedVersion: options.expectedVersion ?? from.version,
    settings: SETTINGS,
    clock: at(options.now ?? NOW),
  });
}

/** The table from TESTING.md. A dash is a forbidden transition. */
const TABLE: Record<ComplaintStatus, Record<Action, ComplaintStatus | '-'>> = {
  OPEN: {
    take: 'IN_PROGRESS',
    release: '-',
    transfer: 'OPEN',
    reject: 'REJECTED',
    close: '-',
    reopen: '-',
  },
  IN_PROGRESS: {
    take: '-',
    release: 'OPEN',
    transfer: 'OPEN',
    reject: 'REJECTED',
    close: 'CLOSED',
    reopen: '-',
  },
  CLOSED: { take: '-', release: '-', transfer: '-', reject: '-', close: '-', reopen: 'OPEN' },
  REJECTED: { take: '-', release: '-', transfer: '-', reject: '-', close: '-', reopen: '-' },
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
    // PRV-07: a resident is never named.
    expect(log.actor).toEqual(action === 'reopen' ? { type: 'RESIDENT' } : EXECUTOR);
  });
});

describe('taking and releasing', () => {
  test('LIF-03: the executor becomes the assignee', () => {
    expect(run(complaint('OPEN'), COMMANDS.take).complaint.assigneeId).toBe('executor');
  });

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
    expect(run(taken, COMMANDS.release, { actor: SYSTEM }).complaint.assigneeId).toBeNull();
    expect(() => run(taken, COMMANDS.release, { actor: STAFF_B })).toThrow('FORBIDDEN');
  });
});

describe('closing', () => {
  const close = (evidence: MediaFile[], actor: Actor = EXECUTOR) =>
    run(complaint('IN_PROGRESS'), { action: 'close', evidence }, { actor });

  test('LIF-05: closes with processed evidence', () => {
    const { complaint: closed, log } = close([file({ id: 'a' }), file({ status: 'PROCESSING' })]);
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
  ])('LIF-06: refuses to close with $name', ({ evidence }) => {
    expect(() => close(evidence)).toThrow('EVIDENCE_REQUIRED');
  });

  test("LIF-05: refuses someone else's evidence, even beside a valid file", () => {
    expect(() => close([file(), file({ ownerId: 'other' })])).toThrow('FORBIDDEN');
  });

  test.each([STAFF_B, AUTHOR, SYSTEM])('LIF-05: only the assignee can close: %o', (actor) => {
    expect(() => close([file()], actor)).toThrow('FORBIDDEN');
  });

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
    expect(log.payload).toEqual({ reason: 'DUPLICATE', comment: 'Same as another' });
  });

  test('LIF-08: a transfer changes the unit and keeps the deadline and priority', () => {
    const before = complaint('IN_PROGRESS', { isPriority: true });
    const { complaint: after, log } = run(before, COMMANDS.transfer, { now: addHours(NOW, 48) });
    expect(after).toMatchObject({
      categoryId: 'category-2',
      unitId: 'unit-2',
      assigneeId: null,
      isPriority: true,
      dueAt: before.dueAt,
      slaStartedAt: before.slaStartedAt,
    });
    expect(log.payload).toMatchObject({ from: { unitId: 'unit' }, to: { unitId: 'unit-2' } });
  });

  test('LIF-08: a new district alone is enough', () => {
    const command: Command = {
      ...COMMANDS.transfer,
      action: 'transfer',
      categoryId: 'category',
      districtId: 'district-2',
      unitId: null,
      comment: 'Other district',
    };
    expect(run(complaint('OPEN'), command).complaint).toMatchObject({
      districtId: 'district-2',
      unitId: null,
    });
  });

  test.each<{ name: string; command: Command }>([
    {
      name: 'a transfer that changes nothing',
      command: {
        action: 'transfer',
        categoryId: 'category',
        districtId: 'district',
        unitId: 'unit',
        comment: 'Comment',
      },
    },
    {
      name: 'a transfer without a comment',
      command: {
        action: 'transfer',
        categoryId: 'category-2',
        districtId: 'district',
        unitId: 'unit-2',
        comment: ' ',
      },
    },
    {
      name: 'a rejection without a comment',
      command: { action: 'reject', reason: 'SPAM', comment: '' },
    },
    {
      name: 'an unknown reason',
      command: { action: 'reject', reason: 'LAZY', comment: 'Comment' },
    },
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
    expect(run(closed, COMMANDS.reopen, { now }).complaint.status).toBe('OPEN');
  });
  test('LIF-09: is refused 1 s after the window', () => {
    const now = seconds(windowEnd, 1);
    expect(() => run(closed, COMMANDS.reopen, { now })).toThrow('REOPEN_WINDOW_EXPIRED');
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

describe('SLA-02: priority', () => {
  const { dueAt } = complaint('OPEN');

  test('starts exactly at the deadline', () => {
    expect(markOverdue(complaint('OPEN'), at(seconds(dueAt, -1)))).toBeNull();
    for (const now of [dueAt, seconds(dueAt, 1)]) {
      const change = markOverdue(complaint('IN_PROGRESS'), at(now));
      expect(change?.complaint).toMatchObject({
        isPriority: true,
        status: 'IN_PROGRESS',
        version: 4,
      });
      expect(change?.log).toMatchObject({ action: 'overdue', actor: SYSTEM });
    }
  });

  test('is set once and only for active complaints', () => {
    expect(markOverdue(complaint('OPEN', { isPriority: true }), at(dueAt))).toBeNull();
    expect(markOverdue(complaint('CLOSED'), at(dueAt))).toBeNull();
    expect(markOverdue(complaint('REJECTED'), at(dueAt))).toBeNull();
  });
});
