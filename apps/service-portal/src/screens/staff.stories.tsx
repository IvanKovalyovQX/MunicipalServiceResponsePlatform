import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import {
  cities,
  cityA,
  failsWith,
  inRouter,
  platformAdmin,
  staff,
  texts,
  unavailable,
  units,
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
  parameters: { path: '/staff' },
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

/** The names come from another service. Without them nobody should replace the units blindly. */
export const UnitsNotLoaded: Story = {
  args: {
    staff: { status: 'ready', data: [{ ...staff[1]!, role: 'EXECUTOR', units: [] }] },
  },
  play: async ({ canvasElement, globals }) => {
    const text = texts(globals)('portal.field.unitsUnknown');
    await expect(within(canvasElement).getByText(text)).toBeVisible();
  },
};
