import { ownPage } from './fixtures/moderation.ts';
import { authors, done, member, note, placeOf, unitNamed, waiting } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';

test('stage1-speed AC-09 PRT-04: the resident reads each new status after take, return and transfer', async ({
  root,
}) => {
  const [road, electrical] = await Promise.all([unitNamed('Road'), unitNamed('Electrical')]);
  const [executor, [resident]] = await Promise.all([
    member(root, 'EXECUTOR', { units: [road] }),
    authors(1),
  ]);
  if (!resident) throw new Error('No resident');
  const id = await waiting(resident, road);
  const seen = async () => (await ownPage(resident, id)).status;
  expect(await seen()).toBe('OPEN');

  await done(executor, id, 'take');
  expect(await seen()).toBe('IN_PROGRESS');
  await done(executor, id, 'release');
  expect(await seen()).toBe('OPEN');
  await done(executor, id, 'take');
  expect(await seen()).toBe('IN_PROGRESS');
  const { categoryId } = await placeOf(electrical);
  await done(executor, id, 'transfer', {
    ...{ categoryId, districtId: electrical.districtId },
    comment: note('For the other service'),
  });
  expect(await seen()).toBe('OPEN');
});
