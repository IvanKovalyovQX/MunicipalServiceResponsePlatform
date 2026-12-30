import type { AccessRequest } from '@msrp/contracts';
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
  longName,
  petro,
  PHONE,
  platformAdmin,
  portalAdmin,
  roadEast,
  SIZES,
  texts,
  unavailable,
  unchecked,
  units,
  unitsA,
  unitsWithoutEast,
  withInactive,
} from '../story-kit.tsx';
import type { RequestDraft } from '../work.tsx';
import { RequestsScreen } from './requests-screen.tsx';

type Props = ComponentProps<typeof RequestsScreen>;

const done = () => Promise.resolve();
const onApprove = fn<Props['onApprove']>(done);
const onReject = fn<Props['onReject']>(done);

function Stateful(props: Props) {
  const [drafts, setDrafts] = useState<Record<string, RequestDraft>>({ ...props.drafts });
  return (
    <RequestsScreen
      {...props}
      drafts={drafts}
      onDraft={(id, draft) => setDrafts((all) => ({ ...all, [id]: draft }))}
    />
  );
}

const meta: Meta<typeof RequestsScreen> = {
  title: 'Portal/Requests',
  component: RequestsScreen,
  decorators: [inRouter],
  parameters: { path: '/requests', header: true, forced: true, windows: SIZES },
  afterEach: ({ globals }) => expectHelp(globals, 'staff-management'),
  render: (args) => <Stateful {...args} />,
  args: {
    me: portalAdmin,
    onLanguage: () => undefined,
    requests: { status: 'ready', data: [petro] },
    cities,
    units,
    drafts: {},
    onDraft: () => undefined,
    onApprove,
    onReject,
  },
};
export default meta;
type Story = StoryObj<typeof RequestsScreen>;
type Play = NonNullable<Story['play']>;

/** The time of the request is shown in the time zone of its city: 21:30 UTC is 23:30 in Kyiv. */
export const List: Story = {
  args: { requests: { status: 'ready', data: [petro, longName] } },
  play: async ({ canvasElement }) => {
    const [first] = within(canvasElement).getAllByRole('article');
    await expect(first).toHaveTextContent(/23:30|11:30\sPM/);
  },
};
export const Loading: Story = { args: { requests: { status: 'loading' } } };
export const Empty: Story = { args: { requests: { status: 'ready', data: [] } } };
export const Unavailable: Story = { args: { requests: unavailable } };

const review: Play = async ({ canvasElement, globals }) => {
  const name = texts(globals)('portal.requests.review');
  await userEvent.click(within(canvasElement).getByRole('button', { name }));
};

const twoUnits = { ...petro, units: withInactive };
const expectColumns: Play = async ({ canvasElement, globals }) => {
  const t = texts(globals);
  const locale = toLocale(String(globals.locale));
  const [first, second] = within(canvasElement).getAllByRole('article');
  await expect(first).toHaveAccessibleName(petro.name);
  await expect(second).toHaveAccessibleName(longName.name);
  const role = () => factOf(first!, t('portal.field.role'));
  await expect(factOf(first!, t('field.email'))).toHaveTextContent(petro.email);
  await expect(role()).toHaveTextContent(t('portal.roles.EXECUTOR'));
  await expect(factOf(first!, t('portal.field.city'))).toHaveTextContent(cityA.name[locale]);
  await expect(factOf(first!, t('portal.field.units'))).toHaveTextContent(/(неактивний|inactive)/);
  await expect(factOf(first!, t('portal.field.requestedAt'))).toHaveTextContent(/23:30|11:30\sPM/);
  await expectFacts(first!);
  await expectPageWidth();
  const card = within(first!);
  const opener = card.getByRole('button', { name: t('portal.requests.review') });
  await expect(opener).toHaveAttribute('aria-expanded', 'false');
  await expect(opener).toHaveAccessibleDescription(petro.name);
  await userEvent.click(opener);
  await expect(opener).toHaveAttribute('aria-expanded', 'true');
  const form = first!.querySelector('form')!;
  const line = form.parentElement!;
  const facts = first!.querySelector('dl')!.getBoundingClientRect();
  await expect(line.getBoundingClientRect().top).toBeGreaterThan(facts.bottom);
  await expect(getComputedStyle(line).borderTopWidth).toBe('1px');
  await expect(form.offsetWidth).toBeLessThanOrEqual(480);
  // What was asked for stays as it was asked for.
  await userEvent.selectOptions(card.getByLabelText(t('portal.field.role')), 'CONTROLLER');
  await expect(role()).toHaveTextContent(t('portal.roles.EXECUTOR'));
  await userEvent.click(card.getByRole('button', { name: t('portal.requests.collapse') }));
  await expect(first!.querySelector('form')).toBeNull();
  await expect(opener).toHaveAttribute('aria-expanded', 'false');
};
const two = { requests: { status: 'ready', data: [twoUnits, longName] } } as const;
/** stage1-look-decisions AC-01 AC-07 */
export const ColumnsOnComputer: Story = { args: two, parameters: COMPUTER, play: expectColumns };
export const ColumnsOnPhone: Story = { args: two, parameters: PHONE, play: expectColumns };
export const ColumnsOnWideScreen: Story = {
  args: two,
  parameters: { windowSize: { width: 1920, height: 1080 } },
  play: expectColumns,
};
const TURNS = [
  [1023, 800],
  [1024, 768],
  [360, 640],
  [1280, 720],
];
const long = { uk: 'W'.repeat(100), en: 'W'.repeat(100) };
const longCity = { ...cityA, name: long };
/** stage1-look-decisions AC-NFR-02: with an open review, also when the window is turned. */
export const LongData: Story = {
  parameters: { turns: TURNS },
  args: {
    me: { ...portalAdmin, city: longCity },
    cities: [longCity],
    requests: {
      status: 'ready',
      data: [
        {
          ...{ ...petro, name: long.uk, email: `${long.uk}@example.test`, city: longCity },
          units: [{ ...withInactive[0]!, name: long }],
        },
      ],
    },
    units: new Map([[cityA.id, { status: 'ready', data: [{ ...unitsA[0]!, name: long }] }]]),
  },
  play: (context) => review(context),
};
/** AC-NFR-02: a typed reason stays when the window of the browser is turned. */
export const TurnedWithReason: Story = {
  parameters: { window: true, turns: TURNS },
  play: async (context) => {
    await openRejection(context);
    const dialog = within(within(context.canvasElement).getByRole('dialog'));
    const label = texts(context.globals)('portal.requests.reason');
    await userEvent.type(dialog.getByLabelText(label), '444 / 4');
  },
};

/** AC-35, AC-38: a portal admin changes the unit; admin roles and other cities are not offered. */
export const ApproveWithChangedUnit: Story = {
  play: async (context) => {
    onApprove.mockClear();
    await review(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    const values = (label: string) =>
      within(canvas.getByLabelText(label))
        .getAllByRole<HTMLOptionElement>('option')
        .map(({ value }) => value);
    await expect(values(t('portal.field.role'))).toEqual(['', 'EXECUTOR', 'CONTROLLER']);
    await expect(values(t('portal.field.city'))).toEqual(['', cityA.id]);

    await userEvent.click(canvas.getByRole('checkbox', { checked: true }));
    await userEvent.click(
      canvas.getByRole('checkbox', { name: /Сантехнічна.+Західний|Plumbing.+West/ }),
    );
    await userEvent.click(canvas.getByRole('button', { name: t('portal.requests.approve') }));
    await expect(onApprove.mock.calls).toEqual([
      [
        petro,
        {
          role: 'EXECUTOR',
          cityId: cityA.id,
          unitIds: ['west-plumbing'],
        },
      ],
    ]);
  },
};

export const ApproveWithoutUnits: Story = {
  play: async (context) => {
    onApprove.mockClear();
    await review(context);
    const canvas = within(context.canvasElement);
    await userEvent.click(canvas.getByRole('checkbox', { checked: true }));
    const name = texts(context.globals)('portal.requests.approve');
    await userEvent.click(canvas.getByRole('button', { name }));
    await expect(onApprove).not.toHaveBeenCalled();
    await expect(canvas.getAllByRole('checkbox')[0]).toHaveFocus();
  },
};

const withHidden: AccessRequest = { ...petro, units: roadEast };
const refuseInactive = fn<Props['onApprove']>((_request, { unitIds }) =>
  unitIds.includes('east-road')
    ? failsWith(400, 'VALIDATION_FAILED', { errors: [{ field: 'unitIds', reason: 'INVALID' }] })()
    : done(),
);

/** stage1-catalog AC-22, AC-NFR-05: refused, then approved with another unit, by keyboard. */
export const ApproveInactiveUnit: Story = {
  args: {
    requests: { status: 'ready', data: [withHidden] },
    units: unitsWithoutEast,
    onApprove: refuseInactive,
  },
  play: async (context) => {
    refuseInactive.mockClear();
    await review(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    const inactive = canvas.getByRole('checkbox', { checked: true });
    await expect(inactive).toHaveAccessibleName(/\((неактивний|inactive)\)$/);
    // The unit is only asked for, so the hint about giving it back does not apply.
    await expect(canvas.queryByText(t('portal.unit.inactiveHint'))).not.toBeInTheDocument();
    const approve = canvas.getByRole('button', { name: t('portal.requests.approve') });
    approve.focus();
    await userEvent.keyboard('{Enter}');
    const [first] = canvas.getAllByRole('checkbox');
    await waitFor(() => expect(first).toHaveFocus());
    await expect(
      canvas.getByRole('group', { name: t('portal.field.units') }),
    ).toHaveAccessibleDescription(t('fieldError.unitsInvalid'));

    for (const checkbox of [
      inactive,
      canvas.getByRole('checkbox', { name: /Дорожня.+Західний|Road.+West/ }),
    ]) {
      checkbox.focus();
      await userEvent.keyboard(' ');
    }
    approve.focus();
    await userEvent.keyboard('{Enter}');
    await expect(refuseInactive.mock.calls.map(([, { unitIds }]) => unitIds)).toEqual([
      ['east-road'],
      ['west-road'],
    ]);
  },
};

/** stage1-catalog AC-26: a request can still be rejected. */
export const ApproveUnitsNotLoaded: Story = {
  args: { requests: { status: 'ready', data: [{ ...petro, units: unchecked }] } },
  play: async (context) => {
    onApprove.mockClear();
    await review(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    await expect(canvas.getAllByText(t('portal.field.unitsUnknown'))).toHaveLength(2);
    const approve = canvas.getByRole('button', { name: t('portal.requests.approve') });
    await expect(approve).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(approve);
    await expect(onApprove).not.toHaveBeenCalled();
    await expect(
      canvas.getByRole('button', { name: t('portal.requests.reject') }),
    ).not.toHaveAttribute('aria-disabled');
  },
};

/** AC-39: a platform admin has no city. */
export const ApproveAsPlatformAdmin: Story = {
  args: { me: platformAdmin },
  play: async (context) => {
    await review(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    const role = canvas.getByLabelText(t('portal.field.role'));
    await userEvent.selectOptions(role, 'PLATFORM_ADMIN');
    await expect(canvas.queryByLabelText(t('portal.field.city'))).not.toBeInTheDocument();
    await expect(canvas.queryByRole('checkbox')).not.toBeInTheDocument();
  },
};

const openRejection: Play = async (context) => {
  await review(context);
  const name = texts(context.globals)('portal.requests.reject');
  await userEvent.click(within(context.canvasElement).getByRole('button', { name }));
};

/** AC-36: the reason is optional and is sent as written. */
export const Reject: Story = {
  play: async (context) => {
    onReject.mockClear();
    await openRejection(context);
    const t = texts(context.globals);
    const dialog = within(within(context.canvasElement).getByRole('dialog'));
    await userEvent.type(dialog.getByLabelText(t('portal.requests.reason')), 'Unknown person');
    await userEvent.click(dialog.getByRole('button', { name: t('portal.requests.reject') }));
    await expect(onReject.mock.calls).toEqual([[petro, 'Unknown person']]);
  },
};
export const RejectCancelled: Story = {
  play: async (context) => {
    onReject.mockClear();
    await openRejection(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    const dialog = within(canvas.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: t('common.cancel') }));
    await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: t('portal.requests.reject') })).toHaveFocus();
    await expect(onReject).not.toHaveBeenCalled();
  },
};

/** After signing in again the unfinished decision is still here. */
export const DraftKeptAfterSignIn: Story = {
  args: {
    drafts: {
      [petro.id]: {
        open: true,
        assignment: { role: 'CONTROLLER', cityId: cityA.id, unitIds: [] },
        rejecting: false,
        reason: '',
      },
    },
  },
  play: async ({ canvasElement, globals }) => {
    const role = within(canvasElement).getByLabelText(texts(globals)('portal.field.role'));
    await expect(role).toHaveValue('CONTROLLER');
  },
};

export const Approved: Story = {
  args: {
    requests: { status: 'ready', data: [] },
    notice: { id: 1, kind: 'approved', name: petro.name },
  },
};
export const Rejected: Story = { args: { notice: { id: 1, kind: 'rejected', name: petro.name } } };
function DecidedByAnother(props: Props) {
  const [notice, setNotice] = useState<Props['notice']>();
  return (
    <Stateful
      {...props}
      notice={notice}
      onApprove={({ name }) => Promise.resolve(setNotice({ id: 1, kind: 'conflict', name }))}
    />
  );
}
/** AC-37: the message takes the focus, because the decided request leaves the list. */
export const AlreadyDecided: Story = {
  render: (args) => <DecidedByAnother {...args} />,
  play: async (context) => {
    await review(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: t('portal.requests.approve') }));
    const alert = await canvas.findByRole('alert');
    await expect(alert).toHaveTextContent(t('portal.requests.conflict', { name: petro.name }));
    await waitFor(() => expect(alert).toHaveFocus());
  },
};
export const DecisionForbidden: Story = {
  args: { onApprove: failsWith(403, 'FORBIDDEN') },
  play: async (context) => {
    await review(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: t('portal.requests.approve') }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(t('problem.forbidden'));
  },
};
