import type { StaffMe } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  ALPHA,
  askedFor,
  BETA,
  DISABLED,
  LONG,
  list,
  off,
  refusal,
  serves,
} from './disabled-city-kit.ts';
import { answers, heading, main, now, Portal, type Globals } from './portal-story-kit.tsx';
import { controller, executor, platformAdmin, portalAdmin, SIZES, texts } from './story-kit.tsx';

/** stage3-disabled-city AC-02, AC-05: a platform admin looks into a disabled city. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Disabled city: choice',
  component: Portal,
  beforeEach: serves(platformAdmin),
};
export default meta;
type Story = StoryObj<typeof Portal>;

const PATIENCE = { timeout: 8000 };
const LABELS = { statistics: 'statistics.city', complaints: 'queue.filter.city' } as const;
type Place = keyof typeof LABELS;
const fieldOf = (globals: Globals, place: Place) =>
  screen.findByRole<HTMLSelectElement>(
    'combobox',
    { name: texts(globals)(LABELS[place]) },
    PATIENCE,
  );
const optionsOf = (field: HTMLElement) =>
  within(field)
    .getAllByRole('option')
    .map(({ textContent }) => textContent);
const shownIn = (field: HTMLSelectElement) => field.selectedOptions[0]?.textContent;

/** Both pages of the list, in the order of the names, and not the public list. */
const chooses = (place: Place): Story => ({
  args: { path: `/${place}` },
  play: async ({ globals }) => {
    const locale = toLocale(String(globals.locale));
    const field = await fieldOf(globals, place);
    await waitFor(() =>
      expect(optionsOf(field).slice(1)).toEqual([ALPHA.name[locale], DISABLED[locale]]),
    );
    await expect(askedFor('/admin/cities')).toHaveLength(2);
    await expect(askedFor('/api/v1/cities')).toEqual([]);
    await userEvent.selectOptions(field, BETA.id);
    await waitFor(() => expect(now()).toBe(`/${place}?cityId=${BETA.id}`));
    await expect(shownIn(await fieldOf(globals, place))).toBe(DISABLED[locale]);
  },
});
export const InStatistics = chooses('statistics');
export const InComplaints = chooses('complaints');

const saved = (place: Place): Story => ({
  args: { path: `/${place}?cityId=${BETA.id}` },
  play: async ({ globals }) => {
    const field = await fieldOf(globals, place);
    await waitFor(() => expect(shownIn(field)).toBe(DISABLED[toLocale(String(globals.locale))]));
    await expect(now()).toBe(`/${place}?cityId=${BETA.id}`);
  },
});
export const SavedInStatistics = saved('statistics');
export const SavedInComplaints = saved('complaints');

const fails = (place: Place): Story => ({
  args: { path: `/${place}` },
  beforeEach: () => {
    const restore = serves(platformAdmin)();
    const answer = answers.get('/admin/cities')!;
    answers.set('/admin/cities', () => refusal(502, 'UPSTREAM_UNAVAILABLE'));
    repair = () => answers.set('/admin/cities', answer);
    return restore;
  },
  play: async ({ globals }) => {
    const alert = await screen.findByRole('alert', undefined, PATIENCE);
    repair();
    const retry = texts(globals)('state.retry');
    await userEvent.click(within(alert).getByRole('button', { name: retry }));
    const field = await fieldOf(globals, place);
    await waitFor(() => expect(optionsOf(field)).toHaveLength(3));
    await waitFor(() => expect(main().queryByRole('alert')).toBeNull());
  },
});
let repair: () => void = () => undefined;
export const FailsInStatistics = fails('statistics');
export const FailsInComplaints = fails('complaints');

/** Nobody else may ask for the list of every city. */
const neverAsks = (me: StaffMe, ...places: readonly Place[]): Story => ({
  args: { path: `/${places[0] ?? ''}` },
  beforeEach: serves(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    const titles = { statistics: t('statistics.title'), complaints: t('queue.title') };
    for (const place of places) {
      await userEvent.click(
        within(screen.getByRole('navigation', { name: t('portal.menu') })).getByRole('link', {
          name: titles[place],
        }),
      );
      await heading(titles[place]);
      await expect(screen.queryByRole('combobox', { name: t(LABELS[place]) })).toBeNull();
    }
    await waitFor(() => expect(askedFor('/complaints/units')).toEqual(['']));
    await expect(askedFor('/admin/cities')).toEqual([]);
  },
});
const waitsForMenu = (story: Story): Story => ({
  ...story,
  play: async (context) => {
    await screen.findByRole('navigation', undefined, PATIENCE);
    await story.play?.(context);
  },
});
export const ExecutorNeverAsks = waitsForMenu(neverAsks(executor, 'complaints'));
export const ControllerNeverAsks = waitsForMenu(neverAsks(controller, 'complaints', 'statistics'));
export const PortalAdminNeverAsks = waitsForMenu(
  neverAsks(portalAdmin, 'complaints', 'statistics'),
);

/** AC-NFR-03: a name of 80 characters, chosen with the keyboard only. */
const longName = (place: Place): Story => ({
  args: { path: `/${place}?cityId=${BETA.id}` },
  parameters: { header: true, windows: SIZES, focusAt: [[1280, 640]] },
  beforeEach: () => {
    const restore = serves(platformAdmin)();
    const city = { ...off({ ...BETA, name: LONG }), timezone: BETA.timezone, version: 1 };
    answers.set('/admin/cities', () => list([city]));
    return restore;
  },
  play: async ({ globals }) => {
    const mark = { uk: '(вимкнене)', en: '(disabled)' }[toLocale(String(globals.locale))];
    const field = await fieldOf(globals, place);
    await waitFor(() => expect(shownIn(field)).toContain(mark));
    field.blur();
    (document.activeElement as HTMLElement | null)?.blur();
    for (let step = 0; step < 40 && document.activeElement !== field; step++) {
      await userEvent.tab();
    }
    await expect(field).toHaveFocus();
    await expect(getComputedStyle(field).outlineStyle).not.toBe('none');
  },
});
export const LongNameInStatistics = longName('statistics');
export const LongNameInComplaints = longName('complaints');
