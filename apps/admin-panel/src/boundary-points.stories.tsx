import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, waitFor } from 'storybook/test';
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
import { at, EAST, shape, WEST, westWithMiddle } from './boundary-example.ts';
import { BoundaryPage } from './boundary-page.tsx';
import { onMap, StandInMap, unchecked, withoutWork } from './boundary-story-kit.tsx';
import { formatDegrees } from './boundary.ts';
import { adminCityA, expectHelp, failsWith, inPanel, person, SIZES } from './story-kit.tsx';

const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: points',
  component: BoundaryPage,
  decorators: [inPanel],
  beforeEach: withoutWork,
  parameters: { help: 'district-boundaries', header: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: smallServer(), map: StandInMap },
};
export default meta;
type Story = StoryObj<typeof BoundaryPage>;
type Page = EditorPage & { readonly server: Server };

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
      await play({ ...page, server });
    },
  };
};
const MIDDLE = at(400, 200);
const saidAdded = ({ t, said, locale }: Page, [longitude, latitude] = MIDDLE) =>
  said(
    t('admin.boundary.edit.added', {
      longitude: formatDegrees(longitude, locale),
      latitude: formatDegrees(latitude, locale),
    }),
  );
/** There is something to take back, and nothing to save. */
const expectNoChange = async ({ text, has, isOff, unsaved }: Page) => {
  await has(text('noChange'));
  await isOff('save');
  await isOff('undo', false);
  await unsaved();
};

/** stage3-boundary-points AC-01 AC-03(a) AC-08 ADM-02 NFR-03 O-1 O-5: by keyboard. */
export const Add = plays(
  () => smallServer(),
  async (page) => {
    const { t, names, server, text, button, byKey, point, isAt, isOff, hasNot, has, said } = page;
    await page.start(2);
    await hasNot(text('noChange'));
    await expect(onMap().editing?.points).toHaveLength(4);
    await byKey('add');
    await point(3, 5);
    await isAt(MIDDLE);
    await expect(button('add')).toHaveFocus();
    await has(t('admin.boundary.edit.sharedWith', { districts: names[EAST] }));
    await saidAdded(page);
    await expect(onMap().editing?.points).toHaveLength(5);
    await expect(onMap().editing?.chosen).toEqual(MIDDLE);
    await expect(onMap().editing?.lookAt?.at).toEqual(MIDDLE);
    await expectNoChange(page);
    await page.press('save');
    await expect(document.querySelector('dialog')).toBeNull();
    await expect(sentTo(server)).toEqual([]);

    // Moved, it is a change of both districts.
    onMap().editing?.onMove(at(420, 200));
    await page.unsaved(WEST, EAST);
    await hasNot(text('noChange'));
    await isOff('save', false);
    await byKey('undo');
    await isAt(MIDDLE);
    await expectNoChange(page);
    await byKey('undo');
    await said(text('undone'));
    await point(2, 4);
    await hasNot(text('noChange'));
    await isOff('undo');
  },
);

/** stage3-boundary-points AC-01(e) O-1: no place between two points, and said again at each try. */
export const NoRoom = plays(
  () => {
    const city = small();
    const [west, east] = city.districts;
    const [first, ...others] = west!.outline.coordinates[0]![0]!;
    const near: [number, number] = [first![0] + 1e-7, first![1]];
    const ring = [first!, near, ...others];
    const outline = { type: 'MultiPolygon' as const, coordinates: [[ring]] };
    return smallServer({ ...city, districts: [{ ...west!, outline }, east!] });
  },
  async (page) => {
    const { canvas, text, button, byKey, point, isOff, hasNot } = page;
    await page.start(1);
    await byKey('add');
    await page.alert(text('noRoom'));
    const before = canvas.getByText(text('noRoom'));
    await byKey('add');
    await waitFor(() => expect(before.isConnected).toBe(false));
    await page.alert(text('noRoom'));
    await expect(button('add')).toHaveFocus();
    await point(1, 5);
    await isOff('undo');
    // stage3-boundary-points AC-10(d): it was about the other point.
    await page.type('pointNumber', '2');
    await hasNot(text('noRoom'));
  },
);

const bentWest = shape([0, 0], [400, 0], [390, 200], [400, 400], [0, 400]);
const bentEast = shape([400, 0], [800, 0], [800, 400], [400, 400], [390, 200]);
/** stage3-boundary-points AC-04 AC-08 ADM-02 D-04 O-2: without a question. */
export const Remove = plays(
  () => smallServer(small(bentWest, bentEast)),
  async (page) => {
    const { server, text, button, byKey, point, isAt, said } = page;
    await page.start(3);
    await isAt(at(390, 200));
    await byKey('remove');
    await said(text('removed'));
    await expect(document.querySelector('dialog')).toBeNull();
    await point(2, 4);
    await isAt(at(400, 0));
    await expect(button('remove')).toHaveFocus();
    await page.unsaved(WEST, EAST);
    await byKey('undo');
    await point(3, 5);
    await isAt(at(390, 200));
    await page.unsaved();
    await byKey('remove');
    await byKey('save');
    await said(text('saved'));
    await expect(sentTo(server)).toHaveLength(1);
    await expect(sentTo(server)[0]!.districts).toEqual(
      small().districts.map(({ districtId, outline }) => ({ districtId, outline })),
    );
  },
);

/** stage3-boundary-points AC-03(b) ADM-02 G-1: the border runs as before without the point. */
export const RemoveFromALine = plays(
  () => smallServer(small(westWithMiddle)),
  async (page) => {
    await page.start(3);
    await page.byKey('remove');
    await page.said(page.text('removed'));
    await expectNoChange(page);
    await page.byKey('undo');
    // Along the line it is no change either: 12c-2b offered to save it, and then lost it.
    await page.byKey('north');
    await expectNoChange(page);
    await page.byKey('save');
    await expect(sentTo(page.server)).toEqual([]);
  },
);

/** stage3-boundary-points AC-05(b)(c) AC-10(d) ADM-02 D-15 O-2: the reason is said at each try. */
export const NotRemoved = plays(
  () => smallServer(small(shape([0, 0], [400, 0], [400, 400]))),
  async (page) => {
    const { canvas, text, button, byKey, point, isOff, hasNot } = page;
    await page.start(1);
    for (const [number, reason] of [
      [1, 'tooFew'],
      [2, 'meet'],
    ] as const) {
      await page.type('pointNumber', String(number));
      await hasNot(text('tooFew'));
      await byKey('remove');
      await page.alert(text(reason));
      const before = canvas.getByText(text(reason));
      await byKey('remove');
      await waitFor(() => expect(before.isConnected).toBe(false));
      await page.alert(text(reason));
      await expect(button('remove')).toHaveFocus();
      await point(number, 3);
      await isOff('undo');
    }
    await byKey('west');
    await hasNot(text('meet'));
    await page.unsaved(WEST, EAST);
  },
);

const apartWest = shape([0, 0], [400, 0], [370.5, 400], [0, 400]);
/** stage3-boundary-points AC-06 AC-07 AC-08 ADM-02 D-14 O-3 */
export const Join = plays(
  () => smallServer(small(apartWest)),
  async (page) => {
    const { t, names, server, text, button, byKey, dialog, answer, closed, isAt, isOff } = page;
    await page.start(4);
    await byKey('join');
    await page.alert(text('noNear'));
    await expect(document.querySelector('dialog')).toBeNull();
    await expect(button('join')).toHaveFocus();
    await page.type('pointNumber', '3');
    await page.hasNot(text('noNear'));
    // By another way it is refused, as before.
    await page.type('longitude', String(at(400, 400)[0]));
    await page.press('moveHere');
    await page.alert(text('taken'));

    const question = t('admin.boundary.edit.joinText', { metres: 30, districts: names[EAST] });
    for (const end of ['cancel', 'escape'] as const) {
      await byKey('join');
      await expect((await dialog()).getByRole('heading')).toHaveTextContent(text('joinTitle'));
      await expect((await dialog()).getByText(question)).toBeVisible();
      if (end === 'cancel') await answer(t('common.cancel'));
      else {
        const open = document.querySelector('dialog')!;
        void fireEvent(open, new Event('cancel', { cancelable: true }));
      }
      await closed();
      await expect(button('join')).toHaveFocus();
      await expect(onMap().editing?.chosen).toEqual(at(370.5, 400));
      await isOff('undo');
    }
    await byKey('join');
    await answer(text('joinConfirm'));
    await closed();
    await page.said(text('joined'));
    await isAt(at(400, 400));
    await expect(button('join')).toHaveFocus();
    await page.has(t('admin.boundary.edit.sharedWith', { districts: names[EAST] }));
    await page.unsaved(WEST);
    await byKey('undo');
    await isAt(at(370.5, 400));
    await page.unsaved();
    await byKey('join');
    await answer(text('joinConfirm'));
    await closed();
    await byKey('save');
    await page.said(text('saved'));
    await expect(sentTo(server)[0]!.districts).toEqual([
      { districtId: WEST, outline: small().districts[0]!.outline },
    ]);
  },
);

/** stage3-boundary-points AC-03(c) AC-09 ADM-03 ADM-11 O-5 G-8: refused, lost, and saved at last. */
export const SaveAfterwards = plays(
  () => {
    let tries = 0;
    const server = smallServer(small(bentWest, bentEast), {
      saveBoundaryDraft: async (_id, change) => {
        tries += 1;
        if (tries === 1) {
          const shape = { field: 'districts.outline', reason: 'SELF_INTERSECTION' } as const;
          const errors = [{ ...shape, districtId: WEST }];
          return failsWith(400, 'VALIDATION_FAILED', { errors })();
        }
        const stored = await server.save(change);
        if (tries === 2) throw new TypeError('the connection was lost');
        return stored;
      },
    });
    return server;
  },
  async (page) => {
    const { t, names, server, text, byKey, isOff } = page;
    await page.start(3);
    await byKey('remove');
    // On the side that both have now. It stays where it is, and goes with them.
    await byKey('add');
    await page.unsaved(WEST, EAST);
    await page.hasNot(text('noChange'));
    await byKey('save');
    await page.alert(t('admin.boundary.edit.crosses', { district: names[WEST] }));
    await page.unsaved(WEST, EAST);
    await isOff('undo', false);
    await byKey('save');
    await page.alert(text('failed'));
    await expect(server.now().version).toBe(2);
    await byKey('save');
    await page.said(text('saved'));
    await expect(document.querySelector('dialog')).toBeNull();
    await expect(server.now().version).toBe(2);
    await expect(server.now().draft?.districts).toHaveLength(2);
    await page.unsaved();
  },
);

/** stage3-boundary-points AC-03(c) ADM-02 O-5: the neighbour is not sent for a point alone. */
export const NewPointGoesAlong = plays(
  () => smallServer(),
  async (page) => {
    await page.start(2);
    await page.byKey('add');
    await page.type('pointNumber', '1');
    onMap().editing?.onMove(at(0, -10));
    await page.unsaved(WEST);
    await page.byKey('save');
    await page.said(page.text('saved'));
    await expect(sentTo(page.server)[0]!.districts).toEqual([
      {
        districtId: WEST,
        outline: shape([0, -10], [400, 0], [400, 200], [400, 400], [0, 400]),
      },
    ]);
  },
);

/** stage3-boundary-points AC-NFR-01 NFR-01 NFR-03 D-10: on a phone, by keyboard alone. */
const onAPhone = (hasMap: boolean) =>
  plays(
    () => smallServer(longNames(small(apartWest))),
    async (page) => {
      const { t, canvas, text, field, button, server, isAt, point, answer, closed, said } = page;
      if (!hasMap) {
        onMap().onError();
        await page.has(t('admin.boundary.noCanvas'));
      }
      const reach = async (wanted: () => HTMLElement) => {
        for (let tabs = 0; document.activeElement !== wanted() && tabs < 50; tabs += 1) {
          await userEvent.tab();
        }
        await expect(wanted()).toHaveFocus();
      };
      const press = async (key: Parameters<typeof button>[0]) => {
        await reach(() => button(key));
        await userEvent.keyboard('{Enter}');
        await expect(document.activeElement).not.toBe(document.body);
      };
      await expect(canvas.getByRole('group', { name: text('title') })).toBeVisible();
      await reach(() => field('district'));
      await userEvent.selectOptions(field('district'), WEST);
      await press('add');
      await point(2, 5);
      await press('south');
      const longitude = field('longitude').value;
      await reach(() => field('latitude'));
      await userEvent.clear(field('latitude'));
      await userEvent.type(field('latitude'), String(at(0, -30)[1]));
      await press('moveHere');
      await waitFor(() =>
        expect(field('latitude')).toHaveValue(formatDegrees(at(0, -30)[1], page.locale)),
      );
      await expect(field('longitude')).toHaveValue(longitude);
      await press('remove');
      await said(text('removed'));
      await point(1, 4);
      await press('undo');
      await point(2, 5);
      await press('next');
      await press('next');
      await press('join');
      const open = document.querySelector<HTMLElement>('dialog')!;
      await expect(open.scrollWidth).toBeLessThanOrEqual(open.clientWidth);
      await answer(t('common.cancel'));
      await closed();
      await expect(button('join')).toHaveFocus();
      await userEvent.keyboard('{Enter}');
      await answer(text('joinConfirm'));
      await closed();
      await expect(button('join')).toHaveFocus();
      await isAt(at(400, 400));
      for (const key of ['add', 'remove', 'join'] as const) {
        const { width, height } = button(key).getBoundingClientRect();
        await expect(Math.min(width, height)).toBeGreaterThanOrEqual(24);
      }
      const { scrollWidth, clientWidth } = document.documentElement;
      await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      await press('save');
      await said(text('saved'));
      await waitFor(() => expect(page.heading()).toHaveFocus());
      await expect(sentTo(server)).toHaveLength(1);
      const discard = await page.discard();
      await reach(() => discard);
      await userEvent.keyboard('{Enter}');
      await page.confirm();
      await closed();
      await waitFor(() => expect(page.heading()).toHaveFocus());
    },
    { windowSize: { width: 360, height: 640 } },
  );
export const OnAPhone = onAPhone(true);
export const OnAPhoneWithoutMap = onAPhone(false);

/** stage3-boundary-preview AC-10(a) ADM-11 NFR-03 D-14 G-11: asked about districts that have changed. */
let later = held<BoundaryDraft>();
const changedUnderAQuestion = (kind: 'join' | 'far', now: BoundaryDraft) =>
  plays(
    () => {
      later = held<BoundaryDraft>();
      let tries = 0;
      return smallServer(unchecked(small(apartWest)), {
        getBoundaryDraft: () => {
          tries += 1;
          return tries === 1 ? Promise.resolve(unchecked(small(apartWest))) : later.promise;
        },
      });
    },
    async (page) => {
      const { t, canvas, text, press, answer, closed, server } = page;
      await page.start(3);
      const name = t('admin.boundary.problems.again');
      await userEvent.click(canvas.getByRole('button', { name }));
      if (kind === 'join') await press('join');
      else onMap().editing?.onMove(at(370, 2_000));
      await page.dialog();
      const question = document.querySelector('dialog')!.textContent;
      later.give(now);
      const wasRead = () => expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2);
      await waitFor(wasRead);
      await waitFor(() => expect(onMap().published).toEqual(now.districts));
      await expect(document.querySelector('dialog')?.textContent).toBe(question);
      await answer(text(kind === 'join' ? 'joinConfirm' : 'farConfirm'));
      await closed();
      if (now.state === 'OUT_OF_DATE') await page.has(t('admin.boundary.outOfDate'));
      else {
        await page.alert(text('mapChanged'));
        await page.isOff('undo');
      }
      await expect(onMap().draft).toEqual(now.draft?.districts ?? []);
      await page.unsaved();
      await expect(sentTo(server)).toEqual([]);
    },
  );
const otherMap = { ...small(apartWest), base: 'c'.repeat(64) };
export const JoinOnOtherDistricts = changedUnderAQuestion('join', otherMap);
export const FarOnOtherDistricts = changedUnderAQuestion('far', otherMap);
export const JoinOnAnOldDraft = changedUnderAQuestion('join', {
  ...{ ...smallSaved(2, { [EAST]: small().districts[1]!.outline }), state: 'OUT_OF_DATE' },
  base: 'c'.repeat(64),
});

/** stage3-boundary-preview AC-10(b) ADM-11 NFR-03 D-14 G-11: a new question ends what was said. */
export const OldRefusalGoes = plays(
  () =>
    smallServer(smallSaved(1, { [WEST]: apartWest }), {
      saveBoundaryDraft: failsWith(503, 'SERVICE_UNAVAILABLE'),
    }),
  async (page) => {
    const { t, text, press, answer, closed, ask, confirm, hasNot } = page;
    await page.start(3);
    await press('north');
    for (const kind of ['join', 'far', 'discard'] as const) {
      await press('save');
      await page.alert(text('failed'));
      if (kind === 'join') await press('join');
      else if (kind === 'far') onMap().editing?.onMove(at(370, 2_000));
      else await ask();
      await page.dialog();
      await hasNot(text('failed'));
      await answer(t('common.cancel'));
      await closed();
      await hasNot(text('failed'));
    }
    // A note about a point goes in the same way.
    await page.type('pointNumber', '4');
    await press('join');
    await page.alert(text('noNear'));
    await ask();
    await hasNot(text('noNear'));
    await confirm();
    await closed();
    await page.said(t('admin.boundary.discard.done'));
    await hasNot(text('noNear'));
    await hasNot(text('failed'));
  },
);

/** stage3-boundary-preview AC-NFR-01 NFR-01 D-14: points that are closer than a metre. */
const closeWest = shape([0, 0], [400, 0], [399.8, 400], [399.6, 400], [0, 400]);
export const LessThanAMetre = plays(
  () => smallServer(small(closeWest)),
  async (page) => {
    const { t, names, text, press, dialog, answer, closed } = page;
    await page.start(4);
    await page.has(text('distanceNear'));
    await page.type('pointNumber', '3');
    await page.hasNot(text('distanceNear'));
    await press('join');
    const question = t('admin.boundary.edit.joinText', { metres: 1, districts: names[EAST] });
    await expect((await dialog()).getByText(question)).toBeVisible();
    await answer(t('common.cancel'));
    await closed();
  },
);

/** stage3-boundary-points AC-09(c) ADM-03 G-9: the new point makes it more bytes than are taken. */
const MAX_BYTES = 262_144;
const SOUTH = -50.1234567;
/** Long numbers, so that the other limit, of 10,000 positions, is not reached. */
const fullWest = (): Outline => {
  const corners: Position[] = [
    [-179.1234567, SOUTH],
    [-179.1034567, SOUTH],
  ];
  const north = Array.from({ length: 9_900 }, (_it, index): Position => [
    Number((-179.1034561 - index * 2e-6).toFixed(7)),
    -50.1134567,
  ]);
  const of = (count: number): Outline => ({
    type: 'MultiPolygon',
    coordinates: [[[...corners, ...north.slice(0, count), corners[0]!]]],
  });
  const bytes = (count: number) =>
    JSON.stringify({
      ...{ version: 1, base: small().base },
      districts: [{ districtId: WEST, outline: of(count) }],
    }).length;
  let count = north.length;
  while (bytes(count) > MAX_BYTES) count -= 1;
  return of(count);
};
export const TooManyBytesWithAPoint: Story = {
  ...plays(
    () => smallServer(small(fullWest())),
    async (page) => {
      const { text, press, server } = page;
      await page.start(1);
      onMap().editing?.onMove([-179.1234567, -50.1235567]);
      await press('save');
      await page.said(text('saved'));
      await expect(sentTo(server)).toHaveLength(1);
      const sent = JSON.stringify(sentTo(server)[0]).length;
      await expect(sent).toBeLessThanOrEqual(MAX_BYTES);
      await expect(sent).toBeGreaterThan(MAX_BYTES - 27);
      await expect(
        sentTo(server)[0]!.districts[0]!.outline.coordinates.flat(2).length,
      ).toBeLessThan(10_000);
      await press('add');
      onMap().editing?.onMove([-179.1134567, -50.1236567]);
      await page.unsaved(WEST);
      await press('save');
      await page.alert(text('tooLarge'));
      await expect(sentTo(server)).toHaveLength(1);
    },
  ),
  parameters: { windows: [] },
};
