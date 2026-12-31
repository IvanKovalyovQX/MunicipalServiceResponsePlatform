import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpUpstream } from '../../src/upstream.ts';

const { boolean, eachLike, integer, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const TOKEN = 'contract-example';
const correlationId = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'catalog-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };
const problem = { 'Content-Type': 'application/problem+json' };
const text = { uk: string('Назва'), en: string('Name') };
// The provider test replaces the example credential with a real one.
const headers = { [SERVICE_TOKEN_HEADER]: string(TOKEN) };

const unit = { id: uuid(), districtId: uuid(), name: text };
const category = { id: uuid(), name: text, examples: text, enabled: boolean(true) };
const limits = {
  ...{ maxPhotos: integer(5), maxPhotoBytes: integer(10_485_760), maxVideos: integer(1) },
  ...{ maxVideoBytes: integer(104_857_600), complaintsPerDay: integer(10) },
};
const reason = { code: string('SPAM'), name: text };
const ready = 'the city has a catalog';
test.each([
  ['units', ready, CITY, 200, { items: eachLike(unit), nextCursor: null }],
  ['categories', ready, CITY, 200, { items: eachLike(category), nextCursor: null }],
  ['limits', ready, CITY, 200, limits],
  ['rejection-reasons', ready, CITY, 200, { items: eachLike(reason) }],
  ['units', 'the city does not exist', UNKNOWN, 404, { code: 'NOT_FOUND' }],
  ['units', 'the catalog is not ready', CITY, 503, { code: 'SERVICE_UNAVAILABLE' }],
])('STF-01 CMP-02: %s when %s', async (list, state, cityId, status, body) => {
  const path = `/api/v1/cities/${cityId}/${list}`;
  pact
    .given(state)
    .uponReceiving(`a request for ${list} when ${state}`)
    .withRequest({ method: 'GET', path, headers })
    .willRespondWith({ status, headers: status === 200 ? json : problem, body });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).get({
      path,
      query: '',
      correlationId,
      headers: { [SERVICE_TOKEN_HEADER]: TOKEN },
    });
    expect(res.status).toBe(status);
  });
});

// The provider test signs a real identity of a platform admin.
const adminHeaders = { ...headers, [ASSERTION_HEADER]: string('signed') };
const DEPARTMENT = '96b15dda-cf1d-5368-86b8-0b2ae8e2912f';
/** Not the category of complaint-service's contract, which the same provider run uses. */
const CATEGORY = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c03';
const shown = {
  ...{ id: uuid(), name: text, examples: text, enabled: boolean(true) },
  ...{ departmentId: uuid(), version: integer(1) },
};
const department = { id: uuid(), name: text, enabled: boolean(true), version: integer(1) };
/** Not the department of the category states: a deletion must not meet its categories. */
const OWN_DEPARTMENT = '5c1b7a1e-2f0d-4a53-8f39-6b1f0f6f0a04';
const oneDepartment = `/admin/departments/${OWN_DEPARTMENT}`;
const named = { name: { uk: 'Нова служба', en: 'New department' } };
const content = {
  name: { uk: 'Нова категорія', en: 'New category' },
  examples: { uk: 'Приклад', en: 'Example' },
  departmentId: DEPARTMENT,
};
const changed = { ...content, name: { uk: 'Інша назва', en: 'Other name' }, version: 1 };
const inCity = `/admin/cities/${CITY}`;
const one = `/admin/categories/${CATEGORY}`;
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
/** The unit of the own department there. */
const OWN_UNIT = '0d6f2f3e-52c5-4c0a-9d55-3f5a5b7a1c01';
const oneRoute = `${one}/routing-rules/${DISTRICT}`;
const inDistrict = { id: uuid(DISTRICT), name: text, active: boolean(true) };
const route = {
  district: inDistrict,
  unit: {
    ...{ id: uuid(OWN_UNIT), departmentId: uuid(), departmentName: text },
    ...{ districtId: uuid(DISTRICT), districtName: text, active: boolean(true) },
  },
};
const routing = {
  ...{ id: uuid(), name: text, enabled: boolean(true), departmentId: uuid() },
  rules: eachLike(route),
};
const HAS_ROUTE = 'a category has a route';
const HAS_THRESHOLD = 'a unit has a threshold of 20%';
const oneThreshold = `/admin/units/${OWN_UNIT}/overdue-threshold`;
const adminUnit = {
  ...{ id: uuid(), departmentId: uuid(), districtId: uuid(), districtName: text },
  ...{ districtActive: boolean(true), overdueThresholdPercent: integer(20) },
};
const page = (item: object) => ({ items: eachLike(item), nextCursor: null });
const wrong = (code: string, field: string, reason: string) => ({
  code,
  errors: [{ field, reason }],
});

const initial = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};
const HAS_SETTINGS = 'the city has its first settings';
const settings = { state: HAS_SETTINGS, path: `${inCity}/settings` };

const OWN_REASON = '7a3c1f0e-5d2b-4e6a-9c18-2b4d6f8a0c05';
const oneReason = `/admin/rejection-reasons/${OWN_REASON}`;
const adminReason = { id: uuid(), name: text, enabled: boolean(true), version: integer(1) };
const newReason = { name: { uk: 'Нова причина', en: 'New reason' } };
const reasonChange = { ...newReason, version: 1, enabled: true };

interface AdminCase {
  readonly what: string;
  readonly state?: string;
  readonly method: string;
  readonly path: string;
  readonly query?: string;
  readonly sent?: object;
  readonly status: number;
  readonly answer?: object;
}
const cases: AdminCase[] = [
  {
    ...{ what: 'categories for an admin', method: 'GET', path: `${inCity}/categories` },
    ...{ status: 200, answer: page(shown) },
  },
  {
    ...{ what: 'departments for an admin', method: 'GET', path: `${inCity}/departments` },
    ...{ status: 200, answer: page(department) },
  },
  {
    ...{ what: 'a new category', method: 'POST', path: `${inCity}/categories`, sent: content },
    ...{ status: 201, answer: shown },
  },
  {
    ...{ what: 'a new category with a short name', method: 'POST', path: `${inCity}/categories` },
    ...{ sent: { ...content, name: { uk: 'Нова', en: 'N' } }, status: 400 },
    answer: wrong('VALIDATION_FAILED', 'name.en', 'TOO_SHORT'),
  },
  {
    ...{ what: 'a change of a category', state: 'a category was added', method: 'PUT', path: one },
    ...{ sent: { ...changed, enabled: true }, status: 200, answer: { ...shown, id: CATEGORY } },
  },
  {
    ...{ what: 'a change of an old version', state: 'a category was changed', method: 'PUT' },
    ...{ path: one, sent: { ...changed, enabled: true }, status: 409 },
    answer: { code: 'VERSION_CONFLICT' },
  },
  {
    ...{ what: 'a deletion', state: 'a category was disabled long ago', method: 'DELETE' },
    ...{ path: one, query: '?version=1', status: 204 },
  },
  {
    ...{ what: 'an early deletion', state: 'a category was disabled just now', method: 'DELETE' },
    ...{ path: one, query: '?version=1', status: 409 },
    answer: wrong('CONFLICT', 'disabledAt', 'INVALID'),
  },
  {
    ...{ what: 'a new department', method: 'POST', path: `${inCity}/departments`, sent: named },
    ...{ status: 201, answer: department },
  },
  {
    ...{ what: 'a used department name', state: 'a department was added', method: 'POST' },
    ...{ path: `${inCity}/departments`, status: 409 },
    sent: { name: { uk: 'Служба парків', en: 'Contract department' } },
    answer: wrong('CONFLICT', 'name.en', 'REUSED'),
  },
  {
    ...{ what: 'a new name of a department', state: 'a department was added', method: 'PUT' },
    ...{ path: oneDepartment, sent: { ...named, version: 1 }, status: 200 },
    answer: { ...department, id: OWN_DEPARTMENT },
  },
  {
    ...{ what: 'an old version of a department', state: 'a department was changed' },
    ...{ method: 'PUT', path: oneDepartment, sent: { ...named, version: 1 }, status: 409 },
    answer: { code: 'VERSION_CONFLICT' },
  },
  {
    ...{ what: 'a deletion of a department', state: 'a department was added' },
    ...{ method: 'DELETE', path: oneDepartment, query: '?version=1', status: 204 },
  },
  {
    ...{ what: 'a deletion of a used department', state: 'a category has a department' },
    ...{ method: 'DELETE', path: oneDepartment, query: '?version=1', status: 409 },
    answer: wrong('CONFLICT', 'categories', 'INVALID'),
  },
  {
    ...{ what: 'a deletion with routes', state: 'a route leads to a department' },
    ...{ method: 'DELETE', path: oneDepartment, query: '?version=1', status: 409 },
    answer: wrong('CONFLICT', 'routes', 'INVALID'),
  },
  {
    ...{ what: 'routes for an admin', state: 'every category has its routes', method: 'GET' },
    ...{ path: `${inCity}/routing-rules`, status: 200, answer: page(routing) },
  },
  {
    ...{ what: 'units for an admin', method: 'GET', path: `${inCity}/units`, status: 200 },
    answer: page(adminUnit),
  },
  {
    ...{ what: 'a change of a threshold', state: HAS_THRESHOLD, method: 'PUT' },
    ...{ path: oneThreshold, sent: { seenPercent: 20, percent: 35 }, status: 200 },
    answer: { ...adminUnit, id: OWN_UNIT, overdueThresholdPercent: 35 },
  },
  {
    ...{ what: 'a threshold that has changed', state: HAS_THRESHOLD, method: 'PUT' },
    ...{ path: oneThreshold, sent: { seenPercent: 21, percent: 35 }, status: 409 },
    answer: { code: 'VERSION_CONFLICT' },
  },
  {
    ...{ what: 'the unit that a route has', state: HAS_ROUTE, method: 'PUT', path: oneRoute },
    ...{ sent: { seenUnitId: OWN_UNIT, unitId: OWN_UNIT }, status: 200, answer: route },
  },
  {
    ...{ what: 'the removal of a route', state: HAS_ROUTE, method: 'PUT', path: oneRoute },
    ...{ sent: { seenUnitId: OWN_UNIT, unitId: null }, status: 200 },
    answer: { district: inDistrict, unit: null },
  },
  {
    ...{ what: 'a route that has changed', state: HAS_ROUTE, method: 'PUT', path: oneRoute },
    ...{ sent: { seenUnitId: null, unitId: OWN_UNIT }, status: 409 },
    answer: { code: 'VERSION_CONFLICT' },
  },
  {
    ...{ what: 'a route to no known unit', state: HAS_ROUTE, method: 'PUT', path: oneRoute },
    ...{ sent: { seenUnitId: OWN_UNIT, unitId: CATEGORY }, status: 400 },
    answer: wrong('VALIDATION_FAILED', 'unitId', 'INVALID'),
  },
  {
    ...{ what: 'a route in an unknown district', state: HAS_ROUTE, method: 'PUT', status: 404 },
    path: `${one}/routing-rules/${CATEGORY}`,
    ...{ sent: { seenUnitId: null, unitId: null }, answer: { code: 'NOT_FOUND' } },
  },
  {
    ...{ ...settings, what: 'settings for an admin', method: 'GET', status: 200 },
    answer: initial,
  },
  {
    ...{ ...settings, what: 'a change of settings', method: 'PUT', status: 200 },
    ...{ sent: { seen: initial, wanted: { ...initial, resolutionHours: 720 } } },
    answer: { ...initial, resolutionHours: 720 },
  },
  {
    ...{ ...settings, what: 'settings that have changed', method: 'PUT', status: 409 },
    ...{ sent: { seen: { ...initial, maxPhotos: 6 }, wanted: initial } },
    answer: { code: 'VERSION_CONFLICT' },
  },
  {
    ...{ ...settings, what: 'a limit out of range', method: 'PUT', status: 400 },
    ...{ sent: { seen: initial, wanted: { ...initial, maxPhotos: 21 } } },
    answer: wrong('VALIDATION_FAILED', 'wanted.maxPhotos', 'INVALID'),
  },
  {
    ...{ ...settings, what: 'settings of an unknown city', method: 'GET', status: 404 },
    path: `/admin/cities/${CATEGORY}/settings`,
    answer: { code: 'NOT_FOUND' },
  },
  {
    ...{ what: 'rejection reasons for an admin', method: 'GET', status: 200 },
    ...{ path: `${inCity}/rejection-reasons`, answer: page(adminReason) },
  },
  {
    ...{ what: 'a new rejection reason', state: 'a reason was added', method: 'POST' },
    ...{ path: `${inCity}/rejection-reasons`, sent: newReason, status: 201, answer: adminReason },
  },
  {
    ...{ what: 'a used name of a reason', state: 'a reason was added', method: 'POST' },
    ...{ path: `${inCity}/rejection-reasons`, status: 409 },
    sent: { name: { uk: 'Інша причина', en: 'Contract reason' } },
    answer: wrong('CONFLICT', 'name.en', 'REUSED'),
  },
  {
    ...{ what: 'a change of a reason', state: 'a reason was added', method: 'PUT' },
    ...{ path: oneReason, sent: reasonChange, status: 200 },
    answer: { ...adminReason, id: OWN_REASON },
  },
  {
    ...{ what: 'a short name of a reason', state: 'a reason was added', method: 'PUT' },
    ...{ path: oneReason, sent: { ...reasonChange, name: { uk: 'Нова', en: 'N' } }, status: 400 },
    answer: wrong('VALIDATION_FAILED', 'name.en', 'TOO_SHORT'),
  },
  {
    ...{ what: 'an old version of a reason', state: 'a reason was changed', method: 'PUT' },
    ...{ path: oneReason, sent: reasonChange, status: 409, answer: { code: 'VERSION_CONFLICT' } },
  },
  {
    ...{ what: 'disabling the last enabled reason', state: 'a reason is the only enabled one' },
    ...{ method: 'PUT', path: oneReason, sent: { ...reasonChange, enabled: false }, status: 409 },
    answer: wrong('CONFLICT', 'enabled', 'INVALID'),
  },
  {
    ...{ what: 'an unknown reason', method: 'PUT', path: `/admin/rejection-reasons/${CATEGORY}` },
    ...{ sent: reasonChange, status: 404, answer: { code: 'NOT_FOUND' } },
  },
];
function parametersOf(state: string): Record<string, string> {
  if (/ department$|^a department /.test(state)) return { id: OWN_DEPARTMENT };
  if (state.startsWith('a reason ')) return { id: OWN_REASON };
  const category = { id: CATEGORY, department: DEPARTMENT };
  if (state !== HAS_ROUTE && state !== HAS_THRESHOLD) return category;
  return { ...category, routedTo: OWN_DEPARTMENT, unit: OWN_UNIT, district: DISTRICT };
}
test.each(cases)(
  'stage1-admin-categories stage1-admin-departments stage1-admin-routes stage1-admin-settings stage1-admin-reasons stage2-overdue-threshold AC-02 AC-05 (answers only) ADM-06 ADM-07 ADM-08: $what',
  async (known) => {
    const { what, state = ready, method, path, query = '', sent, status, answer } = known;
    const full = `/api/v1${path}`;
    const sentHeaders = { ...adminHeaders, ...(sent && json) };
    pact
      .given(state, state === ready ? undefined : parametersOf(state))
      .uponReceiving(`a request about ${what}`)
      .withRequest({
        ...{ method, path: full, headers: sentHeaders },
        ...(query && { query: { version: '1' } }),
        ...(sent && { body: sent }),
      })
      .willRespondWith({
        status,
        ...(answer && { headers: status < 400 ? json : problem, body: answer }),
      });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method, path: full, query, correlationId },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: TOKEN, [ASSERTION_HEADER]: 'signed' },
          ...(sent && { 'content-type': 'application/json' }),
        },
        ...(sent && { body: JSON.stringify(sent) }),
      });
      expect(res.status).toBe(status);
    });
  },
);
