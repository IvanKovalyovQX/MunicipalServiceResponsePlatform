import { expect, test } from 'vitest';
import { countBehind, type Filters } from './filters.ts';

const id = '00000000-0000-4000-8000-000000000001';
const all: Required<Filters> = {
  ...{ status: 'CLOSED', cityId: id, categoryId: id, districtId: id, unitId: id },
  ...{ from: '2026-12-01', to: '2026-12-02', priority: 'true', mine: 'true' },
};

test.each<[string, Filters, number, number]>([
  ['nothing', {}, 0, 0],
  ['a status', { status: 'CLOSED' }, 0, 1],
  [
    'what is in sight on a computer',
    { status: 'CLOSED', cityId: id, categoryId: id, priority: 'true', mine: 'true' },
    ...([0, 5] as const),
  ],
  ['a district and two dates', { districtId: id, from: '2026-12-01', to: '2026-12-02' }, 3, 3],
  ['everything', all, 4, 9],
])(
  'stage1-look-lists AC-05 D-07: counts the set filters the panel hides: %s',
  (_name, filters, computer, phone) => {
    expect(countBehind(filters, true)).toBe(computer);
    expect(countBehind(filters, false)).toBe(phone);
  },
);
