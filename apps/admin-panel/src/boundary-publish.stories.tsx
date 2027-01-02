import type { BoundaryChanges, BoundaryDraft, CityBoundaryPublication } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import {
  clock,
  held,
  longNames,
  openEditor,
  sentTo,
  small,
  smallSaved,
  smallServer,
  withoutWaiting,
  type EditorPage,
  type Server,
} from './boundary-edit-story-kit.tsx';
import { at, EAST, shape, WEST } from './boundary-example.ts';
import { BoundaryPage, type BoundaryApi } from './boundary-page.tsx';
import {
  changesOf,
  gap,
  onMap,
  publicationOf,
  StandInMap,
  withoutWork,
} from './boundary-story-kit.tsx';
import {
  adminCityA,
  adminCityB,
  expectHelp,
  failsWith,
  inPanel,
  person,
  SIZES,
} from './story-kit.tsx';

/** stage3-boundary-publish AC-09 AC-NFR-01 ADM-11 */
const EVERY_MS = 30;
const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: publish',
  component: BoundaryPage,
  decorators: [inPanel],
  beforeEach: withoutWork,
  parameters: { help: 'district-boundaries', header: true, windows: SIZES },
  afterEach: expectHelp,
  args: {
    ...{ person, cityId: adminCityA.id, api: smallServer(), map: StandInMap, everyMs: EVERY_MS },
  },
};
export default meta;
type Story = StoryObj<typeof BoundaryPage>;
type Publication = NonNullable<CityBoundaryPublication['publication']>;
type Over = Partial<BoundaryApi>;

const WEST_WIDER = shape([0, 0], [500, 0], [500, 400], [0, 400]);
const saved = (isOwn: boolean, newTotal: number): BoundaryDraft => ({
  ...smallSaved(4, { [WEST]: WEST_WIDER }, isOwn),
  problems: {
    ...{ total: newTotal, newTotal },
    items: newTotal > 0 ? [{ ...gap, districtIds: [WEST], published: false }] : [],
  },
});
/** After it: the borders of the draft are those of the map. */
const afterwards: BoundaryDraft = { ...small(WEST_WIDER), version: 5, base: 'd'.repeat(64) };

const ids = { fromDistrictId: EAST, toDistrictId: WEST };
const house: BoundaryChanges['moved']['items'][number] = {
  ...{ objectId: 'house', type: 'BUILDING', ...ids, openComplaints: 3 },
  title: { uk: 'вулиця Центральна, 1', en: 'Tsentralna Street, 1' },
  bbox: [30.001, 50.001, 30.002, 50.002],
};
const moved: BoundaryChanges['moved'] = {
  ...{ total: 7, groups: [{ ...ids, buildings: 7, streetSegments: 0, areas: 0 }] },
  items: [house],
};
const seven = (_id: string, seen: { version: number; base: string }) =>
  Promise.resolve(changesOf(seen, { moved, openComplaints: 3 }));
const publishing = (start = saved(true, 0), over: Over = {}) =>
  smallServer(start, { getBoundaryChanges: seven, ...over });
/** Somebody has confirmed before the page is opened. */
const withState = (
  publication: Partial<Publication> | undefined,
  over: Partial<CityBoundaryPublication> = {},
  start = saved(true, 0),
) => {
  const server = publishing(start);
  server.setPublication(publicationOf(publication, over));
  return server;
};

function onPublishing(editor: EditorPage) {
  const { t, canvas } = editor;
  const name = t('admin.boundary.publish.action');
  const find = () => canvas.findByRole('button', { name });
  const none = async () => {
    // Everything that it waits for has come.
    await canvas.findByRole('heading', { level: 2, name: t('admin.boundary.changes.title') });
    await expect(canvas.queryByRole('button', { name })).toBeNull();
  };
  const ask = async () => {
    await userEvent.click(await find());
    return editor.dialog();
  };
  const confirm = async () =>
    userEvent.click(
      (await editor.dialog()).getByRole('button', { name: t('admin.boundary.publish.confirm') }),
    );
  /** Said once, in a region that was there before. */
  const once = async (text: string) => {
    await canvas.findByText(text);
    const all = canvas.getAllByText(text);
    await expect(all).toHaveLength(1);
    await expect(all[0]!.closest('[role=status]')).not.toBeNull();
    await expect(all[0]!.closest('[role=alert]')).toBeNull();
  };
  /** Nothing can be changed, and what is there stays. */
  const locked = async () => {
    await none();
    await editor.isOff('save');
    await expect(await editor.discard()).toHaveAttribute('aria-disabled', 'true');
  };
  return { find, none, ask, confirm, once, locked };
}
type Page = EditorPage & ReturnType<typeof onPublishing> & { readonly server: Server };
const plays = (
  start: () => Server,
  play: (page: Page) => Promise<void>,
  more: Partial<Story> = {},
): Story => {
  const server = start();
  return {
    ...more,
    args: { api: server, ...more.args },
    beforeEach: (context) => {
      Object.assign(server, start());
      return (more.beforeEach as ((given: typeof context) => void) | undefined)?.(context);
    },
    play: async (context) => {
      const page = openEditor(context);
      await page.title();
      await play({ ...page, ...onPublishing(page), server });
    },
  };
};
const key = 'admin.boundary.publish';
const count = (server: Server) => server.publishBoundaryDraft.mock.calls.length;

const ofCity = (server: Server, over: Partial<typeof adminCityA>) => {
  server.listAdminCities.mockImplementation(() =>
    Promise.resolve([{ ...adminCityA, timezone: 'Pacific/Auckland', ...over }]),
  );
  return server;
};
/** S1, AC-09 G-2: everything that the admin decides on, and the tick for what is new. */
export const ColleaguesDraft = plays(
  () => ofCity(withState(undefined, { reportWaits: true }, saved(false, 1)), { enabled: false }),
  async (page) => {
    const { t, city, timeOf, server, ask, confirm, once, closed } = page;
    const time = timeOf(server.now().draft!.savedAt);
    const inDialog = await ask();
    for (const text of [
      ...[t(`${key}.textOther`, { city, time }), t(`${key}.moved`, { count: 7 })],
      ...[t(`${key}.complaints`, { count: 3 }), t(`${key}.final`), t(`${key}.disabled`)],
      t(`${key}.reportWaits`),
    ]) {
      await expect(inDialog.getByText(text)).toBeVisible();
    }
    await expect(inDialog.queryByText(t(`${key}.notOpen`))).toBeNull();
    const tick = inDialog.getByRole('checkbox', { name: t(`${key}.tick`, { count: 1 }) });
    await expect(tick).not.toBeChecked();
    await confirm();
    await expect(await inDialog.findByText(t(`${key}.tickMissing`))).toBeVisible();
    await waitFor(() => expect(tick).toHaveFocus());
    await expect(tick).toHaveAccessibleDescription(t(`${key}.tickMissing`));
    await expect(count(server)).toBe(0);

    await userEvent.click(tick);
    await confirm();
    await closed();
    await once(t(`${key}.waiting`));
    const { version, base } = saved(false, 1);
    const { releaseId } = changesOf({ version, base });
    await expect(server.publishBoundaryDraft.mock.calls.map(([id, seen]) => [id, seen])).toEqual([
      [adminCityA.id, { version, base, releaseId, newProblems: 1 }],
    ]);
    await expect(page.heading()).toHaveFocus();
  },
);

export const OwnDraftOfACityNotOpen = plays(
  () => ofCity(publishing(), { enabled: false, awaitsOpening: true }),
  async ({ t, city, timeOf, server, ask, closed }) => {
    const time = timeOf(server.now().draft!.savedAt);
    const inDialog = await ask();
    await expect(inDialog.getByText(t(`${key}.textMine`, { city, time }))).toBeVisible();
    await expect(inDialog.getByText(t(`${key}.notOpen`))).toBeVisible();
    await expect(inDialog.queryByText(t(`${key}.disabled`))).toBeNull();
    await expect(inDialog.queryByText(t(`${key}.reportWaits`))).toBeNull();
    await expect(inDialog.queryByRole('checkbox')).toBeNull();
    await userEvent.dblClick(inDialog.getByRole('button', { name: t(`${key}.confirm`) }));
    await closed();
    await expect(count(server)).toBe(1);
    await expect(server.publishBoundaryDraft.mock.calls[0]![1].newProblems).toBe(0);
  },
);

const withoutComplaints = (answer: BoundaryChanges) => {
  const rest = { ...answer };
  Reflect.deleteProperty(rest, 'openComplaints');
  return rest;
};
/** S2, AC-09 D-06: no button, and why. */
export const Uncounted = plays(
  () =>
    publishing(saved(true, 0), {
      getBoundaryChanges: (_id, seen) => Promise.resolve(withoutComplaints(changesOf(seen))),
    }),
  async ({ t, canvas, none }) => {
    const again = t('admin.boundary.changes.tryAgain');
    await expect(await canvas.findByRole('button', { name: again })).toBeVisible();
    await none();
  },
);
export const Unsaved = plays(
  () => publishing(),
  async ({ server, find, none, start, unsaved, press }) => {
    await find();
    await start(1);
    onMap().editing?.onMove(at(0, -10));
    await unsaved(WEST);
    await none();
    await press('undo');
    await unsaved();
    await find();
    await expect(count(server)).toBe(0);
  },
);
export const Prevented = plays(
  () =>
    publishing(saved(true, 1), {
      getBoundaryChanges: (_id, seen) =>
        Promise.resolve(changesOf(seen, { emptiedDistrictIds: [EAST] })),
    }),
  async ({ t, canvas, none, once }) => {
    await once(t('admin.boundary.changes.prevents'));
    await none();
    // What is new has a heading of its own, after what prevents.
    const headings = canvas
      .getAllByRole('heading', { level: 3 })
      .map(({ textContent }) => textContent);
    await expect(headings).toEqual([
      ...[t('admin.boundary.changes.prevents'), t('admin.boundary.changes.newHeading')],
    ]);
    const text = t('admin.boundary.changes.newProblems', { count: 1 });
    await expect(canvas.getByText(text).previousElementSibling).toHaveTextContent(
      t('admin.boundary.changes.newHeading'),
    );
  },
);
export const OtherJob = plays(
  () => withState(undefined, { otherJob: { cityId: adminCityB.id, name: adminCityB.name } }),
  async ({ t, locale, server, none, once, find, hasNot }) => {
    const text = t(`${key}.otherJob`, { city: adminCityB.name[locale] });
    await once(text);
    await once(t('admin.boundary.changes.ready'));
    await none();
    // It has finished, and nobody reloads the page.
    server.setPublication(publicationOf());
    await find();
    await hasNot(text);
  },
);
export const SilentProcess = plays(
  () => withState(undefined, { processAnswers: false }),
  async ({ t, server, none, once, find, hasNot }) => {
    await once(t(`${key}.silent`));
    await none();
    server.setPublication(publicationOf());
    await find();
    await hasNot(t(`${key}.silent`));
  },
);
export const Counting = plays(
  () => publishing(saved(true, 0), { getBoundaryChanges: () => held<BoundaryChanges>().promise }),
  async ({ t, has, none }) => {
    await has(t('admin.boundary.changes.loading'));
    await none();
  },
);

const aWhile = () => new Promise((resolve) => setTimeout(resolve, EVERY_MS * 8));
/** S3, AC-09: what each state says. Only a state that will change is read again. */
const inState = (state: Partial<Publication>, text: (page: Page) => string, runs = false): Story =>
  plays(
    () => withState(state),
    async (page) => {
      const { t, server, once, locked, find, canvas } = page;
      await once(text(page));
      const by = { true: 'byMe', false: 'byOther' } as const;
      const isOwn = state.confirmedByMe ?? true;
      await page.has(t(`${key}.${by[`${isOwn}`]}`));
      await page.hasNot(t(`${key}.${by[`${!isOwn}`]}`));
      if (runs) {
        await locked();
        await waitFor(() =>
          expect(server.getBoundaryPublication.mock.calls.length).toBeGreaterThan(3),
        );
        await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);
        return;
      }
      await find();
      await aWhile();
      await expect(server.getBoundaryPublication).toHaveBeenCalledTimes(1);
      await expect(canvas.queryByRole('alert')).toBeNull();
    },
  );
export const Waiting = inState({}, ({ t }) => t(`${key}.waiting`), true);
export const Running = inState(
  { state: 'PUBLISHING', confirmedByMe: false },
  ({ t }) => t(`${key}.running`),
  true,
);
export const BehindAnotherImport = inState(
  { state: 'PUBLISHING', waitingForImport: true },
  ({ t }) => t(`${key}.otherImport`),
  true,
);
const failed = (failureCode: NonNullable<Publication['failureCode']>, isOwn = true) =>
  inState({ state: 'FAILED', failureCode, confirmedByMe: isOwn }, ({ t }) =>
    t(`${key}.failed.${failureCode}`),
  );
export const FailedChanged = failed('MAP_CHANGED', false);
export const FailedPrevented = failed('PREVENTED');
export const FailedNotConfirmed = failed('NOT_CONFIRMED');
export const FailedUnavailable = failed('PUBLISH_UNAVAILABLE');
export const FailedTimedOut = failed('TIMED_OUT');
export const FailedInterrupted = failed('INTERRUPTED');
export const FailedInternal = failed('INTERNAL');

/** S3, AC-09: it begins while there is unsaved work on the page. */
export const UnsavedWhileItRuns = plays(
  () => publishing(saved(true, 0), { saveBoundaryDraft: failsWith(503, 'SERVICE_UNAVAILABLE') }),
  async (page) => {
    const { t, server, start, unsaved, press, locked, once, drawn, isOff } = page;
    await start(1);
    onMap().editing?.onMove(at(0, -10));
    await unsaved(WEST);
    const before = drawn(WEST);
    server.setPublication(publicationOf({ state: 'PUBLISHING', confirmedByMe: false }));
    await press('save');
    await once(t(`${key}.running`));
    await locked();
    await unsaved(WEST);
    onMap().editing?.onMove(at(0, -20));
    await userEvent.keyboard('{ArrowLeft}');
    await isOff('undo');
    await expect(drawn(WEST)).toEqual(before);
    await expect(sentTo(server)).toHaveLength(1);

    server.setPublication(publicationOf({ state: 'FAILED', failureCode: 'PREVENTED' }));
    await once(t(`${key}.failed.PREVENTED`));
    await unsaved(WEST);
    await waitFor(() => isOff('save', false));
  },
);

/** S4, AC-09 G-7 G-14: from the press to the new map. */
export const FromThePressToTheMap = plays(
  () => publishing(),
  async (page) => {
    const { t, server, timeOf, canvas, ask, confirm, closed, once, locked, has, hasNot } = page;
    await ask();
    await confirm();
    await closed();
    await once(t(`${key}.waiting`));
    await locked();
    server.setPublication(publicationOf({ state: 'PUBLISHING' }));
    await once(t(`${key}.running`));
    // Nothing is counted again, so nothing about the draft is read out while it runs.
    await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(1);
    await hasNot(t('admin.boundary.changes.ready'));
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);

    const publishedAt = '2027-01-02T01:00:00.000Z';
    server.store(afterwards);
    server.setPublication(publicationOf({ state: 'PUBLISHED', publishedAt, notDrawn: 2 }));
    await once(t(`${key}.done`, { time: timeOf(publishedAt) }));
    await has(t('admin.boundary.noDraft'));
    await has(t('admin.mapUpdate.notDrawn', { count: 2 }));
    for (const end of ['done', 'gone'] as const) await hasNot(t(`admin.boundary.discard.${end}`));
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(onMap().published[0]!.outline).toEqual(WEST_WIDER));
    await expect(onMap().draft).toEqual([]);
    await expect(
      canvas.queryByRole('heading', { name: t('admin.boundary.changes.title') }),
    ).toBeNull();
    await expect(count(server)).toBe(1);
    await expect(document.activeElement).not.toBe(document.body);
  },
);
/** S4, G-7: mine has ended, and a colleague has confirmed the next one before the page looks. */
export const NextOneIsOfAColleague = plays(
  () => publishing(),
  async ({ t, server, ask, confirm, closed, once, hasNot, has }) => {
    await ask();
    await confirm();
    await closed();
    await has(t(`${key}.byMe`));
    const next = { id: '7b1f0c52-3c1d-4b0a-9a53-1c2d3e4f5b03', confirmedByMe: false };
    server.store({ ...saved(false, 0), version: 7, base: 'e'.repeat(64) });
    server.setPublication(publicationOf({ ...next, state: 'PUBLISHING' }));
    await has(t(`${key}.byOther`));
    await hasNot(t(`${key}.byMe`));
    await once(t(`${key}.running`));
    server.store(afterwards);
    const publishedAt = '2027-01-02T01:00:00.000Z';
    server.setPublication(publicationOf({ ...next, state: 'PUBLISHED', publishedAt }));
    await has(t('admin.boundary.noDraft'));
    await has(t(`${key}.byOther`));
  },
);

/** S5, AC-09 G-7: not accepted. The page looks again at everything. */
const notAccepted = (
  status: number,
  code: 'CONFLICT' | 'SERVICE_UNAVAILABLE',
  text: 'refused' | 'busy',
) =>
  plays(
    () => publishing(saved(true, 0), { publishBoundaryDraft: failsWith(status, code) }),
    async ({ t, server, ask, confirm, closed, once, find }) => {
      await ask();
      await confirm();
      await closed();
      await once(t(`${key}.${text}`));
      await waitFor(() => expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(server.getBoundaryPublication).toHaveBeenCalledTimes(2));
      await find();
      await once(t(`${key}.${text}`));
      await expect(count(server)).toBe(1);
      await expect(document.activeElement).not.toBe(document.body);
    },
  );
export const Refused = notAccepted(409, 'CONFLICT', 'refused');
export const Busy = notAccepted(503, 'SERVICE_UNAVAILABLE', 'busy');

/** S5, AC-09 G-7: no answer comes, and the server has accepted it. */
export const NoAnswer = plays(
  () => {
    const server: Server = publishing(saved(true, 0), {
      publishBoundaryDraft: () => {
        server.setPublication(publicationOf({ state: 'PUBLISHING' }));
        return held<CityBoundaryPublication>().promise;
      },
    });
    return server;
  },
  async ({ t, canvas, server, ask, confirm, closed, once, locked, hasNot }) => {
    await ask();
    await confirm();
    await waitFor(() => expect(count(server)).toBe(1));
    clock.end();
    await closed();
    await once(t(`${key}.noAnswer`));
    await once(t(`${key}.running`));
    await locked();
    await hasNot(t(`${key}.busy`));
    await expect(canvas.queryByText(/not published|не опубліковано/i)).toBeNull();
    await expect(count(server)).toBe(1);
  },
  { beforeEach: withoutWaiting },
);
/** S5, AC-09: the changes are not counted in time, and can be counted again. */
export const NotCountedInTime = plays(
  () => {
    let tries = 0;
    return publishing(saved(true, 0), {
      getBoundaryChanges: (id, seen) =>
        (tries += 1) === 1 ? held<BoundaryChanges>().promise : seven(id, seen),
    });
  },
  async ({ t, canvas, server, alert, none, find }) => {
    await waitFor(() => expect(server.getBoundaryChanges).toHaveBeenCalledTimes(1));
    await none();
    clock.end();
    await alert(t('admin.boundary.changes.failed'));
    await none();
    await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(1);
    await userEvent.click(canvas.getByRole('button', { name: t('admin.boundary.changes.again') }));
    await find();
  },
  { beforeEach: withoutWaiting },
);

/** S7, AC-09 G-13: the panel is newer than the server. */
export const OldServer = plays(
  () => publishing(saved(true, 0), { getBoundaryPublication: failsWith(404, 'NOT_FOUND') }),
  async ({ t, server, canvas, once, none, press, start, unsaved, said, text }) => {
    await once(t('admin.boundary.changes.ready'));
    await waitFor(() => expect(server.getBoundaryPublication).toHaveBeenCalled());
    await none();
    await expect(canvas.queryByRole('alert')).toBeNull();
    await start(1);
    onMap().editing?.onMove(at(0, -10));
    await unsaved(WEST);
    await press('save');
    await said(text('saved'));
  },
);

/** S9, AC-NFR-01 NFR-03: by keyboard only, on a phone and with long names. */
export const ByKeyboardOnAPhone = plays(
  () => withState(undefined, { reportWaits: true }, longNames(saved(false, 1))),
  async (page) => {
    const { t, server, find, dialog, closed, once, heading } = page;
    await expect(window.innerWidth).toBe(360);
    const opener = await find();
    opener.focus();
    await userEvent.keyboard('{Enter}');
    const inDialog = await dialog();
    const box = document.querySelector('dialog')!;
    await waitFor(() => expect(box.contains(document.activeElement)).toBe(true));
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    const cancel = inDialog.getByRole('button', { name: t('common.cancel') });
    cancel.focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await expect(await find()).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    const again = await dialog();
    await expect(box.scrollWidth).toBeLessThanOrEqual(360);
    const tick = again.getByRole('checkbox');
    tick.focus();
    await userEvent.keyboard(' ');
    await expect(tick).toBeChecked();
    again.getByRole('button', { name: t(`${key}.confirm`) }).focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await once(t(`${key}.waiting`));
    await expect(heading()).toHaveFocus();
    await expect(count(server)).toBe(1);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  },
  { parameters: { windowSize: { width: 360, height: 640 } } },
);
/** S9, AC-NFR-01, 12c-3b backlog 8 and 13: one region says what prevents it, and then that nothing does. */
export const SaidWhenItChanges = plays(
  () => {
    let tries = 0;
    return publishing(saved(true, 0), {
      getBoundaryChanges: async (id, seen) => {
        tries += 1;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return tries === 1 ? changesOf(seen, { emptiedDistrictIds: [EAST] }) : seven(id, seen);
      },
    });
  },
  async ({ t, canvas, once, hasNot, find }) => {
    const [prevents, ready] = [
      ...[t('admin.boundary.changes.prevents'), t('admin.boundary.changes.ready')],
    ] as const;
    await once(prevents);
    const region = canvas.getByText(prevents).closest('[role=status]');
    const again = () => canvas.getByRole('button', { name: t('admin.boundary.changes.again') });
    await userEvent.click(again());
    await once(ready);
    await hasNot(prevents);
    await expect(canvas.getByText(ready).closest('[role=status]')).toBe(region);
    // The button that has the focus goes away with the numbers.
    (await find()).focus();
    again().click();
    await waitFor(() =>
      expect(
        canvas.getByRole('heading', { level: 2, name: t('admin.boundary.changes.title') }),
      ).toHaveFocus(),
    );
    await find();
    await expect(within(region as HTMLElement).getByText(ready)).toBeVisible();
  },
);

/** stage3-district-follow AC-11 G-4: the draft lists a district that waits to follow OpenStreetMap. */
const waitingIn = (ids: readonly string[], draft: BoundaryDraft): BoundaryDraft => ({
  ...draft,
  districts: draft.districts.map((it) =>
    ids.includes(it.districtId)
      ? {
          ...it,
          edited: {
            ...{ version: 2, canFollow: true, neighbourIds: [] },
            followRequestedAt: '2027-01-01T08:00:00.000Z',
          },
        }
      : it,
  ),
});
export const EndsARequest = plays(
  () => publishing(waitingIn([WEST, EAST], saved(true, 0))),
  async ({ t, names, ask }) => {
    const inDialog = await ask();
    // East waits too, and the draft does not change it.
    const text = t('admin.boundary.follow.endsRequest', { districts: names[WEST] });
    await expect(inDialog.getByText(text)).toBeVisible();
  },
);
export const EndsNoRequest = plays(
  () => publishing(waitingIn([EAST], saved(true, 0))),
  async ({ t, ask }) => {
    const inDialog = await ask();
    await expect(inDialog.getByText(t(`${key}.final`))).toBeVisible();
    const start = t('admin.boundary.follow.endsRequest', { districts: '|' }).split('|')[0]!;
    await expect(inDialog.queryByText(new RegExp(start))).toBeNull();
  },
);
