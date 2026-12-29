import type { City, District, GeoObject, ObjectSearchPage } from '@msrp/contracts';

/** Test data and helpers for the stories of the map page. */
export const city: City = {
  id: 'city',
  name: { uk: 'Тестове місто', en: 'Test City' },
  timezone: 'Europe/Kyiv',
  bbox: [0, 0, 1, 1],
  tilesUrl: 'http://localhost/city.pmtiles',
};
export const second: City = {
  ...city,
  id: 'second',
  name: { uk: 'Друге тестове місто', en: 'Second Test City' },
};
export const district = (id: string, uk: string, en: string): District => ({
  id,
  cityId: city.id,
  name: { uk, en },
  bbox: [0, 0, 1, 1],
  tilesUrl: `http://localhost/${id}.pmtiles`,
});
export const districts = [
  district('west', 'Західний район', 'West District'),
  district('east', 'Східний район', 'East District'),
];
/** stage1-look-object CR-6: longer than any name of the test data. */
export const longCity: City = {
  ...city,
  id: 'long',
  name: {
    uk: 'Новоград-Староконстантинівсько-Верхньодніпровська міська територіальна громада',
    en: 'Novohrad-Starokostiantynivsko-Verkhnodniprovska urban territorial community',
  },
};
export const longDistrict = district(
  'long',
  'Нижньодніпровсько-Правобережнослобідський район',
  'Nyzhnodniprovsko-Pravoberezhnoslobidskyi District',
);
/** A name, and the same in every language. */
const SOURCES = '© OpenStreetMap';
/**
 * Instead of the map, whose drawing would make the checks unstable: its buttons and the line with
 * its sources, in their places. They are not reached with Tab here, the journeys look at that.
 */
export const placeholder = (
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
      {SOURCES}
    </a>
  </div>
);

export const found: ObjectSearchPage = {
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
export const house: GeoObject = {
  ...{ id: 'house', cityId: city.id, districtId: 'west', type: 'BUILDING', status: 'ACTIVE' },
  title: { uk: 'вулиця Центральна, 4', en: 'Tsentralna Street, 4' },
  detail: null,
  ...{ districtName: districts[0]!.name, bbox: [0, 0, 1, 1] },
};

export const boxOf = (element: Element | null | undefined) => element!.getBoundingClientRect();
