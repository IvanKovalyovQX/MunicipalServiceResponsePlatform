import { expect, test } from 'vitest';
import { fileNameOf, TYPES } from './download.ts';
import {
  figures,
  inNorth,
  inputOf,
  january,
  march,
  NORTH,
  plain,
  ROADS,
  roadsInNorth,
  thirdQuarter,
  ZEROS,
} from './report-fixtures.ts';
import { linesOf, reportOf, type Cell, type Line, type ReportInput } from './report.ts';

const shown = (cell: Cell) => {
  if (cell === null) return '';
  return typeof cell === 'string' ? plain(cell) : cell.value.toFixed(cell.decimals);
};
/** A line as the criteria write it, but with `|`, because texts hold commas. */
const written = (line: Line) => line.map(shown).join('|');
const linesFor = (input: ReportInput) => linesOf(reportOf(input)).map(written);
const rowsFor = (input: ReportInput) => reportOf(input).rows.map(written);
const headOf = (input: ReportInput) => {
  const lines = linesFor(input);
  return lines.slice(0, lines.indexOf(''));
};
/** The numbers of a row as in the criteria, without its section and name. */
const row = (name: string, numbers: string) =>
  `${name}|${numbers.replaceAll('–', '').replaceAll(',', '|')}`;
const UUID = /[\da-f]{8}-[\da-f]{4}/i;

test('stage2-report-export AC-01 ANL-06 D-01 D-03 D-07: the whole report in English and Ukrainian', () => {
  // The answer has units above their threshold. They are not of the period, so not in the file.
  expect(january.breakdown?.alerts).toHaveLength(2);
  const numbers = [
    ['3,3,1,25.0,616,1,33.3,0,0.0,10,3,30.0', '3,3,1,25.0,132,3,100.0,2,66.7,–,–,–'],
    ['0,0,0,0.0,484,-2,-66.7,-2,-66.7,–,–,–'],
  ].flat();
  const [north, south] = [
    '2,1,0,0.0,336,0,0.0,0,0.0,4,2,50.0',
    '1,2,1,33.3,756,1,50.0,0,0.0,6,1,16.7',
  ];
  const [lighting, parks] = ['1,1,0,0.0,1344,0,0.0,0,0.0,4,1,25.0', '0,0,0,–,–,0,–,0,–,0,0,–'];
  const [roads, none] = ['2,2,1,33.3,252,1,50.0,0,0.0,5,1,20.0', '0,0,0,–,–,0,–,0,–,1,1,100.0'];
  expect(linesFor(inputOf(january))).toEqual([
    'Statistics',
    'City|Kyiv',
    'Selected period|January 2026 (1 January 2026 – 31 January 2026)',
    'Period before|December 2025 (1 December 2025 – 31 December 2025)',
    'District|All districts',
    'Department|All departments',
    'Data as of 30 March 2026 at 15:00',
    'File created 30 March 2026 at 15:05',
    '',
    'Section|Name|Submitted|Resolved|Rejected|Rejected, %|Average resolution time, hours|Resolved on time|Resolved on time, %|Reopened|Reopened, %|Active now|Overdue now|Overdue now, %',
    row('Figures|Selected period', numbers[0] ?? ''),
    row('Figures|Period before', numbers[1] ?? ''),
    row('Figures|Difference', numbers[2] ?? ''),
    row('By district|North', north),
    row('By district|South', south),
    row('By department|Lighting', lighting),
    row('By department|Parks', parks),
    row('By department|Roads', roads),
    row('By department|No department', none),
    '',
    'A transferred complaint counts as submitted where it first arrived, as resolved or rejected where that was done, and as overdue where it is now.',
  ]);
  expect(linesFor(inputOf(january, 'uk'))).toEqual([
    'Статистика',
    'Місто|Київ',
    'Вибраний період|січень 2026 р. (1 січня 2026 р. – 31 січня 2026 р.)',
    'Попередній період|грудень 2025 р. (1 грудня 2025 р. – 31 грудня 2025 р.)',
    'Район|Усі райони',
    'Служба|Усі служби',
    'Дані станом на 30 березня 2026 р. о 15:00',
    'Файл створено 30 березня 2026 р. о 15:05',
    '',
    'Розділ|Назва|Подано|Вирішено|Відхилено|Відхилено, %|Середній час вирішення, год|Вирішено вчасно|Вирішено вчасно, %|Повторно відкрито|Повторно відкрито, %|Активні зараз|Прострочені зараз|Прострочені зараз, %',
    row('Показники|Вибраний період', numbers[0] ?? ''),
    row('Показники|Попередній період', numbers[1] ?? ''),
    row('Показники|Різниця', numbers[2] ?? ''),
    row('За районами|Південний', south),
    row('За районами|Північний', north),
    row('За службами|Дороги', roads),
    row('За службами|Освітлення', lighting),
    row('За службами|Парки', parks),
    row('За службами|Без служби', none),
    '',
    'Передане звернення рахується як подане там, куди надійшло спочатку, як вирішене чи відхилене там, де це зроблено, і як прострочене там, де воно зараз.',
  ]);
});

test('stage2-report-export AC-02 ANL-06: the current filters', () => {
  const north = inputOf(inNorth, 'en', { choice: { districtId: NORTH } });
  expect(headOf(north).slice(4, 6)).toEqual(['District|North', 'Department|All departments']);
  expect(rowsFor(north)).toEqual([
    row('Figures|Selected period', '2,1,0,0.0,336,0,0.0,0,0.0,4,2,50.0'),
    row('Figures|Period before', '2,2,1,33.3,60,2,100.0,1,50.0,–,–,–'),
    row('Figures|Difference', '0,-1,-1,-33.3,276,-2,-100.0,-1,-50.0,–,–,–'),
    row('By department|Lighting', '1,0,0,–,–,0,–,0,–,2,1,50.0'),
    row('By department|Parks', '0,0,0,–,–,0,–,0,–,0,0,–'),
    row('By department|Roads', '1,1,0,0.0,336,0,0.0,0,0.0,1,0,0.0'),
    row('By department|No department', '0,0,0,–,–,0,–,0,–,1,1,100.0'),
  ]);

  const both = inputOf(roadsInNorth, 'en', { choice: { districtId: NORTH, departmentId: ROADS } });
  expect(headOf(both).slice(4, 6)).toEqual(['District|North', 'Department|Roads']);
  expect(rowsFor(both)).toEqual([
    row('Figures|Selected period', '1,1,0,0.0,336,0,0.0,0,0.0,1,0,0.0'),
    row('Figures|Period before', '1,2,0,0.0,60,2,100.0,1,50.0,–,–,–'),
    row('Figures|Difference', '0,-1,0,0.0,276,-2,-100.0,-1,-50.0,–,–,–'),
  ]);
  expect(reportOf(both).notes).toHaveLength(1);

  const none = inputOf(january, 'en', { choice: { departmentId: 'none' } });
  expect(headOf(none).slice(4, 6)).toEqual(['District|All districts', 'Department|No department']);
  const sections = rowsFor(none).map((line) => line.split('|')[0]);
  expect(sections).toEqual([...Array<string>(3).fill('Figures'), 'By district', 'By district']);
});

test('stage2-report-export AC-03 ANL-06: no figure is empty, zero is zero, and shown values are subtracted', () => {
  const quarter = rowsFor(inputOf(thirdQuarter)).slice(0, 3);
  expect(quarter).toEqual([
    row('Figures|Selected period', '1,1,0,0.0,1356,0,0.0,1,100.0,10,3,30.0'),
    row('Figures|Period before', '0,0,0,–,–,0,–,0,–,–,–,–'),
    row('Figures|Difference', '1,1,0,–,–,0,–,1,–,–,–,–'),
  ]);
  expect(quarter.join()).not.toContain('+');

  const made = {
    ...january,
    current: figures([0, 2, 1, 0, 0, 7_200]),
    previous: figures([0, 5, 1, 0, 0, 18_000]),
  };
  const column = (summary: typeof january, index: number) =>
    rowsFor(inputOf(summary))
      .slice(0, 3)
      .map((line) => line.split('|')[index]);
  expect(column(made, 5)).toEqual(['33.3', '16.7', '16.6']);
  const [short, hour] = [3_599, 3_600].map((seconds) => ({
    ...january,
    current: figures([1, 1, 0, 1, 0, seconds]),
  }));
  expect(column(short ?? january, 6)[0]).toBe('0');
  expect(column(hour ?? january, 6)[0]).toBe('1');

  const empty = {
    ...january,
    ...{ current: figures(ZEROS), previous: figures(ZEROS), breakdown: null },
    overdueNow: { active: 0, overdue: 0 },
  };
  expect(rowsFor(inputOf(empty))).toEqual([
    row('Figures|Selected period', '0,0,0,–,–,0,–,0,–,0,0,–'),
    row('Figures|Period before', '0,0,0,–,–,0,–,0,–,–,–,–'),
    row('Figures|Difference', '0,0,0,–,–,0,–,0,–,–,–,–'),
  ]);
});

test('stage2-report-export AC-04 ANL-06 ANL-08: the file says what is late, missing or unknown', () => {
  const CREATED = 'File created 30 March 2026 at 15:05';
  const AS_OF = 'Data as of 30 March 2026 at 15:00';
  const unknown = headOf(inputOf({ ...january, upToDateAt: null, history: 'INCOMPLETE' }));
  expect(unknown.slice(6)).toEqual([
    CREATED,
    'Update time is unknown. The figures may be out of date.',
    'Some data are missing. The figures may be incomplete.',
  ]);
  const late = headOf(inputOf({ ...january, isLate: true }));
  expect(late.slice(6)).toEqual([AS_OF, CREATED, 'The figures may be out of date.']);

  const withoutParts = { ...january, breakdown: null };
  const lines = linesFor(inputOf(withoutParts));
  expect(headOf(inputOf(withoutParts)).slice(8)).toEqual([
    'Districts and departments are temporarily unavailable.',
  ]);
  expect(lines).toHaveLength(9 + 1 + 1 + 3);
  expect(lines.join()).not.toMatch(/threshold|transferred/i);
  const filtered = inputOf(withoutParts, 'en', { choice: { districtId: NORTH } });
  expect(headOf(filtered).slice(4, 6)).toEqual([
    'District|Name unavailable',
    'Department|All departments',
  ]);
  expect(linesFor(filtered).join()).not.toMatch(UUID);

  const nameless = inputOf(january, 'en', { cityName: null });
  expect(headOf(nameless)[1]).toBe('City|Name unavailable');
  const stale = headOf(inputOf(january, 'en', { isRefreshFailed: true }));
  expect(stale.slice(6)).toEqual([
    AS_OF,
    CREATED,
    'The latest refresh failed. These figures were read before it.',
  ]);
  expect(headOf(inputOf(march)).slice(2, 4)).toEqual([
    'Selected period|March 2026 (1 March 2026 – 30 March 2026)',
    'Period before|February 2026 (1 February 2026 – 28 February 2026)',
  ]);
});

test('stage2-report-export AC-08 ANL-07: names of files, and no ID in any cell', () => {
  expect(['2026-01', '2026-Q1', '2026'].map((period) => fileNameOf(period, 'csv'))).toEqual([
    'msrp-statistics-2026-01.csv',
    'msrp-statistics-2026-Q1.csv',
    'msrp-statistics-2026.csv',
  ]);
  expect(fileNameOf('2026-01', 'xlsx')).toBe('msrp-statistics-2026-01.xlsx');
  // stage2-report-pdf AC-03
  expect(['2026-01', '2026-Q1', '2026'].map((period) => fileNameOf(period, 'pdf'))).toEqual([
    'msrp-statistics-2026-01.pdf',
    'msrp-statistics-2026-Q1.pdf',
    'msrp-statistics-2026.pdf',
  ]);
  expect(TYPES).toEqual({
    csv: 'text/csv;charset=utf-8',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pdf: 'application/pdf',
  });
  expect(JSON.stringify(january)).toMatch(UUID);
  expect(linesFor(inputOf(january)).join()).not.toMatch(UUID);
});
