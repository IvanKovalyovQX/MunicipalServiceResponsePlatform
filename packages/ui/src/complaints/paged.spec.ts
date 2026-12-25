import { expect, test } from 'vitest';
import { withoutRepeats } from './paged.ts';

test('stage1-complaints AC-59: an entry on two pages is shown once, in its first place', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'c' }];
  expect(withoutRepeats(items).map(({ id }) => id)).toEqual(['a', 'b', 'c']);
});
