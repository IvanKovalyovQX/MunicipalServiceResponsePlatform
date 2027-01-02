import type { BoundaryDraft } from '@msrp/contracts';
import { problemText } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, spyOn, userEvent, waitFor } from 'storybook/test';
import {
  held,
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
  SAVED,
  StandInMap,
  unchecked,
  withoutWork,
} from './boundary-story-kit.tsx';
import { TASK_LIMIT_MS } from './boundary-tasks.ts';
import { adminCityA, expectHelp, failsWith, inPanel, person, SIZES } from './story-kit.tsx';

const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: saving',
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

const plays = (start: () => Server, play: (page: Page) => Promise<void>): Story => {
  const server = start();
  return {
    args: { api: server },
    beforeEach: () => void Object.assign(server, start()),
    play: async (context) => {
      const page = openEditor(context);
      await page.title();
      await play({ ...page, server });
    },
  };
};
const theirEast = shape([400, 0], [800, 0], [820, 400], [400, 400]);
/** A draft in which another admin changed East. */
const theirs = (version = 4) => smallSaved(version, { [EAST]: theirEast }, false);
const MOVED = at(0, 410);
const westMoved = shape([0, 0], [400, 0], [400, 400], [0, 410]);
/** West alone: its own corner, 10 m to the north. */
const moveWest = async (page: EditorPage) => {
  await page.start(4);
  onMap().editing?.onMove(MOVED);
  await page.unsaved(WEST);
};
const westOf = (change: { districts: readonly { districtId: string; outline: unknown }[] }) =>
  change.districts.find(({ districtId }) => districtId === WEST)?.outline;
const isLocked = async ({ isOff }: EditorPage, is = true) => {
  // stage3-boundary-points AC-10(b): nor are points added, removed or joined.
  const points = ['add', 'remove', 'join'] as const;
  for (const key of ['west', 'moveHere', 'onMap', 'undo', 'save', ...points] as const) {
    await isOff(key, is);
  }
  await waitFor(() => expect(onMap().editing?.locked).toBe(is));
};

/** stage3-boundary-move AC-06(a) ADM-11 G-3 G-4 G-12 */
let answer = held<BoundaryDraft>();
export const Save = plays(
  () => {
    answer = held<BoundaryDraft>();
    return smallServer(theirs(), { saveBoundaryDraft: () => answer.promise });
  },
  async (page) => {
    const { t, canvas, server, text, button, press, has, hasNot, heading } = page;
    await moveWest(page);
    button('save').focus();
    await userEvent.dblClick(button('save'));
    await isLocked(page);
    const discard = canvas.getByRole('button', { name: t('admin.boundary.discard.action') });
    await expect(discard).toHaveAttribute('aria-disabled', 'true');
    await press('undo');
    onMap().editing?.onMove(at(0, 420));
    await page.unsaved(WEST);
    await expect(sentTo(server)).toEqual([
      {
        ...{ version: 4, base: small().base },
        districts: [
          { districtId: WEST, outline: westMoved },
          { districtId: EAST, outline: theirEast },
        ],
      },
    ]);
    const now = smallSaved(5, { [WEST]: westMoved, [EAST]: theirEast });
    server.store(now);
    answer.give(now);
    await page.said(text('saved'));
    await page.unsaved();
    await has(t('admin.boundary.problems.ofDraft'));
    await has(t('admin.boundary.problems.none'));
    await hasNot(text('notIncluded'));
    await has(t('admin.boundary.savedByMe', { time: page.timeOf(now.draft!.savedAt) }));
    await page.isOff('undo');
    await page.isOff('save');
    await page.isOff('west', false);
    await waitFor(() => expect(heading()).toHaveFocus());
    // The point is still chosen, and the next save begins from this one.
    await page.isAt(MOVED);
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(1);
    await press('north');
    await press('save');
    await waitFor(() => expect(sentTo(server)).toHaveLength(2));
    await expect(sentTo(server)[1]?.version).toBe(5);
  },
);

/** stage3-boundary-move AC-06 ADM-03 D-08: "not checked" is never "none". */
export const SavedUnchecked = plays(
  () => {
    const server = smallServer();
    return smallServer(small(), {
      saveBoundaryDraft: async (_id, change) => unchecked(await server.save(change)),
      getBoundaryChanges: (_id, seen) => Promise.resolve(changesOf(seen)),
    });
  },
  async (page) => {
    await moveWest(page);
    await page.press('save');
    await page.said(page.text('saved'));
    await page.has(page.t('admin.boundary.problems.unchecked'));
    await page.hasNot(page.t('admin.boundary.problems.none'));
  },
);

/** stage3-boundary-move AC-06(b) ADM-11 G-3 */
export const RemoveDraft = plays(
  () => smallServer(smallSaved(4, { [WEST]: westMoved })),
  async (page) => {
    const { t, server, text, press, button, dialog, answer: reply, closed, has, heading } = page;
    await page.start(4);
    onMap().editing?.onMove(at(0, 400));
    await page.unsaved(WEST);
    await press('save');
    await expect((await dialog()).getByText(text('removeText'))).toBeVisible();
    await reply(t('common.cancel'));
    await closed();
    await expect(button('save')).toHaveFocus();
    await press('save');
    await dialog();
    void fireEvent(document.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    await closed();
    await expect(sentTo(server)).toEqual([]);
    await page.unsaved(WEST);
    await press('save');
    await reply(text('removeConfirm'));
    await closed();
    await page.said(text('samePublished'));
    await expect(sentTo(server)).toEqual([{ version: 4, base: small().base, districts: [] }]);
    await has(t('admin.boundary.noDraft'));
    await expect(server.getBoundaryDraft).toHaveBeenCalledTimes(2);
    await has(t('admin.boundary.problems.none'));
    await page.unsaved();
    await waitFor(() => expect(heading()).toHaveFocus());
  },
);

const shapes = failsWith(400, 'VALIDATION_FAILED', {
  errors: [
    { field: 'districts.outline', reason: 'SELF_INTERSECTION', districtId: WEST, place: at(5, 5) },
    { field: 'districts.outline', reason: 'INVALID', districtId: EAST },
  ],
});
/** stage3-boundary-move AC-07(a) ADM-03 G-11 */
export const WrongShapes = plays(
  () => smallServer(small(), { saveBoundaryDraft: shapes }),
  async (page) => {
    const { t, canvas, names, button, press, hasNot, announced } = page;
    const crosses = t('admin.boundary.edit.crosses', { district: names[WEST] });
    const notArea = t('admin.boundary.edit.notArea', { district: names[EAST] });
    await moveWest(page);
    for (const next of ['north', 'undo'] as const) {
      await press('save');
      await page.alert(crosses);
      await page.alert(notArea);
      await expect(button('save')).toHaveFocus();
      const shows = [...canvas.getByRole('alert').querySelectorAll('button')];
      await expect(shows.map((it) => it.getAttribute('aria-label'))).toEqual([
        `${t('admin.boundary.show')}: ${crosses}`,
      ]);
      await userEvent.click(shows[0]!);
      await announced(names[WEST]!);
      const marked = onMap().place!;
      await expect(marked.highlighted).toBe(true);
      const ring = marked.outlines[0]!.coordinates[0]![0]!;
      const middle = [0, 1].map((i) => (ring[0]![i]! + ring[2]![i]!) / 2);
      await expect(middle[0]).toBeCloseTo(at(5, 5)[0], 7);
      await expect(middle[1]).toBeCloseTo(at(5, 5)[1], 7);
      await page.unsaved(WEST);
      await press(next);
      await hasNot(crosses);
      await expect(button(next)).toHaveFocus();
    }
  },
);

const refused = (failure: () => Promise<never>, textOf: (page: Page) => string): Story => {
  let isOver = false;
  return plays(
    () => {
      isOver = false;
      const real = smallServer();
      return smallServer(small(), {
        saveBoundaryDraft: (_id, change) => (isOver ? real.save(change) : failure()),
      });
    },
    async (page) => {
      const { server, press, button, text, isOff } = page;
      await moveWest(page);
      await press('save');
      await page.alert(textOf(page));
      await expect(button('save')).toHaveFocus();
      await page.unsaved(WEST);
      await isOff('undo', false);
      await expect(sentTo(server)).toHaveLength(1);
      isOver = true;
      await press('save');
      await page.said(text('saved'));
      await expect(page.canvas.queryByRole('alert')).toBeNull();
      await expect(sentTo(server)[1]).toEqual(sentTo(server)[0]);
      await expect(westOf(sentTo(server)[1]!)).toEqual(westMoved);
    },
  );
};
/** stage3-boundary-move AC-07(b)(c) ADM-11 G-4 G-11: nothing is lost, and nothing is sent by itself. */
export const TooLong = refused(
  failsWith(400, 'VALIDATION_FAILED', {
    errors: [{ field: 'districts.points', reason: 'TOO_LONG' }],
  }),
  ({ text }) => text('tooLarge'),
);
export const TooManyBytes = refused(failsWith(413, 'VALIDATION_FAILED'), ({ text }) =>
  text('tooLarge'),
);
export const Unavailable = refused(failsWith(503, 'SERVICE_UNAVAILABLE'), ({ text }) =>
  text('failed'),
);
export const Upstream = refused(failsWith(502, 'UPSTREAM_UNAVAILABLE'), ({ text }) =>
  text('failed'),
);
export const NoNetwork = refused(
  () => Promise.reject(new TypeError('no network')),
  ({ text }) => text('failed'),
);
export const Forbidden = refused(failsWith(403, 'FORBIDDEN'), ({ t }) =>
  problemText(t, new ApiError(403, 'FORBIDDEN')),
);

/** stage3-boundary-move AC-06 ADM-03 G-11: more than the server takes is not sent. */
const many = () => {
  const north = Array.from({ length: 10_001 }, (_it, index) => [400 - index * 0.04, 400] as const);
  return shape([0, 0], [400, 0], ...north, [-1, 400]);
};
export const TooLargeToSend: Story = {
  ...plays(
    () => smallServer(small(many())),
    async (page) => {
      await page.start(1);
      onMap().editing?.onMove(at(0, -10));
      await page.unsaved(WEST);
      await page.press('save');
      await page.alert(page.text('tooLarge'));
      await expect(sentTo(page.server)).toEqual([]);
    },
  ),
  parameters: { windows: [] },
};

/** In the zone of the city, which is far from the one of the browser. */
const conflictOf = (page: Page, kind: 'theirs' | 'mineElsewhere') =>
  page.t(`admin.boundary.edit.${kind}`, { time: SAVED[page.locale] });
const withTime = (data: BoundaryDraft): BoundaryDraft => ({
  ...data,
  draft: { ...data.draft!, savedAt: '2027-01-01T23:30:00.000Z' },
});

const conflicting = (isOwn: boolean) =>
  plays(
    () => smallServer(),
    async (page) => {
      const { t, server, text, press, button, answer: reply, dialog, closed, heading } = page;
      const other = withTime(smallSaved(2, { [EAST]: theirEast }, isOwn));
      const said = conflictOf(page, isOwn ? 'mineElsewhere' : 'theirs');
      await moveWest(page);
      server.store(other);
      await press('save');
      await page.alert(said);
      await isLocked(page);
      await page.unsaved(WEST);
      await expect(sentTo(server)).toHaveLength(1);

      await press('open');
      await expect((await dialog()).getByText(text('openText'))).toBeVisible();
      await reply(t('common.cancel'));
      await closed();
      await expect(button('open')).toHaveFocus();
      await page.unsaved(WEST);
      await press('open');
      await reply(text('open'));
      await closed();
      await page.unsaved();
      await expect(page.canvas.queryByText(said)).toBeNull();
      await waitFor(() => expect(heading()).toHaveFocus());
      await expect(page.drawn(EAST)).toEqual(theirEast.coordinates[0]![0]);
      await expect(page.drawn(WEST)).toBeUndefined();
      // The point that was moved is not there any more.
      await page.start(1);
      await page.isOff('west', false);
      await expect(sentTo(server)).toHaveLength(1);
    },
  );
/** stage3-boundary-move AC-08(a) ADM-11 D-07 G-2: open what was saved. */
export const OpenTheirs = conflicting(false);
export const OpenMine = conflicting(true);

/** stage3-boundary-move AC-08(a) ADM-11 D-07 G-2: replace it, and be asked again after another save. */
export const Replace = plays(
  () => smallServer(),
  async (page) => {
    const { t, server, text, press, button, answer: reply, dialog, closed, heading } = page;
    await moveWest(page);
    server.store(withTime(smallSaved(2, { [EAST]: theirEast }, false)));
    await press('save');
    await page.alert(conflictOf(page, 'theirs'));
    await press('replace');
    await expect((await dialog()).getByText(text('replaceText'))).toBeVisible();
    await reply(t('common.cancel'));
    await closed();
    await expect(button('replace')).toHaveFocus();
    await expect(sentTo(server)).toHaveLength(1);

    server.store(smallSaved(3, { [EAST]: theirEast }, false));
    await press('replace');
    await reply(text('replace'));
    await closed();
    await waitFor(() => expect(sentTo(server)).toHaveLength(2));
    await expect(sentTo(server)[1]?.version).toBe(2);
    await waitFor(() => page.isOff('replace', false));
    await page.unsaved(WEST);
    await expect(button('replace')).toHaveFocus();
    await expect(page.canvas.queryByText(text('saved'))).toBeNull();

    await press('replace');
    await reply(text('replace'));
    await page.said(text('saved'));
    await expect(sentTo(server)[2]).toEqual({
      ...{ version: 3, base: small().base },
      districts: [{ districtId: WEST, outline: westMoved }],
    });
    await waitFor(() => expect(heading()).toHaveFocus());
    await page.unsaved();
  },
);

/** stage3-boundary-move AC-08(a) ADM-11 D-07: the draft is no more. */
export const Discarded = plays(
  () => smallServer(smallSaved(4, { [EAST]: theirEast })),
  async (page) => {
    const { server, text, press, answer: reply } = page;
    await moveWest(page);
    server.store({ ...small(), version: 5 });
    await press('save');
    await page.alert(text('discarded'));
    await page.has(page.t('admin.boundary.noDraft'));
    await press('replace');
    await reply(text('replace'));
    await page.said(text('saved'));
    await expect(sentTo(server)[1]).toMatchObject({ version: 5 });
    await expect(sentTo(server)[1]?.districts).toHaveLength(2);
  },
);

/** stage3-boundary-move AC-08(c) ADM-11 O-3 G-2: the map was published anew. */
const mapChanged = (state: 'CURRENT' | 'OUT_OF_DATE', how: 'save' | 'check', field?: 'draft') =>
  plays(
    () =>
      smallServer(how === 'check' ? unchecked(theirs()) : theirs(), {
        ...(field && {
          saveBoundaryDraft: failsWith(409, 'CONFLICT', { errors: [{ field, reason: 'INVALID' }] }),
        }),
      }),
    async (page) => {
      const { t, canvas, server, text, button, press, dialog, closed, answer: reply } = page;
      await moveWest(page);
      if (how === 'check') {
        await press('onMap');
        await waitFor(() => expect(onMap().editing?.armed).toBe(true));
      }
      const next = { ...theirs(), base: 'c'.repeat(64), state };
      server.store(state === 'OUT_OF_DATE' || how === 'check' ? unchecked(next) : next);
      if (how === 'save') await press('save');
      else {
        await userEvent.click(
          canvas.getByRole('button', { name: t('admin.boundary.problems.again') }),
        );
      }
      await page.alert(text('mapChanged'));
      await page.unsaved(WEST);
      // "Save draft" goes with an old map.
      if (how === 'save') {
        await waitFor(() => expect(page.heading()).toHaveFocus());
      }
      for (const key of ['open', 'replace'] as const) {
        await expect(canvas.queryByRole('button', { name: text(key) })).toBeNull();
      }
      // stage3-boundary-points AC-10(c)(e): to drop them is the only thing to do with the changes.
      for (const key of ['undo', 'save', 'west', 'add', 'remove', 'join', 'onMap'] as const) {
        await expect(canvas.queryByRole('button', { name: text(key) })).toBeNull();
      }
      await expect(page.drawn(WEST)).toEqual(westMoved.coordinates[0]![0]);

      await press('drop');
      await expect((await dialog()).getByText(text('dropText'))).toBeVisible();
      await reply(t('common.cancel'));
      await closed();
      await expect(button('drop')).toHaveFocus();
      await page.unsaved(WEST);
      await press('drop');
      await reply(text('drop'));
      await closed();
      await page.unsaved();
      await waitFor(() => expect(page.heading()).toHaveFocus());
      await expect(canvas.queryByText(text('mapChanged'))).toBeNull();
      await waitFor(() => expect(page.drawn(WEST)).toBeUndefined());
      await expect(sentTo(server)).toHaveLength(how === 'save' ? 1 : 0);
      if (how !== 'check') return;
      const now: BoundaryDraft = { ...small(), version: 9, base: next.base };
      server.discardBoundaryDraft.mockImplementationOnce(() => Promise.resolve(server.store(now)));
      await page.ask();
      await page.confirm();
      await closed();
      await canvas.findByRole('button', { name: text('undo') });
      await expect(onMap().editing?.armed).toBe(false);
    },
  );
export const MapChanged = mapChanged('CURRENT', 'save');
export const MapChangedOutOfDate = mapChanged('OUT_OF_DATE', 'save', 'draft');
export const MapChangedFoundByCheck = mapChanged('OUT_OF_DATE', 'check');

/** stage3-boundary-points AC-10(c) ADM-11 O-4: the waiting does not come back with the controls. */
export const WaitingEndsOutOfDate = plays(
  () => smallServer(unchecked(theirs())),
  async (page) => {
    const { t, canvas, server, text, press } = page;
    await page.start(3);
    await press('onMap');
    await waitFor(() => expect(onMap().editing?.armed).toBe(true));
    server.store({ ...unchecked(theirs()), state: 'OUT_OF_DATE' });
    await userEvent.click(canvas.getByRole('button', { name: t('admin.boundary.problems.again') }));
    await waitFor(() => expect(onMap().editing).toBeUndefined());
    await expect(canvas.queryByRole('button', { name: text('add') })).toBeNull();
    // A colleague has made it current again, so it is not discarded, and the point is still there.
    server.store(theirs(7));
    await page.ask();
    await page.confirm();
    await page.closed();
    await waitFor(() => expect(onMap().editing?.chosen).toEqual(at(400, 400)));
    await expect(onMap().editing?.armed).toBe(false);
    await expect(canvas.queryByText(text('onMapWait'))).toBeNull();
  },
);

/** stage3-boundary-move AC-08 ADM-11 G-2: a reading alone never changes what the work began from. */
export const CheckKeepsVersion = plays(
  () => smallServer(unchecked(theirs())),
  async (page) => {
    const { t, canvas, server } = page;
    await moveWest(page);
    server.store(theirs(7));
    await userEvent.click(canvas.getByRole('button', { name: t('admin.boundary.problems.again') }));
    await page.alert(
      t('admin.boundary.edit.theirs', { time: page.timeOf(theirs().draft!.savedAt) }),
    );
    await isLocked(page);
    await page.press('save');
    await expect(sentTo(server)).toEqual([]);
  },
);

/** stage3-boundary-move AC-08(a) ADM-11 G-2 G-4: what was saved cannot be read, so nothing is lost. */
export const OpenFails = plays(
  () => smallServer(),
  async (page) => {
    const { t, canvas, server, text, press, answer: reply, has } = page;
    await moveWest(page);
    server.store(withTime(smallSaved(2, { [EAST]: theirEast }, false)));
    await press('save');
    await page.alert(conflictOf(page, 'theirs'));
    server.getBoundaryDraft.mockImplementationOnce(failsWith(503, 'SERVICE_UNAVAILABLE'));
    await press('open');
    await reply(text('open'));
    await has(text('stillKept'));
    await userEvent.click(canvas.getByRole('button', { name: t('state.retry') }));
    await page.alert(conflictOf(page, 'theirs'));
    await page.unsaved(WEST);
    await expect(page.drawn(WEST)).toEqual(westMoved.coordinates[0]![0]);
  },
);

/** stage3-boundary-move AC-07 (after a save that worked) ADM-11 G-4: the last result alone is shown. */
export const FailsAfterASave = plays(
  () => smallServer(),
  async (page) => {
    const { server, text, press, hasNot } = page;
    await moveWest(page);
    await press('save');
    await page.said(text('saved'));
    server.saveBoundaryDraft.mockImplementationOnce(failsWith(503, 'SERVICE_UNAVAILABLE'));
    await press('north');
    await hasNot(text('saved'));
    await press('save');
    await page.alert(text('failed'));
    await hasNot(text('saved'));
    await page.unsaved(WEST);
  },
);

/** stage3-boundary-move AC-03(a)(d) ADM-11 G-8: a save ends the waiting for a place, for good. */
const whileWaiting = (isStored: boolean) =>
  plays(
    () => smallServer(),
    async (page) => {
      const { server, text, press, button, heading } = page;
      await moveWest(page);
      if (!isStored) {
        server.saveBoundaryDraft.mockImplementationOnce(failsWith(503, 'SERVICE_UNAVAILABLE'));
      }
      await press('onMap');
      await waitFor(() => expect(onMap().editing?.armed).toBe(true));
      await press('save');
      if (isStored) await page.said(text('saved'));
      else await page.alert(text('failed'));
      await waitFor(() => expect(onMap().editing).toMatchObject({ armed: false, locked: false }));
      await waitFor(() => expect(isStored ? heading() : button('save')).toHaveFocus());
    },
  );
export const SaveWhileWaiting = whileWaiting(true);
export const FailsWhileWaiting = whileWaiting(false);

/** stage3-boundary-move AC-08(b) ADM-11 D-07 G-6: it was stored, and the answer was lost. */
const lost = (hasLater: boolean) => {
  let tries = 0;
  return plays(
    () => {
      tries = 0;
      const server = smallServer(small(), {
        saveBoundaryDraft: async (_id, change) => {
          const stored = await server.save(change);
          tries += 1;
          if (tries === 1) throw new TypeError('the connection was lost');
          return stored;
        },
      });
      return server;
    },
    async (page) => {
      const { server, press, text, unsaved } = page;
      await moveWest(page);
      await press('save');
      await page.alert(text('failed'));
      await unsaved(WEST);
      if (hasLater) await press('north');
      await expect(sentTo(server)).toHaveLength(1);
      await press('save');
      await page.said(text('saved'));
      await unsaved();
      await expect(document.querySelector('dialog')).toBeNull();
      for (const key of ['open', 'replace'] as const) {
        await expect(page.canvas.queryByRole('button', { name: text(key) })).toBeNull();
      }
      const sent = sentTo(server);
      await expect(sent.map(({ version }) => version)).toEqual(hasLater ? [1, 1, 2] : [1, 1]);
      if (hasLater) await expect(westOf(sent[2]!)).not.toEqual(westMoved);
      await expect(server.now().version).toBe(hasLater ? 3 : 2);
      await waitFor(() => expect(page.heading()).toHaveFocus());
    },
  );
};
export const LostAnswer = lost(false);
export const LostAnswerThenMoved = lost(true);

/** stage3-boundary-move AC-10 ADM-11 O-7 G-7: discarding loses what is not saved too, if it works. */
export const DiscardWithChanges = plays(
  () => {
    let tries = 0;
    const server = smallServer(theirs(), {
      discardBoundaryDraft: (_id, { version, base }) => {
        tries += 1;
        if (tries === 1) return failsWith(503, 'SERVICE_UNAVAILABLE')();
        return server.save({ version, base, districts: [] });
      },
    });
    return server;
  },
  async (page) => {
    const { t, text, ask, confirm, dialog, closed, discard, answer: reply } = page;
    await moveWest(page);
    await expect((await ask()).getByText(text('alsoUnsaved'))).toBeVisible();
    await reply(t('common.cancel'));
    await closed();
    await expect(await discard()).toHaveFocus();
    await page.unsaved(WEST);
    await ask();
    await confirm();
    await expect(await (await dialog()).findByRole('alert')).toBeVisible();
    await page.unsaved(WEST);
    await confirm();
    await closed();
    await page.said(t('admin.boundary.discard.done'));
    await page.unsaved();
    await waitFor(() => expect(page.heading()).toHaveFocus());
    await expect(page.drawn(WEST)).toBeUndefined();
  },
);

/** stage3-boundary-move AC-09(c) ADM-11 G-4: a later reading fails, and the changes come back. */
export const ReadingFails = plays(
  () => smallServer(unchecked(theirs())),
  async (page) => {
    const { t, canvas, server, text, has, hasNot } = page;
    await moveWest(page);
    const again = held<BoundaryDraft>();
    server.getBoundaryDraft.mockImplementationOnce(failsWith(503, 'SERVICE_UNAVAILABLE'));
    await userEvent.click(canvas.getByRole('button', { name: t('admin.boundary.problems.again') }));
    await has(text('stillKept'));
    await expect(canvas.getByRole('alert')).toBeVisible();
    await expect(document.querySelector('[data-stand-in]')).toBeNull();
    server.getBoundaryDraft.mockImplementationOnce(() => again.promise);
    await userEvent.click(canvas.getByRole('button', { name: t('state.retry') }));
    // It says that it is reading.
    await has(t('common.loading'));
    await expect(canvas.queryByRole('alert')).toBeNull();
    again.give(theirs());
    await page.unsaved(WEST);
    await hasNot(text('stillKept'));
    await expect(document.activeElement).not.toBe(document.body);
    await page.press('save');
    await page.said(text('saved'));
    await expect(sentTo(server)[0]).toMatchObject({ version: 4, base: small().base });
  },
);

/** What waits for the end of a task, so that a story need not wait for it. */
let endOfTask: () => void = () => undefined;
const withoutWaiting = () => {
  const wait = window.setTimeout.bind(window);
  endOfTask = () => undefined;
  spyOn(window, 'setTimeout').mockImplementation(((act: () => void, ms?: number) => {
    if (ms !== TASK_LIMIT_MS) return wait(act, ms);
    endOfTask = act;
    return 0;
  }) as typeof setTimeout);
};
/** stage3-boundary-preview AC-09(a) ADM-11 NFR-03 O-5 G-8: no answer comes, and it was stored. */
export const NoAnswer: Story = {
  ...plays(
    () => {
      let tries = 0;
      const server = smallServer(small(), {
        saveBoundaryDraft: async (_id, change) => {
          tries += 1;
          const answer = await server.save(change);
          return tries === 1 ? held<BoundaryDraft>().promise : answer;
        },
      });
      return server;
    },
    async (page) => {
      const { text, press, server, t } = page;
      await moveWest(page);
      await press('save');
      await isLocked(page);
      endOfTask();
      await page.alert(text('noAnswer'));
      await page.unsaved(WEST);
      await page.isOff('save', false);
      await page.isOff('west', false);
      await expect(sentTo(server)).toHaveLength(1);
      // It is found stored: nobody else is blamed, and nothing is sent over it.
      await press('save');
      await page.said(text('saved'));
      await page.unsaved();
      await page.hasNot(text('noAnswer'));
      await expect(document.querySelector('dialog')).toBeNull();
      const time = page.timeOf(server.now().draft!.savedAt);
      await page.hasNot(t('admin.boundary.edit.theirs', { time }));
      await page.hasNot(t('admin.boundary.edit.mineElsewhere', { time }));
      await expect(server.now().version).toBe(2);
      await expect(westOf(sentTo(server)[0]!)).toEqual(westMoved);
    },
  ),
};
export const DiscardWithoutAnswer = plays(
  () => {
    const server = smallServer(theirs(), {
      discardBoundaryDraft: async (_id, { version, base }) => {
        await server.save({ version, base, districts: [] });
        return held<BoundaryDraft>().promise;
      },
    });
    return server;
  },
  async (page) => {
    const { t, ask, confirm, closed, server } = page;
    await ask();
    await confirm();
    await waitFor(() => expect(server.discardBoundaryDraft).toHaveBeenCalledTimes(1));
    // The one of the page, behind the window that waits.
    const name = t('admin.boundary.discard.action');
    const behind = page.canvas
      .getAllByRole('button', { name, hidden: true })
      .find((it) => !it.closest('dialog'));
    await waitFor(() => expect(behind).toHaveAttribute('aria-disabled', 'true'));
    await page.dialog();
    endOfTask();
    await closed();
    await page.said(t('admin.boundary.discard.noAnswer'));
    // The changes are asked for again, and so the draft is found gone. Nothing more is sent.
    await page.has(t('admin.boundary.noDraft'));
    await expect(server.discardBoundaryDraft).toHaveBeenCalledTimes(1);
    await expect(server.now().draft).toBeUndefined();
  },
);
for (const story of [NoAnswer, DiscardWithoutAnswer]) {
  const before = story.beforeEach as () => void;
  story.beforeEach = () => {
    before();
    withoutWaiting();
  };
}
