import type { LocalizedText } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ApiError } from '@msrp/ui/http';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { DepartmentForm } from './screens/department-form.tsx';
import { failsWith, inPanel, never, road, texts } from './story-kit.tsx';

const onSave = fn<(name: LocalizedText) => Promise<void>>(() => Promise.resolve());
const onClose = fn();
const meta: Meta<typeof DepartmentForm> = {
  title: 'Admin/Department form',
  component: DepartmentForm,
  decorators: [inPanel],
  args: { onSave, onClose },
  beforeEach: () => {
    onSave.mockClear();
    onClose.mockClear();
  },
};
export default meta;
type Story = StoryObj<typeof DepartmentForm>;
type Context = Parameters<NonNullable<Story['play']>>[0];

function open({ canvasElement, globals }: Pick<Context, 'canvasElement' | 'globals'>) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const field = (key: 'nameUk' | 'nameEn') =>
    canvas.getByRole('textbox', { name: t(`admin.${key}`) });
  const save = () => canvas.getByRole('button', { name: t('admin.save') });
  return { t, canvas, field, save };
}

/** AC-05: 81 characters can be typed, so that the server can say what is wrong with them. */
export const New: Story = {
  play: async (context) => {
    const { field, save } = open(context);
    const name = { uk: 'Ї'.repeat(81), en: 'Parks service' };
    await expect(field('nameUk')).toHaveAttribute('lang', 'uk');
    await expect(field('nameEn')).toHaveAttribute('lang', 'en');
    await userEvent.type(field('nameUk'), name.uk);
    await userEvent.type(field('nameEn'), name.en);
    await userEvent.click(save());
    await expect(onSave).toHaveBeenCalledWith(name);
  },
};
export const Edit: Story = {
  args: { department: road },
  play: async (context) => {
    const { t, canvas, field } = open(context);
    await expect(canvas.getByText(t('admin.departments.newName'))).toBeVisible();
    await expect(field('nameUk')).toHaveValue(road.name.uk);
    await expect(field('nameEn')).toHaveValue(road.name.en);
  },
};

const refuse =
  (...errors: ApiError['errors']) =>
  () =>
    Promise.reject(new ApiError(400, 'VALIDATION_FAILED', { errors }));
/** AC-05: what is wrong stands at its field, the first one has the focus and nothing is lost. */
export const WrongNames: Story = {
  args: {
    department: road,
    onSave: refuse(
      { field: 'name.uk', reason: 'TOO_LONG' },
      { field: 'name.en', reason: 'REUSED' },
    ),
  },
  play: async (context) => {
    const { t, field, save } = open(context);
    await userEvent.click(save());
    await waitFor(() => expect(field('nameUk')).toHaveFocus());
    await expect(field('nameUk')).toHaveAccessibleDescription(t('admin.nameLong'));
    await expect(field('nameEn')).toHaveAccessibleDescription(t('admin.departments.reused'));
    await expect(field('nameEn')).toHaveValue(road.name.en);
  },
};
export const EmptyAndShort: Story = {
  args: {
    onSave: refuse(
      { field: 'name.uk', reason: 'REQUIRED' },
      { field: 'name.en', reason: 'TOO_SHORT' },
    ),
  },
  play: async (context) => {
    const { t, field, save } = open(context);
    await userEvent.click(save());
    await waitFor(() => expect(field('nameUk')).toHaveFocus());
    await expect(field('nameUk')).toHaveAccessibleDescription(t('fieldError.REQUIRED'));
    await expect(field('nameEn')).toHaveAccessibleDescription(t('admin.nameShort'));
  },
};
/** AC-NFR-01: with the keyboard, the button that was used stays in the window. */
export const NotSaved: Story = {
  args: { department: road, onSave: failsWith(502, 'UPSTREAM_UNAVAILABLE') },
  play: async (context) => {
    const { t, canvas, save } = open(context);
    save().focus();
    await userEvent.keyboard('{Enter}');
    await expect(await canvas.findByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expect(save()).toHaveFocus();
    await waitFor(async () => {
      const { top, bottom } = save().getBoundingClientRect();
      await expect(top).toBeGreaterThanOrEqual(0);
      await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
    });
  },
};
/** Escape and "Cancel" wait for the answer. */
export const Saving: Story = {
  args: { department: road, onSave: never },
  play: async (context) => {
    const { t, canvas, save } = open(context);
    await userEvent.click(save());
    await userEvent.click(canvas.getByRole('button', { name: t('common.cancel') }));
    await expect(onClose).not.toHaveBeenCalled();
  },
};
