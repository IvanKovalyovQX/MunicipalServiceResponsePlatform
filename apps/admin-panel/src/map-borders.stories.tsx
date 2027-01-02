import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { elsewhere, fakeMap, mapOf, open, report } from './map-update-story-kit.tsx';
import { MapUpdatePage } from './map-update.tsx';
import { adminCityA, expectHelp, inPanel, person, SIZES } from './story-kit.tsx';

/** stage3-boundary-publish AC-06 ADM-11 D-11 G-3: borders are published, and a map update waits. */
const meta: Meta<typeof MapUpdatePage> = {
  title: 'Admin/Map update: borders are published',
  component: MapUpdatePage,
  decorators: [inPanel],
  parameters: { help: 'map-update', header: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: fakeMap(), everyMs: 30 },
};
export default meta;
type Story = StoryObj<typeof MapUpdatePage>;

const own = () => fakeMap(mapOf(undefined, { bordersPublishing: true }));
const server = own();
/** No start, and it is possible again when they are published. */
export const OwnCity: Story = {
  args: { api: server },
  beforeEach: () => void Object.assign(server, own()),
  play: async (context) => {
    const { t, canvas, announced, buttons } = open(context);
    const text = t('admin.mapUpdate.bordersPublishing');
    await announced(text);
    await buttons();
    await waitFor(() => expect(server.getMapUpdate.mock.calls.length).toBeGreaterThan(2));
    server.store(mapOf());
    await buttons('start');
    await expect(canvas.queryByText(text)).toBeNull();
  },
};
export const ReportWaits: Story = {
  args: { api: fakeMap(mapOf({ state: 'READY', report }, { bordersPublishing: true })) },
  play: async (context) => {
    const { t, announced, buttons, counted } = open(context);
    await announced(t('admin.mapUpdate.bordersPublishing'));
    await counted();
    // The control: with the same report it can be published when no borders are.
    await buttons('cancel');
  },
};
export const ReportWaitsControl: Story = {
  args: { api: fakeMap(mapOf({ state: 'READY', report })) },
  play: async (context) => {
    const { counted, buttons } = open(context);
    await counted();
    await buttons('publish', 'cancel');
  },
};
export const OtherCity: Story = {
  args: { api: fakeMap(mapOf(undefined, { runningElsewhere: elsewhere })) },
  play: async (context) => {
    const { t, locale, canvas, announced, buttons } = open(context);
    await announced(t('admin.mapUpdate.otherCity', { city: elsewhere.name[locale] }));
    await expect(canvas.queryByText(t('admin.mapUpdate.bordersPublishing'))).toBeNull();
    await buttons();
  },
};
