import type { Row } from '../export/report-fixtures.ts';

/**
 * For the tests: the metrics of the reference dataset, read from the text of its document
 * (`docs/specs/stage2-facts/reference-dataset.md`, sections 5.2 to 5.9). What it cannot read, or
 * what does not agree with itself, is an error and never a zero.
 */
export interface Dataset {
  /** By the title of a period, such as `January 2026`, and a scope, such as `North, Roads`. */
  readonly figures: (title: string, scope: string) => Row;
  readonly overdue: (scope: string) => readonly [overdue: number, active: number];
  /** The title of the period that this one is compared with. */
  readonly before: (title: string) => string;
}

const NOTHING: Row = [0, 0, 0, 0, 0, 0];
/** What the document says in words instead of rows. */
const PARKS = '**Parks (P):** in every period Submitted 0, Closed 0, and every other figure `-`.';
const EMPTY = 'South without a department, and Parks with either district, have nothing in these';
const WITHOUT_ROWS = ['Parks', 'North, Parks', 'South, Parks', 'South, No department'];

const SCOPES = 'City North South Roads Lighting';
const PAIRS = 'North, Roads|South, Roads|North, Lighting|South, Lighting|North, No department';

function must(isRight: boolean, what: string): void {
  if (!isRight) throw new Error(`The reference dataset: ${what}`);
}
function found<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`The reference dataset has no ${what}`);
  return value;
}

/** `3: C11 C12 C13` is 3, and three complaints have to follow. `0` stands alone. */
function countIn(cell: string): number {
  const [, digits, codes = ''] = /^(\d+)(?:: (.+))?$/.exec(cell) ?? [];
  const count = Number(found(digits, `count in "${cell}"`));
  must(codes.split(' ').filter(Boolean).length === count, `"${cell}" names other complaints`);
  return count;
}

/** `1/4: C08`, `3/3`, `7/9: all but C03.1 C04.1`, or `-` for a part of nothing. */
function partIn(cell: string, whole: number): number {
  if (cell === '-') {
    must(whole === 0, `a dash although there are ${whole}`);
    return 0;
  }
  const [, digits, of, but, codes = ''] = /^(\d+)\/(\d+)(?:: (all but )?(.+))?$/.exec(cell) ?? [];
  const part = Number(found(digits, `share in "${cell}"`));
  must(Number(of) === whole && whole > 0, `"${cell}" is not of ${whole}`);
  const named = codes.split(' ').filter(Boolean).length;
  // All or none of them need no names.
  const isNamed = codes !== '' || (part !== 0 && part !== whole);
  must(!isNamed || (but ? whole - named : named) === part, `"${cell}" names other complaints`);
  return part;
}

/** `5443199/2 = 4838400+604799`: the sum, the number of resolutions and each of them. */
function secondsIn(cell: string, closed: number): number {
  if (cell === '-') {
    must(closed === 0, `no time although ${closed} are closed`);
    return 0;
  }
  const [, sum, count, each] = /^(\d+)\/(\d+)(?: = ([\d+]+))?$/.exec(cell) ?? [];
  const seconds = Number(found(sum, `time in "${cell}"`));
  const parts = (each ?? String(seconds)).split('+').map(Number);
  const total = parts.reduce((one, other) => one + other);
  must(Number(count) === closed && parts.length === closed, `"${cell}" is not of ${closed}`);
  must(total === seconds, `"${cell}" has another sum`);
  return seconds;
}

function toFigures(cells: readonly string[]): Row {
  must(cells.length === 6, `${cells.length} cells instead of 6: ${cells.join(' | ')}`);
  const [submitted = '', closedCell = '', rejectedCell = '', time = ''] = cells;
  const [onTime = '', reopened = ''] = cells.slice(4);
  const closed = countIn(closedCell);
  // The whole of this share is the closed and the rejected ones together.
  const rejected = rejectedCell === '-' ? 0 : Number(rejectedCell.split('/')[0]);
  return [
    ...([countIn(submitted), closed, partIn(rejectedCell, closed + rejected)] as const),
    ...([partIn(onTime, closed), partIn(reopened, closed), secondsIn(time, closed)] as const),
  ];
}

const cellsIn = (line: string) =>
  line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim());
const FIGURES = 'Submitted|Closed|Rejected|Average time (s)|On time|Reopened';
const OVERDUE = 'Active|Overdue|Share';
const DAYS = 'From (UTC, included)|To (UTC, excluded)|Compared with';
/** The first table of a text: the rows below its columns, by their first cell. */
function tableIn(text: string, what: string, columns: string): Map<string, string[]> {
  const [, lines = ''] = /(?:^|\n)((?:\|[^\n]*\n)+)/.exec(`${text}\n`) ?? [];
  const [heading = '', , ...below] = lines.trim().split('\n');
  const rows = below.map(cellsIn);
  must(rows.length > 0, `there is no table ${what}`);
  must(cellsIn(heading).slice(1).join('|') === columns, `other columns in ${what}`);
  const table = new Map(rows.map(([name = '', ...cells]) => [name, cells]));
  must(table.size === rows.length, `a row is there twice in ${what}`);
  return table;
}
function expectRows(table: ReadonlyMap<string, unknown>, names: readonly string[], what: string) {
  const own = [...table.keys()].toSorted().join('|');
  must(own === names.toSorted().join('|'), `other rows in ${what}: ${own}`);
}

/** `all of February 2026 (28 days)` is the title `February 2026`. */
function titleOf(text: string): string {
  const name = text.replace(/^all of /, '').replace(/ \(.*\)$/, '');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function overdueIn([active = '', overdue = '', share = '']: readonly string[]) {
  const listed = (cell: string) => (cell === 'none' ? [] : cell.split(' ').filter(Boolean));
  const [all, late] = [listed(active), listed(overdue)];
  must(active !== '' && overdue !== '', 'an empty cell in "Overdue now"');
  must(
    late.every((code) => all.includes(code)),
    `overdue but not active: ${overdue}`,
  );
  const expected = all.length === 0 ? '-' : `${late.length}/${all.length}`;
  must(share === expected, `${share} instead of ${expected} overdue`);
  return [late.length, all.length] as const;
}

/** Each complaint counts once in every division, so one figure cannot change alone. */
const DIVISIONS = [
  ['City', ['North', 'South']],
  ['City', ['Roads', 'Lighting', 'No department']],
] as const;
const DIVISIONS_OF_PAIRS = [
  ['North', ['North, Roads', 'North, Lighting', 'North, No department']],
  ['South', ['South, Roads', 'South, Lighting']],
  ['Roads', ['North, Roads', 'South, Roads']],
  ['Lighting', ['North, Lighting', 'South, Lighting']],
  ['No department', ['North, No department']],
] as const;
function expectSum(of: (scope: string) => readonly number[], hasPairs: boolean, what: string) {
  for (const [whole, parts] of [...DIVISIONS, ...(hasPairs ? DIVISIONS_OF_PAIRS : [])]) {
    const sum = parts.map(of).reduce((one, other) => one.map((it, at) => it + (other[at] ?? 0)));
    must(sum.join() === of(whole).join(), `${parts.join(' + ')} is not ${whole} in ${what}`);
  }
}

export function readDataset(text: string): Dataset {
  must(text.includes(PARKS) && text.includes(EMPTY), 'other words about what has nothing');
  const section = (from: string, to: string) =>
    found(text.split(`\n${from}`)[1]?.split(`\n${to}`)[0], `section ${from}`);
  const metrics = section('### 5.3.', '### 5.8.');
  const others = section('### 5.9.', '## 6.');
  const under = (part: string, title: string, columns = FIGURES) =>
    tableIn(found(part.split(`\n**${title}**`)[1], `table ${title}`), title, columns);

  const titles = [...metrics.matchAll(/^\*\*(.+?)\*\*/gm)].map(([, title = '']) => title);
  must(titles.length > 0, 'there are no periods');
  const all = new Map<string, Row>();
  const add = (title: string, scope: string, cells: readonly string[]) =>
    all.set(`${title}: ${scope}`, toFigures(cells));
  for (const title of titles) {
    const table = under(metrics, title);
    expectRows(table, SCOPES.split(' '), title);
    for (const [scope, cells] of table) add(title, scope, cells);
  }
  const without = under(others, 'No department');
  expectRows(without, titles, 'No department');
  for (const [title, cells] of without) add(title, 'No department', cells);
  const withPairs = ['January 2026', 'March 2026'];
  for (const title of withPairs) {
    const table = under(others, `Pairs in ${title}`);
    expectRows(table, PAIRS.split('|'), `the pairs in ${title}`);
    for (const [pair, cells] of table) add(title, pair, cells);
  }

  const periods = new Map(
    [...tableIn(section('### 5.2.', '### 5.3.'), 'of periods', DAYS)].map(([name, cells]) => [
      name.replace(/, unfinished.*$/, ''),
      cells[2] ?? '',
    ]),
  );
  const late = tableIn(section('### 5.8.', '### 5.9.'), 'Overdue now', OVERDUE);
  expectRows(late, [...SCOPES.split(' '), 'Parks'], 'Overdue now');
  const lateElsewhere = under(others, 'Overdue now', OVERDUE);
  expectRows(lateElsewhere, ['No department', ...PAIRS.split('|')], 'Overdue now of 5.9');
  const overdue = new Map([...late, ...lateElsewhere].map(([it, cells]) => [it, overdueIn(cells)]));

  for (const title of titles) {
    const of = (scope: string) => found(all.get(`${title}: ${scope}`), `${scope} in ${title}`);
    expectSum(of, withPairs.includes(title), title);
  }
  expectSum((scope) => found(overdue.get(scope), scope), true, 'Overdue now');

  return {
    figures: (title, scope) => {
      const isKnown = titles.includes(title) && (scope === 'Parks' || withPairs.includes(title));
      const isNothing = isKnown && WITHOUT_ROWS.includes(scope);
      return isNothing ? NOTHING : found(all.get(`${title}: ${scope}`), `${scope} in ${title}`);
    },
    overdue: (scope) =>
      scope !== 'Parks' && WITHOUT_ROWS.includes(scope)
        ? [0, 0]
        : found(overdue.get(scope), `overdue complaints of ${scope}`),
    before: (title) => {
      const before = titleOf(found(periods.get(title), `period ${title}`));
      must(titles.includes(before), `no figures of "${before}", before ${title}`);
      return before;
    },
  };
}
