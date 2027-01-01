import type { AddCategory, FieldReason } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ApiError } from '@msrp/ui/http';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { CategoriesPage } from './categories.tsx';
import { CategoryForm } from './screens/category-form.tsx';
import {
  cityA,
  closedDepartment,
  failsWith,
  fakeApi,
  inPanel,
  never,
  person,
  ready,
  repair,
  road,
  roads,
  texts,
  openCity,
} from './story-kit.tsx';

const onSave = fn<(content: AddCategory) => Promise<void>>(() => Promise.resolve());
const onClose = fn();
const meta: Meta<typeof CategoryForm> = {
  title: 'Admin/Category form',
  component: CategoryForm,
  decorators: [inPanel],
  args: { departments: ready([road, repair, closedDepartment]), onSave, onClose },
  beforeEach: () => {
    onSave.mockClear();
    onClose.mockClear();
  },
};
export default meta;
type Story = StoryObj<typeof CategoryForm>;
type Context = Parameters<NonNullable<Story['play']>>[0];

const KEYS = ['nameUk', 'nameEn', 'examplesUk', 'examplesEn'] as const;
function open({ canvasElement, globals }: Pick<Context, 'canvasElement' | 'globals'>) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const field = (key: (typeof KEYS)[number] | 'department') =>
    canvas.getByRole(key === 'department' ? 'combobox' : 'textbox', { name: t(`admin.${key}`) });
  const save = () => userEvent.click(canvas.getByRole('button', { name: t('admin.save') }));
  return { t, canvas, field, save };
}
const VALUES = ['Вуличні меблі', 'Street furniture', 'Зламана лавка', 'Broken bench'];
const content = {
  name: { uk: VALUES[0], en: VALUES[1] },
  examples: { uk: VALUES[2], en: VALUES[3] },
  departmentId: road.id,
};
async function fill({ field }: ReturnType<typeof open>) {
  for (const [index, key] of KEYS.entries()) {
    await userEvent.type(field(key), VALUES[index] ?? '');
  }
  await userEvent.selectOptions(field('department'), road.id);
}

/** AC-04: only departments that a category can choose are offered. */
export const New: Story = {
  play: async (context) => {
    const page = open(context);
    const options = within(page.field('department')).getAllByRole('option');
    await expect(options.map((option) => option.getAttribute('value'))).toEqual([
      ...['', road.id, repair.id],
    ]);
    await fill(page);
    await page.save();
    await expect(onSave).toHaveBeenCalledWith(content);
  },
};
/** AC-06: the hint about old names, and the warning only after another department is chosen. */
export const Edit: Story = {
  args: { category: roads },
  play: async (context) => {
    const { t, canvas, field } = open(context);
    await expect(canvas.getByText(t('admin.oldNames'))).toBeVisible();
    await expect(field('nameEn')).toHaveValue(roads.name.en);
    await expect(canvas.queryByText(t('admin.newDepartment'))).toBeNull();
    await userEvent.selectOptions(field('department'), repair.id);
    await expect(canvas.getByRole('status')).toHaveTextContent(t('admin.newDepartment'));
  },
};
/** The department that the category has stays possible after it was disabled. */
export const EditWithDisabledDepartment: Story = {
  args: { category: { ...roads, departmentId: closedDepartment.id } },
  play: async (context) => {
    await expect(open(context).field('department')).toHaveValue(closedDepartment.id);
  },
};
export const DepartmentsLoading: Story = { args: { departments: { status: 'loading' } } };
export const DepartmentsFailed: Story = {
  args: {
    departments: {
      ...{ status: 'error', error: new ApiError(502, 'UPSTREAM_UNAVAILABLE') },
      retry: () => undefined,
    },
  },
};
export const Saving: Story = {
  args: { onSave: never },
  play: async (context) => {
    const page = open(context);
    await fill(page);
    await page.save();
    const button = page.canvas.getByRole('button', { name: page.t('admin.save') });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    // Its result would be lost.
    await userEvent.keyboard('{Escape}');
    await userEvent.click(page.canvas.getByRole('button', { name: page.t('common.cancel') }));
    await expect(onClose).not.toHaveBeenCalled();
  },
};
/** 4.3: everything typed stays. */
export const NotSaved: Story = {
  args: { onSave: failsWith(502, 'UPSTREAM_UNAVAILABLE') },
  play: async (context) => {
    const page = open(context);
    await fill(page);
    await page.save();
    await expect(await page.canvas.findByRole('alert')).toHaveTextContent(
      page.t('problem.temporary'),
    );
    await expect(page.field('nameUk')).toHaveValue(VALUES[0]);
    await expect(page.field('department')).toHaveValue(road.id);
  },
};

/** AC-05(c): refused by the server at its fields. The first one takes the focus, all input stays. */
const refused = (
  status: 400 | 409,
  reasons: Readonly<Record<string, FieldReason>>,
  shown: readonly ((t: ReturnType<typeof texts>) => string)[],
): Story => ({
  args: {
    onSave: failsWith(status, status === 400 ? 'VALIDATION_FAILED' : 'CONFLICT', {
      errors: Object.entries(reasons).map(([field, reason]) => ({ field, reason })),
    }),
  },
  play: async (context) => {
    const page = open(context);
    await fill(page);
    await page.save();
    const invalid = await waitFor(() => {
      const found = context.canvasElement.querySelectorAll<HTMLElement>('[data-invalid]');
      if (found.length !== shown.length) throw new Error(`${found.length} invalid fields`);
      return [...found];
    });
    await expect(invalid.map((field) => field.getAttribute('name'))).toEqual(Object.keys(reasons));
    for (const [index, field] of invalid.entries()) {
      await expect(field).toHaveAccessibleDescription(shown[index]?.(page.t));
    }
    await expect(invalid[0]).toHaveFocus();
    for (const [index, key] of KEYS.entries()) {
      await expect(page.field(key)).toHaveValue(VALUES[index]);
    }
  },
});
export const TooShort = refused(
  400,
  { 'name.uk': 'REQUIRED', 'name.en': 'TOO_SHORT', 'examples.en': 'TOO_SHORT' },
  [(t) => t('fieldError.REQUIRED'), (t) => t('admin.nameShort'), (t) => t('admin.examplesShort')],
);
export const TooLong = refused(400, { 'name.en': 'TOO_LONG', 'examples.uk': 'TOO_LONG' }, [
  (t) => t('admin.nameLong'),
  (t) => t('admin.examplesLong'),
]);
export const NoDepartment = refused(400, { departmentId: 'REQUIRED' }, [
  (t) => t('admin.departmentRequired'),
]);
export const NameUsed = refused(409, { 'name.uk': 'REUSED' }, [(t) => t('admin.reused')]);

const api = fakeApi([roads]);
/** AC-04, AC-NFR-01: in the page, with a name that the server trims. */
export const AddedInThePage: Story = {
  render: () => (
    <CategoriesPage person={person} cityId={cityA.id} cities={ready([openCity])} api={api} />
  ),
  play: async (context) => {
    const page = open(context);
    const { t, canvas } = page;
    const add = await canvas.findByRole('button', { name: t('admin.add') });
    await userEvent.click(add);
    await expect(canvas.getByRole('heading', { name: t('admin.newTitle') })).toHaveFocus();
    await waitFor(() => page.field('department'));
    await fill(page);
    await page.save();
    const name = VALUES[context.globals.locale === 'en' ? 1 : 0] ?? '';
    await waitFor(() => expect(canvas.getByText(t('admin.added', { name }))).toBeVisible());
    await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
    const last = canvas.getAllByRole('rowheader').at(-1);
    await expect(last?.textContent).toBe(name);
    await expect(add).toHaveFocus();
  },
};
