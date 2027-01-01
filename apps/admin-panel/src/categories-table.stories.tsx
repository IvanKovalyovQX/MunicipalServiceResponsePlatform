import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { expect, fn, screen, waitFor } from 'storybook/test';
import { CategoriesPage } from './categories.tsx';
import {
  cityA,
  expectHelp,
  failsWith,
  fakeApi,
  inPanel,
  openCity,
  longName,
  person,
  ready,
  repair,
  repairs,
  road,
  roads,
  texts,
} from './story-kit.tsx';
import {
  AT_1024,
  AT_360,
  buttonAt,
  counted,
  expectCards,
  expectTable,
  expectWholeWords,
  expectWidth,
  expectWindows,
  EXTREMES,
  HEADING,
  heldAnswers,
  localeOf,
  pendingRounds,
  pressed,
  refusedRounds,
  toComputer,
  toPhone,
  windowRounds,
} from './tables-story-kit.tsx';

const meta: Meta<typeof CategoriesPage> = {
  title: 'Admin/Categories/Table',
  component: CategoriesPage,
  decorators: [inPanel],
  parameters: { path: `/cities/${cityA.id}`, help: 'categories' },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeApi([roads, repairs]) },
};
export default meta;
type Story = StoryObj<typeof CategoriesPage>;
type Globals = Record<string, unknown>;

const listed = (globals: Globals) => {
  const t = texts(globals);
  const locale = localeOf(globals);
  const facts = ({ examples, enabled }: typeof roads, department: typeof road) => ({
    [t('admin.examples')]: examples[locale],
    [t('admin.department')]: department.name[locale],
    [t('admin.status')]: t(enabled ? 'admin.enabled' : 'admin.disabled'),
  });
  return {
    label: t('admin.departments.categoriesLink'),
    headers: [
      ...[t('table.category'), t('admin.examples'), t('admin.department'), t('admin.status')],
      t('table.actions'),
    ],
    entries: [
      {
        ...{ name: roads.name[locale], facts: facts(roads, road), enabled: true },
        buttons: [t('admin.edit'), t('admin.disable')],
      },
      {
        ...{ name: repairs.name[locale], facts: facts(repairs, repair), enabled: false },
        buttons: [t('admin.edit'), t('admin.enable'), t('admin.delete')],
      },
    ],
  };
};

/** stage1-look-admin-tables AC-01 AC-06 AC-NFR-01 */
export const Table1024: Story = {
  args: { api: counted(fakeApi([roads, repairs])) },
  parameters: AT_1024(repairs.id),
  play: ({ globals }) => expectTable(listed(globals), globals),
};
/** AC-03 AC-05 */
export const Cards360: Story = {
  args: { api: fakeApi([roads, repairs]) },
  parameters: AT_360,
  play: async ({ globals, args }) => {
    await expectCards(listed(globals), globals);
    await expectWindows(globals);
    const name = `${texts(globals)('admin.enable')}: ${repairs.name[localeOf(globals)]}`;
    screen.getByRole('button', { name }).click();
    await waitFor(() => expect(screen.queryByRole('button', { name })).toBeNull());
    await expect(args.api.changeCategory).toHaveBeenCalledTimes(1);
  },
};
const LONG_EXAMPLES = { uk: 'Щ'.repeat(200), en: 'W'.repeat(200) };
/** AC-NFR-02 */
export const Extremes: Story = {
  args: {
    api: fakeApi(
      [
        { ...roads, name: longName, examples: LONG_EXAMPLES },
        { ...repairs, departmentId: road.id, name: longName, examples: LONG_EXAMPLES },
      ],
      { listDepartments: () => Promise.resolve([{ ...road, name: longName }]) },
    ),
  },
  parameters: EXTREMES,
  play: async () => {
    await screen.findByRole('table');
    await expectWholeWords();
    await expectWidth();
  },
};

const refusal = failsWith(409, 'CONFLICT', {
  errors: [{ field: 'complaints', reason: 'INVALID' }],
});
const refusedTwice = () => {
  const works = fakeApi([roads, repairs]);
  let refusals = 0;
  return counted({
    ...works,
    deleteCategory: fn((id: string, version: number) => {
      if (refusals === 2) return works.deleteCategory(id, version);
      refusals += 1;
      return refusal();
    }),
  });
};
/** AC-06 */
export const WindowFromRow: Story = {
  render: (args) => <OwnServer {...args} make={refusedTwice} />,
  parameters: {
    rounds: [
      ...windowRounds(roads.id),
      ...refusedRounds(buttonAt(repairs.id, 3), pressed('admin.delete')),
      {
        ...{ ...toPhone, open: buttonAt(roads.id, 1), leave: pressed('admin.save') },
        then: buttonAt(roads.id, 1),
      },
      {
        ...{ ...toComputer, open: buttonAt(repairs.id, 3), leave: pressed('admin.delete') },
        then: HEADING,
      },
      {
        ...{ ...toComputer, open: buttonAt(roads.id, 2), leave: pressed('admin.disable') },
        then: HEADING,
      },
    ],
  },
  play: async () => {
    await screen.findByRole('table');
  },
};
/** AC-05 AC-06: the second of two disabled ones. */
export const EnablePending: Story = {
  render: (args) => <HeldServer {...args} />,
  parameters: { rounds: pendingRounds(repairs.id) },
  play: async () => {
    await screen.findByRole('table');
  },
};

type Args = ComponentProps<typeof CategoriesPage>;
function OwnServer({ make, ...page }: Args & { make: () => Args['api'] }) {
  const [api] = useState(make);
  return <CategoriesPage {...page} api={api} />;
}
/** The button lets the answer through: the first one fails, the next one is right. */
function HeldServer(page: Args) {
  const [{ api, release }] = useState(() => {
    const works = fakeApi([{ ...roads, enabled: false }, repairs]);
    const held = heldAnswers();
    return {
      release: held.release,
      api: counted({
        ...works,
        changeCategory: (...change: Parameters<Args['api']['changeCategory']>) =>
          held.answer(() => works.changeCategory(...change)),
      }),
    };
  });
  return (
    <>
      <CategoriesPage {...page} api={api} />
      <button type="button" data-helper onClick={release}>
        1024
      </button>
    </>
  );
}
