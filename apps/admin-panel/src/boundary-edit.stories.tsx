import type { BoundaryDraft, BoundaryProblem } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, waitFor } from 'storybook/test';
import {
  openEditor,
  sentTo,
  small,
  smallSaved,
  smallServer,
  type EditorPage,
  type Server,
} from './boundary-edit-story-kit.tsx';
import { at, EAST, shape, WEST, westShape, westWithMiddle } from './boundary-example.ts';
import { BoundaryPage } from './boundary-page.tsx';
import { stepFrom } from './boundary-shape.ts';
import { onMap, standIn, StandInMap, unchecked, withoutWork } from './boundary-story-kit.tsx';
import { adminCityA, expectHelp, inPanel, person, SIZES } from './story-kit.tsx';

const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: moving',
  component: BoundaryPage,
  decorators: [inPanel],
  beforeEach: withoutWork,
  parameters: { help: 'district-boundaries', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: smallServer(), map: StandInMap },
};
export default meta;
type Story = StoryObj<typeof BoundaryPage>;

const plays = (
  start: () => Server,
  play: (page: EditorPage & { server: Server }) => Promise<void>,
  parameters: Story['parameters'] = {},
): Story => {
  const server = start();
  return {
    parameters,
    args: { api: server },
    // The story keeps its arguments, so the same object answers as a new one.
    beforeEach: () => void Object.assign(server, start()),
    play: async (context) => {
      const page = openEditor(context);
      await page.title();
      await play({ ...page, server });
    },
  };
};
const CORNER = at(400, 400);
const GAP: BoundaryProblem = {
  ...{ kind: 'GAP', districtIds: [WEST], areaM2: 900, published: true },
  outline: shape([0, 0], [30, 0], [30, 30], [0, 30]),
};

/** stage3-boundary-move AC-01 ADM-02 NFR-03 D-05 D-11 G-14 O-5: by keyboard only. */
const choosing = (start: () => BoundaryDraft) =>
  plays(
    () => smallServer(start()),
    async (page) => {
      const { t, canvas, names, text, button, field, type, isOff, point, has, hasNot, isAt } = page;
      await has(text('outside'));
      await expect(field('district')).toHaveDisplayValue(text('choose'));
      await expect(canvas.queryByLabelText(text('part'))).toBeNull();
      await waitFor(() => expect(onMap().editing).toMatchObject({ points: [], chosen: null }));

      field('district').focus();
      await userEvent.selectOptions(field('district'), names[WEST]!);
      await point(1, 4);
      const options = [...field('part').querySelectorAll('option')].map((it) => it.textContent);
      await expect(options).toEqual([
        t('admin.boundary.edit.all', { number: '4' }),
        t('admin.boundary.edit.with', { district: names[EAST], number: '2' }),
        t('admin.boundary.edit.own', { number: '2' }),
      ]);
      await has(text('notShared'));
      await expect(
        canvas.queryByText(t('admin.boundary.edit.distance', { metres: '400' })),
      ).toBeNull();
      await expect(onMap().editing?.points).toEqual(westShape.coordinates[0]![0]!.slice(0, -1));
      await expect(onMap().editing?.chosen).toEqual(at(0, 0));
      await expect(onMap().editing?.lookAt?.at).toEqual(at(0, 0));

      await userEvent.selectOptions(field('part'), options[1]!);
      await point(1, 2);
      await isAt(at(400, 0));
      await has(t('admin.boundary.edit.sharedWith', { districts: names[EAST] }));
      await isOff('previous');
      const next = button('next');
      next.focus();
      await userEvent.keyboard('{Enter}');
      await point(2, 2);
      await isAt(CORNER);
      await has(t('admin.boundary.edit.distance', { metres: '400' }));
      await isOff('next');
      // Pressed once more at the end, it stays there.
      await userEvent.keyboard('{Enter}');
      await point(2, 2);
      await expect(next).toHaveFocus();
      button('previous').focus();
      await userEvent.keyboard(' ');
      await point(1, 2);
      await expect(button('previous')).toHaveFocus();
      await type('pointNumber', '2');
      await point(2, 2);
      await type('pointNumber', '3');
      await point(2, 2);

      await userEvent.selectOptions(field('part'), options[0]!);
      await point(1, 4);
      button('nearest').focus();
      standIn.middle = at(20, 390);
      await userEvent.keyboard('{Enter}');
      await point(4, 4);
      await isAt(at(0, 400));
      await expect(onMap().editing?.chosen).toEqual(at(0, 400));
      // All points of the district stay on the map, and those of the others never come.
      await expect(onMap().editing?.points).toHaveLength(4);

      await hasNot(text('zoomIn'));
      onMap().editing?.onPointsShown(false);
      await has(text('zoomIn'));
      onMap().editing?.onChoose(CORNER);
      await point(3, 4);
      await expect(onMap().editing?.lookAt?.at).toEqual(at(0, 400));
      await page.chooseDistrict(EAST);
      await point(1, 4);
      await page.unsaved();
    },
  );
export const Choose = choosing(() => small());
export const ChooseInADraft = choosing(() =>
  smallSaved(3, { [EAST]: shape([400, 0], [800, 0], [820, 400], [400, 400]) }, false),
);

/** stage3-boundary-move AC-02(a) ADM-02 D-04 G-1 G-10 G-12: what the page sends, shows and says. */
export const ByButtons = plays(
  () => smallServer({ ...small(), problems: { total: 1, items: [GAP] } }),
  async (page) => {
    const { t, canvas, server, text, press, isOff, has, hasNot, isAt, names, entries } = page;
    await page.start(3);
    await isOff('save');
    await isOff('undo');
    await expect(
      canvas.getByLabelText(t('admin.boundary.edit.metres', { number: 10 })),
    ).toBeChecked();
    await hasNot(text('notIncluded'));
    await has(t('admin.boundary.legend.overlap'));
    await press('west');
    const to = stepFrom(CORNER, 'west', 10);
    await isAt(to);
    await expect(page.button('west')).toHaveFocus();
    await page.saidMoved(to);
    await page.unsaved(WEST, EAST);
    await has(text('tabOnly'));
    await has(text('notIncluded'));
    await has(text('legendOverlap'));
    await has(text('legendGap'));
    await hasNot(t('admin.boundary.legend.overlap'));
    await has(t('admin.boundary.noDraft'));
    await expect(canvas.getAllByText(t('admin.boundary.inDraft'))).toHaveLength(2);
    await expect(entries('districts')[0]).toHaveTextContent(t('admin.boundary.inDraft'));
    await expect(page.drawn(WEST)).toContainEqual(to);
    await expect(page.drawn(EAST)).toContainEqual(to);
    await expect(onMap().published).toEqual(small().districts);
    await expect(names[WEST]).toBeTruthy();
    await press('save');
    await page.said(text('saved'));
    const moved = (ring: readonly (readonly number[])[]) =>
      ring.map((it) => (String(it) === String(CORNER) ? to : it));
    await expect(sentTo(server)).toEqual([
      {
        ...{ version: 1, base: small().base },
        districts: small().districts.map(({ districtId, outline }) => ({
          districtId,
          outline: { type: 'MultiPolygon', coordinates: [[moved(outline.coordinates[0]![0]!)]] },
        })),
      },
    ]);
  },
);

/** stage3-boundary-move AC-02(b) ADM-02 D-05 G-1 G-10: a comma and a point, in either language. */
export const ByCoordinates = plays(
  () => smallServer(small(westWithMiddle)),
  async (page) => {
    const { t, server, names, type, press, has, isAt, button } = page;
    await page.start(3);
    await isAt(at(400, 200));
    await has(t('admin.boundary.edit.sharedWith', { districts: names[EAST] }));
    const to = at(390, 205);
    await type('longitude', String(to[0]));
    await type('latitude', String(to[1]).replace('.', ','));
    await press('moveHere');
    await page.saidMoved(to);
    await isAt(to);
    await expect(button('moveHere')).toHaveFocus();
    await page.unsaved(WEST, EAST);
    // A hundred metres more, in the direction that is chosen.
    await userEvent.click(
      page.canvas.getByLabelText(t('admin.boundary.edit.metres', { number: 100 })),
    );
    await press('north');
    const last = stepFrom(to, 'north', 100);
    await isAt(last);
    await press('save');
    await page.said(page.text('saved'));
    for (const { outline } of sentTo(server)[0]!.districts) {
      await expect(outline.coordinates[0]![0]).toContainEqual(last);
      await expect(outline.coordinates[0]![0]).not.toContainEqual(at(400, 200));
    }
    await expect(sentTo(server)[0]!.districts).toHaveLength(2);
  },
);

/** stage3-boundary-move AC-03 (the stand-in map) ADM-02 D-05 D-10 G-8 */
export const OnTheMap = plays(
  () => smallServer(),
  async (page) => {
    const { t, canvas, text, button, press, hasNot, isAt, isOff } = page;
    await page.start(4);
    const cancel = () => canvas.queryByRole('button', { name: t('common.cancel') });
    const armed = (is: boolean) => waitFor(() => expect(onMap().editing?.armed).toBe(is));
    await armed(false);
    // Waiting is ended without a place.
    for (const end of [
      () => userEvent.click(cancel()!),
      () => userEvent.keyboard('{Escape}'),
      () => {
        const dialog = document.createElement('dialog');
        document.body.append(dialog);
        dialog.append(document.createElement('button'));
        dialog.showModal();
        dialog.close();
        dialog.remove();
      },
    ]) {
      await press('onMap');
      await armed(true);
      await page.said(text('onMapWait'));
      await Promise.resolve(end());
      await armed(false);
      await hasNot(text('onMapWait'));
      await expect(cancel()).toBeNull();
      await waitFor(() => expect(button('onMap')).toHaveFocus());
      await isAt(at(0, 400));
      await isOff('undo');
    }
    // A control that ends it keeps the focus, and what is typed goes on there.
    await press('onMap');
    await armed(true);
    await page.type('pointNumber', '4');
    await armed(false);
    await expect(page.field('pointNumber')).toHaveFocus();
    await press('onMap');
    await armed(true);
    onMap().editing?.onMove(at(-20, 420));
    await isAt(at(-20, 420));
    await armed(false);
    await waitFor(() => expect(button('onMap')).toHaveFocus());
    await page.saidMoved(at(-20, 420));
    await page.unsaved(WEST);
    // A drag is a step of its own.
    onMap().editing?.onMove(at(-40, 440));
    await isAt(at(-40, 440));
    await press('undo');
    await isAt(at(-20, 420));
    await press('undo');
    await isAt(at(0, 400));
    await page.unsaved();
  },
);

/** stage3-boundary-move AC-04(a)(c) D-14 O-6 G-9: refused by every way, and nothing to undo. */
export const Refused = plays(
  () => smallServer(),
  async (page) => {
    const { canvas, text, press, type, field, isOff, isAt, hasNot } = page;
    await page.start(1);
    const first = at(0, 0);
    await hasNot(text('taken'));
    onMap().editing?.onMove(at(800, 400));
    await page.alert(text('taken'));
    await isOff('undo');
    await isAt(first);
    await press('west');
    await hasNot(text('taken'));
    await press('undo');
    await isAt(first);
    await type('latitude', String(at(0, 400)[1]));
    await press('moveHere');
    await page.alert(text('taken'));
    await expect(onMap().editing?.chosen).toEqual(first);
    await isOff('undo');

    for (const [latitude, longitude, wrong] of [
      ['', '30', 'latitude'],
      ['90,1', '30', 'latitude'],
      ['50', '-180.5', 'longitude'],
      ['50', 'east', 'longitude'],
    ] as const) {
      await type('latitude', latitude);
      await type('longitude', longitude);
      await press('moveHere');
      const reason = text(wrong === 'latitude' ? 'badLatitude' : 'badLongitude');
      await expect(field(wrong)).toHaveAccessibleDescription(reason);
      await expect(field(wrong)).toHaveFocus();
      await expect(canvas.queryAllByText(/./, { selector: '[id$=-error]' })).toHaveLength(1);
      await isOff('undo');
    }
    // With Enter the focus is there already, so the reason is said, each time.
    for (let tries = 0; tries < 2; tries += 1) {
      const before = canvas.queryByText(text('badLatitude'), { selector: '[role=status] *' });
      await type('latitude', 'abc');
      await userEvent.keyboard('{Enter}');
      await expect(field('latitude')).toHaveFocus();
      const reason = await canvas.findByText(text('badLatitude'), { selector: '[role=status] *' });
      await expect(reason).not.toBe(before);
    }
    await expect(onMap().editing?.chosen).toEqual(first);
    // Across the border: the save judges that.
    onMap().editing?.onMove(at(500, 300));
    await isAt(at(500, 300));
    await page.unsaved(WEST);
  },
);

/** stage3-boundary-move AC-04(b) O-4 G-10 */
export const Far = plays(
  () => smallServer(),
  async (page) => {
    const { t, text, button, press, type, dialog, answer, closed, isOff, isAt } = page;
    await page.start(4);
    const title = t('admin.boundary.edit.farTitle', {
      metres: '1' + { uk: '\u00a0', en: ',' }[page.locale] + '100',
    });
    await type('latitude', String(at(0, 1_500)[1]));
    await press('moveHere');
    await expect((await dialog()).getByRole('heading')).toHaveTextContent(
      title.replace('\u00a0', ' '),
    );
    await expect((await dialog()).getByText(text('farText'))).toBeVisible();
    await answer(t('common.cancel'));
    await closed();
    await isOff('undo');
    await expect(button('moveHere')).toHaveFocus();
    await expect(onMap().editing?.chosen).toEqual(at(0, 400));
    await press('moveHere');
    await dialog();
    void fireEvent(document.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    await closed();
    await isOff('undo');
    await press('moveHere');
    await answer(text('farConfirm'));
    await closed();
    await isAt(at(0, 1_500));
    await expect(button('moveHere')).toHaveFocus();
    await press('undo');
    await isAt(at(0, 400));
    await page.unsaved();
  },
);

/** stage3-boundary-move AC-05 ADM-02 D-09 */
export const Undo = plays(
  () => smallServer(),
  async (page) => {
    const { canvas, text, field, press, point, isAt, isOff, button, hasNot, names } = page;
    await page.start(3);
    await press('west');
    await press('west');
    await page.chooseDistrict(EAST);
    await page.type('pointNumber', '2');
    await press('east');
    await page.unsaved(WEST, EAST);
    const moved = [at(390, 400), at(380, 400)];
    for (const [district, number, place] of [
      [EAST, 2, at(800, 0)],
      [WEST, 3, moved[0]!],
      [WEST, 3, CORNER],
    ] as const) {
      await press('undo');
      await page.said(text('undone'));
      await expect(field('district')).toHaveDisplayValue(names[district]!);
      await point(number, 4);
      await waitFor(() =>
        expect(onMap().editing!.chosen!.map((it, i) => Math.abs(it - place[i]!) < 2e-7)).toEqual(
          ...([[true, true]] as const),
        ),
      );
    }
    await page.unsaved();
    await isAt(CORNER);
    await isOff('undo');
    await isOff('save');
    await expect(button('undo')).toHaveFocus();
    await hasNot(text('notIncluded'));
    await hasNot(text('legendGap'));
    await waitFor(() => expect(onMap().draft).toEqual([]));
    await expect(canvas.queryAllByText(page.t('admin.boundary.inDraft'))).toEqual([]);
  },
);

const LONG = {
  uk: 'Староконстантинопільськопереяславськохмельницький район міста',
  en: 'Northwesternsuperextraordinarilyunbrokennameofa District City',
};
const long = () => ({
  ...small(),
  districts: small().districts.map((it, index) => ({
    ...it,
    name: { uk: `${LONG.uk} ${index}`, en: `${LONG.en} ${index}` },
  })),
  problems: { total: 2, items: [GAP, GAP] },
});
/** stage3-boundary-move AC-NFR-01 NFR-03 D-10: on a phone, by keyboard, with and without a map. */
const onAPhone = (hasMap: boolean) =>
  plays(
    () => smallServer(long()),
    async (page) => {
      const { t, canvas, text, field, button, isAt, server, heading } = page;
      if (!hasMap) {
        onMap().onError();
        await page.has(t('admin.boundary.noCanvas'));
      }
      field('district').focus();
      await userEvent.selectOptions(field('district'), WEST);
      const press = async (key: Parameters<typeof button>[0]) => {
        const wanted = button(key);
        for (let tabs = 0; document.activeElement !== wanted && tabs < 40; tabs += 1) {
          await userEvent.tab();
        }
        await expect(wanted).toHaveFocus();
        await userEvent.keyboard('{Enter}');
      };
      await press('next');
      await press('next');
      await press('west');
      await isAt(stepFrom(CORNER, 'west', 10));
      for (const key of ['onMap', 'nearest'] as const) {
        await expect(canvas.queryAllByRole('button', { name: text(key) })).toHaveLength(
          hasMap ? 1 : 0,
        );
      }
      const controls = [
        ...canvas.getByRole('main').querySelectorAll('button, select, input:not([type=radio])'),
      ];
      for (const control of controls) {
        const { width, height } = control.getBoundingClientRect();
        await expect(Math.min(width, height)).toBeGreaterThanOrEqual(24);
      }
      const { scrollWidth, clientWidth } = document.documentElement;
      await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      const shows = canvas.queryAllByRole('button', { name: new RegExp(t('admin.boundary.show')) });
      await expect(shows).toHaveLength(hasMap ? 4 : 0);
      await expect(new Set(shows.map((it) => it.getAttribute('aria-label'))).size).toBe(
        shows.length,
      );
      await expect(canvas.queryAllByRole('list', { name: t('district.legend') })).toHaveLength(
        hasMap ? 1 : 0,
      );
      await press('save');
      await page.said(text('saved'));
      await waitFor(() => expect(heading()).toHaveFocus());
      await expect(sentTo(server)).toHaveLength(1);
    },
    { windowSize: { width: 360, height: 640 } },
  );
export const OnAPhone = onAPhone(true);
export const OnAPhoneWithoutMap = onAPhone(false);

/** stage3-boundary-page AC-05 ADM-03: a check that finds out nothing new is heard too. */
export const CheckAgainByKeyboard = plays(
  () => smallServer(unchecked(small())),
  async ({ t, canvas, server, said }) => {
    const text = t('admin.boundary.problems.unchecked');
    await said(text);
    const before = canvas.getByText(text);
    const again = canvas.getByRole('button', { name: t('admin.boundary.problems.again') });
    server.store({ ...unchecked(small()) });
    again.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(before.isConnected).toBe(false));
    await said(text);
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2);
    await expect(again).toHaveFocus();
  },
);
