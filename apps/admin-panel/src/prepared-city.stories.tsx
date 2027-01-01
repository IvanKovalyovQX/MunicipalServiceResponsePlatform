import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, spyOn, userEvent, waitFor, within } from 'storybook/test';
import {
  answers,
  goTo,
  HOME,
  listed,
  nameOf,
  nobody,
  Panel,
  pathNow,
  published,
  title,
  tryAgain,
  walk,
  type Globals,
} from './city-pages-story-kit.tsx';
import { newTown } from './cities-story-kit.tsx';
import { api } from './session.ts';
import { adminCityA, failsWith, fairTown, longName, SIZES, texts } from './story-kit.tsx';

/** It has its first map and was never open. Residents do not have it in their list. */
const WAITS = { enabled: false, awaitsOpening: true, hasMap: true };

/** stage3-new-city-catalog AC-10 AC-NFR-01 ADM-01: a city is set up before it is opened. */
const meta: Meta<typeof Panel> = {
  title: 'Admin/Prepared city',
  component: Panel,
  args: { path: HOME },
  parameters: { header: true, forced: true },
  beforeEach: answers({ all: listed(WAITS), open: nobody }),
};
export default meta;
type Story = StoryObj<typeof Panel>;

const TITLES = [
  ...(['admin.title', 'admin.departments.title', 'admin.routes.title'] as const),
  ...(['admin.settings.title', 'admin.reasons.title', 'admin.thresholds.title'] as const),
];
const tabs = (globals: Globals) => screen.getByRole('navigation', { name: nameOf(globals) });
const noticeOf = (globals: Globals) =>
  screen.queryByText(texts(globals)('admin.newCity.pageNotice'));
async function expectNotice(globals: Globals) {
  const notice = noticeOf(globals);
  await expect(notice).toBeVisible();
  // Plain text right after the links: nothing announces it again on each page.
  await expect(notice?.tagName).toBe('P');
  await expect(notice?.closest('[role], [aria-live]')).toBeNull();
  await expect(
    tabs(globals).compareDocumentPosition(notice!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
}

export const Pages: Story = {
  play: async ({ globals }) => {
    const t = texts(globals);
    const wanted = [...TITLES];
    await walk(async () => {
      await title(t(wanted.shift()!, { city: nameOf(globals) }));
      await expect(within(tabs(globals)).getAllByRole('link')).toHaveLength(6);
      await expectNotice(globals);
    });
    await expect(wanted).toEqual([]);
  },
};
export const OpenCityHasNoNotice: Story = {
  beforeEach: answers({ all: listed(), open: published }),
  play: async ({ globals }) => {
    const t = texts(globals);
    const wanted = [...TITLES];
    await walk(async () => {
      await title(t(wanted.shift()!, { city: nameOf(globals) }));
      await expect(tabs(globals)).toBeVisible();
      await expect(noticeOf(globals)).toBeNull();
    });
  },
};

/** The map was published a moment ago: the catalog of the city is made within a minute. */
export const NotReadyThenOpens: Story = {
  beforeEach: answers({
    ...{ all: listed(WAITS), open: nobody, catalog: failsWith(404, 'NOT_FOUND') },
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    const city = nameOf(globals);
    await walk(async () => {
      await title(t('admin.cityEdit.notReadyTitle', { city }));
      await expect(screen.getByText(t('admin.cityEdit.notReadyText'))).toBeVisible();
    });
    await goTo(`${HOME}/rejection-reasons`);
    await title(t('admin.cityEdit.notReadyTitle', { city }));
    await tryAgain(globals);
    await title(t('admin.cityEdit.notReadyTitle', { city }));
    spyOn(api, 'listReasons').mockResolvedValue([]);
    await tryAgain(globals);
    const opened = await title(t('admin.reasons.title', { city }));
    await waitFor(() => expect(opened).toHaveFocus());
    await expectNotice(globals);
  },
};

/** An answer that does not say that there is a map. */
export const NothingSaidOfAMap: Story = {
  beforeEach: answers({
    ...{ all: listed({ enabled: false, awaitsOpening: true }), open: nobody },
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await title(t('admin.newCity.closedTitle', { city: nameOf(globals) }));
    await expect(screen.getByText(t('admin.newCity.closedText'))).toBeVisible();
  },
};

const enabledTown = { ...adminCityA, id: 'city-open', name: { uk: 'Ґанок', en: 'Porch' } };
/** With the keyboard only: from the list to a page of the city, and to the next page. */
export const FromTheList: Story = {
  args: { path: '/' },
  beforeEach: answers({
    all: () => Promise.resolve([{ ...adminCityA, ...WAITS }, enabledTown, newTown, fairTown]),
    open: nobody,
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    const locale = globals.locale === 'en' ? 'en' : 'uk';
    const link = await screen.findByRole('link', { name: nameOf(globals) });
    await expect(link).toHaveAttribute('href', HOME);
    await expect(screen.getByRole('link', { name: enabledTown.name[locale] })).toBeVisible();
    for (const { name } of [newTown, fairTown]) {
      await expect(screen.getByText(name[locale])).toBeVisible();
      await expect(screen.queryByRole('link', { name: name[locale] })).toBeNull();
    }
    const tabTo = async (target: HTMLElement) => {
      for (let step = 0; step < 40 && document.activeElement !== target; step += 1) {
        await userEvent.tab();
      }
      await expect(target).toHaveFocus();
    };
    await tabTo(link);
    await userEvent.keyboard('{Enter}');
    await title(t('admin.title', { city: nameOf(globals) }));
    const links = within(tabs(globals)).getAllByRole('link');
    for (const one of links) await tabTo(one);
    await userEvent.keyboard('{Enter}');
    await title(t('admin.thresholds.title', { city: nameOf(globals) }));
    await expect(pathNow()).toBe(`${HOME}/overdue-thresholds`);
    await expectNotice(globals);
  },
};

let publishFirstMap: () => void;
/** The first map may have been published since the list was read. */
export const LinkAppearsAfterTheMap: Story = {
  args: { path: '/' },
  beforeEach: () => {
    let hasMap = false;
    const restore = answers({ all: () => listed({ ...WAITS, hasMap })(), open: nobody })();
    publishFirstMap = () => (hasMap = true);
    return restore;
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    await screen.findByText(t('admin.newCity.noMap'));
    await expect(screen.queryByRole('link', { name: nameOf(globals) })).toBeNull();
    await goTo('/help');
    publishFirstMap();
    await goTo('/');
    await expect(await screen.findByRole('link', { name: nameOf(globals) })).toBeVisible();
  },
};

export const LongName: Story = {
  parameters: {
    windows: SIZES,
    focusAt: [
      [360, 800],
      [1280, 800],
    ],
  },
  beforeEach: answers({ all: listed({ ...WAITS, name: longName }), open: nobody }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await title(t('admin.title', { city: longName[globals.locale === 'en' ? 'en' : 'uk'] }));
    await expect(noticeOf(globals)).toBeVisible();
  },
};
export const LongNameNoMap: Story = {
  ...{ parameters: LongName.parameters },
  beforeEach: answers({ all: listed({ ...WAITS, hasMap: false, name: longName }), open: nobody }),
  play: async ({ globals }) => {
    const city = longName[globals.locale === 'en' ? 'en' : 'uk'];
    await title(texts(globals)('admin.newCity.closedTitle', { city }));
  },
};
