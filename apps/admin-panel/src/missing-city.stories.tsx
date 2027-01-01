import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, spyOn, userEvent, waitFor } from 'storybook/test';
import {
  answers,
  goTo,
  HOME,
  listed,
  nameOf,
  nobody,
  Panel,
  published,
  title,
  tryAgain,
  walk,
  type Globals,
} from './city-pages-story-kit.tsx';
import { api } from './session.ts';
import { failsWith, longName, never, SIZES, texts } from './story-kit.tsx';

let publishFirstMap: () => void;

/** stage3-cities AC-07 D-10: the six pages of a city that cannot be opened. */
const meta: Meta<typeof Panel> = {
  title: 'Admin/Missing city',
  component: Panel,
  args: { path: HOME },
  parameters: { header: true, forced: true },
};
export default meta;
type Story = StoryObj<typeof Panel>;

async function expectNoTabs(globals: Globals) {
  await expect(screen.queryByRole('navigation', { name: nameOf(globals) })).toBeNull();
}
async function expectWayBack(globals: Globals) {
  const back = screen.getByRole('link', { name: texts(globals)('admin.allCities') });
  await expect(back).toHaveAttribute('href', '/');
  await expectNoTabs(globals);
}

/** stage3-new-city AC-09, stage3-new-city-catalog AC-10: it has no map yet. */
export const ClosedNewPage: Story = {
  beforeEach: answers({
    all: listed({ enabled: false, awaitsOpening: true, hasMap: false }),
    open: nobody,
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await walk(async () => {
      await title(t('admin.newCity.closedTitle', { city: nameOf(globals) }));
      await expect(screen.getByText(t('admin.newCity.closedText'))).toBeVisible();
      await expect(screen.queryByText(t('admin.cityEdit.closedText'))).toBeNull();
      await expectWayBack(globals);
    });
  },
};
/** stage3-new-city AC-09: a map may have been published since the list was read. */
export const OpenAppears: Story = {
  args: { path: '/' },
  beforeEach: () => {
    let hasMap = false;
    const restore = answers({
      all: () => listed({ enabled: false, awaitsOpening: true, hasMap })(),
      open: nobody,
    })();
    publishFirstMap = () => (hasMap = true);
    return restore;
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    const name = `${t('admin.newCity.open')}: ${nameOf(globals)}`;
    await screen.findByText(t('admin.newCity.noMap'));
    await expect(screen.queryByRole('button', { name })).toBeNull();
    await goTo('/help');
    publishFirstMap();
    await goTo('/');
    await expect(await screen.findByRole('button', { name })).toBeVisible();
    await expect(screen.queryByText(t('admin.newCity.noMap'))).toBeNull();
  },
};

export const Disabled: Story = {
  beforeEach: answers({ all: listed({ enabled: false }), open: nobody }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await walk(async () => {
      await title(t('admin.cityEdit.closedTitle', { city: nameOf(globals) }));
      await expect(screen.getByText(t('admin.cityEdit.closedText'))).toBeVisible();
      await expect(screen.queryByText(t('admin.unknownCity'))).toBeNull();
      await expectWayBack(globals);
    });
    await userEvent.click(screen.getByRole('link', { name: t('admin.allCities') }));
    await title(t('cities'));
  },
};

async function expectNotReady(globals: Globals) {
  const t = texts(globals);
  await title(t('admin.cityEdit.notReadyTitle', { city: nameOf(globals) }));
  await expect(screen.getByText(t('admin.cityEdit.notReadyText'))).toBeVisible();
  await expect(screen.getByRole('button', { name: t('state.retry') })).toBeVisible();
  await expect(screen.queryByText(t('admin.unknownCity'))).toBeNull();
  await expectWayBack(globals);
}
/** Enabled just now: residents do not see it yet. "Try again" opens the page once they do. */
export const NotPublic: Story = {
  beforeEach: answers({ all: listed(), open: nobody }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await walk(() => expectNotReady(globals));
    await tryAgain(globals);
    await expectNotReady(globals);
    spyOn(api, 'listCities').mockImplementation(published);
    await tryAgain(globals);
    const opened = await title(t('admin.thresholds.title', { city: nameOf(globals) }));
    await waitFor(() => expect(opened).toHaveFocus());
  },
};
/** Residents see it, and the catalog has not read it yet. */
export const NotInCatalog: Story = {
  beforeEach: answers({
    ...{ all: listed(), open: published, catalog: failsWith(404, 'NOT_FOUND') },
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await walk(() => expectNotReady(globals));
    await goTo(`${HOME}/rejection-reasons`);
    await expectNotReady(globals);
    spyOn(api, 'listReasons').mockResolvedValue([]);
    await tryAgain(globals);
    await title(t('admin.reasons.title', { city: nameOf(globals) }));
  },
};
/** Somebody disabled it after the lists were read: the page says so, and not "not ready". */
export const DisabledMeanwhile: Story = {
  args: { path: '/' },
  beforeEach: answers({
    ...{ all: listed(), open: published, catalog: failsWith(404, 'NOT_FOUND') },
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    const link = await screen.findByRole('link', { name: nameOf(globals) });
    spyOn(api, 'listAdminCities').mockImplementation(listed({ enabled: false }));
    await userEvent.click(link);
    await title(t('admin.cityEdit.closedTitle', { city: nameOf(globals) }));
    await expectWayBack(globals);
  },
};
export const Unknown: Story = {
  beforeEach: answers({ all: nobody, open: nobody }),
  play: async ({ globals }) => {
    await walk(async () => {
      await title(texts(globals)('admin.unknownCity'));
      await expectWayBack(globals);
    });
  },
};
export const Loading: Story = {
  beforeEach: answers({ all: never, open: published }),
  play: async ({ globals }) => {
    const t = texts(globals);
    const read = spyOn(api, 'listAdminCities').mockImplementation(never);
    await walk(async () => {
      // The panel first asks who is there, with the same message.
      await waitFor(() => expect(read).toHaveBeenCalled());
      await waitFor(() => expect(screen.getByText(t('common.loading'))).toBeVisible());
      await expect(screen.queryByText(t('admin.unknownCity'))).toBeNull();
      await expectNoTabs(globals);
    });
  },
};
export const Failed: Story = {
  beforeEach: answers({ all: failsWith(502, 'UPSTREAM_UNAVAILABLE'), open: published }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await walk(async () => {
      await expect(await screen.findByRole('alert')).toHaveTextContent(t('problem.temporary'));
      await expect(screen.queryByText(t('admin.unknownCity'))).toBeNull();
      await expectNoTabs(globals);
    });
    spyOn(api, 'listAdminCities').mockImplementation(listed());
    await tryAgain(globals);
    await title(t('admin.thresholds.title', { city: nameOf(globals) }));
  },
};

const long = (enabled: boolean): Story => ({
  parameters: {
    windows: SIZES,
    focusAt: [
      [360, 800],
      [1280, 800],
    ],
  },
  beforeEach: answers({ all: listed({ name: longName, enabled }), open: nobody }),
  play: async ({ globals }) => {
    const city = globals.locale === 'en' ? longName.en : longName.uk;
    const key = enabled ? 'admin.cityEdit.notReadyTitle' : 'admin.cityEdit.closedTitle';
    await title(texts(globals)(key, { city }));
  },
});
/** AC-NFR-01 */
export const LongNameDisabled = long(false);
export const LongNameNotReady = long(true);
