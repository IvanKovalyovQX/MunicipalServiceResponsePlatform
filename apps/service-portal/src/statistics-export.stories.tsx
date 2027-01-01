import type { StaffMe } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { answers, main, Portal, requested } from './portal-story-kit.tsx';
import {
  allButtons,
  breakNext,
  button,
  createdLines,
  csvLines,
  expectReleased,
  noButtons,
  saved,
  saving,
  shownRows,
  textIn,
} from './statistics/export-story-kit.tsx';
import { CITY, january, march, NORTH, OTHER_CITY, ROADS } from './statistics/story-data.ts';
import {
  asked,
  byPart,
  down,
  helpOnPage,
  isEnglish,
  never,
  ok,
  PATIENCE,
  refresh,
  rowsOf,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { controller, platformAdmin, texts } from './story-kit.tsx';

/** stage2-report-export: the statistics on the screen as a file, compared with the page. */
const PATH = '/statistics?period=2026-01';
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics export',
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

/** AC-01 AC-08 ANL-06 ANL-07: the file has the figures of the page, and nobody's name. */
export const JanuaryFile: Story = {
  beforeEach: saving(visit(byPart, olena)),
  play: async ({ globals }) => {
    const t = texts(globals);
    await allButtons(globals);
    await expect(screen.getAllByText(olena.name, { exact: false })[0]).toBeInTheDocument();
    const rows = await shownRows(globals, ['statistics.byDistrict', 'statistics.byDepartment']);
    await expect(rows).toHaveLength(9);
    const [region] = main().getAllByRole('status');
    const asOf = textOf(region?.firstElementChild);
    await expect(asOf).not.toBe('');
    await expect(main().getByText(t('statistics.transferred'))).toBeVisible();
    await expect(saved).toHaveLength(0);

    const pressed = new Date();
    await userEvent.click(button(globals, 'Csv'));
    await expect(saved).toHaveLength(1);
    const lines = await csvLines(saved[0]);
    await expect(lines.slice(10, 19)).toEqual(rows);
    await expect(lines.slice(19)).toEqual(['', t('statistics.transferred'), '']);
    await expect(lines[1]).toBe(
      `${t('statistics.city')};${controller.city?.name[isEnglish(globals) ? 'en' : 'uk']}`,
    );
    await expect(lines[6]).toBe(asOf);
    await expect(createdLines(globals, [pressed, new Date()])).toContain(lines[7]);
    // The page shows two units above their threshold.
    await expect(main().getByText(t('statistics.alert.heading', { count: 2 }))).toBeVisible();
    await expect(lines.join()).not.toMatch(/threshold|поріг/i);

    await userEvent.click(button(globals, 'Xlsx'));
    await expect(saved.map(({ name, blob }) => [name, blob.type])).toEqual([
      ['msrp-statistics-2026-01.csv', 'text/csv;charset=utf-8'],
      [
        'msrp-statistics-2026-01.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ],
    ]);
    // The parts of this ZIP file are stored as they are, so their texts can be found in it.
    const sheet = await textIn(saved[1]);
    await expect(sheet).toContain(t('statistics.byDepartment'));
    for (const content of [lines.join(), sheet]) {
      await expect(content).not.toMatch(/Olena|olena@|[\da-f]{8}-[\da-f]{4}/);
    }
  },
};

/** AC-02 ANL-06: with both filters. */
export const FilteredFile: Story = {
  args: { path: `${PATH}&districtId=${NORTH}&departmentId=${ROADS}` },
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    const t = texts(globals);
    await allButtons(globals);
    const rows = await shownRows(globals, []);
    await userEvent.click(button(globals, 'Csv'));
    const lines = await csvLines(saved[0]);
    await expect(lines.slice(4, 6)).toEqual(
      isEnglish(globals)
        ? ['District;North', 'Department;Roads']
        : ['Район;Північний', 'Служба;Дороги'],
    );
    await expect(lines.slice(10)).toEqual([...rows, '', t('statistics.transferred'), '']);
    await expect(rows).toHaveLength(3);
  },
};

/** AC-09 A-7: no file while a new period is read, and then the file of that period. */
let release: () => void = () => undefined;
export const NewPeriod: Story = {
  beforeEach: saving(
    visit((query) => {
      if (query.get('period') === '2026-01') return ok(january);
      return new Promise((resolve) => {
        release = () => resolve(Response.json(march));
      });
    }),
  ),
  play: async ({ globals }) => {
    const t = texts(globals);
    await allButtons(globals);
    const months = screen.getByRole('combobox', { name: t('statistics.kind.month') });
    await userEvent.selectOptions(months, '2026-03');
    await expect(main().getByText(t('common.loading'))).toBeVisible();
    await noButtons(globals);
    await waitFor(() => expect(asked()).toHaveLength(2));
    release();
    await allButtons(globals);
    await userEvent.click(button(globals, 'Csv'));
    await expect(saved[0]?.name).toBe('msrp-statistics-2026-03.csv');
    const lines = await csvLines(saved[0]);
    await expect(lines[2]).toMatch(isEnglish(globals) ? /;March 2026 \(/ : /;березень 2026 р\. \(/);
  },
};

/** AC-04 (e) O-2: the file does not hide that the name of the city is not known. */
export const CityListFailed: Story = {
  args: { path: `${PATH}&cityId=${CITY}` },
  beforeEach: saving(() => {
    const restore = visit(byPart, platformAdmin)();
    answers.set('/admin/cities', down);
    return restore;
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await allButtons(globals);
    await userEvent.click(button(globals, 'Csv'));
    const lines = await csvLines(saved[0]);
    await expect(lines[1]).toBe(
      `${t('statistics.city')};${t('statistics.export.nameUnavailable')}`,
    );

    // The list is read again, which takes no button away.
    const before = requested.length;
    answers.set('/admin/cities', never);
    const alert = main().getByRole('alert');
    await userEvent.click(within(alert).getByRole('button', { name: t('state.retry') }));
    await waitFor(() => expect(requested.length).toBeGreaterThan(before));
    await allButtons(globals);
  },
};

/** AC-01 AC-04: the city is the one of the figures. */
const ofOtherCity = (path: string, me: StaffMe, en: string, uk: string): Story => ({
  args: { path },
  beforeEach: saving(visit(() => ok({ ...january, cityId: OTHER_CITY }), me)),
  play: async ({ globals }) => {
    await allButtons(globals);
    await userEvent.click(button(globals, 'Csv'));
    const lines = await csvLines(saved[0]);
    const name = isEnglish(globals) ? en : uk;
    await expect(lines[1]).toBe(`${texts(globals)('statistics.city')};${name}`);
  },
});
export const ChosenCity = ofOtherCity(
  `${PATH}&cityId=${OTHER_CITY}`,
  platformAdmin,
  'Other City',
  'Інше місто',
);
/** stage3-disabled-city AC-01 (the file only): the page marks a disabled city, and the file does not. */
const inBeta = { uk: 'Бета', en: 'Beta' };
export const DisabledCity: Story = {
  args: { path: `${PATH}&cityId=${OTHER_CITY}` },
  beforeEach: saving(() => {
    const restore = visit(() => ok({ ...january, cityId: OTHER_CITY }), platformAdmin)();
    const beta = { id: OTHER_CITY, name: inBeta, timezone: 'Europe/Kyiv', enabled: false };
    answers.set('/admin/cities', () =>
      Promise.resolve(Response.json({ items: [{ ...beta, version: 1 }], nextCursor: null })),
    );
    return restore;
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    const name = inBeta[isEnglish(globals) ? 'en' : 'uk'];
    await allButtons(globals);
    await expect(screen.getByLabelText(t('statistics.city'))).toHaveTextContent(
      t('portal.city.disabled', { name }),
    );
    await userEvent.click(button(globals, 'Csv'));
    const lines = await csvLines(saved[0]);
    await expect(lines[1]).toBe(`${t('statistics.city')};${name}`);
  },
};
/** Moved to another city since the sign-in: the name that is known is not the one of the figures. */
export const MovedToAnotherCity = ofOtherCity(PATH, olena, 'Name unavailable', 'Назва недоступна');

/** AC-04 (f) O-4: figures that stayed after a failed refresh keep their time, and say so. */
export const AfterFailedRefresh: Story = {
  beforeEach: saving(visit(() => (asked().length > 1 ? down() : ok(january)))),
  play: async ({ globals }) => {
    const t = texts(globals);
    await allButtons(globals);
    await userEvent.click(refresh(globals));
    await main().findByRole('alert', undefined, PATIENCE);
    await allButtons(globals);
    await userEvent.click(button(globals, 'Csv'));
    const lines = await csvLines(saved[0]);
    await expect(lines[6]).toMatch(/15:00$/);
    await expect(lines[8]).toBe(t('statistics.export.refreshFailed'));
    await expect(lines[9]).toBe('');
  },
};

/** AC-10: each press saves one file, asks the server nothing and keeps the focus. */
export const Presses: Story = {
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    await allButtons(globals);
    await expect(asked()).toHaveLength(1);
    const before = requested.length;
    await expect(saved).toHaveLength(0);
    let count = 0;
    for (const format of ['Csv', 'Xlsx'] as const) {
      const pressed = button(globals, format);
      const presses = [
        () => userEvent.click(pressed),
        () => userEvent.keyboard('{Enter}'),
        () => userEvent.keyboard(' '),
        () => userEvent.click(pressed),
        () => userEvent.click(pressed),
      ];
      for (const press of presses) {
        await press();
        count += 1;
        await expect(saved).toHaveLength(count);
        await expect(pressed).toHaveFocus();
        await expect(pressed).toBeEnabled();
        await expect(pressed).not.toHaveAttribute('aria-busy', 'true');
      }
    }
    await expect(saved.some(({ wasRevoked }) => wasRevoked)).toBe(false);
    await expectReleased(saved.at(-1));
    await expect(requested).toHaveLength(before);
  },
};

/** AC-10: a failure is said above the buttons, again for each one, until a press succeeds. */
export const FailedAndGood: Story = {
  beforeEach: saving(visit(byPart)),
  play: async ({ globals }) => {
    await allButtons(globals);
    const figures = rowsOf(await table(globals));
    await expect(main().queryByRole('alert')).toBeNull();
    breakNext(2);
    const csv = button(globals, 'Csv');
    await userEvent.click(csv);
    const first = main().getByRole('alert');
    await expect(first).toHaveTextContent(
      isEnglish(globals)
        ? 'The file could not be made. Try again.'
        : 'Не вдалося створити файл. Спробуйте ще раз.',
    );
    const isBefore = first.compareDocumentPosition(csv) & Node.DOCUMENT_POSITION_FOLLOWING;
    await expect(isBefore).toBeTruthy();
    await expect(csv).toHaveFocus();
    await expect(rowsOf(await table(globals))).toEqual(figures);
    await expect(saved).toHaveLength(0);

    await userEvent.click(csv);
    await expect(main().getByRole('alert')).not.toBe(first);
    await userEvent.click(csv);
    await expect(main().queryByRole('alert')).toBeNull();
    await expect(saved).toHaveLength(1);
    await expect(csv).toHaveFocus();
  },
};

/** AC-10: a failure belongs to the figures that it was about. */
export const FailureGoneWithPeriod: Story = {
  beforeEach: saving(visit((query) => ok(query.get('period') === '2026-01' ? january : march))),
  play: async ({ globals }) => {
    const t = texts(globals);
    await allButtons(globals);
    breakNext(1);
    await userEvent.click(button(globals, 'Xlsx'));
    await expect(main().getByRole('alert')).toHaveTextContent(t('statistics.export.failed'));
    const months = screen.getByRole('combobox', { name: t('statistics.kind.month') });
    await userEvent.selectOptions(months, '2026-03');
    await waitFor(() => expect(asked()).toHaveLength(2));
    await allButtons(globals);
    await expect(main().queryByRole('alert')).toBeNull();
  },
};
