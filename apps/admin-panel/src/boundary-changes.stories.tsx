import type { BoundaryChanges, BoundaryDraft } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { outlineOfBox } from './boundary-changes.ts';
import {
  held,
  longNames,
  openEditor,
  sentTo,
  small,
  smallSaved,
  smallServer,
  type EditorPage,
  type Server,
} from './boundary-edit-story-kit.tsx';
import { at, EAST, shape, WEST } from './boundary-example.ts';
import { BoundaryPage } from './boundary-page.tsx';
import {
  changesOf,
  onMap,
  outdated,
  StandInMap,
  unchecked,
  withoutWork,
} from './boundary-story-kit.tsx';
import { adminCityA, expectHelp, failsWith, inPanel, person, SIZES } from './story-kit.tsx';

const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: changes',
  component: BoundaryPage,
  decorators: [inPanel],
  beforeEach: withoutWork,
  parameters: { help: 'district-boundaries', header: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: smallServer(), map: StandInMap },
};
export default meta;
type Story = StoryObj<typeof BoundaryPage>;
type Given = Partial<BoundaryChanges>;

/** West as far as x = 500 is saved. */
const draft = smallSaved(4, { [WEST]: shape([0, 0], [500, 0], [500, 400], [0, 400]) });
const ids = { fromDistrictId: EAST, toDistrictId: WEST };
const one = { buildings: 1, streetSegments: 0, areas: 0 };
type Moved = BoundaryChanges['moved']['items'][number];
const house = (number: number, more: Partial<Moved> = {}): Moved => ({
  ...{ objectId: `house-${number}`, type: 'BUILDING', ...ids, openComplaints: 0 },
  title: { uk: `вулиця Центральна, ${number}`, en: `Tsentralna Street, ${number}` },
  bbox: [30.001 + number / 1e6, 50.001, 30.002 + number / 1e6, 50.002],
  ...more,
});
const park = house(2, {
  ...{ objectId: 'park', type: 'AREA', title: { uk: 'Сквер', en: 'Garden' } },
  detail: { uk: 'біля вулиці Центральної', en: 'near Tsentralna Street' },
});
const moved: BoundaryChanges['moved'] = {
  ...{ total: 2, groups: [{ ...ids, buildings: 1_204, streetSegments: 0, areas: 1 }] },
  items: [house(1, { openComplaints: 2 }), park],
};
const outside: BoundaryChanges['outside'] = {
  ...{ total: 1, groups: [{ fromDistrictId: EAST, ...one }] },
  items: [
    {
      ...{ objectId: 'lost', type: 'BUILDING', fromDistrictId: EAST },
      title: { uk: 'вулиця Крайня, 7', en: 'Kraina Street, 7' },
      bbox: [30.01, 50.001, 30.011, 50.002],
    },
  ],
};
/** As the server answers when nobody could count the complaints. */
const uncounted = (data: Parameters<typeof changesOf>[0], over: Given = {}): BoundaryChanges => {
  const answer = changesOf(data, over);
  Reflect.deleteProperty(answer, 'openComplaints');
  const items = answer.moved.items.map((it) => {
    const item = { ...it };
    Reflect.deleteProperty(item, 'openComplaints');
    return item;
  });
  return { ...answer, moved: { ...answer.moved, items } };
};

const changing = (over: Given, start = draft) =>
  smallServer(start, { getBoundaryChanges: (_id, seen) => Promise.resolve(changesOf(seen, over)) });

function inSection(editor: EditorPage) {
  const { t, canvas } = editor;
  const key = 'admin.boundary.changes';
  const heading = () => canvas.queryByRole('heading', { level: 2, name: t(`${key}.title`) });
  const section = () => within(heading()!.closest('section')!);
  const has = async (text: string) => {
    await canvas.findByRole('heading', { level: 2, name: t(`${key}.title`) });
    await expect(await section().findByText(text)).toBeVisible();
  };
  const hasNot = async (...texts: string[]) => {
    for (const text of texts) await expect(section().queryByText(text)).toBeNull();
  };
  const button = (name: 'again' | 'tryAgain') =>
    section().getByRole('button', { name: t(`${key}.${name}`) });
  const shows = () =>
    heading()
      ? section().queryAllByRole('button', { name: new RegExp(`^${t('admin.boundary.show')}: `) })
      : [];
  return { heading, section, has, hasNot, button, shows };
}
type Page = EditorPage & {
  readonly server: Server;
  readonly changes: ReturnType<typeof inSection>;
};
const plays = (
  start: () => Server,
  play: (page: Page) => Promise<void>,
  parameters: Story['parameters'] = {},
): Story => {
  const server = start();
  return {
    parameters,
    args: { api: server },
    beforeEach: () => void Object.assign(server, start()),
    play: async (context) => {
      const page = openEditor(context);
      await page.title();
      await play({ ...page, server, changes: inSection(page) });
    },
  };
};
const isStatus = (element: HTMLElement) => expect(element.closest('[role=status]')).not.toBeNull();

/** stage3-boundary-preview AC-01 ADM-11 ADM-04 D-05 G-10 */
export const Moved = plays(
  () => changing({ moved, openComplaints: 2 }),
  async (page) => {
    const { t, names, canvas, changes, server } = page;
    await changes.has(t('admin.boundary.changes.moved', { count: 2 }));
    await isStatus(canvas.getByText(t('admin.boundary.changes.moved', { count: 2 })));
    const pair = t('admin.boundary.changes.pair', { from: names[EAST], to: names[WEST] });
    await expect(changes.section().getAllByText(pair)).toHaveLength(3);
    const buildings = { uk: '1 204', en: '1,204' }[page.locale];
    await changes.has(t('admin.boundary.changes.numbers', { buildings, streets: '0', areas: '1' }));
    await changes.has(t('admin.boundary.changes.itemComplaints', { count: 2 }));
    await changes.has(t('admin.boundary.changes.complaints', { count: 2 }));
    await changes.has(t('admin.boundary.changes.ready'));
    await changes.hasNot(t('admin.boundary.changes.prevents'));
    await changes.hasNot(t('admin.boundary.changes.notIncluded'));

    await page.start(1);
    onMap().editing?.onMove(at(0, -10));
    await page.unsaved(WEST);
    await changes.has(t('admin.boundary.changes.notIncluded'));
    await changes.has(t('admin.boundary.changes.moved', { count: 2 }));
    const chosen = onMap().editing?.chosen;
    const [first, ofPark] = changes.shows();
    await expect(changes.shows()).toHaveLength(2);
    await userEvent.click(ofPark!);
    await page.announced(park.title[page.locale], park.detail![page.locale]);
    await expect(onMap().place).toMatchObject({
      ...{ outlines: [outlineOfBox(park.bbox)], highlighted: true },
    });
    await expect(ofPark).toHaveFocus();
    await userEvent.click(first!);
    await expect(onMap().place?.outlines).toEqual([outlineOfBox(moved.items[0]!.bbox)]);
    await expect(onMap().editing?.chosen).toEqual(chosen);
    await expect(sentTo(server)).toEqual([]);
    await page.unsaved(WEST);

    // The mark belongs to the numbers, and goes with them.
    changes.button('again').focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(server.getBoundaryChanges).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onMap().place).toBeNull());
    await changes.has(t('admin.boundary.changes.moved', { count: 2 }));
    await expect(changes.button('again')).toHaveFocus();
    await expect(
      canvas.queryAllByRole('button', { name: /publish|опублік/i }).map((it) => it.textContent),
    ).toEqual([]);
  },
);

/** stage3-boundary-preview AC-03 ADM-02 D-02 D-04 G-3 */
export const Prevented = plays(
  () => changing({ outside, emptiedDistrictIds: [EAST] }),
  async ({ t, names, changes }) => {
    await changes.has(t('admin.boundary.changes.none'));
    await expect(changes.section().getByRole('heading', { level: 3 })).toHaveTextContent(
      t('admin.boundary.changes.prevents'),
    );
    await changes.has(t('admin.boundary.changes.outside', { count: 1 }));
    const from = t('admin.boundary.changes.outsideFrom', { district: names[EAST] });
    await expect(changes.section().getAllByText(from)).toHaveLength(2);
    await changes.has(
      t('admin.boundary.changes.numbers', { buildings: '1', streets: '0', areas: '0' }),
    );
    await changes.has(t('admin.boundary.changes.emptied', { district: names[EAST] }));
    await changes.hasNot(t('admin.boundary.changes.ready'));
    await userEvent.click(changes.shows()[0]!);
    await expect(onMap().place?.outlines).toEqual([outlineOfBox(outside.items[0]!.bbox)]);
  },
);

/** stage3-boundary-preview AC-04(a) ADM-03 D-03 O-2: new places alone do not prevent it. */
const places = { ...draft, problems: { total: 1, newTotal: 1, items: [] } };
export const OnlyNewPlaces = plays(
  () => changing({}, places),
  async ({ t, changes }) => {
    await changes.has(t('admin.boundary.changes.none'));
    await changes.has(t('admin.boundary.changes.newProblems', { count: 1 }));
    await changes.has(t('admin.boundary.changes.ready'));
    await changes.hasNot(t('admin.boundary.changes.prevents'));
  },
);

/** stage3-boundary-preview AC-04(b) ADM-03 D-03 G-3: "not checked" is never "none". */
export const Unchecked = plays(
  () => changing({}, unchecked(draft)),
  async ({ t, changes }) => {
    await changes.has(t('admin.boundary.changes.unchecked'));
    await changes.has(t('admin.boundary.changes.prevents'));
    await changes.hasNot(t('admin.boundary.changes.ready'));
    for (const count of [0, 1]) {
      await changes.hasNot(t('admin.boundary.changes.newProblems', { count }));
    }
  },
);

/** stage3-boundary-preview AC-07 ADM-11 D-03: nothing is asked and nothing stands there. */
const withoutSection = (data: BoundaryDraft) =>
  plays(
    () => changing({ moved }, data),
    async ({ t, has, server, changes }) => {
      await has(t('admin.boundary.districts'));
      await expect(changes.heading()).toBeNull();
      await expect(server.getBoundaryChanges).not.toHaveBeenCalled();
    },
  );
export const NoDraft = withoutSection(small());
export const OldDraft = withoutSection(outdated);

/** stage3-boundary-preview AC-07 ADM-11 D-03 G-2: while it is counted, everything else works. */
let counting = held<BoundaryChanges>();
export const Counting = plays(
  () => {
    counting = held<BoundaryChanges>();
    return smallServer(draft, { getBoundaryChanges: () => counting.promise });
  },
  async (page) => {
    const { t, changes, canvas } = page;
    await changes.has(t('admin.boundary.changes.loading'));
    await isStatus(canvas.getByText(t('admin.boundary.changes.loading')));
    await changes.hasNot(t('admin.boundary.changes.none'), t('admin.boundary.changes.ready'));
    await page.start(1);
    onMap().editing?.onMove(at(0, -10));
    await page.unsaved(WEST);
    await page.isOff('save', false);
    counting.give(changesOf(draft));
    await changes.has(t('admin.boundary.changes.none'));
    await changes.hasNot(t('admin.boundary.changes.loading'));
  },
);

/** stage3-boundary-preview AC-05 ADM-04 D-06 G-3: a number that nobody knows is not zero. */
export const Uncounted = plays(
  () => {
    let tries = 0;
    return smallServer(draft, {
      getBoundaryChanges: (_id, seen) => {
        tries += 1;
        return Promise.resolve(
          tries === 1 ? uncounted(seen, { moved }) : changesOf(seen, { moved, openComplaints: 2 }),
        );
      },
    });
  },
  async ({ t, changes, server }) => {
    await changes.has(t('admin.boundary.changes.moved', { count: 2 }));
    const text = changes.section().getByText(t('admin.boundary.changes.uncounted'));
    await expect(text.closest('[role=alert]')).not.toBeNull();
    await expect(changes.shows()).toHaveLength(2);
    for (const count of [0, 2]) {
      await changes.hasNot(
        t('admin.boundary.changes.complaints', { count }),
        t('admin.boundary.changes.itemComplaints', { count }),
      );
    }
    await changes.hasNot(t('admin.boundary.changes.ready'));
    changes.button('tryAgain').focus();
    await userEvent.keyboard('{Enter}');
    await changes.has(t('admin.boundary.changes.complaints', { count: 2 }));
    await changes.has(t('admin.boundary.changes.itemComplaints', { count: 2 }));
    await changes.has(t('admin.boundary.changes.ready'));
    await changes.hasNot(t('admin.boundary.changes.uncounted'));
    await expect(changes.heading()).toHaveFocus();
    await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(2);
  },
);

/** stage3-boundary-preview AC-06 ADM-11 D-05 O-4 G-10: some of them have one name. */
const hundred = Array.from({ length: 100 }, (_it, index) => {
  const title = { uk: `дім ${Math.floor(index / 3)}`, en: `house ${Math.floor(index / 3)}` };
  return house(index, { title });
});
export const First100 = plays(
  () =>
    changing({
      moved: {
        ...{ total: 120, groups: [{ ...ids, ...one, buildings: 120 }], items: hundred },
      },
    }),
  async ({ t, locale, changes }) => {
    await changes.has(t('admin.boundary.changes.moved', { count: 120 }));
    await changes.has(t('admin.boundary.changes.first', { shown: 100, total: 120 }));
    const shows = changes.shows();
    await expect(shows).toHaveLength(100);
    const names = shows.map((it) => it.getAttribute('aria-label'));
    await expect(new Set(names).size).toBe(100);
    const titles = shows.map((it) => it.closest('li')!.querySelector('p')!.textContent);
    await expect(titles).toEqual(hundred.map(({ title }) => title[locale]));
  },
  // A hundred entries are long enough at the two usual sizes.
  { windows: [] },
);

/** stage3-boundary-preview AC-07 ADM-11 D-03 G-3 G-5 G-12: the page itself goes on. */
const failing = (failure: () => Promise<never>) =>
  plays(
    () => {
      let tries = 0;
      return smallServer(draft, {
        getBoundaryChanges: (_id, seen) => {
          tries += 1;
          return tries === 1 ? failure() : Promise.resolve(changesOf(seen, { moved }));
        },
      });
    },
    async (page) => {
      const { t, changes, server } = page;
      await changes.has(t('admin.boundary.changes.failed'));
      const alert = changes.section().getByText(t('admin.boundary.changes.failed'));
      await expect(alert.closest('[role=alert]')).not.toBeNull();
      await changes.hasNot(t('admin.boundary.changes.none'), t('admin.boundary.changes.ready'));
      await expect(changes.shows()).toEqual([]);
      await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(1);
      await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);
      await page.start(1);
      await page.isOff('west', false);
      changes.button('again').focus();
      await userEvent.keyboard('{Enter}');
      await changes.has(t('admin.boundary.changes.moved', { count: 2 }));
      await expect(changes.button('again')).toHaveFocus();
      await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);
    },
  );
export const TooSlow = failing(failsWith(503, 'SERVICE_UNAVAILABLE'));
export const NoSuchRoute = failing(failsWith(404, 'NOT_FOUND'));

/** stage3-boundary-preview AC-07 ADM-11 D-03 G-2: read again once, and never in a circle. */
const notThisDraft = (failure: () => Promise<never>) =>
  plays(
    () =>
      smallServer(draft, {
        getBoundaryChanges: failure,
        // As long as a real answer takes at least: the page must see that it is being read.
        getBoundaryDraft: () => new Promise((give) => setTimeout(() => give(draft), 50)),
      }),
    async ({ t, changes, server }) => {
      await waitFor(() => expect(server.getBoundaryChanges).toHaveBeenCalledTimes(2));
      await changes.has(t('admin.boundary.changes.failed'));
      await new Promise((resolve) => setTimeout(resolve, 300));
      await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2);
      await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(2);
      await changes.hasNot(t('admin.boundary.changes.none'), t('admin.boundary.changes.ready'));
    },
  );
export const OtherVersion = notThisDraft(failsWith(409, 'VERSION_CONFLICT'));
export const OtherBase = notThisDraft(
  failsWith(409, 'CONFLICT', { errors: [{ field: 'base', reason: 'INVALID' }] }),
);
/** The same when a colleague has saved meanwhile: then the numbers are those of the new draft. */
export const SavedByAnother = plays(
  () => {
    const server = smallServer(draft);
    const { getBoundaryChanges } = server;
    return Object.assign(server, {
      getBoundaryChanges: getBoundaryChanges.mockImplementationOnce(() => {
        server.store({ ...draft, version: 5 });
        return failsWith(409, 'VERSION_CONFLICT')();
      }),
    });
  },
  async ({ t, changes, server }) => {
    await changes.has(t('admin.boundary.changes.none'));
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2);
    await expect(server.getBoundaryChanges.mock.calls.map(([, { version }]) => version)).toEqual([
      4, 5,
    ]);
  },
);

/** stage3-boundary-preview AC-07 ADM-11 G-2: old numbers go at the press, and are read afterwards. */
let answering = held<BoundaryDraft>();
const during = (
  start: BoundaryDraft,
  over: Parameters<typeof smallServer>[1],
  act: (page: Page) => Promise<void>,
  after: BoundaryDraft,
) =>
  plays(
    () => {
      answering = held<BoundaryDraft>();
      const counted = changing({ moved }, start).getBoundaryChanges;
      return smallServer(start, { ...over, getBoundaryChanges: counted });
    },
    async (page) => {
      const { t, changes, server } = page;
      const count = t('admin.boundary.changes.moved', { count: 2 });
      await changes.has(count);
      await act(page);
      await waitFor(() => changes.hasNot(count));
      await expect(changes.shows()).toEqual([]);
      await expect(changes.button('again')).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(changes.button('again'));
      await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(1);
      server.store(after);
      answering.give(after);
      if (after.state === 'CURRENT') {
        await changes.has(count);
        await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(2);
        await expect(server.getBoundaryChanges.mock.lastCall?.[1].version).toBe(after.version);
      } else {
        await waitFor(() => expect(changes.heading()).toBeNull());
        await expect(server.getBoundaryChanges).toHaveBeenCalledTimes(1);
      }
    },
  );
export const DuringASave = during(
  draft,
  { saveBoundaryDraft: () => answering.promise },
  async (page) => {
    await page.start(1);
    onMap().editing?.onMove(at(0, -10));
    await page.unsaved(WEST);
    await page.press('save');
  },
  { ...draft, version: 5 },
);
export const DuringADiscard = during(
  draft,
  { discardBoundaryDraft: () => answering.promise },
  async (page) => {
    await page.ask();
    await page.confirm();
  },
  { ...small(), version: 5 },
);
let readings = 0;
export const DuringACheck = during(
  unchecked(draft),
  {
    getBoundaryDraft: () => {
      readings += 1;
      return readings % 2 === 1 ? Promise.resolve(unchecked(draft)) : answering.promise;
    },
  },
  async ({ t, canvas }) => {
    const name = t('admin.boundary.problems.again');
    await userEvent.click(canvas.getByRole('button', { name }));
  },
  draft,
);

/** stage3-boundary-preview AC-NFR-01 NFR-01 NFR-02 NFR-03 G-10: all of it on a phone, by keyboard. */
const onAPhone = (hasMap: boolean) =>
  plays(
    () =>
      changing(
        { moved, outside, emptiedDistrictIds: [EAST], openComplaints: 2 },
        longNames(unchecked(draft)),
      ),
    async ({ t, canvas, has, changes }) => {
      await changes.has(t('admin.boundary.changes.moved', { count: 2 }));
      if (!hasMap) {
        onMap().onError();
        await has(t('admin.boundary.noCanvas'));
      }
      await expect(changes.shows()).toHaveLength(hasMap ? 3 : 0);
      await expect(changes.section().getAllByRole('list')).toHaveLength(5);
      const button = changes.button('again');
      canvas.getByRole('button', { name: t('admin.boundary.problems.again') }).focus();
      for (let tabs = 0; document.activeElement !== button && tabs < 5; tabs += 1) {
        await userEvent.tab();
      }
      await expect(button).toHaveFocus();
      if (hasMap) {
        await userEvent.tab();
        await expect(changes.shows()[0]).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(onMap().place).not.toBeNull());
        await expect(changes.shows()[0]).toHaveFocus();
      }
      for (const control of changes.section().getAllByRole('button')) {
        const { width, height } = control.getBoundingClientRect();
        await expect(Math.min(width, height)).toBeGreaterThanOrEqual(24);
      }
      const { scrollWidth, clientWidth } = document.documentElement;
      await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    },
    { windowSize: { width: 360, height: 640 } },
  );
export const OnAPhone = onAPhone(true);
export const OnAPhoneWithoutMap = onAPhone(false);
