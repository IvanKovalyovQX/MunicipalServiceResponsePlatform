import { closedPage, publicPage, ready, TYPED } from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, fn, screen, userEvent, within } from 'storybook/test';
import { ComplaintScreen, type ComplaintScreenProps } from './complaint-screens.tsx';
import { texts, withSession } from './story-kit.tsx';

let t: ReturnType<typeof texts>;
const onJoin = fn<ComplaintScreenProps['onJoin']>();
const inPage = (Story: () => React.JSX.Element) => (
  <MemoryRouter initialEntries={['/complaints/open']}>
    <Story />
  </MemoryRouter>
);
const meta: Meta<ComplaintScreenProps> = {
  title: 'Citizen/Complaint page',
  render: (args) => <ComplaintScreen {...args} />,
  decorators: [withSession({}), inPage],
  args: {
    value: ready(publicPage),
    subscription: ready({ own: false, subscribed: false }),
    onJoin,
  },
  beforeEach: ({ globals }) => {
    t = texts(globals);
    onJoin.mockReset().mockResolvedValue(undefined);
  },
};
export default meta;
type Story = StoryObj<ComplaintScreenProps>;
const main = () => within(screen.getByRole('main'));

/** stage1-complaints AC-71 PRV-01: nothing about the author, the staff or the number. */
export const Guest: Story = {
  decorators: [withSession({ me: null })],
  args: { subscription: null },
  play: async () => {
    await expect(main().getByText(t('complaint.status.OPEN'))).toBeVisible();
    await expect(main().getByText(t('complaint.hiddenText'))).toBeVisible();
    await expect(main().queryByRole('button')).toBeNull();
    await expect(main().getByRole('link', { name: t('complaint.joinGuest') })).toHaveAttribute(
      'href',
      `/sign-in?returnTo=${encodeURIComponent('/complaints/open')}`,
    );
  },
};
/** AC-71 CMP-06 */
export const OtherResident: Story = {
  render: function Page(args) {
    const [subscribed, setSubscribed] = useState(false);
    return (
      <ComplaintScreen
        {...args}
        subscription={ready({ own: false, subscribed })}
        onJoin={async (next) => {
          await onJoin(next);
          setSubscribed(next);
        }}
      />
    );
  },
  play: async () => {
    const button = main().getByRole('button', { name: t('complaint.join') });
    await userEvent.click(button);
    await expect(onJoin).toHaveBeenLastCalledWith(true);
    await expect(main().getByText(t('complaint.joined'))).toBeVisible();
    await expect(button).toHaveAccessibleName(t('complaint.leave'));
    await userEvent.click(button);
    await expect(onJoin).toHaveBeenLastCalledWith(false);
    await expect(button).toHaveAccessibleName(t('complaint.join'));
  },
};
export const Author: Story = {
  args: { subscription: ready({ own: true, subscribed: false }) },
  play: async () => {
    await expect(main().queryByRole('button')).toBeNull();
    await expect(main().getByRole('link', { name: t('complaint.own') })).toHaveAttribute(
      'href',
      '/my-complaints/open',
    );
  },
};
/** HIS-03 HIS-04: with evidence. It cannot be joined any more. */
export const Resolved: Story = {
  args: { value: ready({ ...closedPage, description: TYPED }) },
  play: async () => {
    await expect(main().getByRole('list', { name: t('complaint.evidence') })).toBeVisible();
    await expect(main().getByText(TYPED)).toBeVisible();
    await expect(main().queryByRole('button')).toBeNull();
  },
};
export const ResolvedAndJoined: Story = {
  args: { value: ready(closedPage), subscription: ready({ own: false, subscribed: true }) },
  play: async () => {
    await expect(main().getByRole('button', { name: t('complaint.leave') })).toBeVisible();
  },
};
export const FilesUnavailable: Story = {
  args: { value: ready({ ...closedPage, evidence: [], filesUnavailable: true }) },
  play: async () => {
    await expect(main().getByText(t('complaint.filesUnavailable'))).toBeVisible();
  },
};
export const Loading: Story = { args: { value: { status: 'loading' } } };
const failure = (error: ApiError) => ({ status: 'error' as const, error, retry: () => undefined });
/** AC-71: a rejected and an unknown complaint look the same. */
export const NotFound: Story = {
  args: { value: failure(new ApiError(404, 'NOT_FOUND')) },
  play: async () => {
    await expect(main().getByRole('alert')).toHaveTextContent(t('complaint.notFound'));
    await expect(main().queryByRole('button')).toBeNull();
  },
};
export const LoadingFailed: Story = {
  args: { value: failure(new ApiError(502, 'UPSTREAM_UNAVAILABLE')) },
  play: async () => {
    await expect(main().getByRole('button', { name: t('state.retry') })).toBeVisible();
  },
};
