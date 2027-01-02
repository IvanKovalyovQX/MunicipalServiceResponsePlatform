import type { BoundaryDraft } from '@msrp/contracts';
import type { BoundaryMapProps } from '@msrp/map';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { lazy } from 'react';
import { expect, userEvent, waitFor } from 'storybook/test';
import { mapFrom } from './boundary-map.tsx';
import { BoundaryPage } from './boundary-page.tsx';
import {
  eastNow,
  fakeBoundaries,
  hiddenDrafted,
  noDraft,
  onMap,
  open,
  outdated,
  overlap,
  ownDraft,
  StandInMap,
  westDrafted,
  westNow,
  withoutWork,
} from './boundary-story-kit.tsx';
import {
  adminCityA,
  expectHelp,
  failsWith,
  hidden,
  inPanel,
  never,
  person,
  SIZES,
} from './story-kit.tsx';

const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries: states',
  component: BoundaryPage,
  decorators: [inPanel],
  beforeEach: withoutWork,
  parameters: { help: 'district-boundaries', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: fakeBoundaries(), map: StandInMap },
};
export default meta;
type Story = StoryObj<typeof BoundaryPage>;
type Page = ReturnType<typeof open>;

/** stage3-boundary-move AC-01: nothing to choose, to move or to save. */
async function expectNoEditing({ t, canvas }: Pick<Page, 't' | 'canvas'>) {
  await expect(canvas.queryByText(t('admin.boundary.edit.title'))).toBeNull();
  await expect(canvas.queryByRole('combobox')).toBeNull();
  for (const key of ['undo', 'save'] as const) {
    const name = t(`admin.boundary.edit.${key}`);
    await expect(canvas.queryByRole('button', { name })).toBeNull();
  }
}
/** Nothing of an answer: no outlines, no lists, and nothing about overlaps and gaps. */
async function expectNothingShown({ t, canvas, hasNot }: Page) {
  await expect(document.querySelector('[data-stand-in]')).toBeNull();
  await expect(canvas.queryByRole('heading', { level: 2 })).toBeNull();
  for (const key of ['problems.none', 'problems.unchecked', 'noDraft'] as const) {
    await hasNot(t(`admin.boundary.${key}`));
  }
  await expect(
    canvas.queryByRole('button', { name: t('admin.boundary.discard.action') }),
  ).toBeNull();
  await expectNoEditing({ t, canvas });
}

/** stage3-boundary-page AC-05(a) ADM-03 */
export const NoProblems: Story = {
  args: { api: fakeBoundaries({ ...ownDraft, problems: { total: 0, newTotal: 0, items: [] } }) },
  play: async (context) => {
    const { t, title, has, hasNot, entries } = open(context);
    await title();
    await has(t('admin.boundary.problems.none'));
    await has(t('admin.boundary.problems.ofDraft'));
    await hasNot(t('admin.boundary.problems.unchecked'));
    await expect(entries('problems.title')).toHaveLength(0);
  },
};
/** stage3-boundary-page AC-05(c) ADM-03 D-12 */
export const ManyProblems: Story = {
  // A hundred entries are long enough at the two usual sizes.
  parameters: { windows: [] },
  args: {
    api: fakeBoundaries({
      ...ownDraft,
      problems: {
        ...{ total: 140, newTotal: 140 },
        items: Array.from({ length: 100 }, (_it, index) => ({
          ...{ ...overlap, areaM2: 5_000 - index },
        })),
      },
    }),
  },
  play: async (context) => {
    const { t, title, has, entries } = open(context);
    await title();
    await has(t('admin.boundary.problems.largest', { shown: 100, total: 140 }));
    await expect(entries('problems.title')).toHaveLength(100);
  },
};

/** stage3-boundary-page AC-06 ADM-11 G-1 G-3 */
export const OutOfDate: Story = {
  args: { api: fakeBoundaries(outdated) },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, locale, title, has, hasNot, entries, show, ask, confirm, closed } = page;
    await title();
    await has(t('admin.boundary.outOfDate'));
    await has(t('admin.boundary.problems.uncheckedOld'));
    await expectNoEditing(page);
    await waitFor(() => expect(onMap().editing).toBeUndefined());
    await hasNot(t('admin.boundary.problems.none'));
    await hasNot(t('admin.boundary.problems.unchecked'));
    const again = t('admin.boundary.problems.again');
    await expect(canvas.queryByRole('button', { name: again })).toBeNull();
    await waitFor(() => expect(onMap().published).toEqual([westNow, eastNow]));
    await expect(onMap().draft).toEqual([westDrafted, hiddenDrafted]);
    const gone = entries('districts').at(-1)!;
    await expect(gone).toHaveTextContent(hidden.name[locale]);
    await expect(gone).toHaveTextContent(t('admin.boundary.removed'));
    await expect(canvas.getAllByText(t('admin.boundary.removed'))).toHaveLength(1);
    await userEvent.click(show(gone));
    await expect(onMap().place?.outlines).toEqual([hiddenDrafted.outline]);
    await ask();
    await confirm();
    await closed();
    await has(t('admin.boundary.noDraft'));
    await hasNot(t('admin.boundary.outOfDate'));
  },
};

/** stage3-boundary-page AC-09(a) */
export const Loading: Story = {
  args: { api: fakeBoundaries(noDraft, { getBoundaryDraft: never }) },
  play: async (context) => {
    const page = open(context);
    await page.title();
    await page.has(page.t('common.loading'));
    await expectNothingShown(page);
  },
};

let fault: (() => Promise<never>) | undefined;
let answer: BoundaryDraft = ownDraft;
const breakable = () =>
  fakeBoundaries(ownDraft, { getBoundaryDraft: () => (fault ? fault() : Promise.resolve(answer)) });
const failed = (first: () => Promise<never>): Story => ({
  args: { api: breakable() },
  beforeEach: () => {
    fault = first;
    answer = ownDraft;
  },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, entries } = page;
    const retry = await canvas.findByRole('button', { name: t('state.retry') });
    await expect(canvas.getByRole('alert')).toBeVisible();
    await expectNothingShown(page);
    fault = undefined;
    await userEvent.click(retry);
    await waitFor(() => expect(entries('districts')).toHaveLength(2));
    await expect(canvas.queryByRole('alert')).toBeNull();
  },
});
/** stage3-boundary-page AC-09(b) */
export const Unavailable = failed(failsWith(503, 'SERVICE_UNAVAILABLE'));
export const NoNetwork = failed(() => Promise.reject(new TypeError('no network')));

/** stage3-boundary-page AC-09(b) G-1: a later reading fails, and nothing of the earlier one stays. */
export const LaterFailure: Story = {
  args: { api: breakable() },
  beforeEach: () => {
    fault = undefined;
    answer = { ...ownDraft };
    Reflect.deleteProperty(answer, 'problems');
  },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, entries, has, title } = page;
    await has(t('admin.boundary.problems.unchecked'));
    await expect(entries('districts')).toHaveLength(2);
    fault = failsWith(503, 'SERVICE_UNAVAILABLE');
    await userEvent.click(canvas.getByRole('button', { name: t('admin.boundary.problems.again') }));
    await expect(await canvas.findByRole('alert')).toBeVisible();
    await expectNothingShown(page);
    // The button that was pressed is gone.
    await expect(await title()).toHaveFocus();
  },
};

/** stage3-boundary-page AC-09(c) ADM-02 G-6: everything else works without the map. */
const withoutCanvas = (map: typeof StandInMap, report?: () => void): Story => ({
  args: { map, api: fakeBoundaries(ownDraft) },
  play: async (context) => {
    const { t, canvas, title, has, time, entries, ask, confirm, closed } = open(context);
    await title();
    if (report) await waitFor(report);
    await has(t('admin.boundary.noCanvas'));
    await expect(document.querySelector('[data-stand-in]')).toBeNull();
    await has(t('admin.boundary.savedByMe', { time }));
    await expect(entries('districts')).toHaveLength(2);
    await expect(entries('problems.title')).toHaveLength(2);
    await expect(
      canvas.queryAllByRole('button', { name: new RegExp(t('admin.boundary.show')) }),
    ).toEqual([]);
    await ask();
    await confirm();
    await closed();
    await has(t('admin.boundary.noDraft'));
    await has(t('admin.boundary.noCanvas'));
  },
});
export const NoCanvas = withoutCanvas(StandInMap, () => onMap().onError());
/** The same when the code of the map does not arrive. */
const Missing = lazy(mapFrom(() => Promise.reject(new TypeError('no network'))));
const WithoutCode = (props: BoundaryMapProps) => <Missing {...props} />;
export const NoMapCode = withoutCanvas(WithoutCode);

/** stage3-boundary-page AC-03 ADM-02 G-6: one file of several is enough for the message. */
const withoutBackground = (
  start: BoundaryDraft,
  files: readonly string[],
  report?: () => void,
): Story => ({
  args: { api: fakeBoundaries(start) },
  play: async (context) => {
    const { t, title, has, hasNot, entries, ask, confirm, closed } = open(context);
    const text = t('admin.boundary.noBackground');
    await title();
    await waitFor(() => expect(onMap().tilesUrls).toEqual(files));
    if (report) {
      await hasNot(text);
      report();
    }
    await has(text);
    await hasNot(t('admin.boundary.noCanvas'));
    await expect(onMap().published).toHaveLength(2);
    await expect(onMap().draft).toEqual([westDrafted]);
    await expect(entries('districts')).toHaveLength(2);
    await ask();
    await confirm();
    await closed();
    await waitFor(() => expect(onMap().draft).toEqual([]));
  },
});
export const BackgroundLost = withoutBackground(
  ...([ownDraft, [westNow.tilesUrl, eastNow.tilesUrl], () => onMap().onBackgroundError()] as const),
);
const { districtId, name, outline } = westNow;
/** An older server sends no addresses. */
export const NoAddress = withoutBackground(
  { ...ownDraft, districts: [{ districtId, name, outline }, eastNow] },
  [eastNow.tilesUrl],
);
