import type { StaffAccount } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import {
  cities,
  cityA,
  COMPUTER,
  expectFacts,
  expectHelp,
  expectPageWidth,
  factOf,
  failsWith,
  inRouter,
  PHONE,
  platformAdmin,
  SIZES,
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
  parameters: { path: '/staff', header: true, forced: true, windows: SIZES },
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

const PEOPLE = [staff[0]!, { ...staff[1]!, units: withInactive }, staff[2]!];
const expectList: Play = async ({ canvasElement, globals }) => {
  const t = texts(globals);
  const locale = toLocale(String(globals.locale));
  const cards = within(canvasElement).getAllByRole('article');
  await expect(cards).toHaveLength(PEOPLE.length);
  for (const [index, card] of cards.entries()) {
    const person = PEOPLE[index]!;
    await expect(card).toHaveAccessibleName(person.name);
    const isBlocked = person.status === 'BLOCKED';
    const badge = within(card).getByRole('heading', { level: 2 }).nextElementSibling!;
    await expect(badge).toHaveTextContent(
      new RegExp(`^${t(isBlocked ? 'portal.staff.blocked' : 'portal.staff.active')}$`),
    );
    await expect(badge.querySelector('svg')).toHaveAttribute(
      'data-icon',
      isBlocked ? 'cross' : 'check',
    );
    // Said once.
    await expect(factOf(card, t('portal.field.status'))).toBeUndefined();
    await expect(factOf(card, t('field.email'))).toHaveTextContent(person.email);
    await expect(factOf(card, t('portal.field.role'))).toHaveTextContent(
      t(`portal.roles.${person.role}`),
    );
    await expect(factOf(card, t('portal.staff.twoFactor'))).toHaveTextContent(
      t(person.twoFactorEnabled ? 'portal.staff.twoFactorOn' : 'portal.staff.twoFactorOff'),
    );
    const city = factOf(card, t('portal.field.city'));
    if (person.city) await expect(city).toHaveTextContent(person.city.name[locale]);
    else await expect(city).toBeUndefined();
    await expectFacts(card);
    const isOwn = person.id === platformAdmin.id;
    const names = within(card)
      .queryAllByRole('button')
      .map(({ textContent }) => textContent);
    const first = t(isBlocked ? 'portal.staff.unblock' : 'portal.staff.block');
    await expect(names).toEqual(
      isOwn ? [] : [first, t('portal.staff.changeRole'), t('portal.staff.resetTwoFactor')],
    );
    if (isOwn) await expect(within(card).getByText(t('portal.staff.self'))).toBeVisible();
    for (const button of within(card).queryAllByRole('button'))
      await expect(button).toHaveAccessibleDescription(person.name);
  }
  const units = factOf(cards[1]!, t('portal.field.units'));
  await expect(units).toHaveTextContent(/(неактивний|inactive)/);
  await expectPageWidth();
};
const people = { staff: { status: 'ready', data: PEOPLE } } as const;
/** stage1-look-decisions AC-03 AC-07 */
export const ListOnComputer: Story = { args: people, parameters: COMPUTER, play: expectList };
export const ListOnPhone: Story = { args: people, parameters: PHONE, play: expectList };
export const ListOnWideScreen: Story = {
  args: people,
  parameters: { windowSize: { width: 1920, height: 1080 } },
  play: expectList,
};
const long = { uk: 'W'.repeat(100), en: 'W'.repeat(100) };
/** stage1-look-decisions AC-NFR-02 */
export const LongData: Story = {
  args: {
    staff: {
      status: 'ready',
      data: staff.map((person) => ({
        ...{ ...person, name: long.uk, email: `${long.uk}@example.test` },
        city: { id: cityA.id, name: long },
        units: [{ ...withInactive[0]!, name: long }, withInactive[1]!],
      })),
    },
  },
};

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
    const canvas = within(context.canvasElement);
    const t = texts(context.globals);
    for (const button of ['block', 'changeRole'] as const) {
      await open(1, button)(context);
      const cancel = { name: t('common.cancel') };
      await userEvent.click(within(canvas.getByRole('dialog')).getByRole('button', cancel));
      await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
      const opener = { name: t(`portal.staff.${button}`) };
      const card = within(canvas.getAllByRole('article')[1]!);
      await expect(card.getByRole('button', opener)).toHaveFocus();
    }
    await expect(onConfirm).not.toHaveBeenCalled();
  },
};

function Blocking(props: Props) {
  const [dialog, setDialog] = useState<StaffDialog>();
  const [isBlocked, setBlocked] = useState(false);
  const data = staff.map((one, index) =>
    index === 1 && isBlocked ? { ...one, status: 'BLOCKED' as const } : one,
  );
  return (
    <StaffScreen
      {...{ ...props, dialog, onDialog: setDialog, staff: { status: 'ready', data } }}
      onConfirm={() => {
        setBlocked(true);
        setDialog(undefined);
        return Promise.resolve();
      }}
    />
  );
}
/** stage1-look-decisions AC-04: the badge of this person says so. */
export const Blocked: Story = {
  render: (args) => <Blocking {...args} />,
  play: async (context) => {
    const t = texts(context.globals);
    const card = () => within(context.canvasElement).getAllByRole('article')[1]!;
    await expect(card()).toHaveTextContent(t('portal.staff.active'));
    await open(1, 'block')(context);
    const dialog = within(within(context.canvasElement).getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: t('portal.staff.block') }));
    await waitFor(() => expect(card()).toHaveTextContent(t('portal.staff.blocked')));
    await expect(card()).not.toHaveTextContent(t('portal.staff.active'));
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
