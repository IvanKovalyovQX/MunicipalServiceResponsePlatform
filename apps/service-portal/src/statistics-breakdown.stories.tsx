import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, within } from 'storybook/test';
import { main, now, Portal, type Globals } from './portal-story-kit.tsx';
import {
  CITY,
  january,
  LIGHTING,
  NORTH,
  OTHER_CITY,
  ROADS,
  SOUTH,
  special,
} from './statistics/story-data.ts';
import {
  asked,
  byPart,
  field,
  helpOnPage,
  isEnglish,
  noPartTable,
  ok,
  partRows,
  partTable,
  refusal,
  rowsOf,
  signInAgain,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { PHONE, platformAdmin, texts } from './story-kit.tsx';

/** stage2-statistics-breakdown: districts and departments on the page "Statistics". */
const LOOK = { forced: true, windows: [[320, 800]], axeAt: [320] };
const PATH = '/statistics?period=2026-01';
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics by district and department',
  component: Portal,
  args: { path: PATH },
  parameters: LOOK,
  afterEach: helpOnPage,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const optionsOf = (element: HTMLElement) => within(element).getAllByRole('option').map(textOf);
const inLanguage = <T,>(globals: Globals, en: T, uk: T): T => (isEnglish(globals) ? en : uk);

/** AC-08 ANL-01 ANL-02: fields, note, tables, columns and figures. */
export const January: Story = {
  beforeEach: visit(byPart),
  play: async ({ globals }) => {
    const t = texts(globals);
    const none = `—${t('statistics.noData')}`;
    const districts = await partTable(globals, 'statistics.byDistrict');
    const departments = await partTable(globals, 'statistics.byDepartment');
    await expect(partRows(districts)).toEqual(
      inLanguage(
        globals,
        [
          [
            'North',
            '2',
            '1',
            '0.0% (0 of 1)',
            '14 d',
            '0.0% (0 of 1)',
            '0.0% (0 of 1)',
            '50.0% (2 of 4)',
          ],
          [
            'South',
            '1',
            '2',
            '33.3% (1 of 3)',
            '31 d 12 h',
            '50.0% (1 of 2)',
            '0.0% (0 of 2)',
            '16.7% (1 of 6)',
          ],
        ],
        [
          [
            'Південний',
            '1',
            '2',
            '33,3% (1 з 3)',
            '31 дн 12 год',
            '50,0% (1 з 2)',
            '0,0% (0 з 2)',
            '16,7% (1 з 6)',
          ],
          [
            'Північний',
            '2',
            '1',
            '0,0% (0 з 1)',
            '14 дн',
            '0,0% (0 з 1)',
            '0,0% (0 з 1)',
            '50,0% (2 з 4)',
          ],
        ],
      ),
    );
    const rows = partRows(departments);
    await expect(rows.map(([name]) => name)).toEqual(
      inLanguage(
        globals,
        ['Lighting', 'Parks', 'Roads', 'No department'],
        ['Дороги', 'Освітлення', 'Парки', 'Без служби'],
      ),
    );
    await expect(rows.at(-1)?.slice(1)).toEqual([
      ...['0', '0', none, none, none, none],
      inLanguage(globals, '100.0% (1 of 1)', '100,0% (1 з 1)'),
    ]);
    const columns = within(departments).getAllByRole('columnheader').map(textOf);
    await expect(columns).toEqual(
      inLanguage(
        globals,
        [
          ...['Department', 'Submitted', 'Resolved', 'Rejected, %', 'Average resolution time'],
          ...['Resolved on time, %', 'Reopened, %', 'Overdue now'],
        ],
        [
          ...['Служба', 'Подано', 'Вирішено', 'Відхилено, %', 'Середній час вирішення'],
          ...['Вирішено вчасно, %', 'Повторно відкрито, %', 'Прострочені зараз'],
        ],
      ),
    );
    await expect(optionsOf(field(globals, 'district'))).toEqual(
      inLanguage(
        globals,
        ['All districts', 'North', 'South'],
        ['Усі райони', 'Південний', 'Північний'],
      ),
    );
    await expect(optionsOf(field(globals, 'department'))[0]).toBe(
      inLanguage(globals, 'All departments', 'Усі служби'),
    );
    // In this order: the units above their threshold (stage2-overdue-alert), the figures, what is overdue, the note, both tables, "Refresh".
    const page = textOf(screen.getByRole('main'));
    const note = inLanguage(
      globals,
      'A transferred complaint counts as submitted where it first arrived, as resolved or rejected where that was done, and as overdue where it is now.',
      'Передане звернення рахується як подане там, куди надійшло спочатку, як вирішене чи відхилене там, де це зроблено, і як прострочене там, де воно зараз.',
    );
    const headings = screen.getAllByRole('heading', { level: 2 }).map(textOf);
    await expect(headings).toEqual(
      inLanguage(
        globals,
        [
          ...['Units above their overdue threshold: 2', 'Overdue now'],
          ...['By district', 'By department'],
        ],
        [
          ...['Підрозділи, що перевищили поріг прострочення: 2', 'Прострочені зараз'],
          ...['За районами', 'За службами'],
        ],
      ),
    );
    await expect(page.indexOf(t('statistics.about.overdue'))).toBeLessThan(page.indexOf(note));
    await expect(page.indexOf(note)).toBeLessThan(page.lastIndexOf(headings[2] ?? ''));
    await expect(rowsOf(await table(globals))).toHaveLength(6);
  },
};

/** AC-08 D-01 D-02: a name in a row chooses, the focus goes to its field, both filters combine. */
export const ChooseByRowThenField: Story = {
  beforeEach: visit(byPart),
  play: async ({ globals }) => {
    const t = texts(globals);
    const districts = await partTable(globals, 'statistics.byDistrict');
    const north = inLanguage(globals, 'North', 'Північний');
    await userEvent.click(within(districts).getByRole('button', { name: north }));
    const departments = await partTable(globals, 'statistics.byDepartment');
    await expect(now()).toBe(`${PATH}&districtId=${NORTH}`);
    await expect(field(globals, 'district')).toHaveFocus();
    await expect(field(globals, 'district')).toHaveValue(NORTH);
    await expect(noPartTable(globals, 'statistics.byDistrict')).toBeNull();
    const [submitted, , , average] = rowsOf(await table(globals));
    await expect(submitted?.slice(1)).toEqual(['2', '2', '0']);
    await expect(average?.[1]).toBe(inLanguage(globals, '14 d', '14 дн'));
    const roads = inLanguage(globals, 'Roads', 'Дороги');
    const row = partRows(departments).find(([name]) => name === roads);
    await expect(row?.slice(0, 3)).toEqual([roads, '1', '1']);

    await userEvent.selectOptions(field(globals, 'department'), ROADS);
    await table(globals);
    await expect(now()).toBe(`${PATH}&districtId=${NORTH}&departmentId=${ROADS}`);
    await expect(rowsOf(await table(globals))[0]?.slice(1)).toEqual(['1', '1', '0']);
    await expect(noPartTable(globals, 'statistics.byDistrict')).toBeNull();
    await expect(noPartTable(globals, 'statistics.byDepartment')).toBeNull();
    await expect(main().getByText(t('statistics.transferred'))).toBeVisible();

    // The way back to the whole city.
    await userEvent.selectOptions(field(globals, 'department'), '');
    await userEvent.selectOptions(field(globals, 'district'), '');
    await partTable(globals, 'statistics.byDistrict');
    await expect(now()).toBe(PATH);
    await expect(asked()).toEqual([
      '?period=2026-01',
      `?period=2026-01&districtId=${NORTH}`,
      `?period=2026-01&districtId=${NORTH}&departmentId=${ROADS}`,
      `?period=2026-01&districtId=${NORTH}`,
      '?period=2026-01',
    ]);
  },
};

const specialNames = (globals: Globals) => ({
  districts: inLanguage(
    globals,
    ['North', 'South (inactive)', 'Unknown district'],
    ['Південний (неактивний)', 'Північний', 'Невідомий район'],
  ),
  departments: inLanguage(
    globals,
    ['Roads', 'Snow', 'Snow (inactive)', 'Unknown department', 'No department'],
    ['Дороги', 'Сніг', 'Сніг (неактивна)', 'Невідома служба', 'Без служби'],
  ),
});
/** What is unknown is neither a button nor a choice. */
const expectChoices = async (globals: Globals) => {
  const { districts, departments } = specialNames(globals);
  const isKnown = (name: string) => !/Unknown|Невідом/.test(name);
  await expect(optionsOf(field(globals, 'district')).slice(1)).toEqual(districts.filter(isKnown));
  await expect(optionsOf(field(globals, 'department')).slice(1)).toEqual(
    departments.filter(isKnown),
  );
  const buttons = main().getAllByRole('button').map(textOf);
  await expect(buttons).toEqual([
    ...[...districts, ...departments].filter(isKnown),
    texts(globals)('statistics.refresh'),
    texts(globals)('statistics.export.downloadCsv'),
    texts(globals)('statistics.export.downloadXlsx'),
    texts(globals)('statistics.export.downloadPdf'),
  ]);
};

/** AC-05 D-04: inactive, unknown and absent departments, by name. */
export const SpecialRows: Story = {
  beforeEach: visit(() => ok(special)),
  play: async ({ globals }) => {
    const { districts, departments } = specialNames(globals);
    const names = (rows: string[][]) => rows.map(([name]) => name);
    const byDistrict = await partTable(globals, 'statistics.byDistrict');
    await expect(names(partRows(byDistrict))).toEqual(districts);
    const byDepartment = await partTable(globals, 'statistics.byDepartment');
    await expect(names(partRows(byDepartment))).toEqual(departments);
    // The active one is first.
    await expect(partRows(byDepartment)[1]?.[1]).toBe('0');
    await expect(partRows(byDepartment)[2]?.[1]).toBe('1');
    await expectChoices(globals);
  },
};

/** AC-09: a new sign-in keeps both filters. */
export const ChoiceSurvivesSignIn: Story = {
  args: { path: `${PATH}&cityId=${CITY}&districtId=${NORTH}&departmentId=none` },
  beforeEach: visit(byPart, platformAdmin),
  play: async ({ globals, args }) => {
    await table(globals);
    await signInAgain(globals, platformAdmin);
    await table(globals);
    await expect(now()).toBe(args.path);
    await expect(field(globals, 'department')).toHaveValue('none');
    await expect(field(globals, 'district')).toHaveValue(NORTH);
  },
};

/** AC-09: what cannot be meant is not kept, and is not asked for. */
export const MalformedFilter: Story = {
  args: { path: `${PATH}&districtId=none&departmentId=${ROADS}` },
  beforeEach: visit(byPart),
  play: async ({ globals }) => {
    await table(globals);
    await expect(now()).toBe(`${PATH}&departmentId=${ROADS}`);
    await expect(asked()).toEqual([`?period=2026-01&departmentId=${ROADS}`]);
    await expect(field(globals, 'district')).toHaveValue('');
  },
};

/** AC-09: only what the answer names is removed. */
const refused = (name: 'districtId' | 'departmentId', id: string, rest: string): Story => ({
  args: { path: `${PATH}&cityId=${CITY}&districtId=${SOUTH}&departmentId=${LIGHTING}` },
  beforeEach: visit(
    (query) => (query.get(name) === id ? refusal(400, 'VALIDATION_FAILED', [name]) : ok(january)),
    platformAdmin,
  ),
  play: async ({ globals }) => {
    await table(globals);
    await expect(now()).toBe(`${PATH}&cityId=${CITY}&${rest}`);
    await expect(main().queryByRole('alert')).toBeNull();
    await expect(asked()).toHaveLength(2);
  },
});
export const RefusedDistrict = refused('districtId', SOUTH, `departmentId=${LIGHTING}`);
export const RefusedDepartment = refused('departmentId', LIGHTING, `districtId=${SOUTH}`);

/** AC-09 A-3: another city has other parts, another period has the same. */
export const ChangeCity: Story = {
  args: { path: `${PATH}&cityId=${CITY}&districtId=${NORTH}&departmentId=${ROADS}` },
  beforeEach: visit(byPart, platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await table(globals);
    const months = screen.getByRole('combobox', { name: t('statistics.kind.month') });
    // Back to the first complaint of the city, also when filtered.
    await expect(optionsOf(months)).toHaveLength(26);
    await userEvent.selectOptions(months, '2025-12');
    await table(globals);
    const filters = `&districtId=${NORTH}&departmentId=${ROADS}`;
    await expect(now()).toBe(`/statistics?period=2025-12&cityId=${CITY}${filters}`);
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: t('statistics.city') }),
      OTHER_CITY,
    );
    await partTable(globals, 'statistics.byDistrict');
    await expect(now()).toBe(`/statistics?period=2025-12&cityId=${OTHER_CITY}`);
    await expect(asked().at(-1)).toBe(`?period=2025-12&cityId=${OTHER_CITY}`);
  },
};

const cardsOf = async (globals: Globals, name: 'byDistrict' | 'byDepartment') =>
  within(
    await screen.findByRole('list', { name: texts(globals)(`statistics.${name}`) }),
  ).getAllByRole('listitem');

/** AC-NFR-02: in a narrow window every value keeps the names of its row and metric. */
export const Phone: Story = {
  parameters: { ...PHONE, ...LOOK },
  beforeEach: visit(byPart),
  play: async ({ globals }) => {
    const t = texts(globals);
    const south = (await cardsOf(globals, 'byDistrict')).find((card) =>
      within(card).queryByRole('button', { name: inLanguage(globals, 'South', 'Південний') }),
    );
    const terms = [...(south?.querySelectorAll('dt') ?? [])].map(textOf);
    await expect(terms).toEqual(
      (
        ['submitted', 'resolved', 'rejected', 'average', 'onTime', 'reopened', 'overdue'] as const
      ).map((id) => t(`statistics.name.${id}`)),
    );
    const values = [...(south?.querySelectorAll('dd') ?? [])].map(textOf);
    await expect(values).toEqual(
      inLanguage(
        globals,
        [
          '1',
          '2',
          '33.3% (1 of 3)',
          '31 d 12 h',
          '50.0% (1 of 2)',
          '0.0% (0 of 2)',
          '16.7% (1 of 6)',
        ],
        [
          '1',
          '2',
          '33,3% (1 з 3)',
          '31 дн 12 год',
          '50,0% (1 з 2)',
          '0,0% (0 з 2)',
          '16,7% (1 з 6)',
        ],
      ),
    );
    await expect(screen.queryByRole('table')).toBeNull();
  },
};
export const SpecialRowsPhone: Story = {
  parameters: { ...PHONE, ...LOOK },
  beforeEach: visit(() => ok(special)),
  play: async ({ globals }) => {
    const names = (cards: HTMLElement[]) => cards.map((card) => textOf(card.firstElementChild));
    const { districts, departments } = specialNames(globals);
    await expect(names(await cardsOf(globals, 'byDistrict'))).toEqual(districts);
    await expect(names(await cardsOf(globals, 'byDepartment'))).toEqual(departments);
    await expectChoices(globals);
  },
};
