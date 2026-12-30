import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { TYPED } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { executor } from '../story-kit.tsx';
import {
  comment,
  fakeServer,
  form,
  labelOf,
  mine,
  never,
  openForm,
  page,
  Pages,
  session,
  setLanguage,
  text as t,
  waiting,
  type FakeServer,
} from './story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Unfinished actions',
  component: Pages,
  parameters: { windows: [[1024, 768]] },
  beforeEach: ({ globals }) => void setLanguage(globals),
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: StaffMe }>;
const prepare = (card: StaffComplaint, change?: (server: FakeServer) => void) => () => {
  server = fakeServer(card);
  change?.(server);
};
const colleague: StaffMe = { ...executor, id: 'ex-2', name: 'Petro Koval' };
const heading = async () =>
  within(await screen.findByRole('main')).findByRole('heading', { level: 1 });

/** A comment and a ready file in the closing form. */
async function begin() {
  const close = await openForm('close');
  await userEvent.type(comment('close'), TYPED);
  const picker = close.getByLabelText<HTMLInputElement>(t('report.choose'));
  await userEvent.upload(picker, new File(['abc'], 'a.jpg', { type: 'image/jpeg' }));
  await close.findByText(t('report.state.ready'));
}
async function expectAsLeft() {
  await heading();
  await expect(comment('close')).toHaveValue(TYPED);
  await expect(form('close').getByText('a.jpg')).toBeVisible();
  const send = form('close').getByRole('button', { name: labelOf('close') });
  await expect(send).not.toHaveAttribute('aria-disabled');
}
const isWarned = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
const expectNothingStored = async () => {
  for (const storage of [localStorage, sessionStorage]) {
    await expect(JSON.stringify({ ...storage })).not.toContain(TYPED);
  }
};

/** AC-61 B-12: over to the list and back. */
export const AfterTheList: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    await heading();
    await expect(isWarned()).toBe(false);
    await begin();
    await expect(isWarned()).toBe(true);
    await userEvent.click(page().getByRole('link', { name: t('queue.card.back') }));
    const list = await page().findByRole('table', { name: t('queue.title') });
    await userEvent.click(within(list).getByRole('link'));
    await expectAsLeft();
    await expectNothingStored();
    await userEvent.click(form('close').getByRole('button', { name: t('common.cancel') }));
    await expect(isWarned()).toBe(false);
    // Cancelling is not removing: the file is offered again as an earlier one.
    await expect(server.port.deleteMedia).not.toHaveBeenCalled();
  },
};

/** stage1-look-frame AC-08: the menu of a phone, and a window that crosses 1024 px. */
export const BesideTheMenu: Story = {
  parameters: {
    windowSize: { width: 360, height: 640 },
    turns: [
      [1024, 768],
      [360, 640],
      [1280, 800],
    ],
  },
  beforeEach: prepare(mine),
  play: async () => {
    await heading();
    await begin();
    const field = comment('close');
    const toggle = () => screen.getByRole('button', { name: t('portal.menuButton') });
    await userEvent.click(toggle());
    await userEvent.click(toggle());
    await expect(comment('close')).toBe(field);
    await expectAsLeft();
    await userEvent.click(toggle());
    const menu = within(screen.getByRole('navigation', { name: t('portal.menu') }));
    await userEvent.click(menu.getByRole('link', { name: t('queue.title') }));
    const list = await page().findByRole('list', { name: t('queue.title') });
    await userEvent.click(within(list).getByRole('link'));
    await expectAsLeft();
    await expect(server.port.deleteMedia).not.toHaveBeenCalled();
  },
};

/** AC-61 DF-03: the session ends, and the same person signs in again. */
export const AfterSigningInAgain: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    await heading();
    await begin();
    session.signIn(null);
    await waitFor(() => expect(screen.queryByRole('main')).toBeNull());
    await expectNothingStored();
    session.signIn(executor);
    await expectAsLeft();
  },
};

/** AC-61 DF-03: somebody else signs in, and finds nothing. */
export const AnotherPerson: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    await heading();
    await begin();
    // A late answer for the first person must not come back to the second.
    const late = Promise.withResolvers<ReturnType<typeof server.port.item>>();
    server.port.completeUpload.mockImplementationOnce(() => late.promise);
    const picker = form('close').getByLabelText<HTMLInputElement>(t('report.choose'));
    await userEvent.upload(picker, new File(['abc'], 'b.jpg', { type: 'image/jpeg' }));
    await waitFor(() => expect(server.port.completeUpload).toHaveBeenCalledTimes(2));
    session.signIn(null);
    await waitFor(() => expect(screen.queryByRole('main')).toBeNull());
    server.state.card = waiting;
    session.signIn(colleague);
    await heading();
    await expect(screen.queryByRole('form')).toBeNull();
    await expect(page().queryByText('a.jpg')).toBeNull();
    await openForm('reject');
    await expect(comment('reject')).toHaveValue('');
    late.resolve(server.port.item('file-2', 'READY'));
    // The closing form is empty as well.
    server.state.card = mine;
    await userEvent.click(page().getByRole('button', { name: t('queue.refresh') }));
    const close = await openForm('close');
    await expect(comment('close')).toHaveValue('');
    await expect(close.getByText(t('queue.error.noFiles'))).toBeVisible();
    await expect(close.queryByText(/[ab]\.jpg/)).toBeNull();
    // Even the first person starts again now.
    server.state.card = mine;
    session.signIn(executor);
    await heading();
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
  },
};

/** AC-61: an answer that comes after somebody else has signed in is not theirs. */
export const LateAnswer: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const answer = Promise.withResolvers<never>();
    server.port.act.mockImplementationOnce(() => answer.promise);
    await openForm('release');
    await userEvent.type(comment('release'), TYPED);
    const send = form('release').getByRole('button', { name: labelOf('release') });
    await userEvent.click(send);
    await expect(server.port.act).toHaveBeenCalledOnce();
    session.signIn(null);
    await waitFor(() => expect(screen.queryByRole('main')).toBeNull());
    session.signIn(colleague);
    await heading();
    await openForm('release');
    answer.reject(new TypeError('Failed to fetch'));
    // Nothing visible follows, so there is nothing to wait for but time to draw a mistake.
    // `work.spec.ts` proves the same rule without time.
    await new Promise((done) => setTimeout(done, 100));
    await expect(comment('release')).toHaveValue('');
    await expect(page().queryByRole('alert')).toBeNull();
  },
};

/** AC-61: left while it was on its way. */
export const StillSending: Story = {
  beforeEach: prepare(mine, ({ port }) => port.act.mockImplementation(never)),
  play: async () => {
    await openForm('release');
    await userEvent.dblClick(form('release').getByRole('button', { name: labelOf('release') }));
    await expect(form('release').getByRole('status')).toHaveTextContent(t('queue.sending'));
    await userEvent.click(page().getByRole('link', { name: t('queue.card.back') }));
    const list = await page().findByRole('table', { name: t('queue.title') });
    await userEvent.click(within(list).getByRole('link'));
    await heading();
    const send = form('release').getByRole('button', { name: t('queue.sending') });
    await expect(send).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(send);
    await expect(server.port.act).toHaveBeenCalledOnce();
  },
};
