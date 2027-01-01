import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { fn, screen } from 'storybook/test';
import { DepartmentsPage } from './departments.tsx';
import {
  cityA,
  closedDepartment,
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
  localeOf,
  pressed,
  refusedRounds,
  toComputer,
  toPhone,
  windowRounds,
} from './tables-story-kit.tsx';

const meta: Meta<typeof DepartmentsPage> = {
  title: 'Admin/Departments/Table',
  component: DepartmentsPage,
  decorators: [inPanel],
  parameters: { path: `/cities/${cityA.id}/departments`, help: 'departments' },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeApi([roads, repairs]) },
};
export default meta;
type Story = StoryObj<typeof DepartmentsPage>;
type Globals = Record<string, unknown>;

const listed = (globals: Globals) => {
  const t = texts(globals);
  const locale = localeOf(globals);
  const categories = t('admin.departments.categoriesLink');
  const entry = ({ name }: typeof road, fact: string) => ({
    ...{ name: name[locale], facts: { [categories]: fact } },
    buttons: [t('admin.edit'), t('admin.delete')],
  });
  return {
    label: t('admin.departments.link'),
    headers: [t('table.department'), categories, t('table.actions')],
    entries: [
      entry(road, roads.name[locale]),
      entry(repair, t('admin.departments.disabledCategory', { name: repairs.name[locale] })),
      entry(closedDepartment, t('admin.departments.noCategories')),
    ],
  };
};

/** stage1-look-admin-tables AC-02 AC-06 AC-NFR-01: without a badge. */
export const Table1024: Story = {
  args: { api: counted(fakeApi([roads, repairs])) },
  parameters: AT_1024(repair.id),
  play: ({ globals }) => expectTable(listed(globals), globals),
};
/** AC-03 AC-05 */
export const Cards360: Story = {
  parameters: AT_360,
  play: async ({ globals }) => {
    await expectCards(listed(globals), globals);
    await expectWindows(globals);
  },
};
/** AC-NFR-02 */
export const Extremes: Story = {
  args: {
    api: fakeApi(
      Array.from({ length: 20 }, (_, index) => ({
        ...{ ...roads, id: `category-${index}`, name: longName, enabled: index % 2 === 0 },
      })),
      { listDepartments: () => Promise.resolve([{ ...road, name: longName }, repair]) },
    ),
  },
  parameters: EXTREMES,
  play: async () => {
    await screen.findByRole('table');
    await expectWholeWords();
    await expectWidth();
  },
};

const refusal = failsWith(409, 'CONFLICT', { errors: [{ field: 'routes', reason: 'INVALID' }] });
const refusedTwice = () => {
  const works = fakeApi([roads, repairs]);
  let refusals = 0;
  return counted({
    ...works,
    deleteDepartment: fn((id: string, version: number) => {
      if (refusals === 2) return works.deleteDepartment(id, version);
      refusals += 1;
      return refusal();
    }),
  });
};
function OwnServer(page: ComponentProps<typeof DepartmentsPage>) {
  const [api] = useState(refusedTwice);
  return <DepartmentsPage {...page} api={api} />;
}
/** AC-06: a finished action always ends at the heading of this page. */
export const WindowFromRow: Story = {
  render: (args) => <OwnServer {...args} />,
  parameters: {
    rounds: [
      ...windowRounds(repair.id),
      ...refusedRounds(buttonAt(road.id, 2), pressed('admin.delete')),
      {
        ...{ ...toPhone, open: buttonAt(repair.id, 1), leave: pressed('admin.save') },
        then: HEADING,
      },
      {
        ...{ ...toComputer, open: buttonAt(closedDepartment.id, 2) },
        ...{ leave: pressed('admin.delete'), then: HEADING },
      },
    ],
  },
  play: async () => {
    await screen.findByRole('table');
  },
};
