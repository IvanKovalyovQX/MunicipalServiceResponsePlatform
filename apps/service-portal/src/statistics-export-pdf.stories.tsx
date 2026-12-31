import type { AnalyticsSummary } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { main, Portal, router, type Globals } from './portal-story-kit.tsx';
import { statisticsQuery } from './queries.ts';
import { queryClient } from './session.ts';
import {
  allButtons,
  answerFont,
  breakNext,
  button,
  createdLines,
  expectReleased,
  expectSaved,
  fontRequests,
  pdfIn,
  releaseFont,
  saved,
  saving,
} from './statistics/export-story-kit.tsx';
import type { Pdf } from './statistics/export/pdf/pdf-reader.ts';
import {
  CITY,
  inNorth,
  january,
  march,
  NORTH,
  OTHER_CITY,
  ROADS,
} from './statistics/story-data.ts';
import {
  asked,
  byPart,
  field,
  helpOnPage,
  isEnglish,
  ok,
  partRows,
  partTable,
  PATIENCE,
  refresh,
  rowsOf,
  table,
  textOf,
  visit,
  type Answer,
} from './statistics/story-kit.tsx';
import { controller, platformAdmin, texts } from './story-kit.tsx';

/** stage2-report-pdf: the statistics on the screen as PDF, compared with the page. */
const PATH = '/statistics?period=2026-01';
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics export PDF',
  component: Portal,
  args: { path: PATH },
  parameters: { forced: true, windows: [[320, 800]], axeAt: [320] },
  afterEach: helpOnPage,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const olena = {
  ...{ ...controller, name: 'Olena Test', email: 'olena@example.test' },
  city: controller.city && { ...controller.city, id: CITY },
};
const tablesIn = ({ tree }: Pdf) =>
  tree.kids
    .filter(({ type }) => type === 'Table')
    .map(({ kids }) => kids.slice(1).map((row) => row.kids.map(({ texts: own }) => own)));
const linesIn = ({ tree }: Pdf) => tree.kids.map(({ texts: own }) => own.join(''));
/** The page says a dash in words too, for a screen reader. The file has the dash. */
const shown = (text: string) => (text.startsWith('—') ? '—' : text);
const shownParts = async (
  globals: Globals,
  name: 'statistics.byDistrict' | 'statistics.byDepartment',
) => partRows(await partTable(globals, name)).map((row) => row.map((text) => [shown(text)]));
/** The name of a metric and what is said about it are two texts, as in the file. */
const shownFigures = async (globals: Globals) => {
  const element = await table(globals);
  const about = [...element.querySelectorAll('th strong + span')].map(textOf);
  return rowsOf(element).map(([name = '', ...values], index) => [
    [name, about[index]],
    ...values.map((text) => [shown(text)]),
  ]);
};
const expectRest = async (globals: Globals) => {
  const pdf = button(globals, 'Pdf');
  await waitFor(() => expect(pdf).not.toHaveAttribute('aria-busy'));
  await expect(pdf).not.toHaveAttribute('aria-disabled');
  await expect(main().getAllByRole('status').at(-1)).toBeEmptyDOMElement();
};
const press = (globals: Globals) => userEvent.click(button(globals, 'Pdf'));
const noAlert = () => expect(main().queryByRole('alert')).toBeNull();

/** AC-01 AC-03 ANL-06 ANL-07: the file has the texts of the page, and nobody's name. */
export const PdfFile: Story = {
  beforeEach: saving(visit(byPart, olena)),
  play: async ({ globals }) => {
    const t = texts(globals);
    await allButtons(globals);
    await expect(screen.getAllByText(olena.name, { exact: false })[0]).toBeInTheDocument();
    const asOf = textOf(main().getAllByRole('status')[0]?.firstElementChild);
    await expect(asOf).not.toBe('');
    const pressed = new Date();
    await press(globals);
    await expectSaved(1);

    const [file] = saved;
    await expect([file?.name, file?.blob.type]).toEqual([
      'msrp-statistics-2026-01.pdf',
      'application/pdf',
    ]);
    const pdf = await pdfIn(file);
    await expect(tablesIn(pdf)).toEqual([
      await shownFigures(globals),
      await shownParts(globals, 'statistics.byDistrict'),
      await shownParts(globals, 'statistics.byDepartment'),
    ]);
    const city = controller.city?.name[isEnglish(globals) ? 'en' : 'uk'] ?? '';
    const lines = linesIn(pdf);
    await expect(lines[1]).toBe(`${t('statistics.city')}: ${city}`);
    await expect(lines[6]).toBe(asOf);
    await expect(createdLines(globals, [pressed, new Date()])).toContain(lines[7]);
    const heading = screen.getByRole('heading', { name: t('statistics.name.overdue') });
    await expect(lines).toContain(textOf(heading.nextElementSibling));
    await expect(pdf.title.replaceAll('\u00a0', ' ')).toBe(
      isEnglish(globals)
        ? `Statistics — ${city}, January 2026`
        : `Статистика — ${city}, січень 2026 р.`,
    );
    await expect(pdf.catalog.get('/Lang')).toBe(isEnglish(globals) ? '(en)' : '(uk)');
    const drawn = pdf.pages.flatMap(({ texts: own }) => own.map(({ text }) => text)).join(' ');
    await expect(drawn).toContain(city);
    for (const content of [drawn, pdf.title, pdf.raw.replace(pdf.font.file, '')]) {
      await expect(content).not.toMatch(/Olena|olena@|[\da-f]{8}-[\da-f]{4}/);
    }
  },
};

/** AC-02 ANL-06: with both filters. */
export const PdfFilteredFile: Story = {
  args: { path: `${PATH}&districtId=${NORTH}&departmentId=${ROADS}` },
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    await allButtons(globals);
    await press(globals);
    await expectSaved(1);
    const pdf = await pdfIn(saved[0]);
    await expect(tablesIn(pdf)).toEqual([await shownFigures(globals)]);
    await expect(linesIn(pdf).slice(4, 6)).toEqual(
      isEnglish(globals)
        ? ['District: North', 'Department: Roads']
        : ['Район: Північний', 'Служба: Дороги'],
    );
    await expect(linesIn(pdf).at(-1)).toBe(texts(globals)('statistics.transferred'));
  },
};

/** AC-08: one file for a press, the font read once, and only this button busy meanwhile. */
export const PdfPress: Story = {
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    await allButtons(globals);
    await expect(fontRequests()).toBe(0);
    await expect(asked()).toHaveLength(1);
    answerFont('hold');
    const pdf = button(globals, 'Pdf');
    pdf.focus();
    await userEvent.keyboard('{Enter}');
    await expect(fontRequests()).toBe(1);
    await expect(pdf).toHaveAttribute('aria-busy', 'true');
    await expect(pdf).toHaveAttribute('aria-disabled', 'true');
    await expect(pdf).toHaveFocus();
    await expect(button(globals, 'Pdf')).toBe(pdf);
    await expect(main().getAllByRole('status').at(-1)).toHaveTextContent(
      isEnglish(globals) ? /^The PDF is being made\.$/ : /^PDF-файл створюється\.$/,
    );
    for (const format of ['Csv', 'Xlsx'] as const) {
      await expect(button(globals, format)).not.toHaveAttribute('aria-busy');
    }
    await userEvent.keyboard('{Enter}');
    await userEvent.click(button(globals, 'Csv'));
    await expect(saved.map(({ name }) => name)).toEqual(['msrp-statistics-2026-01.csv']);

    releaseFont();
    await expectSaved(2);
    await expectRest(globals);
    await noAlert();
    // A file of the ignored press would come before the one of this press.
    await press(globals);
    await expectSaved(3);
    await expectRest(globals);
    await expectReleased(saved[2]);
    await expect(saved.map(({ name }) => name.slice(-3))).toEqual(['csv', 'pdf', 'pdf']);
    await expect(fontRequests()).toBe(1);
    await expect(asked()).toHaveLength(1);
  },
};

/** AC-08 R-6: the figures of the press, also when newer ones arrive before the font. */
export const PdfKeepsPressFigures: Story = {
  beforeEach: saving(
    visit(() => ok(asked().length > 1 ? { ...january, current: inNorth.current } : january)),
  ),
  play: async ({ globals }) => {
    await allButtons(globals);
    const old = await shownFigures(globals);
    answerFont('hold');
    await press(globals);
    await userEvent.click(refresh(globals));
    await waitFor(async () => expect(await shownFigures(globals)).not.toEqual(old), PATIENCE);
    releaseFont();
    await expectSaved(1);
    await expect(tablesIn(await pdfIn(saved[0]))[0]).toEqual(old);
  },
};

/** AC-09: each failure is said, the other files still work, and the next press really tries. */
export const PdfFailures: Story = {
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    await allButtons(globals);
    const figures = await shownFigures(globals);
    const pdf = button(globals, 'Pdf');
    const seen = new Set<HTMLElement>();
    for (const answer of ['offline', 'missing', 'page'] as const) {
      answerFont(answer);
      await press(globals);
      await waitFor(() => expect(fontRequests()).toBe(seen.size + 1));
      await expectRest(globals);
      const alert = await main().findByRole('alert');
      await expect(alert).toHaveTextContent(
        isEnglish(globals)
          ? 'The file could not be made. Try again.'
          : 'Не вдалося створити файл. Спробуйте ще раз.',
      );
      await expect(
        alert.compareDocumentPosition(pdf) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      await expect(seen.has(alert)).toBe(false);
      seen.add(alert);
      await expect(pdf).toHaveFocus();
      await expect(saved).toHaveLength(0);
    }
    await expect(await shownFigures(globals)).toEqual(figures);
    await userEvent.click(button(globals, 'Csv'));
    await noAlert();
    await userEvent.click(button(globals, 'Xlsx'));
    await expectSaved(2);

    await press(globals);
    await main().findByRole('alert');
    answerFont('serve');
    await press(globals);
    await noAlert();
    await expectSaved(3);
    await noAlert();
    await expect(fontRequests()).toBe(5);

    // Saving itself fails, twice.
    breakNext(2);
    await press(globals);
    const first = await main().findByRole('alert');
    await press(globals);
    await waitFor(() => expect(first).not.toBeInTheDocument());
    await main().findByRole('alert');
    await press(globals);
    await expectSaved(4);
    await noAlert();
    await expect(fontRequests()).toBe(5);
  },
};

/**
 * AC-10: the old making and the one of the new choice wait for the same font. So when the new file
 * is there, an old one would be there too.
 */
async function expectOnlyNew(globals: Globals, name: string, line: string): Promise<void> {
  await expectRest(globals);
  const before = saved.length;
  await press(globals);
  await expect(button(globals, 'Pdf')).toHaveAttribute('aria-busy', 'true');
  releaseFont();
  await expectSaved(before + 1);
  await expectReleased(saved.at(-1));
  await expect(saved).toHaveLength(before + 1);
  await expect(saved.at(-1)?.name).toBe(name);
  await expect(linesIn(await pdfIn(saved.at(-1)))).toContain(line);
  await noAlert();
}

const byPeriod: Answer = (query) => ok(query.get('period') === '2026-01' ? january : march);
const cityLine = (globals: Globals, en: string, uk: string) =>
  isEnglish(globals) ? `City: ${en}` : `Місто: ${uk}`;
export const CancelledByPeriod: Story = {
  beforeEach: saving(visit(byPeriod)),
  play: async ({ globals }) => {
    const months = () =>
      screen.getByRole('combobox', { name: texts(globals)('statistics.kind.month') });
    const show = async (period: string) => {
      await userEvent.selectOptions(months(), period);
      await expect(months()).toHaveValue(period);
      await allButtons(globals);
    };
    /** With an answer that is known already the figures change at once, without "Loading". */
    const showKnown = async (summary: AnalyticsSummary) => {
      const choice = { period: summary.period.id };
      queryClient.setQueryData(statisticsQuery(controller.id, choice).queryKey, summary);
      await userEvent.selectOptions(months(), choice.period);
      await expect(main().queryByText(texts(globals)('common.loading'))).toBeNull();
      await expect(button(globals, 'Pdf')).toBeVisible();
    };
    const district = isEnglish(globals) ? 'District: All districts' : 'Район: Усі райони';
    await allButtons(globals);
    answerFont('hold');
    await press(globals);
    await show('2026-03');
    await expectRest(globals);
    await press(globals);
    await showKnown(january);
    await expectRest(globals);
    await showKnown(march);
    // Changed and changed back: the file of the first press is not made any more.
    await expectRest(globals);
    await press(globals);
    await showKnown(january);
    await showKnown(march);
    await expect(saved).toHaveLength(0);
    await expectOnlyNew(globals, 'msrp-statistics-2026-03.pdf', district);
  },
};

export const CancelledByFilter: Story = {
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    await allButtons(globals);
    answerFont('hold');
    await press(globals);
    await userEvent.selectOptions(field(globals, 'district'), NORTH);
    await waitFor(() => expect(asked()).toHaveLength(2));
    await allButtons(globals);
    await press(globals);
    await userEvent.selectOptions(field(globals, 'department'), ROADS);
    await waitFor(() => expect(asked()).toHaveLength(3));
    await allButtons(globals);
    await expectOnlyNew(
      globals,
      'msrp-statistics-2026-01.pdf',
      isEnglish(globals) ? 'Department: Roads' : 'Служба: Дороги',
    );
  },
};

export const CancelledByCity: Story = {
  args: { path: `${PATH}&cityId=${CITY}` },
  beforeEach: saving(
    visit((query) => {
      const cityId = query.get('cityId') ?? CITY;
      return ok({ ...january, cityId } satisfies AnalyticsSummary);
    }, platformAdmin),
  ),
  play: async ({ globals }) => {
    await allButtons(globals);
    answerFont('hold');
    await press(globals);
    const cities = screen.getByRole('combobox', { name: texts(globals)('statistics.city') });
    await userEvent.selectOptions(cities, OTHER_CITY);
    await waitFor(() => expect(asked()).toHaveLength(2));
    await allButtons(globals);
    await expectOnlyNew(
      globals,
      'msrp-statistics-2026-01.pdf',
      cityLine(globals, 'Other City', 'Інше місто'),
    );
  },
};

export const CancelledByLeaving: Story = {
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    await allButtons(globals);
    answerFont('hold');
    await press(globals);
    const [link] = within(screen.getByRole('navigation')).getAllByRole('link');
    if (!link) throw new Error('No other page');
    await userEvent.click(link);
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/statistics'));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: texts(globals)('statistics.export.downloadPdf') }),
      ).toBeNull(),
    );
    await router.navigate(PATH);
    await allButtons(globals);
    await expectOnlyNew(
      globals,
      'msrp-statistics-2026-01.pdf',
      isEnglish(globals) ? 'Department: All departments' : 'Служба: Усі служби',
    );
  },
};
