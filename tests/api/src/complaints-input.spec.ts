import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { PORTS, url } from '../stack/env.ts';
import { contentOf, newPhoto, stateOf } from './fixtures/complaints.ts';
import { ownRow } from './fixtures/media.ts';
import { CITY_A, signedInResident } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';

test('AC-03 CMP-09, ROLE-02: extra fields and wrong keys are refused, not ignored', async () => {
  const { visitor } = await signedInResident();
  const photo = await newPhoto(visitor);
  const body = await contentOf(visitor, { mediaIds: [photo] });
  const before = [await stateOf(visitor), (await ownRow(photo))?.complaint_id];
  const post = (data: object, headers: Record<string, string> = {}) =>
    visitor.call('POST', '/complaints', data, undefined, headers);
  const key = () => ({ 'idempotency-key': randomUUID() });

  const extras = {
    ...{ authorId: randomUUID(), cityId: CITY_A, districtId: randomUUID(), unitId: randomUUID() },
    ...{ status: 'CLOSED', number: 1 },
  };
  for (const [name, value] of Object.entries(extras)) {
    expect((await post({ ...body, [name]: value }, key())).status(), name).toBe(400);
  }
  expect((await post(body)).status()).toBe(400);
  expect((await post(body, { 'idempotency-key': 'abc' })).status()).toBe(400);

  // Two headers of one name, which no client library sends.
  const cookie = `__Host-msrp_resident=${await visitor.cookie('__Host-msrp_resident')}`;
  const twice = await new Promise((resolve, reject) => {
    const text = JSON.stringify(body);
    const sent = httpRequest(
      {
        ...{ host: 'localhost', port: PORTS.gateway, method: 'POST', path: '/api/v1/complaints' },
        headers: {
          ...{ cookie, origin: url('citizenWeb'), 'x-msrp-csrf': '1' },
          ...{ 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) },
          'idempotency-key': [randomUUID(), randomUUID()],
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    sent.on('error', reject);
    sent.end(text);
  });
  expect(twice).toBe(400);
  expect([await stateOf(visitor), (await ownRow(photo))?.complaint_id]).toEqual(before);
  // Nothing else was wrong with it.
  expect((await post(body, key())).status()).toBe(201);
});
