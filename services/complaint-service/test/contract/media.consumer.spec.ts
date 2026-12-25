import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpMedia } from '../../src/infrastructure/http-media.ts';

const { eachLike, integer, regex, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const COMPLAINT = '2c1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b22';
const OWNER = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const TOKEN = 'contract-example';
const LIMIT_MS = 5_000;
const pact = new PactV3({
  consumer: 'complaint-service',
  provider: 'media-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const post = (path: string, body: object) => ({
  method: 'POST',
  path: `/internal/media/${path}`,
  // The provider test replaces the example credential with a real one.
  headers: { [SERVICE_TOKEN_HEADER]: string(TOKEN), 'Content-Type': 'application/json' },
  body,
});
const json = { 'Content-Type': regex('application/json.*', 'application/json') };
const FREE = 'a ready file of a resident is not attached';
const ATTACHED = 'the file is attached to the complaint';
const parameters = { id: FILE, ownerId: OWNER, cityId: CITY, complaintId: COMPLAINT };
const facts = {
  ...{ id: string(FILE), kind: string('PHOTO'), status: string('READY') },
  ...{ ownerType: string('RESIDENT'), ownerId: uuid(OWNER), cityId: uuid(CITY) },
  size: integer(1000),
};
const wish = { complaintId: COMPLAINT, ownerId: OWNER, cityId: CITY };
const attachment = { ...wish, ownerType: 'RESIDENT', purpose: 'REPORT' };

test('CMP-03: asks about files, and unknown ones are left out', async () => {
  pact
    .given(FREE, parameters)
    .uponReceiving('a question about files')
    .withRequest(post('query', { mediaIds: [FILE, UNKNOWN] }))
    .willRespondWith({ status: 200, headers: json, body: { items: eachLike(facts) } });
  await pact.executeTest(async ({ url }) => {
    const found = await new HttpMedia(url, TOKEN).facts([FILE, UNKNOWN], LIMIT_MS);
    expect(found).toMatchObject([{ id: FILE, status: 'READY', ownerId: OWNER }]);
  });
});

test('CMP-03: attaches files to a new complaint', async () => {
  pact
    .given(FREE, parameters)
    .uponReceiving('files for a complaint')
    .withRequest(post('attachments', { ...attachment, mediaIds: [FILE] }))
    .willRespondWith({ status: 200, headers: json, body: { items: eachLike(facts) } });
  await pact.executeTest(async ({ url }) => {
    const media = new HttpMedia(url, TOKEN);
    expect(await media.attach({ ...wish, mediaIds: [FILE] }, LIMIT_MS)).toMatchObject([
      { id: FILE, status: 'READY' },
    ]);
  });
});

test('CMP-03: a refusal says which file it is about', async () => {
  pact
    .given(FREE, parameters)
    .uponReceiving('an unknown file for a complaint')
    .withRequest(post('attachments', { ...attachment, mediaIds: [FILE, UNKNOWN] }))
    .willRespondWith({
      status: 404,
      headers: {
        'Content-Type': regex('application/problem\\+json.*', 'application/problem+json'),
      },
      body: { code: 'NOT_FOUND', detail: 'mediaIds[1]' },
    });
  await pact.executeTest(async ({ url }) => {
    const media = new HttpMedia(url, TOKEN);
    expect(await media.attach({ ...wish, mediaIds: [FILE, UNKNOWN] }, LIMIT_MS)).toEqual({
      position: 1,
    });
  });
});

test('CMP-09: releases the files of a complaint that was not saved', async () => {
  pact
    .given(ATTACHED, parameters)
    .uponReceiving('a release of files')
    .withRequest(post('releases', { complaintId: COMPLAINT, purpose: 'REPORT', mediaIds: [FILE] }))
    .willRespondWith({ status: 204 });
  await pact.executeTest(async ({ url }) => {
    await expect(
      new HttpMedia(url, TOKEN).release(COMPLAINT, [FILE], LIMIT_MS),
    ).resolves.toBeUndefined();
  });
});

test('HIS-06 PRV-02: gets links to the files of a complaint', async () => {
  const link = {
    url: regex('https?://.+', 'http://localhost:9000/bucket/key'),
    expiresAt: regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-25T12:00:00.000Z'),
  };
  pact
    .given(ATTACHED, parameters)
    .uponReceiving('a request for links')
    .withRequest(post('links', { complaintId: COMPLAINT, mediaIds: [FILE] }))
    .willRespondWith({
      ...{ status: 200, headers: json },
      body: {
        items: eachLike({
          ...{ id: string(FILE), status: string('READY') },
          ...{ file: link, preview: link },
        }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    const links = await new HttpMedia(url, TOKEN).links(COMPLAINT, [FILE], LIMIT_MS);
    expect(links).toMatchObject([{ id: FILE, file: {}, preview: {} }]);
  });
});
