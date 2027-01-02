import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  systemClock,
  type StaffActor,
} from '@msrp/service-kit';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { BoundaryChanges } from '../../src/application/boundary-changes.ts';
import { BoundaryDrafts, type EditedDistrict } from '../../src/application/boundary-draft.ts';
import { BoundaryPublications } from '../../src/application/boundary-publications.ts';
import { CityAdmin } from '../../src/application/city-admin.ts';
import { DistrictFollowing } from '../../src/application/district-following.ts';
import { MapEffects } from '../../src/application/map-effects.ts';
import {
  MapUpdates,
  type MapUpdateSnapshot,
  type StoredPublication,
} from '../../src/application/map-update.ts';
import type { MapCatalog } from '../../src/application/map-catalog.ts';
import {
  SearchUnavailableError,
  type ObjectCatalog,
} from '../../src/application/object-catalog.ts';
import { unavailable } from '../../src/application/problems.ts';
import { createGeoApp } from '../../src/app.ts';
import type { CountedChanges } from '../../src/domain/boundary-changes.ts';
import type { BoundaryFacts } from '../../src/domain/boundary-draft.ts';
import { isPublishing } from '../../src/domain/boundary-publication.ts';
import type { ManagedCity } from '../../src/domain/city-change.ts';
import type { FollowFacts } from '../../src/domain/district-follow.ts';
import { isRunning } from '../../src/domain/map-update.ts';
import { fingerprintOf } from '../../src/domain/outline.ts';
import type { MapObject } from '../../src/domain/map.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const RELEASE = '0b9d2a0e-6f0e-4b3a-8f0e-0d3c1b2a4f55';
const CONSUMERS = [
  ...(['identity', 'catalog', 'complaint', 'analytics'] as const).map(
    (caller) => [`${caller}-service`, caller] as const,
  ),
  ['api-gateway', undefined],
] as const;
const catalog: MapCatalog = {
  listCities: () =>
    Promise.resolve({
      items: [
        {
          id: CITY,
          name: { uk: 'Київ', en: 'Kyiv' },
          timezone: 'Europe/Kyiv',
          defaultLanguage: 'en',
          bbox: [30.2, 50.2, 30.8, 50.6],
          releaseId: RELEASE,
        },
      ],
      nextAfterId: null,
    }),
  listDistricts: (cityId) =>
    Promise.resolve(
      cityId === CITY
        ? {
            items: [
              {
                id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
                cityId,
                name: { uk: 'Подільський район', en: 'Podilskyi District' },
                bbox: [30.3, 50.4, 30.5, 50.5],
                releaseId: RELEASE,
              },
            ],
            nextAfterId: null,
          }
        : null,
    ),
  allCities: () =>
    Promise.resolve([
      {
        ...{ id: CITY, name: { uk: 'Київ', en: 'Kyiv' }, timezone: 'Europe/Kyiv' },
        ...{ enabled: false, hasMap: true },
      },
    ]),
  preparedCities: () =>
    Promise.resolve([
      {
        id: CITY,
        districts: [
          {
            id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
            name: { uk: 'Подільський район', en: 'Podilskyi District' },
          },
        ],
      },
    ]),
  ping: () => Promise.resolve(),
};

const object: MapObject = {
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
let searchFails = false;
const objects: ObjectCatalog = {
  getObject: (id) => Promise.resolve(id === object.id ? object : null),
  listSegments: () => Promise.resolve({ items: [object], nextAfterId: null }),
  listNearby: () => Promise.resolve([object]),
  search: () => {
    if (searchFails) return Promise.reject(new SearchUnavailableError());
    const { id, districtId, districtName, title, detail, bbox } = object;
    const rest = { id, districtId, districtName, title, detail, bbox };
    const street = { ...rest, kind: 'STREET', type: 'STREET_SEGMENT', segmentCount: 2 } as const;
    return Promise.resolve({ items: [street], hasMore: true });
  },
};
const setSearchFails = (value: boolean) => () => {
  searchFails = value;
  return Promise.resolve();
};

const TOKEN = 'contract';
const callerTokens = {
  analytics: 'for-a',
  identity: 'for-i',
  complaint: 'for-c',
  catalog: 'for-k',
};
const keys = generateKeyPairSync('ed25519');
const admin: StaffActor = {
  ...{ accountId: RELEASE, sessionId: 's', sessionStartedAt: new Date(0).toISOString() },
  ...{ type: 'STAFF', role: 'PLATFORM_ADMIN', cityId: null, unitIds: [] },
};
let stored: ManagedCity;
const LVIV = { name: { uk: 'Львів', en: 'Lviv' }, relationId: 6 };
let isUpdateBusy = false;
const setVersion = (version: number) => () => {
  isUpdateBusy = false;
  stored = {
    ...{ id: CITY, name: { uk: 'Київ', en: 'Kyiv' }, timezone: 'Europe/Kyiv', enabled: true },
    ...{ defaultLanguage: 'en', version, awaitsOpening: false, hasMap: true },
  };
  return Promise.resolve();
};
const setNotOpen =
  (isBusy = false) =>
  async () => {
    await setVersion(1)();
    isUpdateBusy = isBusy;
    stored = {
      ...{ ...stored, enabled: false, awaitsOpening: true, hasMap: false },
      source: { relationId: 5, districtLevel: 10 },
    };
  };
const cities = new CityAdmin(
  {
    list: () => Promise.resolve([stored]),
    adding: (work) =>
      work({
        others: () => Promise.resolve([LVIV]),
        add: () => Promise.resolve(),
        record: () => Promise.resolve(),
      }),
    inCity: (cityId, work) =>
      cityId !== CITY
        ? Promise.resolve(null)
        : work({
            known: stored,
            others: () => Promise.resolve([LVIV]),
            mapUpdate: () =>
              Promise.resolve({ update: isUpdateBusy ? mapUpdate({}) : null, facts }),
            dropMapUpdate: () => Promise.resolve(),
            save: () => Promise.resolve(),
            record: () => Promise.resolve(),
          }),
  },
  systemClock,
);

const facts = { isStaged: true, newestReleaseId: RELEASE, dataVersion: 1 };
const UPDATE = '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01';
type Update = NonNullable<MapUpdateSnapshot['update']>;
const mapUpdate = (over: Partial<Update>): Update => ({
  ...{ id: UPDATE, state: 'QUEUED', startedBy: RELEASE, startedAt: systemClock.now() },
  ...{ finishedAt: null, leaseUntil: null, waitingForImport: false },
  ...{ failureCode: null, failureDistricts: null, report: null, notDrawn: null },
  ...{ confirmedAt: null, confirmedBy: null },
  ...{ releaseId: RELEASE, dataVersion: 1 },
  ...over,
});
const figures = {
  now: 20,
  added: 1,
  changed: 2,
  hidden: 1,
  returned: 0,
  after: 20,
  keptAsEdited: 0,
};
const withReport = () =>
  mapUpdate({
    ...{ state: 'READY', finishedAt: systemClock.now() },
    report: {
      ...{ upToDate: false, movedObjects: 3, editedDistricts: 0 },
      ...{ dataDate: '2027-01-01T06:00:00.000Z', mapPublishedAt: '2026-12-01T06:00:00.000Z' },
      objects: [{ type: 'BUILDING', ...figures }],
      districts: [
        {
          name: { uk: 'Подільський район', en: 'Podilskyi District' },
          oldName: { uk: 'Поділ', en: 'Podil' },
          marks: ['RENAMED'],
          // With a warning.
          objects: [{ type: 'BUILDING', now: 20, hidden: 3 }],
        },
      ],
      quality: {
        ...{ buildingsWithoutAddress: 2, objectsOutsideDistricts: 0, overlappingBuildings: 0 },
        ...{ overlappingDistricts: 0, distantLabels: 0 },
      },
    },
  });
/** Of a city that has no map yet. */
const firstReport = (isNamed: boolean) => {
  const found = withReport();
  const report = { ...found.report!, mapPublishedAt: undefined };
  const sourceName = isNamed ? { uk: 'Київ', en: 'Kyiv' } : null;
  const district = {
    ...{ name: { uk: 'Поділ', en: 'Podil' }, marks: ['NEW' as const] },
    objects: [{ type: 'BUILDING' as const, now: 0, hidden: 0 }],
  };
  return { ...found, report: { ...report, sourceName, districts: [district] } };
};
let update: Update | null = null;
let areComplaintsDown = false;
const setUpdate = (make: () => Update | null) => () => {
  update = make();
  return Promise.resolve();
};
const setMap =
  (make: () => Update, areDown = false) =>
  () => {
    areComplaintsDown = areDown;
    return setUpdate(make)();
  };
let borders: StoredPublication | null = null;
const mapCity = { id: CITY, name: { uk: 'Київ', en: 'Kyiv' }, enabled: true, hasSource: true };
const snapshot = (): MapUpdateSnapshot => ({
  ...{ city: { ...mapCity, mapPublishedAt: systemClock.now(), isMapOutdated: false } },
  ...{ facts, update },
  running:
    update && isRunning(update.state) ? { ...update, cityId: CITY, cityName: mapCity.name } : null,
  borders: {
    last: borders,
    running:
      borders && isPublishing(borders.state)
        ? { ...borders, cityId: CITY, cityName: mapCity.name }
        : null,
  },
  seenAt: systemClock.now(),
});
const gone = { id: UPDATE, name: { uk: 'Поділ', en: 'Podil' } };
const mapStore = {
  read: () => Promise.resolve(snapshot()),
  effects: () => Promise.resolve({ hiddenObjects: [object.id], goneDistricts: [gone] }),
};
const mapEffects = new MapEffects(
  mapStore,
  {
    count: () =>
      areComplaintsDown
        ? Promise.reject(new Error('down'))
        : Promise.resolve({
            objects: new Map([[object.id, 2]]),
            districts: new Map([[gone.id, 3]]),
          }),
  },
  systemClock,
);
const mapUpdates = new MapUpdates(
  {
    ...mapStore,
    inCity: (_cityId, work) =>
      work({
        found: snapshot(),
        fail: () => Promise.resolve(),
        failBorders: () => Promise.resolve(),
        start: ({ id, startedBy, at }) => {
          update = mapUpdate({ id, startedBy, startedAt: at });
          return Promise.resolve();
        },
        cancel: () => {
          update = mapUpdate({ state: 'CANCELLED', finishedAt: systemClock.now() });
          return Promise.resolve();
        },
        confirm: (_updateId, { actorId, at }) => {
          update = { ...update!, state: 'CONFIRMED', confirmedBy: actorId, confirmedAt: at };
          return Promise.resolve();
        },
      }),
  },
  systemClock,
);

const square = (size: number) => ({
  type: 'MultiPolygon' as const,
  coordinates: [
    [
      [
        [30, 50],
        [30 + size, 50],
        [30, 51],
        [30, 50],
      ] as [number, number][],
    ],
  ],
});
const outlined = {
  districtId: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
  name: { uk: 'Подільський район', en: 'Podilskyi District' },
  outline: square(1),
};
const gap = {
  ...{ kind: 'GAP' as const, districtIds: [outlined.districtId], area: 400 },
  ...{ published: false, outline: square(0.1) },
};
let boundary: BoundaryFacts;
let edited: EditedDistrict[] = [];
let isCrossing = false;
/** The draft was made on the map that the consumer names in its request. */
const setBoundary =
  (version: number, draft: BoundaryFacts['draft'], isWrong = false) =>
  () => {
    isCrossing = isWrong;
    edited = [];
    boundary = {
      ...{ cityId: CITY, releaseId: RELEASE, districts: [outlined], version, draft },
      ...{ base: 'of another map', savedBy: RELEASE, savedAt: systemClock.now() },
    };
    if (version === 2) boundary = { ...boundary, base: fingerprintOf([outlined]) };
    return Promise.resolve();
  };
const boundaryDrafts = new BoundaryDrafts(
  {
    read: (_cityId, mapOf) =>
      Promise.resolve({
        facts: boundary,
        problems: mapOf(boundary) && { total: 1, newTotal: 0, items: [gap] },
        edited,
      }),
    saving: (_cityId, outlines, work) =>
      work({
        facts: boundary,
        examined: outlines.map(({ outline }) => ({
          ...{ isValid: !isCrossing, reason: 'Self-intersection', place: [30.5, 50.5], outline },
        })),
        sameAsPublished: () => Promise.resolve(new Set()),
        save: () => Promise.resolve(),
        problems: () => Promise.resolve({ total: 1, newTotal: 0, items: [gap] }),
        edited: () => Promise.resolve(edited),
      }),
  },
  systemClock,
);

const OTHER = 'c4c9f7b3-1d68-4d47-9b64-a07b2f1f3e22';
const numbers = { buildings: 1, streetSegments: 0, areas: 0 };
const changedObject = {
  ...{ objectId: '9a4f1e1c-3f86-4b57-8f29-0b6a0f4b6c11', type: 'BUILDING' as const },
  title: { uk: 'вулиця Центральна, 1', en: 'Tsentralna Street, 1' },
  ...{ detail: { uk: 'Поділ', en: 'Podil' }, fromDistrictId: outlined.districtId },
  bbox: [30.1, 50.1, 30.2, 50.2] as [number, number, number, number],
};
const counted: CountedChanges = {
  groups: [OTHER, null].map((toDistrictId) => ({
    ...{ fromDistrictId: outlined.districtId, toDistrictId, ...numbers },
  })),
  items: [OTHER, null].map((toDistrictId) => ({ ...changedObject, toDistrictId })),
  movedIds: [changedObject.objectId],
  buildings: [{ districtId: outlined.districtId, now: 2, after: 0 }],
};
let isCountUnavailable = false;
let areComplaintsUnknown = false;
const setChanges = (version: number, fault?: 'count' | 'complaints') => async () => {
  await setBoundary(version, [{ ...outlined, outline: square(2) }])();
  isCountUnavailable = fault === 'count';
  areComplaintsUnknown = fault === 'complaints';
};
const boundaryChanges = new BoundaryChanges(
  {
    count: (_cityId, check) => {
      if (isCountUnavailable) return Promise.reject(unavailable());
      try {
        check(boundary);
      } catch (error) {
        return Promise.reject(error as Error);
      }
      return Promise.resolve({ facts: boundary, changes: counted });
    },
  },
  {
    count: () =>
      areComplaintsUnknown
        ? Promise.reject(new Error('No clear answer'))
        : Promise.resolve({
            objects: new Map([[changedObject.objectId, 2]]),
            districts: new Map(),
          }),
  },
);

/** Another admin confirmed it. */
const setBorders =
  (
    over: Partial<StoredPublication> | null,
    other: () => Update | null = () => null,
    draft: BoundaryFacts['draft'] = [{ ...outlined, outline: square(2) }],
  ) =>
  async () => {
    await setBoundary(2, draft)();
    update = other();
    const now = systemClock.now();
    borders = over && {
      ...{ id: UPDATE, state: 'PUBLISHING', confirmedBy: RELEASE, confirmedAt: now },
      ...{ leaseUntil: new Date(now.getTime() + 60_000), waitingForImport: false },
      ...{ failureCode: null, finishedAt: null, notDrawn: null, ...over },
    };
  };
const boundaryPublications = new BoundaryPublications(
  {
    read: () => Promise.resolve(snapshot()),
    confirming: (_cityId, work) =>
      isCountUnavailable
        ? Promise.reject(unavailable())
        : work({
            ...{ facts: boundary, found: snapshot() },
            fail: () => Promise.resolve(),
            failBorders: () => Promise.resolve(),
            confirm: ({ id, confirmedBy, at }) =>
              setBorders({
                id,
                confirmedBy,
                confirmedAt: at,
                state: 'CONFIRMED',
                leaseUntil: null,
              })(),
          }),
  },
  systemClock,
);

/** One district that an admin edited. */
let follow: FollowFacts | null = null;
const setFollow =
  (over: Partial<FollowFacts> | null, other: () => Update | null = () => null) =>
  async () => {
    await setBorders(null, other)();
    isCountUnavailable = false;
    follow = over && {
      ...{ districtId: outlined.districtId, name: outlined.name, version: 3, osmId: 7 },
      ...{ editedAt: new Date('2027-01-01T06:00:00Z'), requestedAt: null, isInDraft: false },
      ...over,
    };
  };
const districtFollowing = new DistrictFollowing(
  {
    read: () => Promise.resolve(snapshot()),
    following: (_cityId, _districtId, work) =>
      isCountUnavailable
        ? Promise.reject(unavailable())
        : work({
            ...{ facts: follow, found: snapshot() },
            fail: () => Promise.resolve(),
            failBorders: () => Promise.resolve(),
            save: () => Promise.resolve(),
          }),
  },
  systemClock,
);

let app: Awaited<ReturnType<typeof createGeoApp>>;
beforeAll(async () => {
  app = await createGeoApp({
    ...{
      catalog,
      objects,
      cities,
      mapUpdates,
      mapEffects,
      boundaryDrafts,
      boundaryChanges,
      boundaryPublications,
      districtFollowing,
      tilesPublicUrl: 'http://localhost:9000/map-tiles',
    },
    access: {
      ...{ gatewayToken: TOKEN, callerTokens },
      ...{ assertionKey: keys.publicKey, clock: systemClock },
    },
  });
  await app.listen(0, '127.0.0.1');
});
afterAll(() => app.close());

test.each(CONSUMERS)(
  'geo-service honours the %s contract',
  { timeout: 30_000 },
  async (consumer, caller) => {
    const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
    await new Verifier({
      provider: 'geo-service',
      providerBaseUrl: `http://127.0.0.1:${port}`,
      pactUrls: [
        fileURLToPath(new URL(`../../../../pacts/${consumer}-geo-service.json`, import.meta.url)),
      ],
      // Only the admin and internal routes get a real credential: the others must answer without any.
      // An internal route gets that of this consumer, so a route that refuses it is noticed.
      requestFilter: (req, _res, next) => {
        if (caller && req.path.startsWith('/internal/')) {
          req.headers[SERVICE_TOKEN_HEADER] = callerTokens[caller];
        }
        if (req.headers[ASSERTION_HEADER]) {
          req.headers[SERVICE_TOKEN_HEADER] = TOKEN;
          req.headers[ASSERTION_HEADER] = signAssertion(
            ...([admin, 'geo-service', keys.privateKey, systemClock] as const),
          );
        }
        next();
      },
      stateHandlers: {
        'a published city exists': setVersion(1),
        'a disabled city exists': () => Promise.resolve(),
        'the city was changed': setVersion(2),
        'a city waits to be opened': setNotOpen(),
        'a city with a map was never open': () => Promise.resolve(),
        'the map of a new city is being prepared': setNotOpen(true),
        'the city does not exist': () => Promise.resolve(),
        'the city has no map update': setUpdate(() => null),
        'a map update of the city waits': setUpdate(() => mapUpdate({})),
        'the city has a report': setMap(withReport),
        'the city has the report of its first map': setMap(() => firstReport(true)),
        'the boundary has no name': setMap(() => firstReport(false)),
        'complaints cannot be counted': setMap(withReport, true),
        'the map is being published': setMap(() => ({
          ...withReport(),
          ...{ state: 'PUBLISHING', confirmedBy: RELEASE, confirmedAt: systemClock.now() },
          leaseUntil: new Date(systemClock.now().getTime() + 60_000),
        })),
        'the map was published': setMap(() => ({
          ...withReport(),
          ...{ state: 'PUBLISHED', confirmedBy: RELEASE, confirmedAt: systemClock.now() },
          notDrawn: 1,
        })),
        'the map update is cancelled': setUpdate(() =>
          mapUpdate({ state: 'CANCELLED', finishedAt: systemClock.now() }),
        ),
        'the map update failed': setUpdate(() =>
          mapUpdate({
            ...{ state: 'FAILED', finishedAt: systemClock.now(), failureCode: 'DISTRICT_EMPTIED' },
            failureDistricts: [{ uk: 'Поділ', en: 'Podil' }],
          }),
        ),
        'the city has a kept district': setMap(() => {
          const ready = withReport();
          const edited = {
            ...{ isGone: false, otherBoundary: true },
            otherName: { uk: 'Інший', en: 'Other' },
          };
          const district = { ...ready.report!.districts[0]! };
          Reflect.deleteProperty(district, 'oldName');
          const districts = [{ ...district, marks: [], edited }];
          return { ...ready, report: { ...ready.report!, editedDistricts: 1, districts } };
        }),
        'a district of the city follows OpenStreetMap again': setMap(() => {
          const ready = withReport();
          const districts = [{ ...ready.report!.districts[0]!, follows: true as const }];
          return { ...ready, report: { ...ready.report!, districts } };
        }),
        'an edited district waits and OpenStreetMap has it no more': async () => {
          await setBoundary(0, [])();
          edited = [
            {
              ...{ districtId: outlined.districtId, version: 3, canFollow: true },
              ...{ neighbourIds: [OTHER], followRequestedAt: systemClock.now() },
              osmGone: { dataDate: '2027-01-01T06:00:00.000Z' },
            },
          ];
        },
        'a district of the city was edited': setFollow({}),
        'the edited district waits to follow': setFollow({ requestedAt: systemClock.now() }),
        'the edited district has changed': setFollow({ version: 4 }),
        'the edited district is in the draft': setFollow({ isInDraft: true }),
        'the district was hidden': setFollow(null),
        'a district was edited and a map update runs': setFollow({}, () => mapUpdate({})),
        'a district was edited and an import holds the city': async () => {
          await setFollow({})();
          isCountUnavailable = true;
        },
        'the name of a kept district is taken': setUpdate(() =>
          mapUpdate({
            ...{ state: 'FAILED', finishedAt: systemClock.now() },
            ...{ failureCode: 'DISTRICT_NAME_TAKEN' },
            failureDistricts: [{ uk: 'Поділ', en: 'Podil' }],
          }),
        ),
        'the city has a draft of boundaries': setBoundary(2, [{ ...outlined, outline: square(2) }]),
        'the draft is out of date': setBoundary(1, [{ ...outlined, outline: square(2) }]),
        'the city has no draft of boundaries': setBoundary(0, []),
        'the draft of boundaries moves objects': setChanges(2),
        'the draft moves objects and complaints cannot be counted': setChanges(2, 'complaints'),
        'the draft of boundaries was saved again': setChanges(3),
        'the changes cannot be counted now': setChanges(2, 'count'),
        'no borders were published': setBorders(null),
        'the city has a draft that can be published': async () => {
          isCountUnavailable = false;
          await setBorders(null)();
        },
        'the borders wait for another import': setBorders({ waitingForImport: true }),
        'the borders were published': setBorders(
          { state: 'PUBLISHED', finishedAt: systemClock.now(), notDrawn: 1 },
          () => null,
          [],
        ),
        'the borders were not published': setBorders({
          ...{ state: 'FAILED', failureCode: 'NOT_CONFIRMED', finishedAt: systemClock.now() },
        }),
        'the city has a draft and a map update runs': setBorders(null, () => mapUpdate({})),
        'the city is held by a map import': async () => {
          await setBorders(null)();
          isCountUnavailable = true;
        },
        'the sent outline crosses itself': setBoundary(0, [], true),
        'the city has objects': setSearchFails(false),
        'the object does not exist': () => Promise.resolve(),
        'the search is unavailable': setSearchFails(true),
      },
      logLevel: 'warn',
    }).verifyProvider();
  },
);
