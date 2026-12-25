import { expect, test } from 'vitest';
import { closingsOf } from './closings.ts';
import { addHours } from './settings.ts';
import { AUTHOR, at, complaint, EXECUTOR, file, NOW, SETTINGS } from './fixtures.ts';
import { transition, type Change, type Command } from './transitions.ts';
import type { Actor, Complaint } from './complaint.ts';

function act(from: Complaint, command: Command, actor: Actor, hours: number): Change {
  const clock = at(addHours(NOW, hours));
  return transition(from, command, {
    ...{ actor, expectedVersion: from.version, settings: SETTINGS, clock },
  });
}

test('stage1-moderation AC-30 D-07: every closing with its comment and its reopening', () => {
  const evidence = [file()];
  const first = act(
    complaint('IN_PROGRESS'),
    { action: 'close', evidence, comment: 'First' },
    ...([EXECUTOR, 1] as const),
  );
  const reopened = act(first.complaint, { action: 'reopen', reason: ' Again ' }, AUTHOR, 2);
  const taken = act(reopened.complaint, { action: 'take' }, EXECUTOR, 3);
  const second = act(taken.complaint, { action: 'close', evidence }, EXECUTOR, 4);
  const log = [first, reopened, taken, second].map((change) => change.log);

  expect([...closingsOf(log)]).toEqual([
    [
      1,
      {
        closedAt: addHours(NOW, 1),
        comment: 'First',
        reopened: { at: addHours(NOW, 2), reason: 'Again' },
      },
    ],
    [2, { closedAt: addHours(NOW, 4), comment: null, reopened: null }],
  ]);
  expect(closingsOf([]).size).toBe(0);
});
