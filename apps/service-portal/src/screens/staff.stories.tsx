import type { StaffAccount } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import {
  cities,
  cityA,
  expectHelp,
  failsWith,
  inRouter,
  platformAdmin,
  staff,
  texts,
  unavailable,
  unchecked,
  units,
  unitsWithoutEast,
  withInactive,
  withUnknown,
} from '../story-kit.tsx';
import type { StaffDialog } from '../work.tsx';
import { StaffScreen } from './staff-screen.tsx';

type Props = ComponentProps<typeof StaffScreen>;

const onConfirm = fn<Props['onConfirm']>(() => Promise.resolve());

function Stateful(props: Props) {
  const [dialog, setDialog] = useState<StaffDialog | undefined>(props.dialog);
  return <StaffScreen {...props} dialog={dialog} onDialog={setDialog} />;
}

const meta: Meta<typeof StaffScreen> = {
  title: 'Portal/Staff',
  component: StaffScreen,
  decorators: [inRouter],
  parameters: { path: '/staff', windows: [[1024, 768]] },
  afterEach: ({ globals }) => expectHelp(globals, 'staff-management'),
  render: (args) => <Stateful {...args} />,
  args: {
    me: platformAdmin,
    onLanguage: () => undefined,
    staff: { status: 'ready', data: staff },
    cities,
    units,
    onDialog: () => undefined,
    onConfirm,
  },
};
export default meta;
type Story = StoryObj<typeof StaffScreen>;
type Play = NonNullable<Story['play']>;
type Button = 'block' | 'unblock' | 'changeRole' | 'resetTwoFactor';

/** AC-60: no actions on oneself. */
export const List: Story = {
  play: async ({ canvasElement, globals }) => {
    const [own, active, blocked] = within(canvasElement).getAllByRole('article');
    const t = texts(globals);
    await expect(within(own!).queryByRole('button')).not.toBeInTheDocument();
    const block = { name: t('portal.staff.block') };
    await expect(within(active!).getByRole('button', block)).toBeVisible();
    await expect(within(blocked!).queryByRole('button', block)).not.toBeInTheDocument();
    await expect(
      within(blocked!).getByRole('button', { name: t('portal.staff.unblock') }),
    ).toBeVisible();
  },
};
export const Loading: Story = { args: { staff: { status: 'loading' } } };
export const Empty: Story = { args: { staff: { status: 'ready', data: [] } } };
export const Unavailable: Story = { args: { staff: unavailable } };

const open = (card: number, button: Button): Play =>
  async function play({ canvasElement, globals }) {
    onConfirm.mockClear();
    const article = within(canvasElement).getAllByRole('article')[card]!;
    const name = texts(globals)(`portal.staff.${button}`);
    await userEvent.click(within(article).getByRole('button', { name }));
    await expect(within(canvasElement).getByRole('dialog')).toBeVisible();
    await expect(onConfirm).not.toHaveBeenCalled();
  };

const confirm = (card: number, button: Button, action: string): Play =>
  async function play(context) {
    await open(card, button)(context);
    const dialog = within(within(context.canvasElement).getByRole('dialog'));
    const name = texts(context.globals)(`portal.staff.${button}`);
    await userEvent.click(dialog.getByRole('button', { name }));
    await expect(onConfirm.mock.calls).toEqual([
      [staff[card], expect.objectContaining({ id: staff[card]!.id, action })],
    ]);
  };

export const Block: Story = { play: confirm(1, 'block', 'block') };
export const Unblock: Story = { play: confirm(2, 'unblock', 'unblock') };
export const ResetTwoFactor: Story = { play: confirm(1, 'resetTwoFactor', '2fa-reset') };

export const BlockCancelled: Story = {
  play: async (context) => {
    await open(1, 'block')(context);
    const canvas = within(context.canvasElement);
    const name = texts(context.globals)('common.cancel');
    await userEvent.click(within(canvas.getByRole('dialog')).getByRole('button', { name }));
    await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    await expect(onConfirm).not.toHaveBeenCalled();
  },
};

/** AC-58 */
export const ChangeRole: Story = {
  play: async (context) => {
    await open(1, 'changeRole')(context);
    const t = texts(context.globals);
    const dialog = within(within(context.canvasElement).getByRole('dialog'));
    await userEvent.selectOptions(dialog.getByLabelText(t('portal.field.role')), 'CONTROLLER');
    await expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: t('portal.staff.saveRole') }));
    await expect(onConfirm.mock.calls).toEqual([
      [
        staff[1],
        expect.objectContaining({
          action: 'role',
          assignment: expect.objectContaining({ role: 'CONTROLLER', cityId: cityA.id }) as unknown,
        }),
      ],
    ]);
  },
};
export const ChangeUnits: Story = { play: open(1, 'changeRole') };

export const ActionFailed: Story = {
  args: { onConfirm: failsWith(503, 'SERVICE_UNAVAILABLE') },
  play: async (context) => {
    await open(1, 'block')(context);
    const dialog = within(within(context.canvasElement).getByRole('dialog'));
    const name = texts(context.globals)('portal.staff.block');
    await userEvent.click(dialog.getByRole('button', { name }));
    await expect(await dialog.findByRole('alert')).toBeVisible();
  },
};
export const Saved: Story = { args: { notice: { id: 1, kind: 'done', name: 'Petro Koval' } } };
export const Conflict: Story = {
  args: { notice: { id: 1, kind: 'conflict', name: 'Petro Koval' } },
};

const holding = (own: StaffAccount['units']) =>
  ({ status: 'ready', data: [{ ...staff[1]!, units: own }] }) as const;
const INACTIVE = /\((неактивний|inactive)\)$/;
const openRole = async (context: Parameters<Play>[0]) => {
  await open(0, 'changeRole')(context);
  return within(within(context.canvasElement).getByRole('dialog'));
};
const savedUnits = () => {
  const [, dialog] = onConfirm.mock.calls[0] ?? [];
  return dialog?.action === 'role' ? dialog.assignment.unitIds : undefined;
};

/** stage1-catalog AC-19, AC-NFR-05: the held inactive unit stays, others of its district do not. */
export const InactiveUnitKept: Story = {
  args: { staff: holding(withInactive), units: unitsWithoutEast },
  play: async (context) => {
    const dialog = await openRole(context);
    const t = texts(context.globals);
    await expect(dialog.getAllByRole('checkbox')).toHaveLength(6);
    const inactive = dialog.getByRole('checkbox', { name: INACTIVE });
    await expect(inactive).toBeChecked();
    await expect(
      dialog.getByRole('group', { name: t('portal.field.units') }),
    ).toHaveAccessibleDescription(t('portal.unit.inactiveHint'));
    await userEvent.click(
      dialog.getByRole('checkbox', { name: /Сантехнічна.+Західний|Plumbing.+West/ }),
    );
    await userEvent.click(dialog.getByRole('button', { name: t('portal.staff.saveRole') }));
    await expect(savedUnits()).toEqual(['west-electrical', 'east-road', 'west-plumbing']);
  },
};

/** stage1-catalog AC-20, AC-NFR-05: by keyboard. Before saving, the unit can be ticked again. */
export const InactiveUnitRemoved: Story = {
  args: { staff: holding(withInactive), units: unitsWithoutEast },
  play: async (context) => {
    const dialog = await openRole(context);
    const inactive = dialog.getByRole('checkbox', { name: INACTIVE });
    inactive.focus();
    await userEvent.keyboard(' ');
    await expect(inactive).not.toBeChecked();
    await userEvent.keyboard(' ');
    await expect(inactive).toBeChecked();
    await userEvent.keyboard(' ');
    const name = texts(context.globals)('portal.staff.saveRole');
    dialog.getByRole('button', { name }).focus();
    await userEvent.keyboard('{Enter}');
    await expect(savedUnits()).toEqual(['west-electrical']);
  },
};

/** stage1-catalog AC-25: each unknown unit has its own checkbox. */
export const UnknownUnits: Story = {
  args: { staff: holding(withUnknown), units: unitsWithoutEast },
  play: async (context) => {
    const dialog = await openRole(context);
    const unknown = dialog.getAllByRole('checkbox', {
      name: /^(Невідомий підрозділ|Unknown unit) \d/,
    });
    await expect(unknown).toHaveLength(2);
    for (const checkbox of unknown) await expect(checkbox).toBeChecked();
  },
};

/** stage1-catalog AC-20: a refusal is tied to the units, and the focus goes there. */
export const UnitsRefused: Story = {
  args: {
    staff: holding(withInactive),
    units: unitsWithoutEast,
    onConfirm: failsWith(400, 'VALIDATION_FAILED', {
      errors: [{ field: 'unitIds', reason: 'INVALID' }],
    }),
  },
  play: async (context) => {
    const dialog = await openRole(context);
    const t = texts(context.globals);
    await userEvent.click(dialog.getByRole('button', { name: t('portal.staff.saveRole') }));
    const [first] = dialog.getAllByRole('checkbox');
    await waitFor(() => expect(first).toHaveFocus());
    await expect(first).toHaveAccessibleDescription(t('fieldError.unitsInvalid'));
  },
};

const cannotSave: Play = async (context) => {
  const dialog = await openRole(context);
  const t = texts(context.globals);
  const save = dialog.getByRole('button', { name: t('portal.staff.saveRole') });
  await expect(dialog.getByText(t('portal.field.unitsUnknown'))).toBeVisible();
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await userEvent.click(save);
  await expect(onConfirm).not.toHaveBeenCalled();
  // A role without units does not need them.
  await expect(save).toHaveAccessibleDescription(t('portal.field.unitsUnknown'));
  await userEvent.selectOptions(dialog.getByLabelText(t('portal.field.role')), 'CONTROLLER');
  await userEvent.click(save);
  await expect(onConfirm).toHaveBeenCalledOnce();
};

/** stage1-catalog AC-26: without the names nobody should replace the units blindly. */
export const UnitsNotLoaded: Story = {
  args: { staff: holding(unchecked) },
  play: async (context) => {
    const text = texts(context.globals)('portal.field.unitsUnknown');
    await expect(within(context.canvasElement).getByText(text)).toBeVisible();
    await cannotSave(context);
  },
};
export const UnitListNotLoaded: Story = {
  args: { units: new Map([[cityA.id, unavailable]]), staff: holding(withInactive) },
  play: cannotSave,
};
