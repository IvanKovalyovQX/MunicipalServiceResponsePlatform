import type { ukList } from './uk-list.ts';

export const enList: typeof ukList = {
  filtersSet: 'Filters ({{number}})',
  place: 'Category and place',
  dates: 'Dates',
  priorityFirst: 'Priority first, then the oldest',
  oldestFirst: 'Oldest first',
  overdueToday: 'Overdue by less than a day',
  overdue_one: 'Overdue by {{count}} day',
  overdue_few: 'Overdue by {{count}} days',
  overdue_many: 'Overdue by {{count}} days',
  overdue_other: 'Overdue by {{count}} days',
};
