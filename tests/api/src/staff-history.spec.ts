import { accountId } from './fixtures/media.ts';
import { authors, card, done, member, note, unitNamed, waiting } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';

test('AC-12 LIF-10, D-08: the history names staff and shows their comments', async ({ root }) => {
  const unit = await unitNamed('Road');
  const [ex1, ex2, pa, co, [author]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'EXECUTOR', { units: [unit] }),
    member(root, 'PORTAL_ADMIN'),
    member(root, 'CONTROLLER'),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const id = await waiting(author, unit);
  const [released, returned] = [note('Не моє'), note('Waited too long')];
  await done(ex1, id, 'take');
  await done(ex1, id, 'release', { comment: released });
  await done(ex2, id, 'take');
  await done(pa, id, 'release', { comment: returned });

  const shown = await card(co, id);
  expect(shown.log.map((entry) => ({ ...entry, at: 'time' }))).toEqual([
    { at: 'time', action: 'submit', actor: 'RESIDENT', toStatus: 'OPEN' },
    ...[
      { action: 'take', name: ex1.name, fromStatus: 'OPEN', toStatus: 'IN_PROGRESS' },
      { action: 'release', name: ex1.name, fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' },
      { action: 'take', name: ex2.name, fromStatus: 'OPEN', toStatus: 'IN_PROGRESS' },
      { action: 'return', name: pa.name, fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' },
    ].map((entry, index) => ({
      ...{ at: 'time', actor: 'STAFF', ...entry },
      ...(index === 1 && { comment: released }),
      ...(index === 3 && { comment: returned }),
    })),
  ]);
  const times = shown.log.map(({ at }) => Date.parse(at));
  expect(times).toEqual(times.toSorted((a, b) => a - b));
  expect(shown.namesUnavailable).toBe(false);
  expect(JSON.stringify(shown)).not.toContain(await accountId(author, 'resident'));
});
