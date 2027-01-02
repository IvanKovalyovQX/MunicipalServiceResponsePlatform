import 'reflect-metadata';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type {
  AdminCity,
  BoundaryChanges,
  BoundaryDraft,
  CityBoundaryPublication,
  CityMapUpdate,
  MapEffects,
  CityPage,
  DistrictPage,
  GeoObject,
  ObjectSearchPage,
  OutlinedDistrict,
} from '@msrp/contracts';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { createGatewayApp } from '../../src/app.ts';
import { ANALYTICS_STATES, createAnalyticsStub } from './analytics-stub.ts';
import { CATALOG_STATES, catalogStub, setCatalogState } from './catalog-stub.ts';
import { COMPLAINT_STATES, createComplaintStub } from './complaint-stub.ts';
import { createIdentityStub } from './identity-stub.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const cities: CityPage = {
  items: [
    {
      id: CITY,
      name: { uk: 'Київ', en: 'Kyiv' },
      timezone: 'Europe/Kyiv',
      defaultLanguage: 'en',
      bbox: [30.2, 50.2, 30.8, 50.6],
      tilesUrl: 'http://localhost:9000/map-tiles/city.pmtiles',
    },
  ],
  nextCursor: null,
};
const districts: DistrictPage = {
  items: [
    {
      id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
      cityId: CITY,
      name: { uk: 'Подільський район', en: 'Podilskyi District' },
      bbox: [30.3, 50.4, 30.5, 50.5],
      tilesUrl: 'http://localhost:9000/map-tiles/district.pmtiles',
    },
  ],
  nextCursor: null,
};

const object: GeoObject = {
  id: '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01',
  cityId: CITY,
  districtId: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
  districtName: { uk: 'Подільський район', en: 'Podilskyi District' },
  type: 'BUILDING',
  status: 'ACTIVE',
  title: { uk: 'вулиця Центральна, 4', en: 'Tsentralna Street, 4' },
  detail: null,
  bbox: [30.1, 50.1, 30.2, 50.2],
};
const { id, districtId, districtName, title, detail, bbox } = object;
const found = { id, districtId, districtName, title, detail, bbox };
const search: ObjectSearchPage = {
  items: [{ ...found, kind: 'STREET', type: 'STREET_SEGMENT', segmentCount: 2 }],
  nextCursor: 'next',
};
let searchFails = false;
/** What geo-service answers. Its own contract proves that it really does. */
function geoAnswer(path: string): [status: number, body: unknown] {
  if (path.endsWith('/districts')) return [200, districts];
  if (path.endsWith('/cities')) return [200, cities];
  if (path.endsWith('/search')) {
    return searchFails ? [503, { code: 'SERVICE_UNAVAILABLE' }] : [200, search];
  }
  if (path.endsWith('/segments')) return [200, { items: [object], nextCursor: null }];
  if (path.endsWith('/nearby')) return [200, { items: [object] }];
  return path.endsWith(object.id) ? [200, object] : [404, { code: 'NOT_FOUND' }];
}

const adminCity: AdminCity = {
  ...{ id: CITY, name: { uk: 'Київ', en: 'Kyiv' }, timezone: 'Europe/Kyiv' },
  ...{ enabled: true, defaultLanguage: 'en', version: 1 },
};
const CITY_CHANGED = 'an admin is signed in and the city has changed';
let isCityChanged = false;
/** The same for the admin routes. */
function cityAdminAnswer(method: string): [status: number, body: unknown] {
  const agreed = CITY_STATES[cityState];
  if (agreed) return agreed(method);
  if (method === 'GET') return [200, { items: [adminCity], nextCursor: null }];
  return isCityChanged ? [409, { code: 'VERSION_CONFLICT' }] : [200, adminCity];
}
const waitingCity: AdminCity = {
  ...{ ...adminCity, enabled: false, awaitsOpening: true, hasMap: false },
  source: { relationId: 5, districtLevel: 10 },
};
const refusal = (status: number, code: string, field: string, reason: string) =>
  [status, { code, errors: [{ field, reason }] }] as [number, unknown];
/** The states of a city before it is opened. */
const CITY_STATES: Record<string, (method: string) => [status: number, body: unknown]> = {
  'the name is free': () => [201, waitingCity],
  'the new city is wrong': () => refusal(400, 'VALIDATION_FAILED', 'source.boundary', 'INVALID'),
  'another city has the boundary': () => refusal(409, 'CONFLICT', 'source.boundary', 'REUSED'),
  'a city is not open': (method) => [
    200,
    method === 'GET' ? { items: [waitingCity], nextCursor: null } : waitingCity,
  ],
  'the city has no map': () => refusal(409, 'CONFLICT', 'enabled', 'INVALID'),
  'the map of a new city is being prepared': () => refusal(409, 'CONFLICT', 'mapUpdate', 'INVALID'),
};
let cityState = '';
type Update = NonNullable<CityMapUpdate['update']>;
const date = '2027-01-01T06:00:00.000Z';
const figures = { now: 20, added: 1, changed: 2, hidden: 1, returned: 0, after: 20 };
const mapUpdate = (state: Update['state'], more: Partial<Update> = {}): CityMapUpdate => ({
  ...{ cityId: CITY, cityName: adminCity.name, enabled: true, hasSource: true },
  ...{ mapPublishedAt: date, processAnswers: true },
  update: {
    ...{ id: '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01', state, startedAt: date, startedByMe: true },
    ...{ waitingForImport: false, ...more },
  },
});
const report: Update['report'] = {
  ...{ upToDate: false, dataDate: date, mapPublishedAt: date },
  objects: [{ type: 'BUILDING', ...figures, keptAsEdited: 0 }],
  ...{ movedObjects: 3, editedDistricts: 0 },
  districts: [
    {
      ...{ name: { uk: 'Поділ', en: 'Podil' }, oldName: { uk: 'Старий', en: 'Old' } },
      ...{ marks: ['RENAMED'], objects: [{ type: 'BUILDING', now: 20, hidden: 1 }] },
    },
  ],
  quality: {
    ...{ buildingsWithoutAddress: 2, objectsOutsideDistricts: 0, overlappingBuildings: 0 },
    ...{ overlappingDistricts: 0, distantLabels: 0 },
  },
};
const emptied: Update['failure'] = {
  ...{ code: 'DISTRICT_EMPTIED', districts: [{ uk: 'Поділ', en: 'Podil' }] },
};
const keptReport: Update['report'] = {
  ...{ ...report, editedDistricts: 1 },
  districts: [
    {
      ...{ name: { uk: 'Поділ', en: 'Podil' }, marks: [] },
      edited: {
        ...{ isGone: false, otherBoundary: true },
        otherName: { uk: 'Інший', en: 'Other' },
      },
      objects: [{ type: 'BUILDING', now: 20, hidden: 1 }],
    },
  ],
};
const followingReport: Update['report'] = {
  ...report,
  districts: [{ ...report.districts[0]!, follows: true }],
};
const taken: Update['failure'] = {
  ...{ code: 'DISTRICT_NAME_TAKEN', districts: [{ uk: 'Поділ', en: 'Podil' }] },
};
const CONFLICT: [number, unknown] = [409, { code: 'CONFLICT' }];
/** What the map routes answer in each state. Nobody reads and writes in the same one. */
const warnings: Update['warnings'] = [
  { kind: 'MANY_HIDDEN', type: 'BUILDING', district: { uk: 'Поділ', en: 'Podil' } },
];
const confirmed = { confirmedByMe: true, report };
const effects: MapEffects = {
  openOnHidden: 2,
  districts: [{ name: { uk: 'Поділ', en: 'Podil' }, openComplaints: 3 }],
};
const firstMap = (sourceName: NonNullable<Update['report']>['sourceName']): CityMapUpdate => {
  const rest = { ...report };
  Reflect.deleteProperty(rest, 'mapPublishedAt');
  const districts = [
    {
      ...{ name: { uk: 'Поділ', en: 'Podil' }, marks: ['NEW' as const] },
      objects: [{ type: 'BUILDING' as const, now: 0, hidden: 0 }],
    },
  ];
  const city = mapUpdate('READY', {
    ...{ report: { ...rest, sourceName, districts }, warnings: [{ kind: 'FIRST_MAP' }] },
  });
  Reflect.deleteProperty(city, 'mapPublishedAt');
  return city;
};
const MAP_STATES: Record<string, [status: number, body: unknown]> = {
  'the city has a report': [200, mapUpdate('READY', { report, warnings })],
  'the city has a kept district': [200, mapUpdate('READY', { report: keptReport })],
  'a district of the city follows OpenStreetMap again': [
    200,
    mapUpdate('READY', {
      report: followingReport,
      warnings: [{ kind: 'FOLLOWS_OSM', district: { uk: 'Поділ', en: 'Podil' } }],
    }),
  ],
  'the name of a kept district is taken': [200, mapUpdate('FAILED', { failure: taken })],
  'the map is being published': [200, mapUpdate('PUBLISHING', confirmed)],
  'the map was published': [
    200,
    mapUpdate('PUBLISHED', { ...confirmed, publishedAt: date, notDrawn: 1 }),
  ],
  'the report was confirmed': [202, mapUpdate('CONFIRMED', confirmed)],
  'the report has effects': [200, effects],
  'complaints cannot be counted': [503, { code: 'SERVICE_UNAVAILABLE' }],
  'the map update failed': [200, mapUpdate('FAILED', { failure: emptied })],
  'the city has no map update': [202, mapUpdate('QUEUED')],
  'the map waits for its borders': [
    200,
    {
      ...{ cityId: CITY, cityName: adminCity.name, enabled: true, hasSource: true },
      ...{ processAnswers: true, bordersPublishing: true },
    } satisfies CityMapUpdate,
  ],
  'the map update is cancelled': CONFLICT,
  'the city has its first report': [200, firstMap({ uk: 'Київ', en: 'Kyiv' })],
  'the boundary has no name': [200, firstMap(null)],
};
let mapState = '';
function mapAnswer(path: string): [status: number, body: unknown] {
  const found = MAP_STATES[mapState];
  return found ?? (path.endsWith('/cancel') ? [200, mapUpdate('CANCELLED')] : CONFLICT);
}
const WAITING = 'a map update of the city waits';

const outlined: OutlinedDistrict = {
  ...{ districtId, name: districtName },
  outline: {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [30, 50],
          [31, 50],
          [30, 51],
          [30, 50],
        ],
      ],
    ],
  },
};
const noDraft: BoundaryDraft = {
  ...{ cityId: CITY, version: 2, base: 'a'.repeat(64), state: 'NONE' },
  districts: [{ ...outlined, tilesUrl: 'http://localhost:9000/map-tiles/d.pmtiles' }],
};
const gap = { kind: 'GAP' as const, districtIds: [districtId], areaM2: 900, published: true };
/** What the draft would change. Without a number when nobody could count the complaints. */
function movedObjects(openComplaints?: number): BoundaryChanges {
  const from = { fromDistrictId: districtId, buildings: 1, streetSegments: 0, areas: 0 };
  const toDistrictId = 'c4c9f7b3-1d68-4d47-9b64-a07b2f1f3e22';
  const item = {
    ...{ objectId: '9a4f1e1c-3f86-4b57-8f29-0b6a0f4b6c11', type: 'BUILDING' as const },
    ...{ title: districtName, fromDistrictId: districtId },
    bbox: [30.1, 50.1, 30.2, 50.2] as [number, number, number, number],
  };
  return {
    ...{ version: 2, base: 'a'.repeat(64), releaseId: districtId },
    moved: {
      ...{ total: 1, groups: [{ ...from, toDistrictId }] },
      items: [{ ...item, toDistrictId, ...(openComplaints !== undefined && { openComplaints }) }],
    },
    outside: { total: 1, groups: [from], items: [item] },
    emptiedDistrictIds: [districtId],
  };
}
const noPublication: CityBoundaryPublication = {
  ...{ cityId: CITY, processAnswers: true, reportWaits: false },
};
const publicationOf = (
  over: Partial<NonNullable<CityBoundaryPublication['publication']>>,
): CityBoundaryPublication => ({
  ...noPublication,
  publication: {
    ...{ id: districtId, state: 'PUBLISHING', confirmedAt: date, confirmedByMe: false },
    ...{ waitingForImport: false, ...over },
  },
});
/** What geo-service answers about boundaries. */
const BOUNDARY_STATES: Record<string, [status: number, body: unknown]> = {
  'the city has a draft of boundaries': [
    200,
    {
      ...{ ...noDraft, state: 'CURRENT' },
      draft: { savedAt: date, savedByMe: false, districts: [outlined] },
      problems: { total: 1, newTotal: 0, items: [{ ...gap, outline: outlined.outline }] },
    } satisfies BoundaryDraft,
  ],
  'an edited district waits and OpenStreetMap has it no more': [
    200,
    {
      ...noDraft,
      districts: noDraft.districts.map((it) => ({
        ...it,
        edited: {
          ...{ version: 3, canFollow: true, neighbourIds: [districtId] },
          ...{ followRequestedAt: date, osmGone: { dataDate: date } },
        },
      })),
    } satisfies BoundaryDraft,
  ],
  'no borders were published and another job runs': [
    200,
    { ...noPublication, reportWaits: true, otherJob: { cityId: CITY, name: districtName } },
  ],
  'the borders are being published': [200, publicationOf({ waitingForImport: true })],
  'the borders were published': [
    200,
    publicationOf({ state: 'PUBLISHED', publishedAt: date, notDrawn: 1 }),
  ],
  'the borders were not published': [
    200,
    publicationOf({ state: 'FAILED', failureCode: 'PREVENTED' }),
  ],
  'the draft can be published': [202, publicationOf({ state: 'CONFIRMED', confirmedByMe: true })],
  'another map job runs': [
    409,
    { code: 'CONFLICT', errors: [{ field: 'mapJob', reason: 'INVALID' }] },
  ],
  'the city is held': [503, { code: 'SERVICE_UNAVAILABLE' }],
  'the draft moves objects': [200, { ...movedObjects(2), openComplaints: 2 }],
  'complaints on moved objects cannot be counted': [200, movedObjects()],
  'the changes cannot be counted': [503, { code: 'SERVICE_UNAVAILABLE' }],
  'the boundaries were not checked': [200, noDraft],
  'the draft of boundaries can be discarded': [200, noDraft],
  'the draft of boundaries has changed': [409, { code: 'VERSION_CONFLICT' }],
  'boundaries can be saved': [
    200,
    {
      ...{ ...noDraft, version: 3, state: 'CURRENT' },
      draft: { savedAt: date, savedByMe: true, districts: [outlined] },
      problems: { total: 0, newTotal: 0, items: [] },
    } satisfies BoundaryDraft,
  ],
  'a border crosses itself and another is no area': [
    400,
    {
      code: 'VALIDATION_FAILED',
      errors: [
        {
          ...{ field: 'districts.0.outline', reason: 'SELF_INTERSECTION', districtId },
          place: [30.5, 50.5],
        },
        { field: 'districts.1.outline', reason: 'INVALID', districtId },
      ],
    },
  ],
  'the boundaries have too many points': [
    400,
    { code: 'VALIDATION_FAILED', errors: [{ field: 'districts.points', reason: 'TOO_LONG' }] },
  ],
  'the boundaries are too large': [413, { code: 'VALIDATION_FAILED' }],
  'the published districts have changed': [
    409,
    { code: 'CONFLICT', errors: [{ field: 'base', reason: 'INVALID' }] },
  ],
};
/** What geo-service answers to a request that a district follows OpenStreetMap again. */
const FOLLOW_STATES: Record<string, [status: number, body: unknown]> = {
  'a district of the city was edited': [204, undefined],
  'the edited district waits to follow': [204, undefined],
  'the edited district has changed': [409, { code: 'VERSION_CONFLICT' }],
  'a district was edited and a map update runs': [
    409,
    { code: 'CONFLICT', errors: [{ field: 'mapJob', reason: 'INVALID' }] },
  ],
  'a district was edited and the city is held': [503, { code: 'SERVICE_UNAVAILABLE' }],
};
let boundaryState = '';
/** What geo-service answers to an admin. */
function adminAnswer(method: string, path: string): [status: number, body: unknown] {
  if (/\/boundary-draft(\/(changes|publication))?$/.test(path))
    return BOUNDARY_STATES[boundaryState] ?? CONFLICT;
  if (path.endsWith('/follow-osm')) return FOLLOW_STATES[boundaryState] ?? CONFLICT;
  return path.includes('/map-update') ? mapAnswer(path) : cityAdminAnswer(method);
}

const toResponse = ([status, body]: [status: number, body: unknown]) => {
  const contentType = status < 400 ? 'application/json' : 'application/problem+json';
  return Promise.resolve({ status, contentType, body: JSON.stringify(body) ?? '' });
};

const identity = createIdentityStub();
const complaints = createComplaintStub();
const analytics = createAnalyticsStub();
const STATES = [
  '2FA setup is open',
  'Google sign-in is enabled',
  'a confirmation link has been used',
  'a confirmation link is valid',
  'a published city exists',
  'a recovery link is valid',
  'a staff password link is valid',
  'an approver is signed in and a request is pending',
  'an approver is signed in and staff exist',
  'an approver is signed in and the request is decided',
  'any address',
  'nobody is signed in',
  'sign-in attempts are used up',
  'the address is not registered',
  'the first 2FA code was accepted',
  'the password is common',
  'the password is wrong',
  'the resident exists',
  'the resident is signed in',
  'the resident signed in long ago',
  'the second step has expired',
  'the second step is open',
  'the staff member has 2FA',
  'the staff member has no 2FA',
  'the staff member is signed in',
];
const setSearchFails = (value: boolean) => () => {
  searchFails = value;
  return Promise.resolve();
};
const setAdminState = (name: string) => async () => {
  isCityChanged = false;
  cityState = '';
  await setCatalogState(name)();
};
const stateHandlers = {
  ...Object.fromEntries(STATES.map((name) => [name, identity.setState(name)])),
  ...Object.fromEntries(COMPLAINT_STATES.map((name) => [name, complaints.setState(name)])),
  ...Object.fromEntries(ANALYTICS_STATES.map((name) => [name, analytics.setState(name)])),
  ...Object.fromEntries(CATALOG_STATES.map((name) => [name, setAdminState(name)])),
  'the city has objects': setSearchFails(false),
  'the object does not exist': () => Promise.resolve(),
  'the search is unavailable': setSearchFails(true),
  ...Object.fromEntries(
    [...Object.keys(MAP_STATES), WAITING].map((name) => [
      `an admin is signed in and ${name}`,
      async () => {
        mapState = name;
        await setAdminState('an admin is signed in')();
      },
    ]),
  ),
  ...Object.fromEntries(
    Object.keys({ ...BOUNDARY_STATES, ...FOLLOW_STATES }).map((name) => [
      `an admin is signed in and ${name}`,
      async () => {
        boundaryState = name;
        await setAdminState('an admin is signed in')();
      },
    ]),
  ),
  ...Object.fromEntries(
    Object.keys(CITY_STATES).map((name) => [
      `an admin is signed in and ${name}`,
      async () => {
        await setAdminState('an admin is signed in')();
        cityState = name;
      },
    ]),
  ),
  [CITY_CHANGED]: async () => {
    isCityChanged = true;
    await setCatalogState(CITY_CHANGED)();
  },
};

let app: Awaited<ReturnType<typeof createGatewayApp>>;
beforeAll(async () => {
  app = await createGatewayApp(
    {
      get: ({ path }) => toResponse(geoAnswer(path)),
    },
    identity.options,
    catalogStub,
    complaints.options,
    complaints.options,
    analytics.options,
    {
      serviceToken: 'contract',
      upstream: {
        get: () => Promise.reject(new Error('not used')),
        send: ({ method, path }) => toResponse(adminAnswer(method, path)),
      },
    },
  );
  await app.listen(0, '127.0.0.1');
});
afterAll(() => app.close());

test.each(['citizen-web', 'service-portal', 'admin-panel'])(
  'api-gateway honours the %s contract',
  { timeout: 60_000 },
  async (consumer) => {
    const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
    const file = `../../../../pacts/${consumer}-api-gateway.json`;
    await new Verifier({
      provider: 'api-gateway',
      providerBaseUrl: `http://127.0.0.1:${port}`,
      pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
      stateHandlers,
      logLevel: 'warn',
    }).verifyProvider();
  },
);
