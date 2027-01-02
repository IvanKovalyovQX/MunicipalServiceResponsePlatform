import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { BoundaryPage } from './boundary-page.tsx';
import {
  eastNow,
  fakeBoundaries,
  gap,
  noDraft,
  onMap,
  open,
  othersDraft,
  overlap,
  ownDraft,
  StandInMap,
  unchecked,
  westDrafted,
  westNow,
  withoutWork,
} from './boundary-story-kit.tsx';
import { adminCityA, east, expectHelp, inPanel, person, SIZES, west } from './story-kit.tsx';

const meta: Meta<typeof BoundaryPage> = {
  title: 'Admin/District boundaries',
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

/** Every button of the page: none adds, removes, resets or publishes. */
const expectButtons = async ({ t, canvas }: Page, ...own: string[]) => {
  const show = t('admin.boundary.show');
  const texts = [...canvas.getByRole('main').querySelectorAll('button')].map(
    ({ textContent }) => textContent,
  );
  await expect(texts.filter((text) => text !== show)).toEqual(own);
};

/** stage3-boundary-page AC-02(a) AC-04 ADM-02 */
export const NoDraft: Story = {
  args: { api: fakeBoundaries(noDraft) },
  play: async (context) => {
    const page = open(context);
    const { t, has, hasNot, title, entries } = page;
    await title();
    await has(t('admin.boundary.noDraft'));
    await has(t('admin.boundary.intro'));
    await has(t('admin.boundary.problems.ofPublished'));
    await hasNot(t('admin.boundary.problems.ofDraft'));
    await hasNot(t('admin.boundary.inDraft'));
    await expectButtons(page, t('admin.boundary.edit.undo'), t('admin.boundary.edit.save'));
    await waitFor(() => expect(onMap().published).toEqual([westNow, eastNow]));
    await expect([onMap().draft, onMap().place]).toEqual([[], null]);
    await expect(onMap().tilesUrls).toEqual([westNow.tilesUrl, eastNow.tilesUrl]);
    await expect(entries('problems.title')).toHaveLength(1);
  },
};

const drafted = (isOwn: boolean): Story => ({
  args: { api: fakeBoundaries(isOwn ? ownDraft : othersDraft) },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, locale, has, hasNot, title, entries, show, time, announced } = page;
    await title();
    await has(t(`admin.boundary.${isOwn ? 'savedByMe' : 'savedByOther'}`, { time }));
    await hasNot(t(`admin.boundary.${isOwn ? 'savedByOther' : 'savedByMe'}`, { time }));
    await has(t('admin.boundary.changed', { districts: west.name[locale] }));
    await hasNot(t('admin.boundary.noDraft'));
    for (const kind of ['published', 'draft', 'overlap', 'gap'] as const) {
      await expect(
        canvas.getAllByText(t(`admin.boundary.legend.${kind}`)).some((it) => it.tagName === 'LI'),
      ).toBe(true);
    }
    await expectButtons(
      page,
      ...[t('admin.boundary.discard.action'), t('admin.boundary.edit.undo')],
      t('admin.boundary.edit.save'),
      ...[t('admin.boundary.changes.again'), t('admin.boundary.publish.action')],
    );
    // Both borders of the changed district at once.
    await waitFor(() => expect(onMap().published).toEqual([westNow, eastNow]));
    await expect(onMap().draft).toEqual([westDrafted]);

    const districts = entries('districts');
    await expect(districts).toHaveLength(2);
    for (const { name, outlines } of [
      { name: west.name[locale], outlines: [westNow.outline, westDrafted.outline] },
      { name: east.name[locale], outlines: [eastNow.outline] },
    ]) {
      const entry = districts.find(({ textContent }) => textContent?.startsWith(name))!;
      await expect(entry.textContent?.includes(t('admin.boundary.inDraft'))).toBe(
        outlines.length === 2,
      );
      await userEvent.click(show(entry));
      await announced(name);
      await expect(onMap().place).toMatchObject({ outlines, highlighted: false });
    }
  },
});
/** stage3-boundary-page AC-02(b) ADM-02 ADM-11 */
export const OwnDraft = drafted(true);
/** stage3-boundary-page AC-02(c) ADM-02 ADM-11 */
export const DraftOfAnother = drafted(false);

/** stage3-boundary-page AC-04 ADM-03 NFR-03: by keyboard only. */
export const ShowProblems: Story = {
  args: { api: fakeBoundaries(othersDraft) },
  play: async (context) => {
    const { t, locale, title, has, hasNot, entries, show, announced } = open(context);
    await title();
    await has(t('admin.boundary.problems.ofDraft'));
    await hasNot(t('admin.boundary.problems.ofPublished'));
    const [first, second, ...more] = entries('problems.title');
    await expect(more).toEqual([]);
    const published = t('admin.boundary.problems.published');
    const area = { uk: ['4\u00a0000 м²', '900 м²'], en: ['4,000 m²', '900 m²'] }[locale];
    await expect(first!.querySelectorAll('p')).toHaveLength(3);
    await expect(first).toHaveTextContent(t('admin.boundary.problems.overlap'));
    await expect(first).toHaveTextContent(`${west.name[locale]}, ${east.name[locale]}`);
    await expect(first!.textContent).toContain(area[0]);
    await expect(first).not.toHaveTextContent(published);
    await expect(second).toHaveTextContent(t('admin.boundary.problems.gap'));
    await expect(second!.textContent).toContain(area[1]);
    await expect(second).toHaveTextContent(published);

    const [ofOverlap, ofGap] = [show(first!), show(second!)];
    ofOverlap.focus();
    await userEvent.tab();
    await expect(ofGap).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await announced(t('admin.boundary.problems.gap'), west.name[locale]);
    await expect(onMap().place).toMatchObject({ outlines: [gap.outline], highlighted: true });
    await expect(ofGap).toHaveFocus();
    await userEvent.tab({ shift: true });
    await userEvent.keyboard(' ');
    await announced(
      ...[t('admin.boundary.problems.overlap'), west.name[locale], east.name[locale]],
    );
    await expect(onMap().place).toMatchObject({ outlines: [overlap.outline], highlighted: true });
    await expect(ofOverlap).toHaveFocus();
    await hasNot(
      t('admin.boundary.shown', {
        what: `${t('admin.boundary.problems.gap')}, ${west.name[locale]}`,
      }),
    );
  },
};

/** stage3-boundary-page AC-04 ADM-03 G-12: on a phone the map stands above the list. */
export const ShowOnAPhone: Story = {
  parameters: { windowSize: { width: 360, height: 640 } },
  play: async (context) => {
    const { title, entries, show } = open(context);
    await title();
    const map = () => document.querySelector('[data-stand-in]')!.parentElement!;
    const button = show(entries('problems.title').at(-1)!);
    button.scrollIntoView({ block: 'end' });
    await expect(map().getBoundingClientRect().top).toBeLessThan(0);
    await userEvent.click(button);
    await waitFor(() => expect(map().getBoundingClientRect().top).toBeGreaterThanOrEqual(0));
    await expect(map().getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
    await expect(button).toHaveFocus();
  },
};

/** stage3-boundary-page AC-04 AC-05(b) ADM-03: what was shown belongs to the answer before. */
const checkable = fakeBoundaries(unchecked(ownDraft));
export const CheckAgain: Story = {
  args: { api: checkable },
  beforeEach: () => {
    checkable.store(unchecked(ownDraft));
    checkable.getBoundaryDraft.mockClear();
  },
  play: async (context) => {
    const { t, canvas, locale, title, has, hasNot, entries, show, announced } = open(context);
    await title();
    await has(t('admin.boundary.problems.unchecked'));
    await hasNot(t('admin.boundary.problems.none'));
    await hasNot(t('admin.boundary.problems.ofDraft'));
    await expect(entries('problems.title')).toHaveLength(0);
    const [first] = entries('districts');
    await userEvent.click(show(first!));
    await announced({ uk: west, en: east }[locale].name[locale]);
    await expect(checkable.getBoundaryDraft).toHaveBeenCalledTimes(1);

    checkable.store(ownDraft);
    await userEvent.click(canvas.getByRole('button', { name: t('admin.boundary.problems.again') }));
    await waitFor(() => expect(entries('problems.title')).toHaveLength(2));
    await expect(checkable.getBoundaryDraft).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(onMap().place).toBeNull());
    // The button is gone, and its result stands here.
    const heading = canvas.getByRole('heading', { name: t('admin.boundary.problems.title') });
    await waitFor(() => expect(heading).toHaveFocus());
  },
};
