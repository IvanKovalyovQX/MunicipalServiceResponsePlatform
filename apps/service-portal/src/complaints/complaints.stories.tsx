import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  cityA,
  COMPLAINT_HELP,
  controller,
  executor,
  expectHelp,
  platformAdmin,
  portalAdmin,
} from '../story-kit.tsx';
import {
  address,
  button,
  day,
  entries,
  entry,
  expectNoList,
  fakeServer,
  moment,
  never,
  page,
  Pages,
  press,
  refuse,
  rows,
  setClock,
  setLanguage,
  text as t,
  type FakeServer,
} from './story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Complaints',
  component: Pages,
  parameters: { windows: [[1024, 768]] },
  args: { path: '/complaints' },
  beforeEach: ({ globals }) => {
    setLanguage(globals);
    return setClock().restore;
  },
  afterEach: ({ globals, args }) => expectHelp(globals, COMPLAINT_HELP[(args.me ?? executor).role]),
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: typeof executor; path: string }>;
const prepare = (change?: (server: FakeServer) => void) => () => {
  server = fakeServer();
  change?.(server);
};
const answersWith = (items: ReturnType<typeof entries>, nextCursor: string | null = null) =>
  Promise.resolve({ items, nextCursor, unitsUnavailable: false });
const list = () => screen.findByRole('table', { name: t('queue.title') });
const status = () => page().getByRole('status');
const lastQuery = () => server.port.listComplaints.mock.lastCall?.[0];

/** AC-49 PRT-01 SLA-03 AC-NFR-03 AC-NFR-04 */
export const SixtyEntries: Story = {
  beforeEach: prepare(({ port }) =>
    port.listComplaints.mockImplementation((_filters, cursor) =>
      // The second page repeats one that has moved meanwhile.
      cursor ? answersWith(entries(11, 49)) : answersWith(entries(50), 'next'),
    ),
  ),
  play: async () => {
    const all = await list();
    const [first] = rows(all);
    if (!first) throw new Error('No entries');
    for (const text of [
      ...[t('complaint.pageNumber', { number: 1000 }), t('queue.label.priority')],
      ...[t('complaint.status.OPEN')],
    ]) {
      await expect(within(first).getByText(text)).toBeVisible();
    }
    const priority = within(first).getByText(t('queue.label.priority'));
    await expect(priority.querySelector('svg')).toBeVisible();
    // The dates of the city, where it is already the next day.
    for (const text of [
      t('complaint.submittedOn', { date: day('2026-12-21T12:00:00Z') }),
      t('queue.label.deadline', { date: moment('2027-01-03T22:30:00Z') }),
    ]) {
      await expect(first).toHaveTextContent(text);
    }
    await expect(first).toHaveTextContent(/Покриття доріг|Road surfacing/);
    await expect(first).toHaveTextContent(/вулиця Центральна, 6|Tsentralna Street, 6/);
    await expect(first).toHaveTextContent(/Західний район|West District/);
    await expect(within(all).getAllByText(t('queue.label.priority'))).toHaveLength(1);
    await expect(status()).toHaveTextContent(t('queue.shown', { number: 50 }));
    await press(t('complaint.more'));
    await waitFor(() => expect(rows(all)).toHaveLength(60));
    await expect(status()).toHaveTextContent(t('queue.shown', { number: 60 }));
    const next = t('complaint.pageNumber', { number: 1050 });
    await expect(within(all).getByRole('link', { name: next })).toHaveFocus();
    await expect(page().queryByRole('button', { name: t('complaint.more') })).toBeNull();
  },
};

/** AC-49 spec 4.8: whose it is, and the unit for those who see several. */
export const WhoseAndWhere: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare(({ port }) =>
    port.listComplaints.mockImplementation(() =>
      answersWith([
        entry({ assigned: 'ME', status: 'IN_PROGRESS' }),
        entry({ id: 'b', number: 1025, assigned: 'OTHER', status: 'IN_PROGRESS' }),
        // Moved to a district where the object is not.
        entry({ id: 'c', number: 1026, districtId: 'east', unit: null }),
      ]),
    ),
  ),
  play: async () => {
    const [own, other, moved] = rows(await list());
    await expect(own).toHaveTextContent(t('queue.assigned.ME'));
    await expect(other).toHaveTextContent(t('queue.assigned.OTHER'));
    await expect(own).toHaveTextContent(/Дорожня служба|Road service/);
    await waitFor(() => expect(moved).toHaveTextContent(/Східний|East/));
    await expect(moved).toHaveTextContent(t('queue.log.noUnit'));
  },
};

/** AC-50 PRT-01: the filters stay in the address, also after a complaint was open. */
export const FiltersStay: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare(),
  play: async ({ canvasElement }) => {
    await list();
    const toggle = page().queryByRole('button', { name: t('queue.filter.title') });
    if (toggle && getComputedStyle(toggle.parentElement ?? toggle).display !== 'none') {
      await userEvent.click(toggle);
    }
    await userEvent.selectOptions(page().getByLabelText(t('queue.filter.status')), 'OPEN');
    const districts = page().getByLabelText(t('queue.filter.district'));
    await waitFor(() => expect(within(districts).getAllByRole('option')).toHaveLength(3));
    await userEvent.selectOptions(page().getByLabelText(t('queue.label.priority')), 'true');
    await expect(address.current).toBe('/complaints?status=OPEN&priority=true');
    await waitFor(() => expect(lastQuery()).toBe('status=OPEN&priority=true'));
    const [link] = within(await list()).getAllByRole('link');
    if (link) await userEvent.click(link);
    await userEvent.click(await page().findByRole('link', { name: t('queue.card.back') }));
    await expect(address.current).toBe('/complaints?status=OPEN&priority=true');
    await list();
    await expect(page().getByLabelText(t('queue.filter.status'))).toHaveValue('OPEN');
    await press(t('queue.filter.clear'));
    await expect(address.current).toBe('/complaints');
    await expect(lastQuery()).toBe('');
    await expect(canvasElement.ownerDocument.activeElement).toBe(status());
  },
};

/** AC-50: opened with filters, for example after a reload. */
export const OpenedWithFilters: Story = {
  args: { path: '/complaints?status=CLOSED&from=2026-12-01&mine=true' },
  beforeEach: prepare(),
  play: async () => {
    await list();
    await expect(lastQuery()).toBe('status=CLOSED&from=2026-12-01&mine=true');
    await expect(page().getByLabelText(t('queue.filter.status'))).toHaveValue('CLOSED');
    await expect(page().getByLabelText(t('queue.filter.from'))).toHaveValue('2026-12-01');
    await expect(page().getByLabelText(t('queue.filter.mine'))).toBeChecked();
  },
};

/** spec 4.8 */
export const DatesTheWrongWay: Story = {
  args: { path: '/complaints?from=2026-12-02&to=2026-12-01' },
  beforeEach: prepare(),
  play: async () => {
    const from = await page().findByLabelText(t('queue.filter.from'));
    await expect(from).toHaveAccessibleDescription(t('queue.filter.dates'));
    // AC-NFR-04: read out as well, because the focus may be in the other field.
    await expect(status()).toHaveTextContent(t('queue.filter.dates'));
    await expect(server.port.listComplaints).not.toHaveBeenCalled();
  },
};

/** PRT-01: a browser gives the year of a date digit by digit: 0002, 0020, 0202, 2026. */
export const DateTyped: Story = {
  args: { path: '/complaints?status=CLOSED' },
  beforeEach: prepare(),
  play: async () => {
    await list();
    await press(t('queue.filter.title'));
    const to = page().getByLabelText(t('queue.filter.to'));
    to.focus();
    for (const value of ['0002-12-31', '0020-12-31', '0202-12-31']) {
      await fireEvent.change(to, { target: { value } });
      // Written anew, the field would forget what was typed so far.
      await expect(to).toHaveValue(value);
      await expect(address.current).toBe('/complaints?status=CLOSED');
    }
    await fireEvent.change(to, { target: { value: '2026-12-31' } });
    await waitFor(() => expect(lastQuery()).toBe('status=CLOSED&to=2026-12-31'));
    await expect(to).toHaveValue('2026-12-31');

    // Left with a short year, the field does not show a date that is not used.
    await fireEvent.change(to, { target: { value: '0026-12-31' } });
    await expect(lastQuery()).toBe('status=CLOSED&to=2026-12-31');
    to.blur();
    await waitFor(() => expect(lastQuery()).toBe('status=CLOSED&to=0026-12-31'));

    await press(t('queue.filter.clear'));
    await waitFor(() => expect(to).toHaveValue(''));
  },
};

/** DF-05: a platform admin chooses a city first. */
export const PlatformAdmin: Story = {
  args: { me: platformAdmin },
  beforeEach: prepare(),
  play: async () => {
    await list();
    const district = page().getByLabelText(t('queue.filter.district'));
    await expect(district).toBeDisabled();
    await expect(page().getByText(t('queue.filter.needsCity'))).toBeInTheDocument();
    const city = page().getByLabelText(t('queue.filter.city'));
    await waitFor(() => expect(within(city).getAllByRole('option')).toHaveLength(3));
    await userEvent.selectOptions(city, cityA.id);
    // Its ID is not one that the address accepts, because it is invented.
    await expect(address.current).toBe(`/complaints?cityId=${cityA.id}`);
  },
};

/** AC-NFR-04 AC-NFR-05: every field and a mistake, for which the panel opens by itself. */
export const FiltersOpen: Story = {
  args: { me: portalAdmin, path: '/complaints?from=2026-12-02&to=2026-12-01' },
  beforeEach: prepare(),
  play: async () => {
    const toggle = await button(t('list.filtersSet', { number: 2 }));
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const units = page().getByLabelText(t('queue.filter.unit'));
    await waitFor(() => expect(within(units).getAllByRole('option').length).toBeGreaterThan(2));
    // Otherwise a fifth digit of the year would make the address invalid.
    await expect(page().getByLabelText(t('queue.filter.from'))).toHaveAttribute(
      ...(['max', '9999-12-31'] as const),
    );
  },
};
/** AC-NFR-05: names without a place to break the line. */
export const LongNames: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare(({ port }) => {
    const long = { uk: '0'.repeat(120), en: '0'.repeat(120) };
    port.listComplaints.mockImplementation(() =>
      answersWith([
        entry({
          ...{ isPriority: true, assigned: 'OTHER', category: { id: 'long', name: long } },
          ...{ unit: { id: 'long', name: long, active: false } },
          object: { type: 'BUILDING', title: long, detail: long, districtName: long },
        }),
      ]),
    );
  }),
  play: async () => {
    await expect(await list()).toHaveTextContent('0'.repeat(120));
  },
};

const nothing = prepare(({ port }) =>
  port.listComplaints.mockImplementation(() => answersWith([])),
);
/** AC-51 NFR-06 */
export const Empty: Story = {
  beforeEach: nothing,
  play: async () => {
    await waitFor(() => expect(status()).toHaveTextContent(t('queue.empty')));
    await expectNoList();
    await expect(page().queryByRole('button', { name: t('queue.filter.clear') })).toBeNull();
  },
};
/** AC-51 */
export const NothingMatches: Story = {
  args: { path: '/complaints?status=REJECTED' },
  beforeEach: nothing,
  play: async () => {
    await waitFor(() => expect(status()).toHaveTextContent(t('queue.noMatch')));
    await expectNoList();
    await press(t('queue.filter.clear'));
    await waitFor(() => expect(status()).toHaveTextContent(t('queue.empty')));
  },
};
/** AC-51 AC-48 D-03 */
export const UnroutedEmpty: Story = {
  args: { me: controller, path: '/complaints/unrouted' },
  beforeEach: nothing,
  play: async () => {
    await waitFor(() => expect(status()).toHaveTextContent(t('queue.empty')));
    await expectNoList();
    await expect(page().getByRole('heading', { name: t('queue.unrouted') })).toBeVisible();
    await expect(page().getByText(t('queue.unroutedIntroView'))).toBeVisible();
    await expect(page().queryByText(t('queue.unroutedIntro'))).toBeNull();
    await expect(page().queryByLabelText(t('queue.filter.unit'))).toBeNull();
    await expect(lastQuery()).toBe('unrouted=true');
  },
};
/** Only a portal admin can send these complaints to a unit, so only they are told to. */
export const UnroutedToSend: Story = {
  args: { me: portalAdmin, path: '/complaints/unrouted' },
  beforeEach: nothing,
  play: async () => {
    await expect(await page().findByText(t('queue.unroutedIntro'))).toBeVisible();
    await expect(page().queryByText(t('queue.unroutedIntroView'))).toBeNull();
  },
};
/** The same words as for a controller. */
export const UnroutedAsPlatformAdmin: Story = {
  args: { me: platformAdmin, path: '/complaints/unrouted' },
  beforeEach: nothing,
  play: async () => {
    await expect(await page().findByText(t('queue.unroutedIntroView'))).toBeVisible();
    await expect(page().queryByText(t('queue.unroutedIntro'))).toBeNull();
  },
};
/** AC-51 */
export const Unavailable: Story = {
  beforeEach: prepare(({ port }) =>
    port.listComplaints.mockImplementationOnce(() => refuse(502, 'UPSTREAM_UNAVAILABLE')),
  ),
  play: async () => {
    await expect(await page().findByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expectNoList();
    await press(t('state.retry'));
    await expect(status()).toHaveFocus();
    await expect(await list()).toBeVisible();
  },
};
/** AC-51 */
export const WrongAddress: Story = {
  args: { path: '/complaints?status=DONE' },
  beforeEach: prepare(),
  play: async () => {
    await expect(await page().findByRole('alert')).toHaveTextContent(t('queue.badFilters'));
    await expectNoList();
    await expect(server.port.listComplaints).not.toHaveBeenCalled();
    await press(t('queue.filter.clear'));
    await expect(await list()).toBeVisible();
    await expect(page().getByRole('heading', { level: 1 })).toHaveFocus();
  },
};
export const Loading: Story = {
  beforeEach: prepare(({ port }) => port.listComplaints.mockImplementation(never)),
  play: async () => {
    await expect(status()).toHaveTextContent(t('common.loading'));
    await expectNoList();
  },
};

/** AC-62 T-13: the list changes only when the person asks or comes back. */
export const RefreshedOnRequest: Story = {
  beforeEach: prepare(({ port }) => {
    port.listComplaints.mockImplementation(() => answersWith([entry({ assigned: 'OTHER' })]));
    port.listComplaints.mockImplementationOnce(() => answersWith([entry()]));
  }),
  play: async () => {
    const all = await list();
    await expect(all).not.toHaveTextContent(t('queue.assigned.OTHER'));
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(all).toHaveTextContent(t('queue.assigned.OTHER')));
    await expect(server.port.listComplaints).toHaveBeenCalledTimes(2);
    server.port.listComplaints.mockImplementation(() => answersWith([]));
    await press(t('queue.refresh'));
    await waitFor(() => expect(status()).toHaveTextContent(t('queue.empty')));
    await expect(server.port.listComplaints).toHaveBeenCalledTimes(3);
    server.port.listComplaints.mockImplementation(() => refuse(503, 'SERVICE_UNAVAILABLE'));
    await press(t('queue.refresh'));
    await expect(await page().findByRole('alert')).toHaveTextContent(t('problem.temporary'));
  },
};

/** stage1-moderation AC-54 LIF-10: the mark stands in words beside the status. */
export const Reopened: Story = {
  args: { me: executor },
  beforeEach: prepare(({ port }) =>
    port.listComplaints.mockImplementation(() =>
      answersWith([entry({ reopened: true }), entry({ id: 'b', number: 1025 })]),
    ),
  ),
  play: async () => {
    const [reopened, other] = rows(await list());
    await expect(reopened).toHaveTextContent(t('reopening.mark'));
    await expect(other).not.toHaveTextContent(t('reopening.mark'));
  },
};
