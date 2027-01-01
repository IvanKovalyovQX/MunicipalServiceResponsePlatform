import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { beforeEach, expect, test } from 'vitest';
import { PortalApi, type ActionBodies } from '../../src/api.ts';
import { actAsBrowser } from './browser.ts';

const { boolean, eachLike, integer, regex, string, uuid } = MatchersV3;
const ORIGIN = 'http://localhost:5174';
const SESSION = '__Host-msrp_staff=staff-session';
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const UNIT = '0d6f2f3e-52c5-5c0a-9d55-3f5a5b7a1c01';
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
const CATEGORY = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02';
const COMPLAINT = '2c1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b22';
const HOUSE = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';

const browser = actAsBrowser(ORIGIN);
beforeEach(() => {
  browser.cookie = SESSION;
});
const pact = new PactV3({
  consumer: 'service-portal',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

const json = { 'Content-Type': 'application/json' };
const unsafe = { Origin: ORIGIN, 'x-msrp-csrf': '1', Cookie: SESSION };
const jsonBody = { ...unsafe, 'Content-Type': 'application/json' };
const time = regex('^\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z$', '2026-12-25T12:00:00Z');
const name = { uk: string('Назва'), en: string('Name') };
const status = regex('^(OPEN|IN_PROGRESS|CLOSED|REJECTED)$', 'OPEN');
const link = { url: string('http://localhost:9000/media/file'), expiresAt: time };
const ok = (body: object) => ({ status: 200, headers: json, body });
const page = (item: object) => ok({ items: eachLike(item), nextCursor: null });

const item = {
  ...{ id: uuid(COMPLAINT), number: integer(100_001), version: integer(1), status },
  ...{ isPriority: boolean(false), category: { id: uuid(CATEGORY), name } },
  object: { type: string('BUILDING'), title: name, detail: null, districtName: name },
  ...{ districtId: uuid(DISTRICT), unit: { id: uuid(UNIT), name, active: boolean(true) } },
  ...{ assigned: regex('^(NONE|ME|OTHER)$', 'NONE'), createdAt: time, dueAt: time },
  ...{ timeZone: string('Europe/Kyiv'), cityId: uuid(CITY) },
};
const file = {
  ...{ id: uuid(FILE), kind: string('PHOTO'), status: string('READY') },
  ...{ isHidden: boolean(false), preview: link, file: link },
};
const card = {
  ...item,
  ...{ objectId: uuid(HOUSE), description: string('A pothole'), subscriberCount: integer(2) },
  moderationStatus: regex('^(PENDING|APPROVED|TEXT_HIDDEN)$', 'PENDING'),
  ...{ moderationVersion: integer(0), canModerate: boolean(false) },
  ...{ files: eachLike(file), evidence: [], earlierEvidence: [] },
  log: eachLike({
    ...{ at: time, action: string('submit'), actor: string('RESIDENT'), toStatus: status },
  }),
  actions: eachLike(regex('^(take|release|transfer|reject|close)$', 'take')),
  ...{ filesUnavailable: boolean(false), namesUnavailable: boolean(false) },
  unitsUnavailable: boolean(false),
};
const media = {
  ...{ id: uuid(FILE), kind: string('PHOTO'), size: integer(1000), attached: boolean(false) },
  status: regex('^(UPLOADING|PROCESSING|READY|FAILED)$', 'PROCESSING'),
};

test('AC-49 AC-50: lists complaints with filters', async () => {
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request for complaints with filters')
    .withRequest({
      method: 'GET',
      path: '/api/v1/staff/complaints',
      query: { status: 'OPEN', mine: 'true', cursor: 'next' },
      headers: { Cookie: SESSION },
    })
    .willRespondWith(
      ok({ items: eachLike(item), nextCursor: null, unitsUnavailable: boolean(false) }),
    );
  await pact.executeTest(async ({ url }) => {
    const found = await new PortalApi(url).listComplaints('status=OPEN&mine=true', 'next');
    expect(found).toMatchObject({ items: [{ id: COMPLAINT, version: 1 }], nextCursor: null });
  });
});

test('AC-50 DF-05 stage3-disabled-city AC-05 (contract only): lists what to filter by', async () => {
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request for the units of complaints')
    .withRequest({
      method: 'GET',
      path: '/api/v1/staff/complaints/units',
      query: { cityId: CITY },
      headers: { Cookie: SESSION },
    })
    .willRespondWith(
      ok({
        items: eachLike({
          ...{ id: uuid(UNIT), districtId: uuid(DISTRICT), name, active: boolean(true) },
        }),
        categories: eachLike({ id: uuid(), name, enabled: boolean(true) }),
        districts: eachLike({ id: uuid(DISTRICT), name }),
      }),
    );
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).listComplaintUnits(CITY)).toMatchObject({
      items: [{ id: UNIT }],
      categories: [{ enabled: true }],
      districts: [{ id: DISTRICT }],
    });
  });
});

test('AC-52: reads one complaint', async () => {
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request for the card of a complaint')
    .withRequest({
      method: 'GET',
      path: `/api/v1/staff/complaints/${COMPLAINT}`,
      headers: { Cookie: SESSION },
    })
    .willRespondWith(ok(card));
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).getComplaint(COMPLAINT)).toMatchObject({ actions: ['take'] });
  });
});

test('AC-52 AC-56: reads how a complaint ended', async () => {
  const ended = {
    ...{ status: regex('^(CLOSED|REJECTED)$', 'CLOSED'), closedAt: time },
    evidence: eachLike(file),
    earlierEvidence: eachLike({
      ...{ closedAt: time, closingComment: string('Done'), files: eachLike(file) },
    }),
    closingComment: string('Done'),
    rejection: { reason: { code: string('SPAM'), name }, comment: string('No') },
    assignee: { isMe: boolean(false), name: string('Petro Koval') },
  };
  pact
    .given('the complaint has ended')
    .uponReceiving('a request for the card of an ended complaint')
    .withRequest({
      method: 'GET',
      path: `/api/v1/staff/complaints/${COMPLAINT}`,
      headers: { Cookie: SESSION },
    })
    .willRespondWith(ok(ended));
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).getComplaint(COMPLAINT)).toMatchObject({
      ...{ evidence: [{ kind: 'PHOTO' }], rejection: { comment: 'No' }, closingComment: 'Done' },
    });
  });
});

const waiting = {
  ...{ id: uuid(COMPLAINT), number: integer(100_001), status, createdAt: time },
  ...{ category: { id: uuid(CATEGORY), name }, object: item.object, districtId: uuid(DISTRICT) },
  ...{ timeZone: string('Europe/Kyiv'), filesProcessing: boolean(false) },
};
test('stage1-moderation AC-43 PRV-04: lists what waits for moderation', async () => {
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request for complaints that wait for moderation')
    .withRequest({
      ...{ method: 'GET', path: '/api/v1/staff/moderation', query: { cursor: 'next' } },
      headers: { Cookie: SESSION },
    })
    .willRespondWith(page(waiting));
  await pact.executeTest(async ({ url }) => {
    const found = await new PortalApi(url).listModeration('next');
    expect(found).toMatchObject({ items: [{ id: COMPLAINT, filesProcessing: false }] });
  });
});

const decision = {
  ...{ moderationVersion: 0, text: 'SHOW' as const, comment: 'A face' },
  files: [{ id: FILE, hidden: true }],
};
const decide = {
  ...{ method: 'POST', path: `/api/v1/staff/complaints/${COMPLAINT}/moderation` },
  ...{ headers: jsonBody, body: decision },
};
test('AC-44 PRV-04: saves a decision', async () => {
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a decision about what the public sees')
    .withRequest(decide)
    .willRespondWith(ok({ id: uuid(COMPLAINT), moderationVersion: integer(1) }));
  await pact.executeTest(async ({ url }) => {
    const saved = await new PortalApi(url).moderate(COMPLAINT, decision);
    expect(saved).toEqual({ id: COMPLAINT, moderationVersion: 1 });
  });
});
test.each([
  ['the complaint has changed', 'VERSION_CONFLICT', []],
  [
    'a file of the resident is processing',
    'CONFLICT',
    [{ field: 'files', reason: 'FILE_PROCESSING' }],
  ],
] as const)('AC-45 AC-46: a decision is refused because %s', async (state, code, errors) => {
  const refusal = { code, ...(errors.length > 0 && { errors: [...errors] }) };
  pact
    .given(state)
    .uponReceiving(`a decision that is refused because ${state}`)
    .withRequest(decide)
    .willRespondWith({
      ...{ status: 409, headers: { 'Content-Type': 'application/problem+json' }, body: refusal },
    });
  await pact.executeTest(async ({ url }) => {
    const answer = new PortalApi(url).moderate(COMPLAINT, decision);
    await expect(answer).rejects.toMatchObject({ status: 409, ...refusal });
  });
});

const comment = 'A comment';
const bodies: ActionBodies = {
  take: { version: 1 },
  release: { version: 2, comment },
  transfer: { version: 1, categoryId: CATEGORY, districtId: DISTRICT, comment },
  reject: { version: 1, reason: 'DUPLICATE', comment },
  close: { version: 2, evidenceMediaIds: [FILE], comment },
};
const actions = Object.keys(bodies) as (keyof ActionBodies)[];
test.each(actions)('PRT-02: sends the action "%s"', async (action) => {
  const body = bodies[action];
  pact
    .given('staff can work on a complaint')
    .uponReceiving(`an action on a complaint: ${action}`)
    .withRequest({
      method: 'POST',
      path: `/api/v1/staff/complaints/${COMPLAINT}/${action}`,
      headers: jsonBody,
      body,
    })
    .willRespondWith(ok({ id: uuid(COMPLAINT), status, version: integer(2) }));
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).act(COMPLAINT, action, body)).toMatchObject({ version: 2 });
  });
});

test.each([
  ['the complaint has changed', 'release', 409, 'VERSION_CONFLICT', []],
  [
    'no unit handles the category in the district',
    'transfer',
    409,
    'CONFLICT',
    [{ field: 'districtId', reason: 'NO_DEPARTMENT' }],
  ],
  [
    'a file of the evidence is gone',
    'close',
    404,
    'NOT_FOUND',
    [{ field: 'evidenceMediaIds[0]', reason: 'FILE_UNAVAILABLE' }],
  ],
] as const)('AC-55 AC-57: is told that %s', async (state, action, code, problem, errors) => {
  const body = bodies[action];
  pact
    .given(state)
    .uponReceiving(`an action that is refused because ${state}`)
    .withRequest({
      method: 'POST',
      path: `/api/v1/staff/complaints/${COMPLAINT}/${action}`,
      headers: jsonBody,
      body,
    })
    .willRespondWith({
      status: code,
      headers: { 'Content-Type': 'application/problem+json' },
      body: { code: problem, ...(errors.length > 0 && { errors: [...errors] }) },
    });
  await pact.executeTest(async ({ url }) => {
    const answer = new PortalApi(url).act(COMPLAINT, action, body);
    await expect(answer).rejects.toMatchObject({
      ...{ status: code, code: problem },
      ...(errors.length > 0 && { errors }),
    });
  });
});

test('AC-58 B-13: uploads evidence without naming a city', async () => {
  const body = { kind: 'PHOTO' as const, size: 1000 };
  // The file field is also that of residents, and it always names the city.
  const request = { ...body, cityId: CITY };
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request to upload evidence')
    .withRequest({ method: 'POST', path: '/api/v1/staff/media/uploads', headers: jsonBody, body })
    .willRespondWith({
      status: 201,
      headers: json,
      body: {
        id: uuid(FILE),
        upload: { url: string('http://localhost:9000/uploads'), fields: { key: string('q/1') } },
        expiresAt: time,
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).createUpload(request)).toMatchObject({ id: FILE });
  });
});

test('AC-58 AC-59: completes, reads, lists and deletes files', async () => {
  const file = `/api/v1/staff/media/${FILE}`;
  pact
    .given('staff can work on a complaint')
    .uponReceiving('the end of an evidence upload')
    .withRequest({ method: 'POST', path: `${file}/complete`, headers: unsafe })
    .willRespondWith(ok(media));
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request for the state of a staff file')
    .withRequest({ method: 'GET', path: file, headers: { Cookie: SESSION } })
    .willRespondWith(ok(media));
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request for earlier staff files')
    .withRequest({ method: 'GET', path: '/api/v1/staff/media', headers: { Cookie: SESSION } })
    .willRespondWith(page({ ...media, cityId: uuid(CITY) }));
  pact
    .given('staff can work on a complaint')
    .uponReceiving('a request to delete a staff file')
    .withRequest({ method: 'DELETE', path: file, headers: unsafe })
    .willRespondWith({ status: 204 });
  await pact.executeTest(async ({ url }) => {
    const api = new PortalApi(url);
    expect(await api.completeUpload(FILE)).toMatchObject({ id: FILE });
    expect(await api.getMedia(FILE)).toMatchObject({ status: 'PROCESSING' });
    expect(await api.listMedia()).toMatchObject([{ id: FILE, cityId: CITY }]);
    await api.deleteMedia(FILE);
  });
});

const city = `/api/v1/cities/${CITY}`;
test('AC-56 AC-57 AC-58: reads what the forms choose from', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for categories from the portal')
    .withRequest({ method: 'GET', path: `${city}/categories` })
    .willRespondWith(page({ id: uuid(CATEGORY), name, enabled: boolean(true) }));
  pact
    .given('a published city exists')
    .uponReceiving('a request for rejection reasons')
    .withRequest({ method: 'GET', path: `${city}/rejection-reasons` })
    .willRespondWith(ok({ items: eachLike({ code: string('DUPLICATE'), name }) }));
  pact
    .given('a published city exists')
    .uponReceiving('a request for limits from the portal')
    .withRequest({ method: 'GET', path: `${city}/limits` })
    .willRespondWith(
      ok({
        ...{ maxPhotos: integer(5), maxPhotoBytes: integer(10_485_760) },
        ...{ maxVideos: integer(1), maxVideoBytes: integer(104_857_600) },
      }),
    );
  await pact.executeTest(async ({ url }) => {
    const api = new PortalApi(url);
    expect(await api.listCategories(CITY)).toMatchObject([{ enabled: true }]);
    expect(await api.listRejectionReasons(CITY)).toMatchObject([{ code: 'DUPLICATE' }]);
    expect(await api.getLimits(CITY)).toMatchObject({ maxPhotos: 5 });
  });
});

test('AC-52: reads the object and the districts for the map', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for districts from the portal')
    .withRequest({ method: 'GET', path: `${city}/districts` })
    .willRespondWith(page({ id: uuid(DISTRICT), name }));
  pact
    .given('the city has objects')
    .uponReceiving('a request for the object of a complaint')
    .withRequest({ method: 'GET', path: `/api/v1/objects/${HOUSE}` })
    .willRespondWith(ok({ id: uuid(HOUSE) }));
  await pact.executeTest(async ({ url }) => {
    const api = new PortalApi(url);
    expect(await api.listDistricts(CITY)).toMatchObject([{ id: DISTRICT }]);
    expect(await api.getObject(HOUSE)).toMatchObject({ id: HOUSE });
  });
});
