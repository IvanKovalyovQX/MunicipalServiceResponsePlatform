import type { ComplaintHistoryItem, GeoObject, OwnComplaintItem } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import type { Loadable } from '../app/loadable.tsx';
import { buttonClass } from '../button.tsx';
import { ApiError } from '../http.ts';
import { ObjectWindow } from '../objects/object-window.tsx';
import { house, languageOf, long, park, section, type Language } from '../objects/story-data.ts';
import { ComplaintHistory, OwnComplaints } from './complaint-lists.tsx';
import { MediaGallery } from './media-gallery.tsx';
import { ObjectComplaints, SignInToSee } from './object-complaints.tsx';
import type { Paged } from './paged.ts';
import {
  closed,
  inProgress,
  open,
  ownItem,
  page,
  photo,
  ready,
  rejectedItem,
  TYPED,
  UNBROKEN,
  video,
} from './story-data.ts';

let language: Language;
const t = (...args: Parameters<Language['t']>) => language.t(...args);
const askedForEvidence = fn();
const retry = fn();

interface Args {
  readonly history: Loadable<Paged<ComplaintHistoryItem>>;
  readonly mine: Loadable<Paged<OwnComplaintItem>>;
  readonly guest?: boolean;
  readonly hidden?: boolean;
  readonly nearby?: readonly GeoObject[];
  /** This entry of the history is of the reader, and has a second link. */
  readonly ownId?: string;
}
function Evidence({ id }: { id: string }) {
  const { t: translate } = useTranslation();
  askedForEvidence(id);
  return <MediaGallery label={translate('complaint.evidence')} files={[photo(), video]} />;
}
function Window({ history, mine, guest, hidden, nearby = [], ownId }: Args) {
  const { t: translate } = useTranslation();
  return (
    <ObjectWindow
      object={ready({ ...house, status: hidden ? 'HIDDEN' : 'ACTIVE' })}
      nearby={ready(nearby)}
      nearbyLink={(_item, content) => <a href="#near">{content}</a>}
      submitLink={
        <a className={buttonClass()} href="#report">
          {translate('complaint.submit')}
        </a>
      }
      signIn={
        guest && (
          <a className={buttonClass('secondary')} href="#sign-in">
            {translate('auth.signIn')}
          </a>
        )
      }
      complaints={
        <ObjectComplaints
          history={
            <ComplaintHistory
              value={history}
              link={({ id }, content) => <a href={`#${id}`}>{content}</a>}
              evidence={({ id }) => <Evidence id={id} />}
              ownLink={({ id }) => id === ownId && <a href="#own">{translate('complaint.own')}</a>}
            />
          }
          mine={
            guest ? (
              <SignInToSee signIn={<a href="#sign-in">{translate('auth.signIn')}</a>} />
            ) : (
              <OwnComplaints
                cards
                value={mine}
                empty={translate('complaint.mineEmptyObject')}
                link={({ id }, content) => <a href={`#${id}`}>{content}</a>}
              />
            )
          }
        />
      }
      onClose={() => undefined}
    />
  );
}

const none = ready(page([]));
const meta: Meta<Args> = {
  title: 'UI/Object complaints',
  render: (args) => <Window {...args} />,
  args: { history: ready(page([closed, inProgress, open])), mine: ready(page([ownItem])) },
  beforeEach: ({ globals }) => {
    language = languageOf(globals);
    askedForEvidence.mockClear();
    retry.mockClear();
  },
};
export default meta;
type Story = StoryObj<Args>;

const dialog = () => within(screen.getByRole('dialog'));
const tab = (name: 'history' | 'mine') =>
  dialog().getByRole('tab', { name: t(`complaint.${name}`) });

/** stage1-complaints AC-58 HIS-02 HIS-04: resolved first, nothing private, evidence on demand. */
export const BothGroups: Story = {
  parameters: { forced: true },
  play: async () => {
    await expect(dialog().getByRole('link', { name: t('complaint.submit') })).toBeVisible();
    await expect(tab('history')).toHaveAttribute('aria-selected', 'true');
    // The chosen tab is bold, and still both stand on one line, whichever is chosen.
    for (const chosen of ['mine', 'history'] as const) {
      await userEvent.click(tab(chosen));
      await expect(tab('mine').offsetTop).toBe(tab('history').offsetTop);
    }
    const lists = dialog()
      .getAllByRole('list')
      .map((list) => list.getAttribute('aria-label'));
    await expect(lists).toEqual([t('complaint.resolved'), t('complaint.active')]);
    const resolved = within(dialog().getByRole('list', { name: t('complaint.resolved') }));
    const entry = resolved.getByRole('listitem');
    // The city's day, although the time is still that of the day before in UTC.
    const [submitted, solved] =
      language.locale === 'en'
        ? ['21 December 2026', '23 December 2026']
        : ['21 грудня 2026 р.', '23 грудня 2026 р.'];
    await expect(entry).toHaveTextContent(t('complaint.submittedOn', { date: submitted }));
    await expect(entry).toHaveTextContent(t('complaint.resolvedOn', { date: solved }));
    await expect(entry).toHaveTextContent(t('complaint.status.CLOSED'));
    await expect(entry).toHaveTextContent(t('complaint.hiddenText'));
    const active = within(dialog().getByRole('list', { name: t('complaint.active') }));
    await expect(active.getAllByRole('listitem')).toHaveLength(2);

    await expect(askedForEvidence).not.toHaveBeenCalled();
    const button = resolved.getByRole('button', { name: t('complaint.showEvidence') });
    await expect(
      dialog().getAllByRole('button', { name: t('complaint.showEvidence') }),
    ).toHaveLength(1);
    await userEvent.click(button);
    await expect(askedForEvidence).toHaveBeenCalledWith('closed');
    await expect(
      resolved.getByRole('img', { name: t('complaint.photo', { number: 1, total: 1 }) }),
    ).toBeVisible();
    const film = resolved.getByLabelText(t('complaint.video'));
    await expect(film).toHaveProperty('controls', true);
    await expect(film).toHaveProperty('autoplay', false);
    await expect(button).toHaveAttribute('aria-expanded', 'true');
  },
};

export const PublicText: Story = {
  args: {
    history: ready(
      page([
        { ...open, description: TYPED },
        { ...inProgress, description: UNBROKEN },
      ]),
    ),
  },
  play: async () => {
    await expect(dialog().getByText(TYPED)).toBeVisible();
    await expect(dialog().queryByText(t('complaint.hiddenText'))).toBeNull();
  },
};

/** AC-59 HIS-05 */
export const EmptyHistory: Story = {
  args: { history: none, mine: none },
  play: async () => {
    await expect(dialog().getByText(t('complaint.historyEmpty'))).toBeVisible();
    await userEvent.click(tab('mine'));
    await expect(dialog().getByText(t('complaint.mineEmptyObject'))).toBeVisible();
  },
};

/** AC-59 AC-NFR-05: arrows, Home and End, and one tab stop. */
export const MyComplaints: Story = {
  args: { mine: ready(page([ownItem, rejectedItem])) },
  play: async () => {
    tab('history').focus();
    for (const [key, name] of [
      ['{ArrowRight}', 'mine'],
      ['{ArrowRight}', 'history'],
      ['{ArrowLeft}', 'mine'],
      ['{Home}', 'history'],
      ['{End}', 'mine'],
    ] as const) {
      await userEvent.keyboard(key);
      await expect(tab(name)).toHaveFocus();
      await expect(tab(name)).toHaveAttribute('aria-selected', 'true');
    }
    await expect(tab('history')).toHaveAttribute('tabindex', '-1');
    const entries = within(dialog().getByRole('list', { name: t('complaint.mine') })).getAllByRole(
      'listitem',
    );
    await expect(entries).toHaveLength(2);
    await expect(entries[0]).toHaveTextContent(t('complaint.pageNumber', { number: 1024 }));
    await expect(entries[1]).toHaveTextContent(
      t('complaint.rejectionReason', {
        reason: rejectedItem.rejection!.reason.name[language.locale],
      }),
    );
  },
};

/** AC-59 DF-01 */
export const Guest: Story = {
  args: { guest: true },
  play: async () => {
    await userEvent.click(tab('mine'));
    await expect(dialog().getByText(t('complaint.mineGuest'))).toBeVisible();
    const content = within(dialog().getByRole('tabpanel'));
    const signIn = content.getByRole('link', { name: t('auth.signIn') });
    await expect(signIn).toBeVisible();
    // stage1-look-complaints AC-NFR-01: the colour of every link.
    await expect(getComputedStyle(signIn).color).toBe('rgb(11, 92, 102)');
  },
};

/** AC-59: a hidden object keeps its history and takes no new complaints. */
export const HiddenObject: Story = {
  args: { hidden: true },
  play: async () => {
    await expect(dialog().getByText(t('object.hidden'))).toBeVisible();
    await expect(dialog().getAllByRole('tab')).toHaveLength(2);
    await expect(dialog().getByRole('list', { name: t('complaint.resolved') })).toBeVisible();
    await expect(dialog().queryByRole('link', { name: t('complaint.submit') })).toBeNull();
  },
};

export const Loading: Story = {
  args: { history: { status: 'loading' } },
  play: async () => {
    await expect(dialog().getByText(t('complaint.loading'))).toBeVisible();
  },
};

/** AC-59 */
export const LoadingFailed: Story = {
  args: { history: { status: 'error', error: new ApiError(502, undefined), retry } },
  play: async () => {
    await expect(dialog().getByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await userEvent.click(dialog().getByRole('button', { name: t('state.retry') }));
    await expect(retry).toHaveBeenCalledOnce();
  },
};

const many = Array.from({ length: 60 }, (_, index) => ({ ...open, id: `n${index}` }));
/** AC-59: 50, then 60. The focus goes on with the first new entry. */
export const ShowMore: Story = {
  // stage1-look-object AC-07: a second link in an entry before does not move the focus to an old one.
  args: { ownId: 'n0' },
  render: function Pages(args) {
    const [count, setCount] = useState(50);
    const more = { hasMore: count < 60, onMore: () => setCount(60) };
    return <Window {...args} history={ready(page(many.slice(0, count), more))} />;
  },
  play: async () => {
    const entries = () =>
      within(dialog().getByRole('list', { name: t('complaint.active') })).getAllByRole('listitem');
    await expect(entries()).toHaveLength(50);
    await expect(dialog().getByText(t('search.shownMore', { number: 50 }))).toBeVisible();
    await userEvent.click(dialog().getByRole('button', { name: t('complaint.more') }));
    await expect(entries()).toHaveLength(60);
    await expect(dialog().getByText(t('search.shown', { number: 60 }))).toBeVisible();
    await waitFor(() => expect(within(entries()[50]!).getByRole('link')).toHaveFocus());
  },
};

const boxOf = (element: Element) => element.getBoundingClientRect();
/** stage1-look-object AC-07: with the keyboard the button stays in sight, with a tap nothing moves. */
export const ShowMoreInSight: Story = {
  parameters: { windowSize: { width: 360, height: 480 } },
  render: function Pages(args) {
    const [count, setCount] = useState(20);
    const more = { hasMore: count < 60, onMore: () => setCount(count + 20) };
    return <Window {...args} history={ready(page(many.slice(0, count), more))} />;
  },
  play: async () => {
    const root = screen.getByRole('dialog');
    const button = () => dialog().getByRole('button', { name: t('complaint.more') });
    button().scrollIntoView({ block: 'center' });
    const before = root.scrollTop;
    await userEvent.click(button());
    await expect(dialog().getByText(t('search.shownMore', { number: 40 }))).toBeInTheDocument();
    await expect(root.scrollTop).toBe(before);
    await expect(boxOf(button()).top).toBeGreaterThan(innerHeight);
    button().focus();
    root.scrollTo(0, before);
    await userEvent.keyboard('{Enter}');
    const link = await waitFor(() => {
      const entries = dialog().getAllByRole('listitem').slice(0, 60);
      return within(entries[40]!).getByRole('link');
    });
    await waitFor(() => expect(link).toHaveFocus());
    await expect(boxOf(link).top).toBeGreaterThanOrEqual(boxOf(root).top);
    await expect(boxOf(link).bottom).toBeLessThanOrEqual(innerHeight);
  },
};
/** AC-07: the same with a page after the next one: the button is still there. */
export const ShowMoreByKeyboard: Story = {
  ...ShowMoreInSight,
  play: async () => {
    const button = dialog().getByRole('button', { name: t('complaint.more') });
    button.focus();
    await userEvent.keyboard('{Enter}');
    await expect(dialog().getByText(t('search.shownMore', { number: 40 }))).toBeInTheDocument();
    await expect(button).toHaveFocus();
    await expect(boxOf(button).top - 5).toBeGreaterThanOrEqual(
      boxOf(screen.getByRole('dialog')).top,
    );
    await expect(boxOf(button).bottom + 5).toBeLessThanOrEqual(innerHeight);
  },
};

/** stage1-look-object AC-04: the order as it is seen, and the look of the parts. */
const shape = (width: number, height: number, guest: boolean): Story => ({
  parameters: {
    windowSize: { width, height },
    ...{ window: true, forced: true },
    focusAt: [
      [1280, 800],
      [360, 640],
      [360, 480],
      [320, 256],
    ],
    windows: [
      [320, 568],
      [320, 256],
      [360, 640],
      [740, 360],
      [768, 1024],
      [1280, 800],
      [640, 400],
    ],
  },
  args: { guest, nearby: [section, park, long], mine: ready(page([ownItem, rejectedItem])) },
  play: async () => {
    const root = screen.getByRole('dialog');
    const title = dialog().getByRole('heading', { level: 2 });
    const close = dialog().getByRole('button', { name: t('common.close') });
    const submit = dialog().getByRole('link', { name: t('complaint.submit') });
    const details = root.querySelector('dl')!;
    const signIn = guest ? [dialog().getByRole('link', { name: t('auth.signIn') })] : [];
    const parts = [
      ...[title, details, submit, ...signIn],
      ...[tab('history'), dialog().getByRole('tabpanel')],
      dialog().getByRole('heading', { name: t('object.nearby') }),
    ];
    for (const [index, part] of parts.slice(1).entries()) {
      const before = parts[index]!;
      await expect(boxOf(part).top).toBeGreaterThanOrEqual(boxOf(before).bottom);
      const order = before.compareDocumentPosition(part);
      await expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    await expect(boxOf(close).left).toBeGreaterThanOrEqual(boxOf(title).right);
    await expect(boxOf(close).top).toBe(boxOf(title).top);
    // In sight are the values only. A screen reader gets their labels too.
    const [type, district] = [t('object.type'), t('object.district')].map((label) =>
      dialog().getByText(label, { selector: 'dt' }),
    );
    for (const label of [type!, district!]) await expect(boxOf(label).width).toBeLessThan(2);
    const [first, second] = dialog().getAllByRole('definition');
    await expect(first).toHaveTextContent(t('object.types.BUILDING'));
    await expect(second).toHaveTextContent(house.districtName[language.locale]);
    await expect(boxOf(second!).top).toBe(boxOf(first!).top);
    const { paddingLeft, paddingRight } = getComputedStyle(root);
    const content =
      root.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight);
    await expect(boxOf(submit).width).toBe(content);
    const filled = [...root.querySelectorAll('a, button')].filter(
      (it) => getComputedStyle(it).backgroundColor === getComputedStyle(submit).backgroundColor,
    );
    await expect(filled).toEqual([submit]);
    if (width < 768) {
      await expect(root.scrollTop).toBe(0);
      for (const name of ['history', 'mine'] as const)
        await expect(boxOf(tab(name)).bottom).toBeLessThanOrEqual(innerHeight);
    }
    const expectCards = async () => {
      const lists = dialog()
        .getAllByRole('list')
        .filter((list) => list.ariaLabel !== t('object.nearby'));
      for (const list of lists) {
        const cards = within(list).getAllByRole('listitem');
        for (const [index, card] of cards.entries()) {
          await expect(getComputedStyle(card).borderTopWidth).toBe('1px');
          if (index > 0)
            await expect(boxOf(card).top - boxOf(cards[index - 1]!).bottom).toBeGreaterThanOrEqual(
              8,
            );
        }
      }
    };
    await expectCards();
    if (guest) return;
    await userEvent.click(tab('mine'));
    await expect(dialog().getAllByRole('listitem')).toHaveLength(5);
    await expectCards();
    await userEvent.click(tab('history'));
    root.scrollTo(0, 0);
  },
});
export const ShapeForGuest = shape(360, 640, true);
export const ShapeForResident = shape(360, 640, false);
export const ShapeOnComputer = shape(1280, 800, false);

/** Links work for ten minutes and are renewed, but a video that is being watched goes on. */
export const RenewedVideo: Story = {
  render: function Renewed() {
    const [number, setNumber] = useState(1);
    const file = { url: `data:video/mp4,${number}`, expiresAt: '2026-12-25T12:00:00Z' };
    return (
      <main>
        <button type="button" data-helper onClick={() => setNumber(number + 1)}>
          {number}
        </button>
        <MediaGallery label={String(number)} files={[{ kind: 'VIDEO', file }]} />
      </main>
    );
  },
  play: async () => {
    const film = screen.getByLabelText(t('complaint.video'));
    const renew = () => userEvent.click(screen.getByRole('button'));
    await renew();
    await expect(film).toHaveAttribute('src', 'data:video/mp4,2');
    await fireEvent.play(film);
    await renew();
    await expect(film).toHaveAttribute('src', 'data:video/mp4,2');
    await fireEvent.error(film);
    await waitFor(() => expect(film).toHaveAttribute('src', 'data:video/mp4,3'));
  },
};

export const ShowMoreFailed: Story = {
  args: { history: ready(page([open], { hasMore: true, moreFailed: true })) },
  play: async () => {
    await expect(dialog().getByRole('alert')).toBeVisible();
    await expect(dialog().getByRole('button', { name: t('complaint.more') })).toBeVisible();
  },
};
