import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpUpstream } from '../../src/upstream.ts';

const { boolean, eachLike, integer, number, regex, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const language = regex('^(uk|en)$', 'en');
const correlationId = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'geo-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };
const problem = {
  'Content-Type': 'application/problem+json',
};

test('stage3-city-language AC-06 (the shape only) ADM-01: lists cities', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities')
    .withRequest({ method: 'GET', path: '/api/v1/cities' })
    .willRespondWith({
      ...{ status: 200, headers: json },
      body: { items: eachLike({ id: uuid(CITY), defaultLanguage: language }) },
    });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).get({
      path: '/api/v1/cities',
      query: '',
      correlationId,
    });
    expect(res.status).toBe(200);
  });
});

test('lists districts', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for districts')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${CITY}/districts` })
    .willRespondWith({ status: 200, headers: json, body: { items: eachLike({ id: uuid() }) } });
  await pact.executeTest(async ({ url }) => {
    const path = `/api/v1/cities/${CITY}/districts`;
    const res = await new HttpUpstream(url).get({ path, query: '', correlationId });
    expect(res.status).toBe(200);
  });
});

test('passes on an unknown city', async () => {
  const path = '/api/v1/cities/00000000-0000-4000-8000-000000000000/districts';
  pact
    .given('the city does not exist')
    .uponReceiving('a request for districts of an unknown city')
    .withRequest({ method: 'GET', path })
    .willRespondWith({
      status: 404,
      headers: problem,
      body: { code: 'NOT_FOUND', title: string('City not found') },
    });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).get({ path, query: '', correlationId });
    expect(res.status).toBe(404);
  });
});

const OBJECT = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
test.each([
  ['an object', `/api/v1/objects/${OBJECT}`, {}, { id: uuid(OBJECT) }],
  [
    'street sections',
    `/api/v1/objects/${OBJECT}/segments`,
    {},
    { items: eachLike({ id: uuid() }) },
  ],
  ['nearby objects', `/api/v1/objects/${OBJECT}/nearby`, {}, { items: eachLike({ id: uuid() }) }],
  [
    'a search',
    '/api/v1/objects/search',
    { cityId: CITY, q: 'центральна' },
    { items: eachLike({ id: uuid() }) },
  ],
])('passes on %s', async (name, path, query, body) => {
  pact
    .given('the city has objects')
    .uponReceiving(`a request for ${name}`)
    .withRequest({ method: 'GET', path, query })
    .willRespondWith({ status: 200, headers: json, body });
  await pact.executeTest(async ({ url }) => {
    const text = new URLSearchParams(query).toString();
    const upstream = new HttpUpstream(url);
    const res = await upstream.get({ path, query: text && `?${text}`, correlationId });
    expect(res.status).toBe(200);
  });
});

test('passes on that the search is unavailable', async () => {
  const path = '/api/v1/objects/search';
  pact
    .given('the search is unavailable')
    .uponReceiving('a search that fails')
    .withRequest({ method: 'GET', path, query: { cityId: CITY, q: 'центральна' } })
    .willRespondWith({ status: 503, headers: problem, body: { code: 'SERVICE_UNAVAILABLE' } });
  await pact.executeTest(async ({ url }) => {
    const query = `?${new URLSearchParams({ cityId: CITY, q: 'центральна' }).toString()}`;
    const res = await new HttpUpstream(url).get({ path, query, correlationId });
    expect(res.status).toBe(503);
  });
});

const text = { uk: string('Київ'), en: string('Kyiv') };
const adminCity = {
  ...{ id: uuid(CITY), name: text, timezone: string('Europe/Kyiv') },
  ...{ enabled: boolean(true), defaultLanguage: language, version: integer(1) },
};
const change = {
  ...{ version: 1, name: { uk: 'Нове місто', en: 'New Town' } },
  ...{ timezone: 'Asia/Tokyo', enabled: false, defaultLanguage: 'en' },
};
test.each([
  [
    ...(['the cities for an admin', 'a published city exists', 'GET', 200] as const),
    { items: eachLike(adminCity), nextCursor: null },
  ],
  ['a change of a city', 'a published city exists', 'PUT', 200, adminCity],
  [
    ...(['an old version of a city', 'the city was changed', 'PUT', 409] as const),
    { code: 'VERSION_CONFLICT' },
  ],
] as const)(
  'stage3-cities AC-02 AC-08 (answers only) ADM-01: %s',
  async (what, state, method, status, answer) => {
    const path = `/api/v1/admin/cities${method === 'PUT' ? `/${CITY}` : ''}`;
    const isChange = method === 'PUT';
    pact
      .given(state)
      .uponReceiving(`a request about ${what}`)
      .withRequest({
        ...{ method, path, ...(isChange && { body: change }) },
        // The provider test replaces the example credential and signs a real identity.
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: string('contract-example') },
          ...{ [ASSERTION_HEADER]: string('signed'), ...(isChange && json) },
        },
      })
      .willRespondWith({ status, headers: status === 200 ? json : problem, body: answer });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method, path, query: '', correlationId },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' },
          ...(isChange && { 'content-type': 'application/json' }),
        },
        ...(isChange && { body: JSON.stringify(change) }),
      });
      expect(res.status).toBe(status);
    });
  },
);

const UPDATE = '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01';
const date = regex('^\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z$', '2027-01-01T06:00:00.000Z');
const mapUpdate = (state: string, more: object = {}) => ({
  ...{ cityId: uuid(CITY), cityName: text, enabled: boolean(true), hasSource: boolean(true) },
  ...{ mapPublishedAt: date, processAnswers: boolean(true) },
  update: {
    ...{ id: uuid(UPDATE), state, startedAt: date, startedByMe: boolean(true) },
    ...{ waitingForImport: boolean(false), ...more },
  },
});
const report = {
  ...{ upToDate: boolean(false), dataDate: date, mapPublishedAt: date },
  objects: eachLike({
    type: 'BUILDING',
    ...{ now: integer(20), added: integer(1), changed: integer(2), hidden: integer(1) },
    ...{ returned: integer(0), after: integer(20), keptAsEdited: integer(0) },
  }),
  ...{ movedObjects: integer(3), editedDistricts: integer(0) },
  districts: eachLike({
    ...{ name: text, oldName: text, marks: eachLike('RENAMED') },
    objects: eachLike({ type: 'BUILDING', now: integer(20), hidden: integer(1) }),
  }),
  quality: {
    ...{ buildingsWithoutAddress: integer(2), objectsOutsideDistricts: integer(0) },
    ...{ overlappingBuildings: integer(0), overlappingDistricts: integer(0) },
    distantLabels: integer(0),
  },
};
const emptied = { code: 'DISTRICT_EMPTIED', districts: eachLike(text) };
/** stage3-edited-borders AC-02 AC-05: what OpenStreetMap has for a district that stays. */
const edited = { isGone: boolean(false), otherName: text, otherBoundary: boolean(true) };
const keptReport = {
  ...{ ...report, editedDistricts: integer(1) },
  districts: eachLike({
    ...{ name: text, marks: [], edited },
    objects: eachLike({ type: 'BUILDING', now: integer(20), hidden: integer(1) }),
  }),
};
/** stage3-district-follow AC-05. */
const followingReport = {
  ...report,
  districts: eachLike({
    ...{ name: text, oldName: text, marks: eachLike('RENAMED'), follows: true },
    objects: eachLike({ type: 'BUILDING', now: integer(20), hidden: integer(1) }),
  }),
};
const taken = { code: 'DISTRICT_NAME_TAKEN', districts: eachLike(text) };
const cancelPath = `/${UPDATE}/cancel`;
const warnings = eachLike({ kind: 'MANY_HIDDEN', type: 'BUILDING', district: text });
test.each([
  ['a report', 'the city has a report', 'GET', '', 200, mapUpdate('READY', { report, warnings })],
  [
    ...(['a failed update', 'the map update failed', 'GET', '', 200] as const),
    mapUpdate('FAILED', { failure: emptied }),
  ],
  [
    ...(['a report with a kept district', 'the city has a kept district', 'GET', '', 200] as const),
    mapUpdate('READY', { report: keptReport }),
  ],
  [
    'a report with a district that follows again',
    'a district of the city follows OpenStreetMap again',
    ...(['GET', '', 200] as const),
    mapUpdate('READY', {
      report: followingReport,
      // First the one of the district, then that of its objects.
      warnings: [
        { kind: 'FOLLOWS_OSM', district: text },
        { kind: 'MANY_HIDDEN', type: 'BUILDING', district: text },
      ],
    }),
  ],
  [
    ...(['a taken name', 'the name of a kept district is taken', 'GET', '', 200] as const),
    mapUpdate('FAILED', { failure: taken }),
  ],
  ['a start', 'the city has no map update', 'POST', '', 202, mapUpdate('QUEUED')],
  [
    ...(['a second start', 'a map update of the city waits', 'POST', '', 409] as const),
    { code: 'CONFLICT' },
  ],
  [
    ...(['a cancel', 'a map update of the city waits', 'POST', cancelPath, 200] as const),
    mapUpdate('CANCELLED'),
  ],
  [
    ...(['a second cancel', 'the map update is cancelled', 'POST', cancelPath, 409] as const),
    { code: 'CONFLICT' },
  ],
  [
    ...(['a cancel of no update', 'the city has no map update', 'POST', cancelPath, 404] as const),
    { code: 'NOT_FOUND' },
  ],
] as const)(
  'stage3-map-prepare AC-02 AC-05 AC-06 (answers only) ADM-01: %s',
  async (what, state, method, rest, status, answer) => {
    const path = `/api/v1/admin/cities/${CITY}/map-update${rest}`;
    pact
      .given(state)
      .uponReceiving(`a request about the map: ${what}`)
      .withRequest({
        ...{ method, path },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: string('contract-example') },
          ...{ [ASSERTION_HEADER]: string('signed') },
        },
      })
      .willRespondWith({ status, headers: status < 400 ? json : problem, body: answer });
    await pact.executeTest(async ({ url }) => {
      const headers = { [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' };
      const request = { method, path, query: '', correlationId, headers };
      expect((await new HttpUpstream(url).send(request)).status).toBe(status);
    });
  },
);

const publishPath = `/${UPDATE}/publish`;
const effectsPath = `/${UPDATE}/effects`;
const confirmed = { confirmedByMe: boolean(true), report };
const effects = {
  openOnHidden: integer(2),
  districts: eachLike({ name: text, openComplaints: integer(3) }),
};
const published = { ...confirmed, publishedAt: date, notDrawn: integer(1) };
test.each([
  [
    'a running one',
    'the map is being published',
    'GET',
    '',
    200,
    mapUpdate('PUBLISHING', confirmed),
  ],
  ['a published one', 'the map was published', 'GET', '', 200, mapUpdate('PUBLISHED', published)],
  [
    ...(['a confirmation', 'the city has a report', 'POST', publishPath, 202] as const),
    mapUpdate('CONFIRMED', confirmed),
  ],
  [
    ...(['a second confirmation', 'the map is being published', 'POST', publishPath, 409] as const),
    { code: 'CONFLICT' },
  ],
  ['its effects', 'the city has a report', 'GET', effectsPath, 200, effects],
  [
    ...(['effects that are not known', 'complaints cannot be counted', 'GET'] as const),
    ...([effectsPath, 503, { code: 'SERVICE_UNAVAILABLE' }] as const),
  ],
] as const)(
  'stage3-map-publish AC-02 AC-04 AC-07 (answers only) ADM-01 ADM-04: %s',
  async (what, state, method, rest, status, answer) => {
    const path = `/api/v1/admin/cities/${CITY}/map-update${rest}`;
    const body = { reviewed: true };
    const isSent = method === 'POST';
    pact
      .given(state)
      .uponReceiving(`a request about a publication: ${what}`)
      .withRequest({
        ...{ method, path, ...(isSent && { body }) },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: string('contract-example') },
          ...{ [ASSERTION_HEADER]: string('signed'), ...(isSent && json) },
        },
      })
      .willRespondWith({ status, headers: status < 400 ? json : problem, body: answer });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method, path, query: '', correlationId },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' },
          ...(isSent && { 'content-type': 'application/json' }),
        },
        ...(isSent && { body: JSON.stringify(body) }),
      });
      expect(res.status).toBe(status);
    });
  },
);

const wantedSource = { boundary: 'https://www.openstreetmap.org/relation/5', districtLevel: 10 };
const newCity = {
  ...{ name: { uk: 'Нове місто', en: 'New Town' }, timezone: 'Asia/Tokyo', defaultLanguage: 'en' },
  source: wantedSource,
};
const waitingCity = {
  ...{ ...adminCity, enabled: false, awaitsOpening: true, hasMap: false },
  source: { relationId: integer(5), districtLevel: integer(10) },
};
const refusal = (code: string, field: string, reason = 'INVALID') => ({
  ...{ code, errors: eachLike({ field, reason }) },
});
const isOpening = { ...change, enabled: true };
// A new district has no name of before.
const newDistrict = {
  ...{ name: text, marks: eachLike('NEW') },
  objects: eachLike({ type: 'BUILDING', now: integer(0), hidden: integer(0) }),
};
const firstMap = (sourceName: object | null) => {
  const rest = { ...report };
  Reflect.deleteProperty(rest, 'mapPublishedAt');
  const city = mapUpdate('READY', {
    report: { ...rest, sourceName, districts: eachLike(newDistrict) },
    warnings: eachLike({ kind: 'FIRST_MAP' }),
  });
  Reflect.deleteProperty(city, 'mapPublishedAt');
  return city;
};
const NOT_OPEN = 'a city waits to be opened';
const MAP_OF_CITY = `/${CITY}/map-update`;
test.each([
  ['an added city', NOT_OPEN, 'POST', '', 201, waitingCity, newCity],
  [
    ...(['a city without fields', NOT_OPEN, 'POST', '', 400] as const),
    ...([refusal('VALIDATION_FAILED', 'source.boundary', 'REQUIRED'), {}] as const),
  ],
  [
    ...(['a boundary of another city', NOT_OPEN, 'POST', '', 409] as const),
    refusal('CONFLICT', 'source.boundary', 'REUSED'),
    { ...newCity, source: { ...wantedSource, boundary: '6' } },
  ],
  [
    ...(['a city that is not open', NOT_OPEN, 'GET', '', 200] as const),
    ...([{ items: eachLike(waitingCity), nextCursor: null }, undefined] as const),
  ],
  [
    ...(['another source', NOT_OPEN, 'PUT', `/${CITY}`, 200, waitingCity] as const),
    { ...change, source: { ...wantedSource, districtLevel: 9 } },
  ],
  [
    ...(['opening without a map', NOT_OPEN, 'PUT', `/${CITY}`, 409] as const),
    ...([refusal('CONFLICT', 'enabled'), isOpening] as const),
  ],
  [
    'another source during an update',
    'the map of a new city is being prepared',
    ...(['PUT', `/${CITY}`, 409, refusal('CONFLICT', 'mapUpdate')] as const),
    { ...change, source: { ...wantedSource, districtLevel: 9 } },
  ],
  [
    ...(['a first report', 'the city has the report of its first map', 'GET'] as const),
    ...([MAP_OF_CITY, 200, firstMap(text), undefined] as const),
  ],
  [
    ...(['a boundary without a name', 'the boundary has no name', 'GET'] as const),
    ...([MAP_OF_CITY, 200, firstMap(null), undefined] as const),
  ],
] as const)(
  'stage3-new-city AC-02 AC-03 AC-04 AC-05 AC-06 AC-07 (answers only) ADM-01: %s',
  async (what, state, method, rest, status, answer, body) => {
    const path = `/api/v1/admin/cities${rest}`;
    pact
      .given(state)
      .uponReceiving(`a request about a new city: ${what}`)
      .withRequest({
        ...{ method, path, ...(body && { body }) },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: string('contract-example') },
          ...{ [ASSERTION_HEADER]: string('signed'), ...(body && json) },
        },
      })
      .willRespondWith({ status, headers: status < 400 ? json : problem, body: answer });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method, path, query: '', correlationId },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' },
          ...(body && { 'content-type': 'application/json' }),
        },
        ...(body && { body: JSON.stringify(body) }),
      });
      expect(res.status).toBe(status);
    });
  },
);

const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
const position = [number(30.5), number(50.5)];
const outline = { type: 'MultiPolygon', coordinates: eachLike(eachLike(eachLike(position))) };
const outlined = { districtId: uuid(DISTRICT), name: text, outline };
// stage3-boundary-page AC-03 (the answer only) ADM-02
const publishedDistrict = { ...outlined, tilesUrl: string('https://maps.example.test/d.pmtiles') };
const boundaries = (state: string, more: object = {}) => ({
  ...{ cityId: uuid(CITY), version: integer(1), base: regex('^[0-9a-f]{64}$', 'a'.repeat(64)) },
  ...{ state, districts: eachLike(publishedDistrict), ...more },
});
const draft = { savedAt: date, savedByMe: boolean(true), districts: eachLike(outlined) };
const problems = {
  ...{ total: integer(1), newTotal: integer(0) },
  items: eachLike({
    ...{ kind: 'GAP', districtIds: eachLike(uuid(DISTRICT)), areaM2: integer(400) },
    ...{ published: boolean(false), outline },
  }),
};
const triangle = [
  [
    [30, 50],
    [32, 50],
    [30, 51],
    [30, 50],
  ],
];
const savedDraft = {
  version: 0,
  // The fingerprint of the one district of the provider test.
  base: '08536281b835d7b82f5d23bf108b1d8b340030bff55ee79ccab27e007c178cc3',
  districts: [{ districtId: DISTRICT, outline: { type: 'MultiPolygon', coordinates: [triangle] } }],
};
test.each([
  [
    ...(['a draft', 'the city has a draft of boundaries', 'GET', 200] as const),
    boundaries('CURRENT', { draft, problems }),
  ],
  [
    'a district that waits to follow OpenStreetMap',
    'an edited district waits and OpenStreetMap has it no more',
    ...(['GET', 200] as const),
    {
      ...boundaries('NONE'),
      districts: eachLike({
        ...publishedDistrict,
        edited: {
          ...{ version: integer(3), canFollow: boolean(true), followRequestedAt: date },
          ...{ neighbourIds: eachLike(uuid(DISTRICT)), osmGone: { dataDate: date } },
        },
      }),
    },
  ],
  [
    ...(['an old draft', 'the draft is out of date', 'GET', 200] as const),
    boundaries('OUT_OF_DATE', { draft }),
  ],
  [
    ...(['a saved draft', 'the city has no draft of boundaries', 'PUT', 200] as const),
    boundaries('CURRENT', { draft, problems }),
  ],
  [
    ...(['a wrong outline', 'the sent outline crosses itself', 'PUT', 400] as const),
    {
      code: 'VALIDATION_FAILED',
      errors: eachLike({
        ...{ field: 'districts.0.outline', reason: 'SELF_INTERSECTION' },
        ...{ districtId: uuid(DISTRICT), place: position },
      }),
    },
  ],
  [
    ...(['an older draft', 'the city has a draft of boundaries', 'PUT', 409] as const),
    { code: 'VERSION_CONFLICT' },
  ],
] as const)(
  'stage3-boundary-drafts AC-02 AC-03 AC-04 AC-08 AC-09 (answers only) ADM-03 ADM-11: %s',
  async (what, state, method, status, answer) => {
    const path = `/api/v1/admin/cities/${CITY}/boundary-draft`;
    const isSaved = method === 'PUT';
    pact
      .given(state)
      .uponReceiving(`a request about boundaries: ${what}`)
      .withRequest({
        ...{ method, path, ...(isSaved && { body: savedDraft }) },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: string('contract-example') },
          ...{ [ASSERTION_HEADER]: string('signed'), ...(isSaved && json) },
        },
      })
      .willRespondWith({ status, headers: status === 200 ? json : problem, body: answer });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method, path, query: '', correlationId },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' },
          ...(isSaved && { 'content-type': 'application/json' }),
        },
        ...(isSaved && { body: JSON.stringify(savedDraft) }),
      });
      expect(res.status).toBe(status);
    });
  },
);

const numbers = { buildings: integer(1), streetSegments: integer(0), areas: integer(0) };
const fromDistrictId = uuid(DISTRICT);
const toDistrictId = uuid('c4c9f7b3-1d68-4d47-9b64-a07b2f1f3e22');
const changedObject = {
  ...{ objectId: uuid('9a4f1e1c-3f86-4b57-8f29-0b6a0f4b6c11'), type: 'BUILDING', fromDistrictId },
  title: { uk: string('вулиця Центральна, 1'), en: string('Tsentralna Street, 1') },
  bbox: [number(30.1), number(50.1), number(30.2), number(50.2)],
};
/** With numbers of complaints, or as it is when nobody could count them. */
const changes = (openComplaints?: ReturnType<typeof integer>) => ({
  ...{ version: 2, base: savedDraft.base, releaseId: uuid(DISTRICT) },
  moved: {
    ...{ total: integer(1), groups: eachLike({ fromDistrictId, toDistrictId, ...numbers }) },
    items: eachLike({ ...changedObject, toDistrictId, ...(openComplaints && { openComplaints }) }),
  },
  outside: {
    ...{ total: integer(1), groups: eachLike({ fromDistrictId, ...numbers }) },
    items: eachLike(changedObject),
  },
  ...{ emptiedDistrictIds: eachLike(uuid(DISTRICT)), ...(openComplaints && { openComplaints }) },
});
const MOVES = 'the draft of boundaries moves objects';
test.each([
  ['changes', MOVES, 200, changes(integer(2))],
  [
    ...(['uncounted', 'the draft moves objects and complaints cannot be counted', 200] as const),
    changes(),
  ],
  ['older', 'the draft of boundaries was saved again', 409, { code: 'VERSION_CONFLICT' }],
  [
    ...(['other base', MOVES, 409] as const),
    { code: 'CONFLICT', errors: [{ field: 'base', reason: 'INVALID' }] },
  ],
  ['slow', 'the changes cannot be counted now', 503, { code: 'SERVICE_UNAVAILABLE' }],
] as const)(
  'stage3-boundary-preview AC-01 AC-03 AC-05 AC-07 AC-NFR-02 (the answers only) ADM-04 ADM-11: %s',
  async (what, state, status, answer) => {
    const path = `/api/v1/admin/cities/${CITY}/boundary-draft/changes`;
    const base = what === 'other base' ? 'f'.repeat(64) : savedDraft.base;
    const sent = { [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' };
    pact
      .given(state)
      .uponReceiving(`a request about the changes of a draft: ${what}`)
      .withRequest({
        ...{ method: 'GET', path, query: { version: '2', base } },
        headers: Object.fromEntries(
          Object.entries(sent).map(([name, value]) => [name, string(value)]),
        ),
      })
      .willRespondWith({ status, headers: status === 200 ? json : problem, body: answer });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method: 'GET', path, query: `?version=2&base=${base}`, correlationId, headers: sent },
      });
      expect(res.status).toBe(status);
      const text = JSON.stringify(res);
      if (what === 'uncounted') expect(text).not.toContain('openComplaints');
    });
  },
);

const publicationOf = (state: string, more: object = {}) => ({
  ...{ cityId: uuid(CITY), processAnswers: boolean(true), reportWaits: boolean(false) },
  publication: {
    ...{ id: uuid(DISTRICT), state, confirmedAt: date, confirmedByMe: boolean(false) },
    ...{ waitingForImport: boolean(false), ...more },
  },
});
const CAN_PUBLISH = 'the city has a draft that can be published';
test.each([
  [
    ...(['none yet', 'the city has a draft and a map update runs', 'GET', 200] as const),
    {
      ...{ cityId: uuid(CITY), processAnswers: boolean(true), reportWaits: boolean(false) },
      otherJob: { cityId: uuid(CITY), name: { uk: string('Київ'), en: string('Kyiv') } },
    },
  ],
  [
    ...(['waiting', 'the borders wait for another import', 'GET', 200] as const),
    publicationOf('PUBLISHING', { waitingForImport: boolean(true) }),
  ],
  [
    ...(['published', 'the borders were published', 'GET', 200] as const),
    publicationOf('PUBLISHED', { publishedAt: date, notDrawn: integer(1) }),
  ],
  [
    ...(['failed', 'the borders were not published', 'GET', 200] as const),
    publicationOf('FAILED', { failureCode: 'NOT_CONFIRMED' }),
  ],
  [
    ...(['confirmed', CAN_PUBLISH, 'POST', 202] as const),
    publicationOf('CONFIRMED', { confirmedByMe: boolean(true) }),
  ],
  ['older', CAN_PUBLISH, 'POST', 409, { code: 'VERSION_CONFLICT' }],
  [
    ...(['another job', 'the city has a draft and a map update runs', 'POST', 409] as const),
    { code: 'CONFLICT', errors: [{ field: 'mapJob', reason: 'INVALID' }] },
  ],
  ['busy', 'the city is held by a map import', 'POST', 503, { code: 'SERVICE_UNAVAILABLE' }],
] as const)(
  'stage3-boundary-publish AC-01 AC-03 AC-04 AC-06 (the answers only) ADM-11: %s',
  async (what, state, method, status, answer) => {
    const path = `/api/v1/admin/cities/${CITY}/boundary-draft/publication`;
    const version = what === 'older' ? 1 : 2;
    const releaseId = '0b9d2a0e-6f0e-4b3a-8f0e-0d3c1b2a4f55';
    const body = { version, base: savedDraft.base, releaseId, newProblems: 1 };
    const isSent = method === 'POST';
    const sent = { [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' };
    pact
      .given(state)
      .uponReceiving(`a request about the publication of borders: ${what}`)
      .withRequest({
        ...{ method, path, ...(isSent && { body }) },
        headers: {
          ...Object.fromEntries(Object.entries(sent).map(([name, value]) => [name, string(value)])),
          ...(isSent && json),
        },
      })
      .willRespondWith({ status, headers: status < 400 ? json : problem, body: answer });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method, path, query: '', correlationId },
        headers: { ...sent, ...(isSent && { 'content-type': 'application/json' }) },
        ...(isSent && { body: JSON.stringify(body) }),
      });
      expect(res.status).toBe(status);
    });
  },
);

const mapJob = { code: 'CONFLICT', errors: [{ field: 'mapJob', reason: 'INVALID' }] };
const inDraft = { code: 'CONFLICT', errors: [{ field: 'draft', reason: 'INVALID' }] };
test.each([
  ['a request', 'a district of the city was edited', true, 204, undefined],
  ['its end', 'the edited district waits to follow', false, 204, undefined],
  ['an old one', 'the edited district has changed', true, 409, { code: 'VERSION_CONFLICT' }],
  ['one in a draft', 'the edited district is in the draft', true, 409, inDraft],
  ['during a job', 'a district was edited and a map update runs', true, 409, mapJob],
  ['a hidden district', 'the district was hidden', true, 404, { code: 'NOT_FOUND' }],
  [
    ...(['a busy city', 'a district was edited and an import holds the city', true, 503] as const),
    { code: 'SERVICE_UNAVAILABLE' },
  ],
] as const)(
  'stage3-district-follow AC-01 AC-03 AC-08 (the answers only) ADM-04: %s',
  async (what, state, follow, status, answer) => {
    const path = `/api/v1/admin/cities/${CITY}/districts/${DISTRICT}/follow-osm`;
    const body = { follow, version: 3 };
    const sent = { [SERVICE_TOKEN_HEADER]: 'contract-example', [ASSERTION_HEADER]: 'signed' };
    pact
      .given(state)
      .uponReceiving(`a request that a district follows OpenStreetMap: ${what}`)
      .withRequest({
        ...{ method: 'PUT', path, body },
        headers: {
          ...Object.fromEntries(Object.entries(sent).map(([name, value]) => [name, string(value)])),
          ...json,
        },
      })
      .willRespondWith({ status, ...(answer && { headers: problem, body: answer }) });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method: 'PUT', path, query: '', correlationId, body: JSON.stringify(body) },
        headers: { ...sent, 'content-type': 'application/json' },
      });
      expect(res.status).toBe(status);
    });
  },
);
