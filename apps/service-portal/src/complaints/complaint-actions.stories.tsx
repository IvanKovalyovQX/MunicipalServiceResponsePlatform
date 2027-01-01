import type { StaffActionResult, StaffComplaint, StaffMe } from '@msrp/contracts';
import { lights, roads, TYPED } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, screen, userEvent, waitFor, within } from 'storybook/test';
import { portalAdmin } from '../story-kit.tsx';
import type { FormAction } from './action-form.ts';
import {
  comment,
  fakeServer,
  form,
  ID,
  labelOf,
  lost,
  mine,
  never,
  openForm,
  page,
  Pages,
  press,
  refuse,
  sendForm,
  setLanguage,
  text as t,
  theirs,
  unrouted,
  waiting,
  type FakeServer,
} from './story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Complaint actions',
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
const done = (key: 'take' | FormAction) => page().findByText(t(`queue.done.${key}`));
/** The result is said, and has the focus because the button is gone. */
const isDone = async (key: 'take' | FormAction) => {
  const result = await done(key);
  await waitFor(() => expect(result).toHaveFocus());
};
const alert = () => page().findByRole('alert');
/** The next action is saved, and the complaint is then as given. */
const saves = (next: StaffComplaint | null) =>
  server.port.act.mockImplementationOnce((id) => {
    server.state.card = next;
    return Promise.resolve({ id, status: next?.status ?? 'OPEN', version: next?.version ?? 9 });
  });

/** LIF-04 AC-NFR-03 AC-NFR-04 */
export const Take: Story = {
  beforeEach: prepare(waiting),
  play: async () => {
    const answer = Promise.withResolvers<StaffActionResult>();
    server.port.act.mockImplementationOnce(() => answer.promise);
    await userEvent.dblClick(await page().findByRole('button', { name: labelOf('take') }));
    server.state.card = mine;
    answer.resolve({ id: ID, status: 'IN_PROGRESS', version: 2 });
    await isDone('take');
    await expect(server.port.act).toHaveBeenCalledOnce();
    await expect(server.port.act).toHaveBeenCalledWith(ID, 'take', { version: 1 });
    await expect(await page().findByText(t('queue.assigned.ME'))).toBeVisible();
    await expect(page().getByRole('button', { name: labelOf('close') })).toBeVisible();
  },
};

/** AC-54 LIF-04 B-12 */
export const TakenByAColleague: Story = {
  beforeEach: prepare(waiting),
  play: async () => {
    server.port.act.mockImplementationOnce(() => {
      server.state.card = theirs;
      return refuse(409, 'VERSION_CONFLICT');
    });
    await press(labelOf('take'));
    await expect(await alert()).toHaveTextContent(t('queue.alreadyTaken'));
    const news = await alert();
    await waitFor(() => expect(news).toHaveFocus());
    await expect(await page().findByText('Petro Koval', { selector: 'dd' })).toBeVisible();
    for (const action of ['take', 'transfer', 'reject'] as const) {
      await expect(page().queryByRole('button', { name: labelOf(action) })).toBeNull();
    }
  },
};

/** AC-60: the answer is lost, but the card tells that it was saved. */
export const TakeWithoutAnswer: Story = {
  beforeEach: prepare(waiting),
  play: async () => {
    server.port.act.mockImplementationOnce(() => {
      server.state.card = mine;
      return lost();
    });
    await press(labelOf('take'));
    await expect(await done('take')).toBeVisible();
    await expect(page().queryByRole('alert')).toBeNull();
  },
};
export const TakeNotSaved: Story = {
  beforeEach: prepare(waiting),
  play: async () => {
    server.port.act.mockImplementationOnce(lost);
    await press(labelOf('take'));
    await expect(await alert()).toHaveTextContent(t('queue.unconfirmed'));
    await expect(page().getByRole('button', { name: labelOf('take') })).toBeVisible();
  },
};

/** AC-55 B-12: an administrator has returned it while a comment was being typed. */
export const ReturnedMeanwhile: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    await openForm('release');
    await userEvent.type(comment('release'), TYPED);
    server.port.act.mockImplementationOnce(() => {
      server.state.card = { ...waiting, version: 3 };
      return refuse(409, 'VERSION_CONFLICT');
    });
    await sendForm('release');
    await expect(await alert()).toHaveTextContent(t('queue.changed'));
    await expect(await page().findByRole('button', { name: labelOf('take') })).toBeVisible();
    await expect(comment('release')).toHaveValue(TYPED);
    const send = form('release').getByRole('button', { name: labelOf('release') });
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(send);
    await expect(server.port.act).toHaveBeenCalledOnce();
    await userEvent.click(form('release').getByRole('button', { name: t('common.cancel') }));
    await expect(screen.queryByRole('form')).toBeNull();
    // The button that opened it is gone as well, and so is the message, which was in the form.
    await expect(page().getByRole('heading', { level: 1 })).toHaveFocus();
  },
};
/** AC-55: or has sent it to another unit. */
export const MovedMeanwhile: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    await openForm('release');
    await userEvent.type(comment('release'), TYPED);
    server.port.act.mockImplementationOnce(() => {
      server.state.card = null;
      return refuse(404, 'NOT_FOUND');
    });
    await sendForm('release');
    await expect(await page().findByText(t('queue.card.notFound'))).toBeVisible();
    await expect(page().getByRole('heading', { name: t('queue.unsent') })).toBeVisible();
    await expect(page().getByText(TYPED)).toBeVisible();
    await expect(page().queryByRole('textbox')).toBeNull();
    await expect(page().getByRole('link', { name: t('queue.card.back') })).toBeVisible();
  },
};

/** AC-56 LIF-07 B-7 B-9 AC-NFR-03 */
export const Reject: Story = {
  beforeEach: prepare(waiting),
  play: async () => {
    const reject = await openForm('reject');
    await sendForm('reject');
    const reason = await reject.findByLabelText(t('queue.form.reason'));
    await expect(reason).toHaveAccessibleDescription(t('queue.error.reason'));
    await expect(reason).toHaveFocus();
    await expect(comment('reject')).toHaveAccessibleDescription(
      `${t('queue.form.residentHint')} ${t('queue.error.comment')}`,
    );
    await userEvent.selectOptions(reason, 'SPAM');
    await userEvent.type(comment('reject'), TYPED);
    await sendForm('reject');
    await expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(
      t('queue.confirmReject.text'),
    );
    const asked = () => within(screen.getByRole('alertdialog'));
    await userEvent.click(asked().getByRole('button', { name: t('common.cancel') }));
    await expect(screen.queryByRole('alertdialog')).toBeNull();
    await expect(server.port.act).not.toHaveBeenCalled();
    await expect(comment('reject')).toHaveValue(TYPED);
    await expect(form('reject').getByRole('button', { name: labelOf('reject') })).toHaveFocus();
    await sendForm('reject');
    void fireEvent(screen.getByRole('alertdialog'), new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await expect(form('reject').getByRole('button', { name: labelOf('reject') })).toHaveFocus();
    await expect(server.port.act).not.toHaveBeenCalled();
    await sendForm('reject');
    saves({
      ...{ ...waiting, version: 2, status: 'REJECTED', actions: [] },
      rejection: { reason: { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } }, comment: '444 / 4' },
    });
    await userEvent.dblClick(asked().getByRole('button', { name: labelOf('reject') }));
    await isDone('reject');
    await expect(server.port.act).toHaveBeenCalledOnce();
    await expect(server.port.act).toHaveBeenCalledWith(ID, 'reject', {
      ...{ version: 1, reason: 'SPAM', comment: TYPED },
    });
    await expect(await page().findByText(/Спам|Spam/)).toBeVisible();
    await expect(page().getByText('444 / 4')).toBeVisible();
    await expect(page().queryByRole('button', { name: labelOf('reject') })).toBeNull();
  },
};

/** AC-56 AC-NFR-04: the window says that the request is on its way. */
export const Rejecting: Story = {
  beforeEach: prepare(waiting, ({ port }) => port.act.mockImplementation(never)),
  play: async () => {
    const reject = await openForm('reject');
    await userEvent.selectOptions(await reject.findByLabelText(t('queue.form.reason')), 'SPAM');
    await userEvent.type(comment('reject'), TYPED);
    await sendForm('reject');
    const asked = within(screen.getByRole('alertdialog'));
    await userEvent.dblClick(asked.getByRole('button', { name: labelOf('reject') }));
    await expect(server.port.act).toHaveBeenCalledOnce();
    await expect(asked.getByRole('status')).toHaveTextContent(t('queue.sending'));
    await userEvent.click(asked.getByRole('button', { name: t('common.cancel') }));
    await expect(screen.getByRole('alertdialog')).toBeVisible();
  },
};

/** AC-57 LIF-08 D-03: an unrouted one, first without a unit for it. */
export const SendToAUnit: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare(unrouted),
  play: async () => {
    const route = await openForm('route');
    const category = await route.findByLabelText(t('queue.form.category'));
    await expect(category).toHaveValue(roads.id);
    // Disabled categories are not offered.
    await expect(within(category).getAllByRole('option')).toHaveLength(2);
    await userEvent.type(comment('route'), TYPED);
    server.port.act.mockImplementationOnce(() =>
      refuse(409, 'CONFLICT', { errors: [{ field: 'districtId', reason: 'NO_DEPARTMENT' }] }),
    );
    await sendForm('route');
    const district = route.getByLabelText(t('queue.form.district'));
    await waitFor(() => expect(district).toHaveFocus());
    await expect(district).toHaveAccessibleDescription(t('queue.error.noDepartment'));
    await expect(comment('route')).toHaveValue(TYPED);
    saves({ ...waiting, version: 2, actions: ['transfer', 'reject'] });
    await userEvent.dblClick(route.getByRole('button', { name: labelOf('route') }));
    await isDone('transfer');
    await expect(server.port.act).toHaveBeenCalledTimes(2);
    await expect(server.port.act).toHaveBeenLastCalledWith(ID, 'transfer', {
      ...{ version: 1, categoryId: roads.id, districtId: 'west', comment: TYPED },
    });
    await expect(await page().findByRole('button', { name: labelOf('transfer') })).toBeVisible();
  },
};
/** AC-57: then it belongs to somebody else. */
export const TransferAway: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const transfer = await openForm('transfer');
    await userEvent.type(comment('transfer'), TYPED);
    const category = await transfer.findByLabelText(t('queue.form.category'));
    await sendForm('transfer');
    await expect(category).toHaveAccessibleDescription(t('queue.error.unchanged'));
    await userEvent.selectOptions(category, lights.id);
    saves(null);
    await sendForm('transfer');
    await isDone('transfer');
    await expect(await page().findByText(t('queue.card.notFound'))).toBeVisible();
    await expect(page().getByRole('link', { name: t('queue.card.back') })).toBeVisible();
  },
};
/** Also stage3-disabled-city AC-07 (the transfer only). */
export const TransferInASwitchedOffCity: Story = {
  beforeEach: prepare(mine, ({ port }) => {
    port.listCities.mockImplementation(() => Promise.resolve([]));
    port.listCategories.mockImplementation(() => refuse(404, 'NOT_FOUND'));
    port.listDistricts.mockImplementation(() => refuse(404, 'NOT_FOUND'));
  }),
  play: async () => {
    const transfer = await openForm('transfer');
    await expect(await transfer.findByText(t('queue.error.cityOff'))).toBeVisible();
    await userEvent.type(comment('transfer'), TYPED);
    await sendForm('transfer');
    await expect(server.port.act).not.toHaveBeenCalled();
  },
};

/** AC-57 spec 4.10: the category was disabled meanwhile. The field says what will be sent. */
export const CategoryGone: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const transfer = await openForm('transfer');
    const category = await transfer.findByLabelText(t('queue.form.category'));
    await userEvent.selectOptions(category, lights.id);
    await userEvent.type(comment('transfer'), TYPED);
    server.port.act.mockImplementationOnce(() => {
      server.port.listCategories.mockImplementation(() => Promise.resolve([roads]));
      return refuse(422, 'CATEGORY_DISABLED');
    });
    await sendForm('transfer');
    await waitFor(() => expect(within(category).getAllByRole('option')).toHaveLength(1));
    await expect(category).toHaveAccessibleDescription(t('queue.error.categoryGone'));
    await expect(category).toHaveValue(roads.id);
    // The present place again, so there is nothing to send: not the old choice in secret.
    await sendForm('transfer');
    await expect(category).toHaveAccessibleDescription(t('queue.error.unchanged'));
    await expect(server.port.act).toHaveBeenCalledOnce();
  },
};
/** spec 4.10: both choices disappeared while the form was closed, and the person is told. */
export const ChoicesGone: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare({ ...waiting, actions: ['transfer', 'reject'] }),
  play: async () => {
    const transfer = await openForm('transfer');
    const category = await transfer.findByLabelText(t('queue.form.category'));
    await userEvent.selectOptions(category, lights.id);
    await userEvent.selectOptions(transfer.getByLabelText(t('queue.form.district')), 'east');
    const toggle = { name: labelOf('transfer'), expanded: true };
    await userEvent.click(page().getByRole('button', toggle));
    await waitFor(() => expect(page().queryByLabelText(t('queue.form.district'))).toBeNull());
    const districts = await server.port.listDistricts('city');
    server.port.listCategories.mockImplementation(() => Promise.resolve([roads]));
    server.port.listDistricts.mockImplementation(() =>
      Promise.resolve(districts.filter(({ id }) => id !== 'east')),
    );
    const again = await openForm('transfer');
    await waitFor(() =>
      expect(again.getByLabelText(t('queue.form.category'))).toHaveAccessibleDescription(
        t('queue.error.categoryGone'),
      ),
    );
    const district = again.getByLabelText(t('queue.form.district'));
    await expect(district).toHaveAccessibleDescription(t('queue.error.unchanged'));
    await expect(district).toHaveValue(waiting.districtId);
  },
};
/** AC-55 B-12: a colleague's transfer is not undone by a field that nobody touched. */
export const MovedToAnotherDistrict: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare({ ...waiting, actions: ['transfer', 'reject'] }),
  play: async () => {
    const transfer = await openForm('transfer');
    await userEvent.selectOptions(
      await transfer.findByLabelText(t('queue.form.category')),
      lights.id,
    );
    // There and back again is no choice either.
    await userEvent.selectOptions(transfer.getByLabelText(t('queue.form.district')), 'east');
    await userEvent.selectOptions(transfer.getByLabelText(t('queue.form.district')), 'west');
    await userEvent.type(comment('transfer'), TYPED);
    server.port.act.mockImplementationOnce(() => {
      const actions: StaffComplaint['actions'] = ['transfer', 'reject'];
      server.state.card = { ...waiting, version: 2, districtId: 'east', actions };
      return refuse(409, 'VERSION_CONFLICT');
    });
    await sendForm('transfer');
    await expect(await alert()).toHaveTextContent(t('queue.changed'));
    const district = transfer.getByLabelText(t('queue.form.district'));
    await waitFor(() => expect(district).toHaveValue('east'));
    await sendForm('transfer');
    await waitFor(() => expect(server.port.act).toHaveBeenCalledTimes(2));
    await expect(server.port.act).toHaveBeenLastCalledWith(ID, 'transfer', {
      ...{ version: 2, categoryId: lights.id, districtId: 'east', comment: TYPED },
    });
  },
};
/** B-12: it changed behind the open window, so the version is the one the person was asked about. */
export const ChangedBehindTheWindow: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare({ ...waiting, actions: ['transfer', 'reject'] }),
  play: async () => {
    const reject = await openForm('reject');
    await userEvent.selectOptions(await reject.findByLabelText(t('queue.form.reason')), 'SPAM');
    await userEvent.type(comment('reject'), TYPED);
    await sendForm('reject');
    server.state.card = { ...theirs, version: 2, actions: ['release', 'transfer', 'reject'] };
    window.dispatchEvent(new Event('focus'));
    await screen.findByText('Petro Koval', { selector: 'dd' });
    server.port.act.mockImplementationOnce(() => refuse(409, 'VERSION_CONFLICT'));
    const asked = within(screen.getByRole('alertdialog'));
    await userEvent.click(asked.getByRole('button', { name: labelOf('reject') }));
    await expect(server.port.act.mock.lastCall?.[2]).toMatchObject({ version: 1 });
    await expect(await alert()).toHaveTextContent(t('queue.changed'));
    await expect(screen.queryByRole('alertdialog')).toBeNull();
  },
};
/** AC-61: the session ended. The page for signing in says so, and the form is as it was. */
export const SessionEnded: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    await openForm('release');
    await userEvent.type(comment('release'), TYPED);
    server.port.act.mockImplementationOnce(() => refuse(401, 'UNAUTHENTICATED'));
    await sendForm('release');
    const send = await form('release').findByRole('button', { name: labelOf('release') });
    await expect(send).not.toHaveAttribute('aria-busy', 'true');
    await expect(server.port.act).toHaveBeenCalledOnce();
    await expect(page().queryByRole('alert')).toBeNull();
    await expect(comment('release')).toHaveValue(TYPED);
  },
};
/** AC-NFR-04 AC-NFR-05: the forms with every mistake, for the checks of the runner. */
export const RejectMistakes: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const reject = await openForm('reject');
    await reject.findByLabelText(t('queue.form.reason'));
    await sendForm('reject');
    await expect(reject.getByText(t('queue.error.reason'))).toBeVisible();
    await expect(reject.getByText(t('queue.error.comment'))).toBeVisible();
  },
};
export const TransferMistakes: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    const transfer = await openForm('transfer');
    await transfer.findByLabelText(t('queue.form.category'));
    await sendForm('transfer');
    await expect(transfer.getByText(t('queue.error.unchanged'))).toBeVisible();
    await expect(transfer.getByText(t('queue.error.comment'))).toBeVisible();
  },
};

/** spec 4.8: an administrator has to say why, an executor may. */
export const AdministratorReturns: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare({ ...theirs, actions: ['release', 'transfer', 'reject'] }),
  play: async () => {
    await openForm('release');
    await sendForm('release');
    await expect(comment('release')).toHaveFocus();
    await expect(comment('release')).toHaveAccessibleDescription(
      `${t('queue.form.staffHint')} ${t('queue.error.comment')}`,
    );
    await expect(server.port.act).not.toHaveBeenCalled();
    // One form at a time, and what was typed is still there.
    await userEvent.type(comment('release'), TYPED);
    await openForm('reject');
    await expect(screen.getAllByRole('form')).toHaveLength(1);
    await openForm('release');
    await expect(comment('release')).toHaveValue(TYPED);
    await userEvent.click(form('release').getByRole('button', { name: t('common.cancel') }));
    await expect(page().getByRole('button', { name: labelOf('release') })).toHaveFocus();
    await openForm('release');
    await expect(comment('release')).toHaveValue('');
  },
};
export const NoLongerAllowed: Story = {
  beforeEach: prepare(mine),
  play: async () => {
    await openForm('release');
    server.port.act.mockImplementationOnce(() => refuse(403, 'FORBIDDEN'));
    await sendForm('release');
    await expect(await alert()).toHaveTextContent(t('queue.notAllowed'));
    await expect(server.port.act).toHaveBeenCalledOnce();
  },
};

/**
 * AC-60 CMP-09 DF-01: the request is saved and its answer is lost. The same form is sent again with
 * the version it had first, whatever the complaint is by then.
 */
const repeats = (
  action: 'release' | 'transfer' | 'reject',
  after: StaffComplaint | null,
): Story => ({
  beforeEach: prepare(mine),
  play: async () => {
    const opened = await openForm(action);
    await userEvent.type(comment(action), TYPED);
    if (action === 'transfer') {
      const category = await opened.findByLabelText(t('queue.form.category'));
      await userEvent.selectOptions(category, lights.id);
    }
    if (action === 'reject') {
      await userEvent.selectOptions(await opened.findByLabelText(t('queue.form.reason')), 'SPAM');
    }
    const send = async () => {
      await sendForm(action);
      if (action !== 'reject') return;
      const asked = within(screen.getByRole('alertdialog'));
      await userEvent.click(asked.getByRole('button', { name: labelOf(action) }));
    };
    server.port.act.mockImplementationOnce(() => {
      server.state.card = after;
      return lost();
    });
    await send();
    await waitFor(() => expect(server.port.getComplaint).toHaveBeenCalledTimes(2));
    if (!after) await page().findByText(t('queue.card.notFound'));
    // Each piece of news once: whether the complaint is still there, and what became of the action.
    const news = [...(after ? [] : [t('queue.card.notFound')]), t('queue.unconfirmed')];
    await waitFor(() =>
      expect(
        page()
          .getAllByRole('alert')
          .map((it) => it.textContent),
      ).toEqual(news),
    );
    await expect(comment(action)).toHaveValue(TYPED);
    saves(after);
    await send();
    await expect(await done(action)).toBeVisible();
    const [first, second] = server.port.act.mock.calls;
    await expect(second).toEqual(first);
    await expect(first?.[2]).toMatchObject({ version: 2 });
    await expect(screen.queryByRole('form')).toBeNull();
    await expect(page().queryByText(t('queue.unconfirmed'))).toBeNull();
    if (after) await expect(page().queryByRole('alert')).toBeNull();
  },
});
export const ReleaseWithoutAnswer = repeats('release', { ...waiting, version: 3 });
export const RejectWithoutAnswer = repeats('reject', {
  ...{ ...mine, version: 3, status: 'REJECTED', actions: [] },
});
export const TransferWithoutAnswer = repeats('transfer', null);
/** The unit of this person also handles the new category. */
export const TransferWithinAUnitWithoutAnswer = repeats('transfer', {
  ...{ ...waiting, version: 3, category: { id: lights.id, name: lights.name } },
});
