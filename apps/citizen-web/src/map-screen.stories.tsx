import type { City, District } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { StateMessage } from '@msrp/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { expect, within } from 'storybook/test';
import { MapScreen } from './map-screen.tsx';
import { CityPanel, DistrictPanel } from './panels.tsx';

const meta: Meta = {
  title: 'Citizen/Map screen',
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};
export default meta;
type Story = StoryObj;

const city: City = {
  id: 'city',
  name: { uk: 'Тестове місто', en: 'Test City' },
  timezone: 'Europe/Kyiv',
  bbox: [0, 0, 1, 1],
  tilesUrl: 'http://localhost/city.pmtiles',
};
const district = (id: string, uk: string, en: string): District => ({
  id,
  cityId: city.id,
  name: { uk, en },
  bbox: [0, 0, 1, 1],
  tilesUrl: `http://localhost/${id}.pmtiles`,
});
const districts = [
  district('west', 'Західний район', 'West District'),
  district('east', 'Східний район', 'East District'),
];
/** A static background: real map rendering would make the checks unstable. */
const placeholder = <div style={{ height: '100%', background: '#d5e0dc' }} />;

export const CityDistricts: Story = {
  render: () => (
    <MapScreen map={placeholder}>
      <CityPanel city={city} districts={districts} />
    </MapScreen>
  ),
  play: async ({ canvasElement }) => {
    const list = within(within(canvasElement).getByRole('navigation'));
    await expect(list.getAllByRole('link')).toHaveLength(2);
  },
};

export const DistrictObjects: Story = {
  render: () => (
    <MapScreen map={placeholder}>
      <DistrictPanel district={districts[0]!} />
    </MapScreen>
  ),
};

function State({ kind }: { kind: 'loading' | 'error' }) {
  const { t } = useTranslation();
  const action = { label: t('state.retry'), onClick: () => undefined };
  const message = (
    <StateMessage
      kind={kind}
      text={t(`state.${kind}`)}
      action={kind === 'error' ? action : undefined}
    />
  );
  return <MapScreen map={message} />;
}
export const Loading: Story = { render: () => <State kind="loading" /> };
export const LoadingFailed: Story = { render: () => <State kind="error" /> };
