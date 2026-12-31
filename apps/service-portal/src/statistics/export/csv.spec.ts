import { expect, test } from 'vitest';
import { toCsv } from './csv.ts';
import { hostileInput, inNorth, inputOf, january, NORTH, plain } from './report-fixtures.ts';
import { reportOf, type ReportInput } from './report.ts';

const bytesOf = (input: ReportInput) => toCsv(reportOf(input));
/** The mark is kept, which a decoder removes by default. */
const read = (bytes: Uint8Array) =>
  plain(new TextDecoder('utf-8', { ignoreBOM: true, fatal: true }).decode(bytes));
const linesFor = (input: ReportInput) => read(bytesOf(input)).slice(1).split('\r\n');

test('stage2-report-export AC-01 AC-05 ANL-06: the whole CSV file in English', () => {
  const expected = `Statistics
City;Kyiv
Selected period;January 2026 (1 January 2026 – 31 January 2026)
Period before;December 2025 (1 December 2025 – 31 December 2025)
District;All districts
Department;All departments
Data as of 30 March 2026 at 15:00
File created 30 March 2026 at 15:05

Section;Name;Submitted;Resolved;Rejected;Rejected, %;Average resolution time, hours;Resolved on time;Resolved on time, %;Reopened;Reopened, %;Active now;Overdue now;Overdue now, %
Figures;Selected period;3;3;1;25,0;616;1;33,3;0;0,0;10;3;30,0
Figures;Period before;3;3;1;25,0;132;3;100,0;2;66,7;;;
Figures;Difference;0;0;0;0,0;484;-2;-66,7;-2;-66,7;;;
By district;North;2;1;0;0,0;336;0;0,0;0;0,0;4;2;50,0
By district;South;1;2;1;33,3;756;1;50,0;0;0,0;6;1;16,7
By department;Lighting;1;1;0;0,0;1344;0;0,0;0;0,0;4;1;25,0
By department;Parks;0;0;0;;;0;;0;;0;0;
By department;Roads;2;2;1;33,3;252;1;50,0;0;0,0;5;1;20,0
By department;No department;0;0;0;;;0;;0;;1;1;100,0

A transferred complaint counts as submitted where it first arrived, as resolved or rejected where that was done, and as overdue where it is now.
`;
  expect(read(bytesOf(inputOf(january)))).toBe(`\uFEFF${expected.replaceAll('\n', '\r\n')}`);
});

test('stage2-report-export AC-05 ANL-06 D-05: the bytes that a Ukrainian Excel expects', () => {
  const inputs = [
    inputOf(january, 'uk'),
    inputOf(inNorth, 'en', { choice: { districtId: NORTH } }),
  ];
  for (const input of inputs) {
    const bytes = bytesOf(input);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = read(bytes);
    expect(text.endsWith('\r\n')).toBe(true);
    expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    expect(text).toContain('\r\n\r\n');
    expect(text).not.toMatch(/["'+−—]/);
  }
  const lines = linesFor(inputOf(january, 'uk'));
  expect(lines).toContain('Показники;Вибраний період;3;3;1;25,0;616;1;33,3;0;0,0;10;3;30,0');
  expect(lines).toContain('Показники;Різниця;0;0;0;0,0;484;-2;-66,7;-2;-66,7;;;');
});

test('stage2-report-export AC-06 ANL-06 N-1: a name is one cell and never a formula', () => {
  const lines = linesFor(hostileInput);
  expect(lines[1]).toBe("City;'=Kyiv");
  const zeros = ';0;0;0;;;0;;0;;0;0;';
  for (const name of [
    ...['"\'=1+1;""x"""', "'+48", "'@home", "'-Snow (inactive)"],
    ...["'\tTab", 'a=1', 'a_x0041_b'],
  ]) {
    expect(lines).toContain(`By department;${name}${zeros}`);
  }
  expect(lines).toContain(`By district;A & <B>${zeros}`);
  // Our own negative numbers stay numbers.
  expect(lines).toContain('Figures;Difference;0;0;0;0,0;484;-2;-66,7;-2;-66,7;;;');
});

test('stage2-report-export AC-06 ANL-06 N-1: the name of a chosen part is guarded in the heading too', () => {
  const department = hostileInput.summary.breakdown?.departments[0];
  expect(department?.name?.en).toBe('=1+1;"x"');
  const lines = linesFor({ ...hostileInput, choice: { departmentId: department?.id ?? '' } });
  expect(lines[5]).toBe('Department;"\'=1+1;""x"""');
});
