import { readFileSync } from 'node:fs';
import type { ComplaintEvent } from '../../src/domain/complaint-facts.ts';

/**
 * The dataset that the owner approved, read from its document. Expected values are never made by
 * the code under test: they are the rows of section 3.
 */
const text = readFileSync(
  new URL('../../../../docs/specs/stage2-facts/reference-dataset.md', import.meta.url),
  'utf8',
);

/** The cells of the rows of a section, without the heading of its table. */
function rowsOf(from: string, to: string): string[][] {
  const [, rest = ''] = text.split(`\n${from}`);
  const [section = ''] = rest.split(`\n${to}`);
  const lines = section.split('\n').filter((line) => line.startsWith('|'));
  return lines.slice(2).map((line) =>
    line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.replaceAll('*', '').trim()),
  );
}

const id = (start: string, end: string) => `${start}0000000-0000-4000-8000-0000000000${end}`;
const DISTRICTS: Record<string, string> = { N: id('d', '01'), S: id('d', '02'), B: id('d', '03') };
const UNITS: Record<string, string> = {
  ...{ RN: id('b', '11'), RS: id('b', '12'), LN: id('b', '21'), LS: id('b', '22') },
  BU: id('b', '41'),
};
const known = (map: Record<string, string>, code: string): string => {
  const found = map[code];
  if (!found) throw new Error(`Unknown code ${code}`);
  return found;
};
const unitOf = (code: string) => (code === '-' ? null : known(UNITS, code));
const categoryOf = (code: string) =>
  id('c', code === '-' ? '03' : code === 'BU' ? '04' : code.startsWith('R') ? '01' : '02');
const numberOf = (code: string) => (code === 'B1' ? '99' : code.slice(1));
export const complaintId = (code: string) => `cc000000-0000-4000-8000-0000000000${numberOf(code)}`;
/** As the database gives it back. */
const time = (value: string) => new Date(value).toISOString();

function toEvent(cells: string[]): ComplaintEvent {
  const [code = '', version = '', type = '', at = '', district = '', unit = '', other = ''] = cells;
  const value = (name: string) => {
    const found = new RegExp(`(?:^|; )${name} ([^;]+)`).exec(other)?.[1];
    if (!found) throw new Error(`${code} ${type}: no ${name}`);
    return found;
  };
  const occurredAt = time(at);
  const place = {
    complaintId: complaintId(code),
    cityId: id('a', code === 'B1' ? '0b' : '0a'),
    ...{ districtId: known(DISTRICTS, district), categoryId: categoryOf(unit) },
    unitId: unitOf(unit),
  };
  const changed = { ...place, version: Number(version) };
  const kinds: Record<string, () => object> = {
    created: () => place,
    taken: () => changed,
    released: () => changed,
    transferred: () => changed,
    rejected: () => ({ ...changed, reasonCode: other }),
    closed: () => ({
      ...{ ...changed, resolutionNo: Number(value('resolutionNo')), closedAt: occurredAt },
      ...{ slaStartedAt: time(value('sla')), dueAt: time(value('due')) },
    }),
    reopened: () => ({
      ...{ ...changed, resolutionNo: Number(value('resolutionNo')), slaStartedAt: occurredAt },
      ...{ closedAt: time(value('closedAt')), dueAt: time(value('due')) },
    }),
    overdue: () => ({ ...changed, slaStartedAt: time(value('sla')), dueAt: time(value('due')) }),
  };
  const data = kinds[type]?.();
  if (!data) throw new Error(`Unknown event ${type}`);
  const end = `${numberOf(code)}${version.padStart(2, '0')}${type === 'overdue' ? '01' : '00'}`;
  return {
    eventId: `e0000000-0000-4000-8000-000000${end}`,
    correlationId: `f0000000-0000-4000-8000-000000${end}`,
    ...{ type: `complaint.${type}.v1`, occurredAt, data },
  } as ComplaintEvent;
}

export const EVENTS = rowsOf('## 2. Events', '### Disordered').map(toEvent);

const rejections = new Map(
  rowsOf('### 3.3. Rejections', '## 4.').map(([code = '', at = '', unit = '', district = '']) => [
    code,
    {
      ...{ rejected_at: time(at), rejected_unit_id: unitOf(unit) },
      rejected_district_id: known(DISTRICTS, district),
    },
  ]),
);
export const REJECTIONS = rejections.size;

/** Rows of `complaint_fact`, in the order of their IDs. */
export const COMPLAINTS = rowsOf('### 3.1. Complaints', '### 3.2.').map((cells) => {
  const [code = '', submitted = '', firstUnit = '', firstDistrict = '', state = ''] = cells;
  const [unit = '', district = '', version = '', over = ''] = cells.slice(5);
  return {
    ...{ complaint_id: complaintId(code), city_id: id('a', code === 'B1' ? '0b' : '0a') },
    ...{ submitted_at: time(submitted), first_unit_id: unitOf(firstUnit) },
    ...{ first_district_id: known(DISTRICTS, firstDistrict), state, unit_id: unitOf(unit) },
    ...{ district_id: known(DISTRICTS, district), state_version: Number(version) },
    is_overdue: over === 'yes',
    ...(rejections.get(code) ?? {
      ...{ rejected_at: null, rejected_unit_id: null, rejected_district_id: null },
    }),
  };
});

/** Rows of `complaint_closing`, in the order of complaint and number. */
export const CLOSINGS = rowsOf('### 3.2. Closings', '### 3.3.')
  .map(([key = '', started = '', closed = '', due = '', unit = '', district = '', , , again = '']) => {
    const [code = '', number = ''] = key.split('.');
    return {
      ...{ complaint_id: complaintId(code), resolution_no: Number(number) },
      ...{ sla_started_at: time(started), due_at: time(due), closed_at: time(closed) },
      ...{ unit_id: unitOf(unit), district_id: known(DISTRICTS, district) },
      reopened_at: again === 'no' ? null : time(again),
    };
  })
  .sort((one, other) =>
    `${one.complaint_id}${one.resolution_no}` < `${other.complaint_id}${other.resolution_no}` ? -1 : 1,
  );

/** The figures of a city for a period, in the order of the answer. */
export type FigureRow = readonly [
  submitted: number,
  closed: number,
  rejected: number,
  onTime: number,
  reopened: number,
  resolutionSeconds: number,
];

/** `3: C11 C12` is 3, `1/4: C08` is 1, and `-` is 0: a part of nothing. */
const first = (cell = '') => Number(cell === '-' ? 0 : /^\d+/.exec(cell)?.[0]);
const toFigures = (cells: string[]): FigureRow => {
  const [submitted, closed, rejected, seconds, onTime, reopened] = cells;
  const row = [submitted, closed, rejected, onTime, reopened, seconds].map(first);
  if (row.length !== 6 || row.some(Number.isNaN)) throw new Error(`Not figures: ${cells.join()}`);
  return row as unknown as FigureRow;
};

/** The rows of section 5 for city A: by the title of their table, then by their first cell. */
const SCOPES: ReadonlyMap<string, ReadonlyMap<string, FigureRow>> = new Map(
  [...text.matchAll(/^\*\*(.+?)\*\*[^\n]*\n\n\| Scope [^\n]*\n[^\n]*\n((?:\|[^\n]*\n)+)/gm)]
    .filter(([, title]) => title !== 'Overdue now')
    .map(([, title = '', rows = '']) => [title, toRows(rows)]),
);
function toRows(lines: string): ReadonlyMap<string, FigureRow> {
  const rows = lines.trim().split('\n');
  return new Map(
    rows.map((line) => {
      const [scope = '', ...cells] = line.split('|').slice(1, -1);
      return [scope.trim(), toFigures(cells.map((it) => it.trim()))];
    }),
  );
}
/** `**Title**` of section 5.9, whose first column is a period or a pair. */
function rowsUnder(title: string): ReadonlyMap<string, FigureRow> {
  const [, rest = ''] = text.split(`\n**${title}**\n\n`);
  const [table = ''] = rest.split('\n\n');
  return toRows(table.split('\n').slice(2).join('\n'));
}

const figuresOf = (scope: string): ReadonlyMap<string, FigureRow> =>
  new Map(
    [...SCOPES].map(([title, rows]) => {
      const row = rows.get(scope);
      if (!row) throw new Error(`No ${scope} in ${title}`);
      return [title, row];
    }),
  );
export const CITY_FIGURES = figuresOf('City');

/** Rule 5.1: Parks has nothing in any period. */
const NOTHING: FigureRow = [0, 0, 0, 0, 0, 0];
export type Scope = 'North' | 'South' | 'Roads' | 'Lighting' | 'Parks' | 'No department';
export const SCOPE_FIGURES: Readonly<Record<Scope, ReadonlyMap<string, FigureRow>>> = {
  ...{ North: figuresOf('North'), South: figuresOf('South') },
  ...{ Roads: figuresOf('Roads'), Lighting: figuresOf('Lighting') },
  Parks: new Map([...SCOPES.keys()].map((title) => [title, NOTHING])),
  'No department': rowsUnder('No department'),
};

/** `North, Roads` and the like. */
export const PAIR_FIGURES: ReadonlyMap<string, ReadonlyMap<string, FigureRow>> = new Map(
  ['January 2026', 'March 2026'].map((period) => [period, rowsUnder(`Pairs in ${period}`)]),
);

/** Overdue and active, by scope or pair. */
export const OVERDUE_NOW: ReadonlyMap<string, readonly [overdue: number, active: number]> = new Map(
  [...rowsOf('### 5.8. Overdue now', '### 5.9.'), ...rowsOf('**Overdue now**', 'South without')].map(
    ([scope = '', active = '', overdue = '']) => {
      const size = (cell: string) => (cell === 'none' ? 0 : cell.split(' ').length);
      return [scope, [size(overdue), size(active)]];
    },
  ),
);
