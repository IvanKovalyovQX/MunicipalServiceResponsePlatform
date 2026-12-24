import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ComponentProps } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import {
  cities,
  cityA,
  failsWith,
  inRouter,
  longName,
  petro,
  platformAdmin,
  portalAdmin,
  texts,
  unavailable,
  units,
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
  parameters: { path: '/requests' },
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
