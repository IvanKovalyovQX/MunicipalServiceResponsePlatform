import type { City, District, ObjectSearchPage } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import '@msrp/map';
import { StateMessage } from '@msrp/ui';
import { ObjectSearch, ObjectWindow } from '@msrp/ui/objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { expect, userEvent, within } from 'storybook/test';
import { MapPanel, type MapPanelProps } from './map-panel.tsx';
import { resident, texts, withSession } from './story-kit.tsx';
import { MapScreen } from './map-screen.tsx';
import { NotFoundPage } from './pages.tsx';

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
/**
 * Instead of the map, whose drawing would make the checks unstable: its buttons and the line with
 * its sources, in their places. They are not reached with Tab here, the journeys look at that.
 */
const placeholder = (
  <div data-testid="map" style={{ position: 'relative', height: '100%', background: '#d5e0dc' }}>
    <div style={{ position: 'absolute', top: 10, right: 10, display: 'grid' }}>
      {['+', '−'].map((sign) => (
        <button key={sign} data-helper tabIndex={-1} style={{ width: 29, height: 29 }}>
          {sign}
        </button>
      ))}
    </div>
    <a
      data-helper
      tabIndex={-1}
      href="https://www.openstreetmap.org/copyright"
      style={{ position: 'absolute', right: 0, bottom: 0, font: '12px sans-serif' }}
    >
      © OpenStreetMap
    </a>
  </div>
);

const found: ObjectSearchPage = {
  items: Array.from({ length: 12 }, (_, index) => ({
    kind: 'OBJECT' as const,
    id: `house-${index}`,
    districtId: 'west',
    districtName: districts[0]!.name,
    type: 'BUILDING' as const,
    title: { uk: `вулиця Центральна, ${index}`, en: `Tsentralna Street, ${index}` },
    detail: null,
    segmentCount: null,
    bbox: [0, 0, 1, 1] as const,
  })),
  nextCursor: null,
};
const search = (
  <ObjectSearch
    search={() => Promise.resolve(found)}
    isTooShort={() => false}
    link={(_item, content) => <a href="#house">{content}</a>}
  />
);

const page = (panel: Omit<MapPanelProps, 'cityId' | 'search'>) => (
  <MapScreen map={placeholder}>
    <MapPanel cityId={city.id} search={search} {...panel} />
  </MapScreen>
);
const cityPage = (cities: readonly City[]) => page({ cities, city: cities[0], districts });
const districtPage = () => page({ cities: [city], district: districts[0] });

const boxOf = (element: Element | null | undefined) => element!.getBoundingClientRect();
const mapOf = (root: HTMLElement) => boxOf(within(root).getByTestId('map'));
const panelOf = (root: HTMLElement) => boxOf(within(root).getByTestId('map-panel'));

/** AC-02: nothing lies over the map, and its buttons and sources are what a finger touches. */
async function expectUncovered(root: HTMLElement) {
  const helpers = within(root).getByTestId('map').querySelectorAll('[data-helper]');
  await expect(helpers).toHaveLength(3);
  for (const element of helpers) {
    const { left, top, width, height } = boxOf(element);
    await expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(element);
  }
}
const searchFor = async (root: HTMLElement, t: ReturnType<typeof texts>) => {
  await userEvent.type(within(root).getByRole('textbox'), 'центральна{Enter}');
  await expect(await within(root).findByRole('list', { name: t('search.results') })).toBeVisible();
};

/** AC-NFR-03: a low phone, a phone, a phone on its side and a low window of a computer. */
const WINDOWS = [
  [320, 568],
  [360, 640],
  [740, 360],
  [1280, 480],
];

export const CityDistricts: Story = {
  parameters: { header: true, forced: true, windows: WINDOWS },
  render: () => cityPage([city, second]),
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const [list, cities] = within(canvasElement).getAllByRole('navigation');
    await expect(list).toHaveAccessibleName(t('city.heading'));
    await expect(within(list!).getAllByRole('link')).toHaveLength(2);
    await expect(cities).toHaveAccessibleName(t('cities'));
    // Spec 4.2: the hint stands between the search and the districts it speaks of.
    const hint = within(canvasElement).getByText(t('city.hint'));
    const isAfter = (one: Node, other: Node) =>
      (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    await expect(isAfter(within(canvasElement).getByRole('search'), hint)).toBe(true);
    await expect(isAfter(hint, list!)).toBe(true);
  },
};

/** AC-07: with one city there is nothing to choose from. */
export const OneCity: Story = {
  render: () => cityPage([city]),
  play: async ({ canvasElement, globals }) => {
    const lists = within(canvasElement).getAllByRole('navigation');
    await expect(lists).toHaveLength(1);
    await expect(lists[0]).toHaveAccessibleName(texts(globals)('city.heading'));
  },
};

export const DistrictObjects: Story = {
  parameters: { header: true, forced: true, windows: WINDOWS },
  render: districtPage,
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

/** AC-02: the first sight on a phone, without scrolling. */
const phone = (render: Story['render']): Story => ({
  parameters: { windowSize: { width: 360, height: 640 } },
  decorators: [withSession({ me: resident })],
  render,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const map = mapOf(canvasElement);
    const panel = panelOf(canvasElement);
    await expect(map.height).toBe(innerHeight / 2);
    await expect(map.top).toBe(boxOf(canvasElement.querySelector('header')).bottom);
    await expect(panel.top).toBeGreaterThanOrEqual(map.bottom);
    await expect(panel.top - map.bottom).toBeLessThan(16);
    await expectUncovered(canvasElement);
    const canvas = within(canvasElement);
    const field = boxOf(canvas.getByRole('textbox'));
    const button = boxOf(canvas.getByRole('button', { name: t('search.submit') }));
    await expect(boxOf(canvas.getByRole('heading', { level: 1 })).top).toBeGreaterThan(panel.top);
    await expect(boxOf(canvas.getByText(t('search.label'))).bottom).toBeLessThanOrEqual(field.top);
    await expect(field.bottom).toBeLessThanOrEqual(innerHeight);
    await expect(button.bottom).toBeLessThanOrEqual(innerHeight);
    await expect(button.top).toBe(field.top);
    await expect(button.left).toBeGreaterThan(field.right);
    const style = getComputedStyle(canvas.getByTestId('map-panel'));
    await expect([style.borderTopLeftRadius, style.borderTopRightRadius]).toEqual(['14px', '14px']);
    // The page scrolls, and not the panel.
    await searchFor(canvasElement, t);
    await expect(document.documentElement.scrollHeight).toBeGreaterThan(innerHeight);
    const { scrollHeight, clientHeight } = canvas.getByTestId('map-panel');
    await expect(scrollHeight).toBe(clientHeight);
  },
});
export const DistrictOnPhone = phone(districtPage);
export const CityOnPhone = phone(() => cityPage([city]));

/** AC-03: the map under the whole page, and the panel over its left side. */
const computer = (width: number, height: number): Story => ({
  parameters: {
    windowSize: { width, height },
    header: true,
    focusAt: [
      [1280, 800],
      [360, 480],
    ],
  },
  decorators: [withSession({ me: resident })],
  render: districtPage,
  play: async ({ canvasElement, globals }) => {
    const top = boxOf(canvasElement.querySelector('header')).bottom;
    const map = mapOf(canvasElement);
    await expect([map.left, map.top, map.right, map.bottom]).toEqual([0, top, width, height]);
    const element = within(canvasElement).getByTestId('map-panel');
    const { borderTopWidth, borderTopStyle, borderRadius } = getComputedStyle(element);
    const edge = [borderTopWidth, borderTopStyle, borderRadius];
    await expect(edge).toEqual(['1px', 'solid', '14px']);
    const short = panelOf(canvasElement);
    await expect([short.left, short.top, short.width]).toEqual([16, top + 16, 392]);
    await expectUncovered(canvasElement);
    const map1 = within(canvasElement).getByTestId('map');
    await expect(document.elementFromPoint(424, height - 40)).toBe(map1);
    if (height >= 800) {
      await expect(element.scrollHeight).toBeLessThanOrEqual(element.clientHeight);
      await expect(document.elementFromPoint(100, short.bottom + 10)).toBe(map1);
    }
    await searchFor(canvasElement, texts(globals));
    await expect(panelOf(canvasElement).bottom).toBeLessThanOrEqual(height - 16);
    await expect(document.documentElement.scrollHeight).toBe(height);
    if (height <= 800) await expect(panelOf(canvasElement).bottom).toBe(height - 16);
    if (height <= 800) await expect(element.scrollHeight).toBeGreaterThan(element.clientHeight);
    await expectUncovered(canvasElement);
  },
});
export const PanelOnComputer = computer(1280, 800);
export const PanelOnTablet = computer(768, 1024);
export const PanelOnLowWindow = computer(960, 540);
export const PanelOnPhoneOnItsSide = computer(844, 390);

/** AC-03: 1280 px at 200%, and the last width of a phone. */
const narrow = (width: number, height: number): Story => ({
  parameters: { windowSize: { width, height } },
  render: districtPage,
  play: async ({ canvasElement }) => {
    await expect(mapOf(canvasElement).height).toBe(height / 2);
    const panel = panelOf(canvasElement);
    await expect([panel.left, panel.width]).toEqual([0, document.documentElement.clientWidth]);
    await expect(panel.top).toBeGreaterThanOrEqual(mapOf(canvasElement).bottom);
  },
});
export const Zoomed: Story = narrow(640, 400);
export const LastWidthOfPhone: Story = narrow(767, 800);

/**
 * AC-NFR-01: the real buttons of the map library with our styles. The runner looks at their edge
 * and at the frame of the focus, also in forced colours, where the library draws neither.
 */
export const MapButtons: Story = {
  parameters: { header: true, forced: true },
  render: () => <MapScreen map={<LibraryButtons />} />,
  play: async ({ canvasElement, globals }) => {
    const button = within(canvasElement).getByRole('button', {
      name: texts(globals)('map.zoomIn'),
    });
    await userEvent.tab();
    button.focus();
    const { outlineStyle, outlineColor, boxShadow } = getComputedStyle(button);
    await expect([outlineStyle, outlineColor]).toEqual(['solid', 'rgb(11, 92, 102)']);
    await expect(boxShadow).toBe('none');
  },
};
function LibraryButtons() {
  const { t } = useTranslation();
  return (
    <div className="maplibregl-map" style={{ height: '100%', background: '#edf0ea' }}>
      <div className="maplibregl-ctrl-top-right">
        <div className="maplibregl-ctrl maplibregl-ctrl-group">
          <button type="button" className="maplibregl-ctrl-zoom-in" aria-label={t('map.zoomIn')}>
            <span className="maplibregl-ctrl-icon" aria-hidden />
          </button>
          <button type="button" className="maplibregl-ctrl-zoom-out" aria-label={t('map.zoomOut')}>
            <span className="maplibregl-ctrl-icon" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

/** G-6: the window covers the panel completely and ends where it ends; on a phone it is as before. */
const withWindow = (width: number, height: number): Story => ({
  parameters: { windowSize: { width, height } },
  render: () => (
    <>
      {districtPage()}
      <ObjectWindow
        object={{ status: 'loading' }}
        nearby={{ status: 'loading' }}
        nearbyLink={(_item, content) => <a href="#near">{content}</a>}
        onClose={() => undefined}
      />
    </>
  ),
  play: async ({ canvasElement }) => {
    const window = boxOf(within(canvasElement).getByRole('dialog'));
    const panel = panelOf(canvasElement);
    if (width < 768) {
      await expect([window.left, window.width]).toEqual([(width - 512) / 2, 512]);
      return;
    }
    await expect([window.left, window.top, window.right]).toEqual([0, 0, 408]);
    await expect(window.height).toBe(height);
    await expect(panel.right).toBe(window.right);
    await expect(panel.bottom).toBeLessThanOrEqual(window.bottom);
  },
});
export const WindowOnComputer = withWindow(1280, 800);
export const WindowOnTablet = withWindow(768, 1024);
export const WindowOnLowWindow = withWindow(960, 450);
export const WindowBelowTablet = withWindow(767, 800);

type Message = 'loading' | 'error' | 'empty' | 'mapError' | 'notFound';
function State({ kind }: { kind: Message }) {
  const { t } = useTranslation();
  if (kind === 'notFound') return <NotFoundPage />;
  const action = { label: t('state.retry'), onClick: () => undefined };
  const message = (
    <StateMessage
      kind={kind === 'mapError' ? 'error' : kind}
      text={t(`state.${kind}`)}
      action={kind === 'error' ? action : undefined}
    />
  );
  // Only the map is missing then. Everything in the panel works.
  if (kind === 'mapError') {
    return (
      <MapScreen map={message}>
        <MapPanel cityId={city.id} cities={[city]} district={districts[0]} search={search} />
      </MapScreen>
    );
  }
  return (
    <MapScreen map={message}>
      <MapPanel cityId={city.id} cities={kind === 'loading' ? undefined : [city]} />
    </MapScreen>
  );
}

/** AC-07: the message stands in the free part of the map, and an empty panel is not drawn. */
const state = (kind: Message, width: number): Story => ({
  parameters: { windowSize: { width, height: 800 } },
  render: () => <State kind={kind} />,
  play: async ({ canvasElement, globals }) => {
    const canvas = within(canvasElement);
    const text = canvas.getByText(texts(globals)(`state.${kind}`));
    const { left, right, top, bottom } = boxOf(text);
    const free = width >= 768 ? 408 : 0;
    await expect(Math.abs((left + right) / 2 - (free + width) / 2)).toBeLessThan(2);
    const button = canvas.queryByRole('button', { name: texts(globals)('state.retry') });
    await expect(button !== null).toBe(kind === 'error');
    const header = boxOf(canvasElement.querySelector('header')).bottom;
    const lowest = width >= 768 ? 800 : header + 400;
    await expect(top).toBeGreaterThan(header);
    await expect(bottom).toBeLessThan(lowest);
    const headings = canvas.queryAllByRole('heading', { level: 1 });
    if (kind === 'notFound') {
      await expect(headings).toEqual([text]);
      await expect(getComputedStyle(text).fontSize).toBe('22px');
    } else await expect(headings).toHaveLength(kind === 'mapError' ? 1 : 0);
    const panel = canvas.getByTestId('map-panel');
    await expect(panel.checkVisibility()).toBe(kind === 'mapError');
    if (kind === 'mapError') await searchFor(canvasElement, texts(globals));
  },
});
export const Loading: Story = state('loading', 1280);
export const LoadingOnPhone: Story = state('loading', 360);
export const LoadingFailed: Story = state('error', 1280);
export const LoadingFailedOnPhone: Story = state('error', 360);
export const NoCity: Story = state('empty', 1280);
export const NoCityOnPhone: Story = state('empty', 360);
export const NoMap: Story = state('mapError', 1280);
export const NoMapOnPhone: Story = state('mapError', 360);
export const UnknownAddress: Story = state('notFound', 1280);
export const UnknownAddressOnPhone: Story = state('notFound', 360);
