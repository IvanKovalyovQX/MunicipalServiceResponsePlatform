import type { Locale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent } from 'storybook/test';
import source from '../../../docs/specs/stage2-facts/reference-dataset.md?raw';
import { Portal, type Globals } from './portal-story-kit.tsx';
import {
  allButtons,
  button,
  expectSaved,
  pdfIn,
  saved,
  saving,
  textIn,
} from './statistics/export-story-kit.tsx';
import {
  answerFor,
  choiceOf,
  PERIOD_IDS,
  type Filter,
  type PeriodId,
} from './statistics/reference/answers.ts';
import { readDataset } from './statistics/reference/dataset.ts';
import { expectedFor } from './statistics/reference/expected.ts';
import { asInSheet, csvTable, pdfFigures, sheetTable } from './statistics/reference/read-back.ts';
import {
  helpOnPage,
  ok,
  partRows,
  partTable,
  refusal,
  rowsOf,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { texts } from './story-kit.tsx';

/** stage2-reference-match: the statistics page against the reference dataset. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics reference',
  component: Portal,
  afterEach: helpOnPage,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const dataset = readDataset(source);
const SOUTH: Filter = { district: 'South' };

/** The answer to exactly this question. Any other one is refused. */
const answerTo = (id: PeriodId, filter: Filter) =>
  saving(
    visit((query) => {
      const { districtId = null, departmentId = null } = { ...choiceOf(filter) } as Partial<
        Record<string, string>
      >;
      const isAsked =
        PERIOD_IDS.some((it) => it === id && query.get('period') === it) &&
        query.get('districtId') === districtId &&
        query.get('departmentId') === departmentId;
      return isAsked ? ok(answerFor(dataset, id, filter)) : refusal(400, 'VALIDATION_FAILED');
    }),
  );

/** The page says a dash in words too, for a screen reader. */
const shown = (rows: readonly (readonly string[])[]) =>
  rows.map((row) => row.map((text) => (text.startsWith('—') ? '—' : text)));
const expected = (id: PeriodId, filter: Filter, globals: Globals) =>
  expectedFor(dataset, id, filter, globals.locale as Locale);

async function expectPage(globals: Globals, id: PeriodId, filter: Filter): Promise<void> {
  const { figures, overdue, parts } = expected(id, filter, globals);
  await expect(shown(rowsOf(await table(globals)))).toEqual(figures);
  const heading = screen.getByRole('heading', {
    name: texts(globals)('statistics.name.overdue'),
  });
  await expect(textOf(heading.nextElementSibling)).toBe(overdue);
  const names = [
    ...(filter.district ? [] : (['statistics.byDistrict'] as const)),
    'statistics.byDepartment' as const,
  ];
  await expect(parts).toHaveLength(names.length);
  for (const [index, name] of names.entries()) {
    await expect(shown(partRows(await partTable(globals, name)))).toEqual(parts[index]);
  }
}

const page = (id: PeriodId, filter: Filter = {}): Story => {
  const query = new URLSearchParams({ period: id, ...choiceOf(filter) });
  return {
    args: { path: `/statistics?${query.toString()}` },
    beforeEach: answerTo(id, filter),
    play: ({ globals }) => expectPage(globals, id, filter),
  };
};

/** AC-03 ANL-01 ANL-02 LIF-11: each period of the document, with the one before. */
export const January2026: Story = page('2026-01');
export const FourthQuarter2025: Story = page('2025-Q4');
export const Year2025: Story = page('2025');
export const FirstQuarter2026: Story = page('2026-Q1');
export const Year2026: Story = page('2026');
export const SouthInMarch2026: Story = page('2026-03', SOUTH);

/** AC-03 ANL-06: March, and the three files that are saved from the page. */
export const March2026: Story = {
  ...page('2026-03'),
  play: async ({ globals }) => {
    await expectPage(globals, '2026-03', {});
    await allButtons(globals);
    for (const format of ['Csv', 'Xlsx', 'Pdf'] as const) {
      await userEvent.click(button(globals, format));
    }
    await expectSaved(3);
    const { sheet, figures, overdue, parts } = expected('2026-03', {}, globals);
    await expect(csvTable(await textIn(saved[0])).slice(1)).toEqual(
      sheet.map((cells) => cells.join(';')),
    );
    // The parts of this ZIP file are stored as they are, so the sheet can be found in it.
    await expect(sheetTable(await textIn(saved[1])).slice(1)).toEqual(sheet.map(asInSheet));
    await expect(pdfFigures(await pdfIn(saved[2]))).toEqual({ figures, overdue, parts });
  },
};
