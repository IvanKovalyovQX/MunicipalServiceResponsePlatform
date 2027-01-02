import { fileURLToPath } from 'node:url';
import type { BoundaryDraftChange, ChangeCity, CreateCity } from '@msrp/contracts';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { AdminApi } from '../../src/api.ts';
import { isConflict, refusalOf } from '../../src/boundary.ts';
import { actAsBrowser } from './browser.ts';

const { boolean, eachLike, integer, number, regex, string, uuid } = MatchersV3;
const ORIGIN = 'http://localhost:5175';
const SESSION = '__Host-msrp_staff=staff-session';
const CHALLENGE = '__Host-msrp_staff_challenge=staff-challenge';
const EMAIL = 'petro@example.test';
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const CATEGORY = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c03';
const REASON = '7a3c1f0e-5d2b-4e6a-9c18-2b4d6f8a0c05';
const DEPARTMENT = '96b15dda-cf1d-5368-86b8-0b2ae8e2912f';

const browser = actAsBrowser(ORIGIN);
const pact = new PactV3({
  consumer: 'admin-panel',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };
const unsafe = { Origin: ORIGIN, 'x-msrp-csrf': '1' };
const name = { uk: string('Назва'), en: string('Name') };
const me = {
  ...{ id: uuid(), name: string('Petro Koval'), email: string(EMAIL) },
  role: regex('^(EXECUTOR|CONTROLLER|PORTAL_ADMIN|PLATFORM_ADMIN)$', 'PLATFORM_ADMIN'),
  locale: regex('^(uk|en)$', 'uk'),
  session: {
    ...{ idleSeconds: integer(1800), endsInSeconds: integer(43_200) },
    warningSeconds: integer(300),
  },
};
const category = {
  ...{ id: uuid(CATEGORY), name, examples: name, enabled: boolean(true) },
  ...{ departmentId: uuid(DEPARTMENT), version: integer(1) },
};
const department = {
  ...{ id: uuid(DEPARTMENT), name, enabled: boolean(true), version: integer(1) },
};
const reason = {
  ...{ id: uuid(REASON), name, enabled: boolean(true), version: integer(1) },
};
const adminCity = {
  ...{ id: uuid(CITY), name, timezone: string('Europe/Kyiv') },
  ...{ enabled: boolean(true), version: integer(1) },
  // stage3-city-language AC-06 AC-08 ADM-01 (the shape only)
  defaultLanguage: regex('^(uk|en)$', 'en'),
};
const cityChange: ChangeCity = {
  ...{ version: 1, name: { uk: 'Нова назва', en: 'New name' } },
  ...{ timezone: 'Europe/Kyiv', enabled: false, defaultLanguage: 'en' },
};
const page = (item: object) => ({ items: eachLike(item), nextCursor: null });
const content = {
  name: { uk: 'Нова категорія', en: 'New category' },
  examples: { uk: 'Приклад', en: 'Example' },
  departmentId: DEPARTMENT,
};

interface Call {
  readonly what: string;
  readonly state: string;
  readonly method: string;
  readonly path: string;
  readonly query?: Record<string, string>;
  readonly cookie?: string;
  readonly sent?: object;
  readonly status: number;
  readonly answer?: object;
  readonly run: (api: AdminApi) => Promise<unknown>;
  readonly result?: object;
}
const admin = 'an admin is signed in';
const inCity = `/admin/cities/${CITY}`;
const one = `/admin/categories/${CATEGORY}`;
const oneDepartment = `/admin/departments/${DEPARTMENT}`;
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
const UNIT = '0d6f2f3e-52c5-4c0a-9d55-3f5a5b7a1c01';
const oneRoute = `${one}/routing-rules/${DISTRICT}`;
const district = { id: uuid(DISTRICT), name, active: boolean(true) };
const rule = {
  district,
  unit: {
    ...{ id: uuid(UNIT), departmentId: uuid(DEPARTMENT), departmentName: name },
    ...{ districtId: uuid(DISTRICT), districtName: name, active: boolean(true) },
  },
};
const routing = {
  ...{ id: uuid(CATEGORY), name, enabled: boolean(true), departmentId: uuid(DEPARTMENT) },
  rules: eachLike(rule),
};
const unit = {
  ...{ id: uuid(UNIT), districtId: uuid(DISTRICT), departmentId: uuid(DEPARTMENT) },
  ...{ districtName: name, districtActive: boolean(true), overdueThresholdPercent: integer(35) },
};
const executor = {
  role: regex('^(EXECUTOR|CONTROLLER|PORTAL_ADMIN|PLATFORM_ADMIN)$', 'EXECUTOR'),
  status: regex('^(ACTIVE|BLOCKED)$', 'ACTIVE'),
  units: eachLike({ id: uuid(UNIT) }),
};
const oneThreshold = `/admin/units/${UNIT}/overdue-threshold`;
const newThreshold = { seenPercent: 20, percent: 35 };
const newRoute = { seenUnitId: null, unitId: UNIT };
const noRoute = { seenUnitId: UNIT, unitId: null };
const newName = { name: content.name };
const settings = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};
const reasons = `${inCity}/rejection-reasons`;
const oneReason = `/admin/rejection-reasons/${REASON}`;
const reasonChange = { ...newName, version: 1, enabled: false };
const newSettings = { seen: settings, wanted: { ...settings, resolutionHours: 720 } };

const calls: Call[] = [
  {
    ...{ what: 'the password', state: 'the staff member has 2FA', method: 'POST' },
    ...{ path: '/staff/auth/login', sent: { email: EMAIL, password: 'Quiet-Meadow-2026' } },
    ...{ status: 200, answer: { next: 'VERIFY' }, result: { next: 'VERIFY' } },
    run: (api) => api.signIn(EMAIL, 'Quiet-Meadow-2026'),
  },
  {
    ...{ what: 'the second step', state: 'the second step is open', method: 'POST' },
    ...{ path: '/staff/auth/2fa', cookie: CHALLENGE, sent: { code: '123456' } },
    ...{ status: 200, answer: me, result: { email: EMAIL } },
    run: (api) => api.verifyTwoFactor({ code: '123456' }),
  },
  {
    ...{ what: 'the person', state: 'the staff member is signed in', method: 'GET' },
    ...{ path: '/staff/me', cookie: SESSION, status: 200, answer: me, result: { email: EMAIL } },
    run: (api) => api.getMe(),
  },
  {
    ...{ what: 'the language', state: 'the staff member is signed in', method: 'PATCH' },
    ...{ path: '/staff/me', cookie: SESSION, sent: { locale: 'en' }, status: 200, answer: me },
    run: (api) => api.saveLocale('en'),
  },
  {
    ...{ what: 'signing out', state: 'the staff member is signed in', method: 'POST' },
    ...{ path: '/staff/auth/logout', cookie: SESSION, status: 204 },
    run: (api) => api.signOut(),
  },
  {
    ...{ what: 'cities', state: 'a published city exists', method: 'GET', path: '/cities' },
    ...{ status: 200, answer: page({ id: uuid(CITY), name }), result: [{ id: CITY }] },
    run: (api) => api.listCities(),
  },
  {
    ...{ what: 'every city', state: admin, method: 'GET', path: '/admin/cities' },
    ...{ cookie: SESSION, status: 200, answer: page(adminCity) },
    result: [
      { id: CITY, timezone: 'Europe/Kyiv', enabled: true, version: 1, defaultLanguage: 'en' },
    ],
    run: (api) => api.listAdminCities(),
  },
  {
    ...{ what: 'changing a city', state: admin, method: 'PUT', path: inCity },
    ...{ cookie: SESSION, sent: cityChange, status: 200, answer: adminCity, result: { id: CITY } },
    run: (api) => api.changeCity(CITY, cityChange),
  },
  {
    ...{ what: 'categories', state: admin, method: 'GET', path: `${inCity}/categories` },
    ...{ cookie: SESSION, status: 200, answer: page(category), result: [{ id: CATEGORY }] },
    run: (api) => api.listCategories(CITY),
  },
  {
    ...{ what: 'departments', state: admin, method: 'GET', path: `${inCity}/departments` },
    ...{ cookie: SESSION, status: 200, result: [{ id: DEPARTMENT }] },
    answer: page(department),
    run: (api) => api.listDepartments(CITY),
  },
  {
    ...{ what: 'adding', state: admin, method: 'POST', path: `${inCity}/categories` },
    ...{ cookie: SESSION, sent: content, status: 201, answer: category, result: { version: 1 } },
    run: (api) => api.addCategory(CITY, content),
  },
  {
    ...{ what: 'changing', state: admin, method: 'PUT', path: one, cookie: SESSION },
    ...{ sent: { ...content, version: 1, enabled: false }, status: 200, answer: category },
    run: (api) => api.changeCategory(CATEGORY, { ...content, version: 1, enabled: false }),
  },
  {
    ...{ what: 'deleting', state: admin, method: 'DELETE', path: one, cookie: SESSION },
    ...{ query: { version: '3' }, status: 204 },
    run: (api) => api.deleteCategory(CATEGORY, 3),
  },
  {
    ...{ what: 'adding a department', state: admin, method: 'POST', cookie: SESSION },
    ...{ path: `${inCity}/departments`, sent: newName, status: 201, answer: department },
    ...{ result: { version: 1 }, run: (api) => api.addDepartment(CITY, newName) },
  },
  {
    ...{ what: 'renaming a department', state: admin, method: 'PUT', path: oneDepartment },
    ...{ cookie: SESSION, sent: { ...newName, version: 1 }, status: 200, answer: department },
    run: (api) => api.changeDepartment(DEPARTMENT, { ...newName, version: 1 }),
  },
  {
    ...{ what: 'deleting a department', state: admin, method: 'DELETE', path: oneDepartment },
    ...{ cookie: SESSION, query: { version: '3' }, status: 204 },
    run: (api) => api.deleteDepartment(DEPARTMENT, 3),
  },
  {
    // stage3-new-city-counts AC-08 (the contract) ADM-01: only what the numbers are made from.
    ...{ what: 'the staff', state: admin, method: 'GET', path: '/staff/accounts' },
    ...{ cookie: SESSION, status: 200, answer: page(executor) },
    result: [{ role: 'EXECUTOR', status: 'ACTIVE', units: [{ id: UNIT }] }],
    run: (api) => api.listStaffAccounts(),
  },
  {
    ...{ what: 'routes', state: admin, method: 'GET', path: `${inCity}/routing-rules` },
    ...{ cookie: SESSION, status: 200, answer: page(routing) },
    result: [{ id: CATEGORY, rules: [{ district: { id: DISTRICT }, unit: { id: UNIT } }] }],
    run: (api) => api.listRouting(CITY),
  },
  {
    ...{ what: 'units', state: admin, method: 'GET', path: `${inCity}/units`, cookie: SESSION },
    ...{ status: 200, answer: page(unit), result: [{ id: UNIT, overdueThresholdPercent: 35 }] },
    run: (api) => api.listUnits(CITY),
  },
  {
    ...{ what: 'setting a route', state: admin, method: 'PUT', path: oneRoute, cookie: SESSION },
    ...{ sent: newRoute, status: 200, answer: rule, result: { unit: { id: UNIT } } },
    run: (api) => api.changeRoute(CATEGORY, DISTRICT, newRoute),
  },
  {
    ...{ what: 'removing a route', state: `${admin} and the route is removed`, method: 'PUT' },
    ...{ path: oneRoute, cookie: SESSION, sent: noRoute, status: 200 },
    ...{ answer: { district, unit: null }, result: { unit: null } },
    run: (api) => api.changeRoute(CATEGORY, DISTRICT, noRoute),
  },
  {
    ...{ what: 'changing a threshold', state: admin, method: 'PUT', path: oneThreshold },
    ...{ cookie: SESSION, sent: newThreshold, status: 200, answer: unit },
    ...{ result: { id: UNIT, overdueThresholdPercent: 35 } },
    run: (api) => api.changeThreshold(UNIT, newThreshold),
  },
  {
    ...{ what: 'settings', state: admin, method: 'GET', path: `${inCity}/settings` },
    ...{ cookie: SESSION, status: 200, result: settings },
    answer: Object.fromEntries(
      Object.entries(settings).map(([name, value]) => [name, integer(value)]),
    ),
    run: (api) => api.getSettings(CITY),
  },
  {
    ...{ what: 'changing settings', state: admin, method: 'PUT', path: `${inCity}/settings` },
    ...{ cookie: SESSION, sent: newSettings, status: 200 },
    ...{ answer: { resolutionHours: integer(720) }, result: { resolutionHours: 720 } },
    run: (api) => api.changeSettings(CITY, newSettings),
  },
  {
    ...{ what: 'rejection reasons', state: admin, method: 'GET', path: reasons },
    ...{ cookie: SESSION, status: 200, answer: page(reason), result: [{ id: REASON }] },
    run: (api) => api.listReasons(CITY),
  },
  {
    ...{ what: 'adding a rejection reason', state: admin, method: 'POST', path: reasons },
    ...{ cookie: SESSION, sent: newName, status: 201, answer: reason, result: { version: 1 } },
    run: (api) => api.addReason(CITY, newName),
  },
  {
    ...{ what: 'changing a rejection reason', state: admin, method: 'PUT', path: oneReason },
    ...{ cookie: SESSION, sent: reasonChange, status: 200, answer: reason },
    run: (api) => api.changeReason(REASON, reasonChange),
  },
];

function expectRequest({ what, state, method, path, query, cookie, sent, status, answer }: Call) {
  pact
    .given(state)
    .uponReceiving(`a request of the admin panel: ${what}`)
    .withRequest({
      ...{ method, path: `/api/v1${path}`, ...(query && { query }), ...(sent && { body: sent }) },
      headers: {
        ...(method !== 'GET' && unsafe),
        ...(cookie && { Cookie: cookie }),
        ...(sent && json),
      },
    })
    .willRespondWith({
      status,
      ...(answer && {
        headers: {
          'Content-Type': status < 400 ? json['Content-Type'] : 'application/problem+json',
        },
        body: answer,
      }),
    });
}

test.each(calls)('stage1-admin-categories ADM-06 ADM-07: $what', async (call) => {
  browser.cookie = call.cookie ?? '';
  expectRequest(call);
  await pact.executeTest(async ({ url }) => {
    const answer = await call.run(new AdminApi(url));
    if (call.result) expect(answer).toMatchObject(call.result);
  });
});

const remove = (api: AdminApi) => api.deleteCategory(CATEGORY, 3);
const REFUSALS = [
  ['the name is used', 409, 'CONFLICT', 'name.en', 'REUSED'],
  ['the category has changed', 409, 'VERSION_CONFLICT'],
  ['the category was disabled just now', 409, 'CONFLICT', 'disabledAt', 'INVALID'],
  ['the category has complaints', 409, 'CONFLICT', 'complaints', 'INVALID'],
  ['complaints cannot be checked', 503, 'SERVICE_UNAVAILABLE'],
] as const;
test.each(REFUSALS)(
  'stage1-admin-categories ADM-07: refused because %s',
  async (why, status, code, field?: string, reason?: string) => {
    browser.cookie = SESSION;
    const isNew = field === 'name.en';
    const errors = field ? [{ field, reason }] : [];
    expectRequest({
      ...{ what: `refused because ${why}`, state: `${admin} and ${why}`, cookie: SESSION },
      ...(isNew
        ? { method: 'POST', path: `${inCity}/categories`, sent: content }
        : { method: 'DELETE', path: one, query: { version: '3' } }),
      ...{ status, answer: { code, ...(field && { errors }) } },
      run: remove,
    });
    await pact.executeTest(async ({ url }) => {
      const api = new AdminApi(url);
      await expect(isNew ? api.addCategory(CITY, content) : remove(api)).rejects.toMatchObject({
        ...{ status, code, errors },
      });
    });
  },
);

const removeDepartment = (api: AdminApi) => api.deleteDepartment(DEPARTMENT, 3);
test.each([
  ['the department name is used', 'CONFLICT', 'name.uk', 'REUSED'],
  ['the department has changed', 'VERSION_CONFLICT'],
  ['categories use the department', 'CONFLICT', 'categories', 'INVALID'],
  ['routes lead to the department', 'CONFLICT', 'routes', 'INVALID'],
] as const)(
  'stage1-admin-departments ADM-06: refused because %s',
  async (why, code, field?: string, reason?: string) => {
    browser.cookie = SESSION;
    const isNew = reason === 'REUSED';
    const errors = field ? [{ field, reason }] : [];
    const run = isNew ? (api: AdminApi) => api.addDepartment(CITY, newName) : removeDepartment;
    expectRequest({
      ...{ what: `refused because ${why}`, state: `${admin} and ${why}`, cookie: SESSION },
      ...(isNew
        ? { method: 'POST', path: `${inCity}/departments`, sent: newName }
        : { method: 'DELETE', path: oneDepartment, query: { version: '3' } }),
      ...{ status: 409, answer: { code, ...(field && { errors }) }, run },
    });
    await pact.executeTest(async ({ url }) => {
      await expect(run(new AdminApi(url))).rejects.toMatchObject({ status: 409, code, errors });
    });
  },
);

test.each([
  ['the route has changed', 409, 'VERSION_CONFLICT'],
  ['the unit cannot be chosen', 400, 'VALIDATION_FAILED', 'unitId'],
  ['the category is gone', 404, 'NOT_FOUND'],
] as const)(
  'stage1-admin-routes ADM-06: refused because %s',
  async (why, status, code, field?: string) => {
    browser.cookie = SESSION;
    const errors = field ? [{ field, reason: 'INVALID' }] : [];
    const run = (api: AdminApi) => api.changeRoute(CATEGORY, DISTRICT, newRoute);
    expectRequest({
      ...{ what: `refused because ${why}`, state: `${admin} and ${why}`, cookie: SESSION },
      ...{ method: 'PUT', path: oneRoute, sent: newRoute, status, run },
      answer: { code, ...(field && { errors }) },
    });
    await pact.executeTest(async ({ url }) => {
      await expect(run(new AdminApi(url))).rejects.toMatchObject({ status, code, errors });
    });
  },
);

test.each([
  ['the settings have changed', 409, 'VERSION_CONFLICT'],
  ['a limit is out of range', 400, 'VALIDATION_FAILED', 'wanted.maxPhotos'],
  ['the city is not published', 404, 'NOT_FOUND'],
] as const)(
  'stage1-admin-settings ADM-08: refused because %s',
  async (why, status, code, field?: string) => {
    browser.cookie = SESSION;
    const errors = field ? [{ field, reason: 'INVALID' }] : [];
    const run = (api: AdminApi) => api.changeSettings(CITY, newSettings);
    expectRequest({
      ...{ what: `refused because ${why}`, state: `${admin} and ${why}`, cookie: SESSION },
      ...{ method: 'PUT', path: `${inCity}/settings`, sent: newSettings, status, run },
      answer: { code, ...(field && { errors }) },
    });
    await pact.executeTest(async ({ url }) => {
      await expect(run(new AdminApi(url))).rejects.toMatchObject({ status, code, errors });
    });
  },
);

test.each([
  ['the reason name is used', 409, 'CONFLICT', 'name.en', 'REUSED'],
  ['the reason is the last enabled one', 409, 'CONFLICT', 'enabled', 'INVALID'],
  ['the reason has changed', 409, 'VERSION_CONFLICT'],
  ['the reason name is too short', 400, 'VALIDATION_FAILED', 'name.en', 'TOO_SHORT'],
  ['the reason is gone', 404, 'NOT_FOUND'],
] as const)(
  'stage1-admin-reasons ADM-08: refused because %s',
  async (why, status, code, field?: string, reasonOfField?: string) => {
    browser.cookie = SESSION;
    const errors = field ? [{ field, reason: reasonOfField }] : [];
    const run = (api: AdminApi) => api.changeReason(REASON, reasonChange);
    expectRequest({
      ...{ what: `refused because ${why}`, state: `${admin} and ${why}`, cookie: SESSION },
      ...{ method: 'PUT', path: oneReason, sent: reasonChange, status, run },
      answer: { code, ...(field && { errors }) },
    });
    await pact.executeTest(async ({ url }) => {
      await expect(run(new AdminApi(url))).rejects.toMatchObject({ status, code, errors });
    });
  },
);

test('stage2-overdue-threshold AC-05 (the answer only) ANL-04: refused because the threshold has changed', async () => {
  browser.cookie = SESSION;
  const run = (api: AdminApi) => api.changeThreshold(UNIT, newThreshold);
  const why = 'the threshold has changed';
  expectRequest({
    ...{ what: `refused because ${why}`, state: `${admin} and ${why}`, cookie: SESSION },
    ...{ method: 'PUT', path: oneThreshold, sent: newThreshold, status: 409, run },
    answer: { code: 'VERSION_CONFLICT' },
  });
  await pact.executeTest(async ({ url }) => {
    await expect(run(new AdminApi(url))).rejects.toMatchObject({
      ...{ status: 409, code: 'VERSION_CONFLICT' },
    });
  });
});

test('stage3-cities AC-08 (the answer only) ADM-01: refused because the city has changed', async () => {
  browser.cookie = SESSION;
  const run = (api: AdminApi) => api.changeCity(CITY, cityChange);
  const why = 'the city has changed';
  expectRequest({
    ...{ what: `refused because ${why}`, state: `${admin} and ${why}`, cookie: SESSION },
    ...{ method: 'PUT', path: inCity, sent: cityChange, status: 409, run },
    answer: { code: 'VERSION_CONFLICT' },
  });
  await pact.executeTest(async ({ url }) => {
    await expect(run(new AdminApi(url))).rejects.toMatchObject({
      ...{ status: 409, code: 'VERSION_CONFLICT' },
    });
  });
});

const UPDATE = '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01';
const date = regex('^\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z$', '2027-01-01T06:00:00.000Z');
const mapUpdate = (state: string, more: object = {}) => ({
  ...{ cityId: uuid(CITY), cityName: name, enabled: boolean(true), hasSource: boolean(true) },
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
    ...{ name, oldName: name, marks: eachLike('RENAMED') },
    objects: eachLike({ type: 'BUILDING', now: integer(20), hidden: integer(1) }),
  }),
  quality: {
    ...{ buildingsWithoutAddress: integer(2), objectsOutsideDistricts: integer(0) },
    ...{ overlappingBuildings: integer(0), overlappingDistricts: integer(0) },
    distantLabels: integer(0),
  },
};
const mapOfCity = `${inCity}/map-update`;
const readMap = (api: AdminApi) => api.getMapUpdate(CITY);
const startMap = (api: AdminApi) => api.startMapUpdate(CITY);
const cancelMap = (api: AdminApi) => api.cancelMapUpdate(CITY, UPDATE);
const cancelling = { method: 'POST', path: `${mapOfCity}/${UPDATE}/cancel`, run: cancelMap };
const starting = { method: 'POST', path: mapOfCity, run: startMap };
const reading = { method: 'GET', path: mapOfCity, run: readMap };
const emptied = { code: 'DISTRICT_EMPTIED', districts: eachLike(name) };
const warnings = eachLike({ kind: 'MANY_HIDDEN', type: 'BUILDING', district: name });
/** stage3-edited-borders AC-02 AC-05 AC-07: what OpenStreetMap has for a district that stays. */
const edited = { isGone: boolean(false), otherName: name, otherBoundary: boolean(true) };
const keptReport = {
  ...{ ...report, editedDistricts: integer(1) },
  districts: eachLike({
    ...{ name, marks: [], edited },
    objects: eachLike({ type: 'BUILDING', now: integer(20), hidden: integer(1) }),
  }),
};
/** stage3-district-follow AC-05. */
const followingReport = {
  ...report,
  districts: eachLike({
    ...{ name, oldName: name, marks: eachLike('RENAMED'), follows: true },
    objects: eachLike({ type: 'BUILDING', now: integer(20), hidden: integer(1) }),
  }),
};
const taken = { code: 'DISTRICT_NAME_TAKEN', districts: eachLike(name) };
test.each([
  {
    ...{ ...reading, what: 'the report of a map', why: 'the city has a report', status: 200 },
    ...{ answer: mapUpdate('READY', { report, warnings }), result: { update: { state: 'READY' } } },
  },
  {
    ...{ ...reading, what: 'a failed map update', why: 'the map update failed', status: 200 },
    answer: mapUpdate('FAILED', { failure: emptied }),
    result: { update: { failure: { code: 'DISTRICT_EMPTIED' } } },
  },
  {
    ...{ ...reading, what: 'a report with a kept district', why: 'the city has a kept district' },
    ...{ status: 200, answer: mapUpdate('READY', { report: keptReport }) },
    result: { update: { report: { districts: [{ edited: { isGone: false } }] } } },
  },
  {
    ...{ ...reading, what: 'a report with a district that follows again', status: 200 },
    why: 'a district of the city follows OpenStreetMap again',
    answer: mapUpdate('READY', {
      ...{ report: followingReport, warnings: eachLike({ kind: 'FOLLOWS_OSM', district: name }) },
    }),
    result: { update: { warnings: [{ kind: 'FOLLOWS_OSM' }] } },
  },
  {
    ...{ ...reading, what: 'a name that is taken', why: 'the name of a kept district is taken' },
    ...{ status: 200, answer: mapUpdate('FAILED', { failure: taken }) },
    result: { update: { failure: { code: 'DISTRICT_NAME_TAKEN' } } },
  },
  {
    ...{ ...starting, what: 'starting a map update', why: 'the city has no map update' },
    ...{ status: 202, answer: mapUpdate('QUEUED'), result: { update: { state: 'QUEUED' } } },
  },
  {
    ...{ ...starting, what: 'a second start', why: 'a map update of the city waits' },
    ...{ status: 409, answer: { code: 'CONFLICT' } },
  },
  {
    ...{ ...cancelling, what: 'cancelling a map update', why: 'a map update of the city waits' },
    ...{ status: 200, answer: mapUpdate('CANCELLED'), result: { update: { id: UPDATE } } },
  },
  {
    ...{ ...cancelling, what: 'a second cancel', why: 'the map update is cancelled' },
    ...{ status: 409, answer: { code: 'CONFLICT' } },
  },
])(
  'stage3-map-prepare AC-02 AC-05 AC-06 (the request and the answer) ADM-01: $what',
  async ({ why, ...call }) => {
    const result = 'result' in call ? call.result : undefined;
    browser.cookie = SESSION;
    expectRequest({ ...call, state: `${admin} and ${why}`, cookie: SESSION });
    await pact.executeTest(async ({ url }) => {
      const answer = call.run(new AdminApi(url));
      if (result) expect(await answer).toMatchObject(result);
      else await expect(answer).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });
    });
  },
);

const position = [number(30.5), number(50.5)];
const outlined = {
  ...{ districtId: uuid(DISTRICT), name },
  outline: { type: 'MultiPolygon', coordinates: eachLike(eachLike(eachLike(position))) },
};
const SEEN = { version: 2, base: 'a'.repeat(64) };
const boundaries = {
  ...{ cityId: uuid(CITY), version: integer(2), base: regex('^[0-9a-f]{64}$', SEEN.base) },
  districts: eachLike({ ...outlined, tilesUrl: string('https://maps.example.test/d.pmtiles') }),
};
const gap = {
  ...{ kind: 'GAP', districtIds: eachLike(uuid(DISTRICT)), areaM2: integer(900) },
  ...{ published: boolean(true), outline: outlined.outline },
};
const readingDraft = {
  ...{ method: 'GET', path: `${inCity}/boundary-draft`, status: 200 },
  run: (api: AdminApi) => api.getBoundaryDraft(CITY),
};
// Only what the server needs of the answer that was seen.
const seenDraft = { ...SEEN, cityId: CITY, state: 'CURRENT' as const, districts: [] };
const discarding = {
  ...{ method: 'PUT', path: `${inCity}/boundary-draft`, sent: { ...SEEN, districts: [] } },
  run: (api: AdminApi) => api.discardBoundaryDraft(CITY, seenDraft),
};
test.each([
  {
    ...{ ...readingDraft, what: 'boundaries', why: 'the city has a draft of boundaries' },
    answer: {
      ...{ ...boundaries, state: 'CURRENT' },
      draft: { savedAt: date, savedByMe: boolean(false), districts: eachLike(outlined) },
      problems: { total: integer(1), newTotal: integer(0), items: eachLike(gap) },
    },
    result: {
      ...{ state: 'CURRENT', draft: { savedByMe: false }, problems: { total: 1 } },
      districts: [{ tilesUrl: 'https://maps.example.test/d.pmtiles' }],
    },
  },
  {
    ...{ ...readingDraft, what: 'a district that waits to follow OpenStreetMap' },
    why: 'an edited district waits and OpenStreetMap has it no more',
    answer: {
      ...{ ...boundaries, state: 'NONE' },
      districts: eachLike({
        ...outlined,
        edited: {
          ...{ version: integer(3), canFollow: boolean(true), followRequestedAt: date },
          ...{ neighbourIds: eachLike(uuid(DISTRICT)), osmGone: { dataDate: date } },
        },
      }),
    },
    result: { districts: [{ edited: { version: 3, neighbourIds: [DISTRICT] } }] },
  },
  {
    ...{ ...readingDraft, what: 'unchecked boundaries', why: 'the boundaries were not checked' },
    ...{ answer: { ...boundaries, state: 'NONE' }, result: { state: 'NONE' } },
  },
  {
    ...{ ...discarding, what: 'a discard', why: 'the draft of boundaries can be discarded' },
    ...{ status: 200, answer: { ...boundaries, state: 'NONE' }, result: { state: 'NONE' } },
  },
  {
    ...{ ...discarding, what: 'an old discard', why: 'the draft of boundaries has changed' },
    ...{ status: 409, answer: { code: 'VERSION_CONFLICT' } },
  },
])(
  'stage3-boundary-page AC-03 AC-07 AC-08 (the request and the answer) ADM-02 ADM-03 ADM-11: $what',
  async ({ why, ...call }) => {
    const result = 'result' in call ? call.result : undefined;
    browser.cookie = SESSION;
    expectRequest({ ...call, state: `${admin} and ${why}`, cookie: SESSION });
    await pact.executeTest(async ({ url }) => {
      const answer = call.run(new AdminApi(url));
      if (result) expect(await answer).toMatchObject(result);
      else await expect(answer).rejects.toMatchObject({ status: 409, code: 'VERSION_CONFLICT' });
    });
  },
);

const numbers = { buildings: integer(1), streetSegments: integer(0), areas: integer(0) };
const fromDistrictId = uuid(DISTRICT);
const toDistrictId = uuid('c4c9f7b3-1d68-4d47-9b64-a07b2f1f3e22');
const changedObject = {
  ...{ objectId: uuid('9a4f1e1c-3f86-4b57-8f29-0b6a0f4b6c11'), type: 'BUILDING', fromDistrictId },
  ...{ title: name, bbox: [number(30.1), number(50.1), number(30.2), number(50.2)] },
};
const changesWith = (openComplaints?: ReturnType<typeof integer>) => ({
  ...{ version: 2, base: SEEN.base, releaseId: uuid(DISTRICT) },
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
test.each([
  {
    ...{ what: 'the changes of a draft', why: 'the draft moves objects', status: 200 },
    ...{ answer: changesWith(integer(2)), openComplaints: 2 },
  },
  {
    ...{ what: 'changes without complaints', status: 200, answer: changesWith() },
    why: 'complaints on moved objects cannot be counted',
  },
  {
    ...{ what: 'changes of an older draft', why: 'the draft of boundaries has changed' },
    ...{ status: 409, answer: { code: 'VERSION_CONFLICT' } },
  },
  {
    ...{ what: 'changes on other districts', why: 'the published districts have changed' },
    status: 409,
    answer: { code: 'CONFLICT', errors: [{ field: 'base', reason: 'INVALID' }] },
  },
  {
    ...{ what: 'changes that take too long', why: 'the changes cannot be counted', status: 503 },
    answer: { code: 'SERVICE_UNAVAILABLE' },
  },
])(
  'stage3-boundary-preview AC-01 AC-03 AC-05 AC-07 AC-NFR-02 (the request and the answer) ADM-04 ADM-11: $what',
  async ({ why, ...call }) => {
    browser.cookie = SESSION;
    const counted = 'openComplaints' in call ? call.openComplaints : undefined;
    const run = (api: AdminApi) => api.getBoundaryChanges(CITY, SEEN);
    expectRequest({
      ...{ ...call, run, state: `${admin} and ${why}`, cookie: SESSION },
      ...{ method: 'GET', path: `${inCity}/boundary-draft/changes` },
      query: { version: '2', base: SEEN.base },
    });
    await pact.executeTest(async ({ url }) => {
      const answer = run(new AdminApi(url));
      if (call.status !== 200) {
        await expect(answer).rejects.toMatchObject({ status: call.status });
        return;
      }
      const found = await answer;
      expect(found).toMatchObject({ moved: { total: 1 }, outside: { total: 1 } });
      // What nobody could count is not zero.
      expect(found.openComplaints).toBe(counted);
      expect(found.moved.items[0]?.openComplaints).toBe(counted);
    });
  },
);

const moved: BoundaryDraftChange = {
  ...SEEN,
  districts: [
    {
      districtId: DISTRICT,
      outline: {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [30.5, 50.5],
              [30.6, 50.5],
              [30.5, 50.6],
              [30.5, 50.5],
            ],
          ],
        ],
      },
    },
  ],
};
const invalid = (...errors: object[]) => ({ code: 'VALIDATION_FAILED', errors });
interface Save extends Pick<Call, 'what' | 'status' | 'answer'> {
  readonly why: string;
  readonly result?: object;
  readonly refusal?: object;
  readonly isConflict?: boolean;
}
const saves: readonly Save[] = [
  {
    ...{ what: 'a save of moved points', why: 'boundaries can be saved', status: 200 },
    answer: {
      ...{ ...boundaries, version: integer(3), state: 'CURRENT' },
      draft: { savedAt: date, savedByMe: true, districts: eachLike(outlined) },
      problems: { total: integer(0), newTotal: integer(0), items: [] },
    },
    result: { version: 3, state: 'CURRENT', draft: { savedByMe: true }, problems: { total: 0 } },
  },
  {
    ...{ what: 'wrong borders', why: 'a border crosses itself and another is no area' },
    status: 400,
    answer: invalid(
      {
        ...{ field: string('districts.0.outline'), reason: 'SELF_INTERSECTION' },
        ...{ districtId: uuid(DISTRICT), place: position },
      },
      {
        ...{ field: string('districts.1.outline'), reason: 'INVALID' },
        districtId: uuid(DISTRICT),
      },
    ),
    refusal: {
      kind: 'shapes',
      shapes: [
        { districtId: DISTRICT, kind: 'crosses', place: [30.5, 50.5] },
        { districtId: DISTRICT, kind: 'notArea' },
      ],
    },
  },
  {
    ...{ what: 'too many points', why: 'the boundaries have too many points', status: 400 },
    answer: invalid({ field: 'districts.points', reason: 'TOO_LONG' }),
    refusal: { kind: 'tooLarge' },
  },
  {
    ...{ what: 'too large a body', why: 'the boundaries are too large', status: 413 },
    ...{ answer: undefined, refusal: { kind: 'tooLarge' } },
  },
  {
    ...{ what: 'an old save', why: 'the draft of boundaries has changed', status: 409 },
    ...{ answer: { code: 'VERSION_CONFLICT' }, isConflict: true },
  },
  {
    ...{ what: 'a save on other districts', why: 'the published districts have changed' },
    ...{
      status: 409,
      answer: { code: 'CONFLICT', errors: [{ field: 'base', reason: 'INVALID' }] },
    },
    isConflict: true,
  },
];
test.each(saves)(
  'stage3-boundary-move AC-06 AC-07 AC-08 (the request and the answer) ADM-02 ADM-03 ADM-11: $what',
  async ({ why, result, refusal, isConflict: hasConflict, ...call }) => {
    browser.cookie = SESSION;
    expectRequest({
      ...{ ...call, method: 'PUT', path: `${inCity}/boundary-draft`, sent: moved },
      ...{ state: `${admin} and ${why}`, cookie: SESSION },
      run: (api: AdminApi) => api.saveBoundaryDraft(CITY, moved),
    });
    await pact.executeTest(async ({ url }) => {
      const answer = new AdminApi(url).saveBoundaryDraft(CITY, moved);
      if (result) {
        expect(await answer).toMatchObject(result);
        return;
      }
      const failure: unknown = await answer.catch((error: unknown) => error);
      expect(failure).toMatchObject({ status: call.status });
      if (refusal) expect(refusalOf(failure)).toEqual(refusal);
      expect(isConflict(failure)).toBe(hasConflict ?? false);
    });
  },
);

const ownPublication = (state: string, more: object = {}) => ({
  ...{ cityId: uuid(CITY), processAnswers: boolean(true), reportWaits: boolean(false) },
  publication: {
    ...{ id: uuid(UPDATE), state, confirmedAt: date, confirmedByMe: boolean(false) },
    ...{ waitingForImport: boolean(false), ...more },
  },
});
const toConfirm = { ...SEEN, releaseId: DISTRICT, newProblems: 1 };
const publicationOfCity = {
  ...{ method: 'GET', path: `${inCity}/boundary-draft/publication` },
  run: (api: AdminApi) => api.getBoundaryPublication(CITY),
};
const confirming = {
  ...{ method: 'POST', path: publicationOfCity.path, sent: toConfirm },
  run: (api: AdminApi) => api.publishBoundaryDraft(CITY, toConfirm),
};
test.each([
  {
    ...{ ...publicationOfCity, what: 'a city whose borders were never published', status: 200 },
    ...{ why: 'no borders were published and another job runs' },
    answer: {
      ...{ cityId: uuid(CITY), processAnswers: boolean(true), reportWaits: boolean(true) },
      otherJob: { cityId: uuid(CITY), name },
    },
    result: { reportWaits: true, otherJob: { cityId: CITY } },
  },
  {
    ...{ ...publicationOfCity, what: 'borders that wait for an import', status: 200 },
    ...{ why: 'the borders are being published' },
    answer: ownPublication('PUBLISHING', { waitingForImport: boolean(true) }),
    result: { publication: { state: 'PUBLISHING', waitingForImport: true } },
  },
  {
    ...{ ...publicationOfCity, what: 'published borders', status: 200 },
    ...{ why: 'the borders were published' },
    answer: ownPublication('PUBLISHED', { publishedAt: date, notDrawn: integer(1) }),
    result: { publication: { state: 'PUBLISHED', notDrawn: 1 } },
  },
  {
    ...{ ...publicationOfCity, what: 'borders that were not published', status: 200 },
    ...{ why: 'the borders were not published' },
    answer: ownPublication('FAILED', { failureCode: 'PREVENTED' }),
    result: { publication: { state: 'FAILED', failureCode: 'PREVENTED' } },
  },
  {
    ...{ ...confirming, what: 'confirming a draft', why: 'the draft can be published' },
    ...{ status: 202, answer: ownPublication('CONFIRMED', { confirmedByMe: boolean(true) }) },
    result: { publication: { state: 'CONFIRMED', confirmedByMe: true } },
  },
  {
    ...{ ...confirming, what: 'confirming an older draft', status: 409 },
    ...{ why: 'the draft of boundaries has changed', answer: { code: 'VERSION_CONFLICT' } },
  },
  {
    ...{ ...confirming, what: 'confirming a draft while a map job runs', status: 409 },
    why: 'another map job runs',
    answer: { code: 'CONFLICT', errors: [{ field: 'mapJob', reason: 'INVALID' }] },
  },
  {
    ...{ ...confirming, what: 'confirming a draft of a busy city', status: 503 },
    ...{ why: 'the city is held', answer: { code: 'SERVICE_UNAVAILABLE' } },
  },
])(
  'stage3-boundary-publish AC-01 AC-03 AC-04 AC-06 (the request and the answer) ADM-11: $what',
  async ({ why, ...call }) => {
    const result = 'result' in call ? call.result : undefined;
    browser.cookie = SESSION;
    expectRequest({ ...call, state: `${admin} and ${why}`, cookie: SESSION });
    await pact.executeTest(async ({ url }) => {
      const answer = call.run(new AdminApi(url));
      if (result) expect(await answer).toMatchObject(result);
      else await expect(answer).rejects.toMatchObject({ status: call.status });
    });
  },
);

test('stage3-boundary-publish AC-06 (the answer only) ADM-01 ADM-11: a map that cannot be updated because its borders are being published', async () => {
  browser.cookie = SESSION;
  expectRequest({
    ...{ ...reading, what: 'the map of a city whose borders are being published', cookie: SESSION },
    state: `${admin} and the map waits for its borders`,
    status: 200,
    answer: {
      ...{ cityId: uuid(CITY), cityName: name, enabled: boolean(true), hasSource: boolean(true) },
      ...{ processAnswers: boolean(true), bordersPublishing: true },
    },
  });
  await pact.executeTest(async ({ url }) => {
    expect(await reading.run(new AdminApi(url))).toMatchObject({ bordersPublishing: true });
  });
});

const confirmation = { reviewed: true };
const publishing = {
  ...{ method: 'POST', path: `${mapOfCity}/${UPDATE}/publish`, sent: confirmation },
  run: (api: AdminApi) => api.publishMapUpdate(CITY, UPDATE, confirmation),
};
const counting = {
  ...{ method: 'GET', path: `${mapOfCity}/${UPDATE}/effects` },
  run: (api: AdminApi) => api.getMapEffects(CITY, UPDATE),
};
const confirmed = { confirmedByMe: boolean(true), report };
test.each([
  {
    ...{ ...reading, what: 'a map that is being published', why: 'the map is being published' },
    ...{ status: 200, answer: mapUpdate('PUBLISHING', confirmed) },
    result: { update: { state: 'PUBLISHING', confirmedByMe: true } },
  },
  {
    ...{ ...reading, what: 'a published map', why: 'the map was published', status: 200 },
    answer: mapUpdate('PUBLISHED', { ...confirmed, publishedAt: date, notDrawn: integer(1) }),
    result: { update: { state: 'PUBLISHED', notDrawn: 1 } },
  },
  {
    ...{ ...publishing, what: 'confirming a report', why: 'the report was confirmed', status: 202 },
    ...{ answer: mapUpdate('CONFIRMED', confirmed), result: { update: { state: 'CONFIRMED' } } },
  },
  {
    ...{ ...publishing, what: 'a second confirmation', why: 'the map update is cancelled' },
    ...{ status: 409, answer: { code: 'CONFLICT' } },
  },
  {
    ...{ ...counting, what: 'the effects of a report', why: 'the report has effects', status: 200 },
    answer: {
      openOnHidden: integer(2),
      districts: eachLike({ name, openComplaints: integer(3) }),
    },
    result: { openOnHidden: 2, districts: [{ openComplaints: 3 }] },
  },
  {
    ...{ ...counting, what: 'the effects of an ended update', why: 'the map update is cancelled' },
    ...{ status: 409, answer: { code: 'CONFLICT' } },
  },
  {
    ...{ ...counting, what: 'effects that are not known', why: 'complaints cannot be counted' },
    ...{ status: 503, answer: { code: 'SERVICE_UNAVAILABLE' } },
  },
])(
  'stage3-map-publish AC-02 AC-04 AC-07 (the request and the answer) ADM-01 ADM-04: $what',
  async ({ why, ...call }) => {
    const result = 'result' in call ? call.result : undefined;
    browser.cookie = SESSION;
    expectRequest({ ...call, state: `${admin} and ${why}`, cookie: SESSION });
    await pact.executeTest(async ({ url }) => {
      const answer = call.run(new AdminApi(url));
      if (result) expect(await answer).toMatchObject(result);
      else await expect(answer).rejects.toMatchObject({ status: call.status, ...call.answer });
    });
  },
);

const wantedSource = { boundary: 'https://www.openstreetmap.org/relation/5', districtLevel: 10 };
const newCity: CreateCity = {
  ...{ name: { uk: 'Нове місто', en: 'New Town' }, timezone: 'Asia/Tokyo', defaultLanguage: 'en' },
  source: wantedSource,
};
const waitingCity = {
  ...{ ...adminCity, enabled: false, awaitsOpening: true, hasMap: false },
  source: { relationId: integer(5), districtLevel: integer(10) },
};
const notOpen = { awaitsOpening: true, hasMap: false, source: { relationId: 5 } };
const refusal = (field: string, reason = 'INVALID', code = 'CONFLICT') => ({
  ...{ code, errors: eachLike({ field, reason }) },
});
const refusedWith = (field: string, reason = 'INVALID', code = 'CONFLICT') => ({
  ...{ code, errors: [{ field, reason }] },
});
// A new district has no name of before.
const newDistrict = {
  ...{ name: name, marks: eachLike('NEW') },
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
const adding = { method: 'POST', path: '/admin/cities' };
const add = (city: CreateCity) => ({ sent: city, run: (api: AdminApi) => api.createCity(city) });
const editing = { method: 'PUT', path: inCity };
const edit = (change: ChangeCity) => ({
  ...{ sent: change, run: (api: AdminApi) => api.changeCity(CITY, change) },
});
const otherSource = { ...cityChange, source: { ...wantedSource, districtLevel: 9 } };
test.each([
  {
    ...{ ...adding, ...add(newCity), what: 'adding a city', why: 'the name is free' },
    ...{ status: 201, answer: waitingCity, result: notOpen },
  },
  {
    ...{ ...adding, what: 'adding a city from a wrong link', why: 'the new city is wrong' },
    ...add({ ...newCity, source: { ...wantedSource, boundary: 'map' } }),
    ...{ status: 400, answer: refusal('source.boundary', 'INVALID', 'VALIDATION_FAILED') },
    refused: refusedWith('source.boundary', 'INVALID', 'VALIDATION_FAILED'),
  },
  {
    ...{ ...adding, what: 'adding a city twice', why: 'another city has the boundary' },
    ...{ ...add(newCity), status: 409, answer: refusal('source.boundary', 'REUSED') },
    refused: refusedWith('source.boundary', 'REUSED'),
  },
  {
    ...{ method: 'GET', path: '/admin/cities', run: (api: AdminApi) => api.listAdminCities() },
    ...{ what: 'a city that is not open', why: 'a city is not open', status: 200 },
    ...{ answer: page(waitingCity), result: [notOpen] },
  },
  {
    ...{ ...editing, ...edit(otherSource), what: 'another source', why: 'a city is not open' },
    ...{ status: 200, answer: waitingCity, result: notOpen },
  },
  {
    ...{ ...editing, what: 'opening a city without a map', why: 'the city has no map' },
    ...{ ...edit({ ...cityChange, enabled: true }), status: 409, answer: refusal('enabled') },
    refused: refusedWith('enabled'),
  },
  {
    ...{ ...editing, ...edit(otherSource), what: 'another source during an update' },
    ...{ why: 'the map of a new city is being prepared', status: 409 },
    ...{ answer: refusal('mapUpdate'), refused: refusedWith('mapUpdate') },
  },
  {
    ...{ ...reading, what: 'the report of a first map', why: 'the city has its first report' },
    ...{ status: 200, answer: firstMap(name) },
    result: {
      update: { report: { sourceName: { en: 'Name' } }, warnings: [{ kind: 'FIRST_MAP' }] },
    },
  },
  {
    ...{ ...reading, what: 'a boundary without a name', why: 'the boundary has no name' },
    ...{
      status: 200,
      answer: firstMap(null),
      result: { update: { report: { sourceName: null } } },
    },
  },
])(
  'stage3-new-city AC-02 AC-03 AC-04 AC-05 AC-06 AC-07 (the request and the answer) ADM-01: $what',
  async ({ why, ...call }) => {
    browser.cookie = SESSION;
    const { result, refused } = { result: undefined, refused: undefined, ...call };
    expectRequest({ ...call, result, state: `${admin} and ${why}`, cookie: SESSION });
    await pact.executeTest(async ({ url }) => {
      const answer = call.run(new AdminApi(url));
      if (result) expect(await answer).toMatchObject(result);
      else await expect(answer).rejects.toMatchObject({ status: call.status, ...refused });
    });
  },
);

test.each([
  ['asking', 'a district of the city was edited', true, 204, undefined],
  ['taking it back', 'the edited district waits to follow', false, 204, undefined],
  ['too late', 'the edited district has changed', true, 409, 'VERSION_CONFLICT'],
  ['during a job', 'a district was edited and a map update runs', true, 409, 'CONFLICT'],
  [
    'in a busy city',
    'a district was edited and the city is held',
    true,
    503,
    'SERVICE_UNAVAILABLE',
  ],
] as const)(
  'stage3-district-follow AC-01 AC-03 AC-08 (the request and the answer) ADM-04: %s',
  async (what, why, follow, status, code) => {
    browser.cookie = SESSION;
    const sent = { follow, version: 3 };
    const run = (api: AdminApi) => api.followOpenStreetMap(CITY, DISTRICT, sent);
    expectRequest({
      ...{ what: `a district follows OpenStreetMap, ${what}`, state: `${admin} and ${why}` },
      ...{ method: 'PUT', path: `${inCity}/districts/${DISTRICT}/follow-osm`, sent, status, run },
      ...{ cookie: SESSION, answer: code && { code } },
    });
    await pact.executeTest(async ({ url }) => {
      const answer = run(new AdminApi(url));
      if (code) await expect(answer).rejects.toMatchObject({ status, code });
      else expect(await answer).toBeUndefined();
    });
  },
);
