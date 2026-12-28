import type { City, District } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { StateMessage } from '@msrp/ui';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { expect, within } from 'storybook/test';
import { texts } from './story-kit.tsx';
import { MapScreen } from './map-screen.tsx';
import { Cities, CityPanel, DistrictLegend, DistrictLinks, DistrictPanel } from './panels.tsx';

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
const second: City = {
  ...city,
  id: 'second',
  name: { uk: 'Друге тестове місто', en: 'Second Test City' },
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
  parameters: { header: true },
  render: () => (
    <MapScreen map={placeholder}>
      <CityPanel city={city} />
      <DistrictLinks city={city} districts={districts} />
      <Cities cities={[city, second]} currentId={city.id} />
    </MapScreen>
  ),
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const [list, cities] = within(canvasElement).getAllByRole('navigation');
    await expect(list).toHaveAccessibleName(t('city.heading'));
    await expect(within(list!).getAllByRole('link')).toHaveLength(2);
    await expect(cities).toHaveAccessibleName(t('cities'));
  },
};

export const DistrictObjects: Story = {
  render: () => (
    <MapScreen map={placeholder}>
      <DistrictPanel district={districts[0]!} />
      <DistrictLegend />
    </MapScreen>
  ),
  play: async ({ canvasElement, globals }) => {
    const name = texts(globals)('district.legend');
    const legend = within(canvasElement).getByRole('list', { name });
    const items = within(legend).getAllByRole('listitem');
    // AC-41 MAP-03: no courtyards, which are not objects yet.
    await expect(items.map(({ textContent }) => textContent)).toEqual(
      globals.locale === 'en'
        ? ['Buildings', 'Streets', 'Parks, squares and stops']
        : ['Будинки', 'Вулиці', 'Парки, площі та зупинки'],
    );
  },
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
