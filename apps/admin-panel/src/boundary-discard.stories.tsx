import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, waitFor } from 'storybook/test';
import { BoundaryPage } from './boundary-page.tsx';
import {
  fakeBoundaries,
  noDraft,
  onMap,
  open,
  othersDraft,
  ownDraft,
  StandInMap,
  unchecked,
  westDrafted,
  withoutWork,
} from './boundary-story-kit.tsx';
import {
  adminCityA,
  east,
  expectHelp,
  failsWith,
  inPanel,
  person,
  SIZES,
  west,
} from './story-kit.tsx';

const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: discard',
  component: BoundaryPage,
  decorators: [inPanel],
  beforeEach: withoutWork,
  parameters: { help: 'district-boundaries', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, map: StandInMap },
};
export default meta;
type Story = StoryObj<typeof BoundaryPage>;
type Server = ReturnType<typeof fakeBoundaries>;
type Page = ReturnType<typeof open> & { readonly server: Server };

/** With a server of its own for every time that it is played. */
const plays = (
  start: () => Server,
  play: (page: Page) => Promise<void>,
  parameters: Story['parameters'] = {},
): Story => {
  const server = start();
  return {
    parameters,
    args: { api: server },
    // The story keeps its arguments, so the same object answers as a new one.
    beforeEach: () => void Object.assign(server, start()),
    play: async (context) => {
      const page = open(context);
      await page.title();
      await play({ ...page, server });
    },
  };
};
const expectSent = ({ server }: Page, times: number) =>
  expect(server.discardBoundaryDraft).toHaveBeenCalledTimes(times);
const message = async ({ canvas }: Page, text: string) =>
  expect((await canvas.findByText(text)).closest('[role=status]')).not.toBeNull();

const asking = (isOwn: boolean) =>
  plays(
    () => fakeBoundaries(isOwn ? ownDraft : othersDraft),
    async (page) => {
      const { t, city, time, ask } = page;
      const dialog = await ask();
      const text = t(`admin.boundary.discard.${isOwn ? 'textMine' : 'textOther'}`, { city, time });
      await expect(dialog.getByText(text)).toBeVisible();
      await expect(dialog.queryByText(t('admin.boundary.edit.alsoUnsaved'))).toBeNull();
      await expectSent(page, 0);
    },
    { window: true },
  );
/** stage3-boundary-page AC-07 ADM-11 */
export const AskOwn = asking(true);
export const AskOther = asking(false);

/** stage3-boundary-page AC-07 ADM-11 G-2 */
export const Discard = plays(
  () => fakeBoundaries(othersDraft),
  async (page) => {
    const { t, canvas, server, ask, dialog, discard, closed, has, hasNot, entries } = page;
    await userEvent.click((await ask()).getByRole('button', { name: t('common.cancel') }));
    await closed();
    await expect(await discard()).toHaveFocus();
    await ask();
    void fireEvent(document.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    await closed();
    await expectSent(page, 0);
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);

    await ask();
    // What was seen stays what is sent.
    window.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('online'));
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);
    const button = (await dialog()).getByRole('button', {
      name: t('admin.boundary.discard.action'),
    });
    await userEvent.dblClick(button);
    await closed();
    await expectSent(page, 1);
    const [cityId, seen] = server.discardBoundaryDraft.mock.calls[0]!;
    await expect([cityId, seen.version, seen.base]).toEqual([
      ...[adminCityA.id, othersDraft.version, othersDraft.base],
    ]);
    await message(page, t('admin.boundary.discard.done'));
    await has(t('admin.boundary.noDraft'));
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2);
    await has(t('admin.boundary.problems.ofPublished'));
    await hasNot(t('admin.boundary.problems.unchecked'));
    await expect(entries('problems.title')).toHaveLength(noDraft.problems!.items.length);
    await waitFor(() => expect(onMap().draft).toEqual([]));
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveFocus();
  },
);

/** stage3-boundary-page AC-07 G-2: the draft is discarded, and the page cannot be read. */
export const DiscardThenUnread = plays(
  () => {
    let reads = 0;
    return fakeBoundaries(ownDraft, {
      getBoundaryDraft: () => {
        reads += 1;
        if (reads === 1) return Promise.resolve(ownDraft);
        return reads === 2
          ? failsWith(503, 'SERVICE_UNAVAILABLE')()
          : Promise.resolve({ ...noDraft, version: 5 });
      },
    });
  },
  async (page) => {
    const { t, canvas, time, ask, confirm, closed, has, hasNot } = page;
    await ask();
    await confirm();
    await closed();
    await message(page, t('admin.boundary.discard.done'));
    const retry = canvas.getByRole('button', { name: t('state.retry') });
    await hasNot(t('admin.boundary.savedByMe', { time }));
    await hasNot(t('admin.boundary.problems.none'));
    await expect(document.querySelector('[data-stand-in]')).toBeNull();
    await expect(
      canvas.queryByRole('button', { name: t('admin.boundary.discard.action') }),
    ).toBeNull();
    await userEvent.click(retry);
    await has(t('admin.boundary.noDraft'));
  },
);

/** stage3-boundary-page AC-08(a) ADM-11: a colleague was faster, or a first try has worked unseen. */
export const AlreadyGone = plays(
  () => fakeBoundaries(ownDraft),
  async (page) => {
    const { t, server, ask, confirm, closed, has } = page;
    await ask();
    server.store({ ...noDraft, version: 5 });
    await confirm();
    await closed();
    await message(page, t('admin.boundary.discard.gone'));
    await has(t('admin.boundary.noDraft'));
    await expectSent(page, 1);
  },
);

const later = {
  ...{ ...othersDraft, version: 6 },
  draft: {
    ...{ savedAt: '2027-01-02T08:15:00.000Z', savedByMe: false },
    districts: [{ ...westDrafted, districtId: east.id, name: east.name }],
  },
};
/** stage3-boundary-page AC-08(b) ADM-11 G-2: nobody discards what they have not seen. */
export const ChangedMeanwhile = plays(
  () => fakeBoundaries(ownDraft),
  async (page) => {
    const { t, server, locale, city, ask, confirm, closed, has, hasNot, discard } = page;
    await ask();
    server.store(later);
    await confirm();
    await closed();
    await message(page, t('admin.boundary.discard.changed'));
    await expectSent(page, 1);
    const time = { uk: '2 січня 2027 р. о 21:15', en: '2 January 2027 at 21:15' }[locale];
    await has(t('admin.boundary.savedByOther', { time }));
    await has(t('admin.boundary.changed', { districts: east.name[locale] }));
    await hasNot(t('admin.boundary.changed', { districts: west.name[locale] }));
    await expect(await discard()).toHaveFocus();
    const dialog = await ask();
    await expect(
      dialog.getByText(t('admin.boundary.discard.textOther', { city, time })),
    ).toBeVisible();
    await confirm();
    await closed();
    await expectSent(page, 2);
    await expect(server.discardBoundaryDraft.mock.calls[1]![1].version).toBe(6);
  },
);

const refusedOnce = (failure: () => Promise<never>) =>
  plays(
    () => {
      let tries = 0;
      return fakeBoundaries(ownDraft, {
        discardBoundaryDraft: () =>
          (tries += 1) === 1 ? failure() : Promise.resolve(unchecked(noDraft)),
      });
    },
    async (page) => {
      const { t, time, server, ask, confirm, closed, dialog, has } = page;
      await ask();
      await confirm();
      const open = await dialog();
      await expect(await open.findByRole('alert')).toBeVisible();
      await has(t('admin.boundary.savedByMe', { time }));
      await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);
      await confirm();
      await closed();
      await expectSent(page, 2);
      await message(page, t('admin.boundary.discard.done'));
    },
  );
/** stage3-boundary-page AC-08(c) ADM-11 */
export const DiscardUnavailable = refusedOnce(failsWith(503, 'SERVICE_UNAVAILABLE'));
export const DiscardUnanswered = refusedOnce(() => Promise.reject(new TypeError('no network')));

const LONG = {
  uk: 'Староконстантинопільськопереяславськохмельницький район міста',
  en: 'Northwesternsuperextraordinarilyunbrokennameofa District City',
};
const long = {
  ...ownDraft,
  districts: ownDraft.districts.map((it) => ({ ...it, name: LONG })),
  draft: { ...ownDraft.draft!, districts: [{ ...westDrafted, name: LONG }] },
};
const AT: [number, number][] = [
  [360, 800],
  [1280, 800],
];
/** stage3-boundary-page AC-NFR-01 NFR-03: every action by keyboard, with long names. */
export const ByKeyboard = plays(
  () => fakeBoundaries(long),
  async (page) => {
    const { t, canvas, entries, show, discard, dialog, closed, has } = page;
    const wanted = [
      await discard(),
      canvas.getByLabelText(t('admin.boundary.edit.district')),
      ...(['undo', 'save'] as const).map((key) =>
        canvas.getByRole('button', { name: t(`admin.boundary.edit.${key}`) }),
      ),
      ...entries('districts').map(show),
      ...entries('problems.title').map(show),
    ];
    wanted[0]!.focus();
    for (const button of wanted.slice(1)) {
      await userEvent.tab();
      await expect(button).toHaveFocus();
    }
    await expect(wanted).toHaveLength(8);
    wanted[0]!.focus();
    await userEvent.keyboard('{Enter}');
    const confirming = (await dialog()).getByRole('button', {
      name: t('admin.boundary.discard.action'),
    });
    while (document.activeElement !== confirming) await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await closed();
    await has(t('admin.boundary.noDraft'));
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveFocus();
  },
);
export const LongNames = plays(
  () => fakeBoundaries(long),
  async ({ entries }) => void (await expect(entries('districts')).toHaveLength(2)),
  { focusAt: AT },
);
