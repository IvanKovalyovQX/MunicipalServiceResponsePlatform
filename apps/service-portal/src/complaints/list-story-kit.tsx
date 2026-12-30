import type { StaffComplaintItem } from '@msrp/contracts';
import { waitFor, within } from 'storybook/test';
import { entries, entry, NOW, page, rows, type FakeServer } from './story-kit.tsx';

/** Data and helpers for the stories about the look of the lists. For stories only. */
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const numbered = (index: number, over: Partial<StaffComplaintItem> = {}) =>
  entry({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    number: 100000 + index,
    ...over,
  });
/** A complaint whose deadline was this long before the list is read. */
export const late = (index: number, ms: number, over: Partial<StaffComplaintItem> = {}) =>
  numbered(index, { dueAt: new Date(NOW - ms).toISOString(), ...over });

const wide = { uk: 'W'.repeat(100), en: 'W'.repeat(100) };
export const longEntry = () =>
  late(1, 111 * DAY, {
    ...{ isPriority: true, reopened: true, assigned: 'OTHER', status: 'IN_PROGRESS' },
    ...{ category: { id: 'long', name: wide }, unit: { id: 'long', name: wide, active: false } },
    object: { type: 'BUILDING', title: wide, detail: wide, districtName: wide },
    districtId: 'unknown',
  });

export const answersWith = (items: StaffComplaintItem[], nextCursor: string | null = null) =>
  Promise.resolve({ items, nextCursor, unitsUnavailable: false });
export const shows = (server: FakeServer, items: StaffComplaintItem[]) =>
  server.port.listComplaints.mockImplementation(() => answersWith(items));
/** Fifty and ten, with one that has moved meanwhile. */
export const showsSixty = (server: FakeServer) =>
  server.port.listComplaints.mockImplementation((_filters, cursor) =>
    cursor ? answersWith(entries(11, 49)) : answersWith(entries(50), 'next'),
  );

/** The entries of the list, whatever their form. */
export async function shownEntries(name: string): Promise<HTMLElement[]> {
  const list = await waitFor(() =>
    page().getByRole(innerWidth < 1024 ? 'list' : 'table', { name }),
  );
  return innerWidth < 1024 ? within(list).getAllByRole('listitem') : rows(list);
}

/** What is checked by the runner for every list: windows, larger text, forced colours, axe. */
export const LIST_LOOK = {
  ...{ header: true, forced: true, axeAt: [1024] },
  windows: [
    ...([[360, 800] as const, [768, 1024] as const, [1023, 768] as const] as const),
    ...([[1024, 768] as const, [1280, 800] as const, [640, 400] as const] as const),
    ...([[1280, 400] as const, [360, 400] as const] as const),
  ],
};
