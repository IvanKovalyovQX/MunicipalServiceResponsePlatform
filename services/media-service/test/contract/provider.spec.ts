import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER, signAssertion } from '@msrp/service-kit';
import { MessageProviderPact, Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { outboxStore } from '../../src/infrastructure/outbox.ts';
import { LIMITS } from '../integration/catalog-stand-in.ts';
import { photo } from '../integration/files.ts';
import {
  executor,
  Harness,
  keys,
  resident,
  TOKENS,
  type Instance,
} from '../integration/harness.ts';

/** Fixed values in `api-gateway/test/contract/media.consumer.spec.ts`. */
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  h.catalog.cities.set(CITY, LIMITS);
  service = await h.instance();
});
afterAll(() => h.close());

const people = { resident: resident(), staff: executor(CITY) };
const ready = (side: keyof typeof people) => async () => {
  await h.rows('DELETE FROM media');
  const id = await h.seed(people[side]);
  await h.rows('UPDATE media SET id = $2 WHERE id = $1', [id, FILE]);
};

test('media-service honours the api-gateway contract', { timeout: 60_000 }, async () => {
  const file = '../../../../pacts/api-gateway-media-service.json';
  await new Verifier({
    provider: 'media-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    // The contract holds examples: a real credential and identity are made for each request.
    requestFilter: (req, _res, next) => {
      const side = req.path.includes('/staff/') ? 'staff' : 'resident';
      req.headers[SERVICE_TOKEN_HEADER] = TOKENS.gateway;
      const key = keys.privateKey;
      req.headers[ASSERTION_HEADER] = signAssertion(people[side], 'media-service', key, h.clock);
      next();
    },
    stateHandlers: {
      'the city accepts files': () => Promise.resolve(),
      'a ready file of the resident exists': ready('resident'),
      'a ready file of the staff exists': ready('staff'),
    },
    logLevel: 'warn',
  }).verifyProvider();
});

interface OfComplaint {
  /** Residents own reports, and staff own evidence. */
  readonly ownerType?: 'STAFF';
  readonly id: string;
  readonly ownerId: string;
  readonly cityId: string;
  readonly complaintId: string;
}
async function freeFile(parameters: unknown): Promise<OfComplaint> {
  const wanted = parameters as OfComplaint;
  await h.rows('DELETE FROM media');
  const person = wanted.ownerType === 'STAFF' ? people.staff : people.resident;
  const owner = { ...person, accountId: wanted.ownerId };
  const id = await h.seed(owner, { cityId: wanted.cityId });
  await h.rows('UPDATE media SET id = $2 WHERE id = $1', [id, wanted.id]);
  return wanted;
}

async function attached(parameters: unknown): Promise<void> {
  const { id, ownerId, complaintId, cityId, ownerType } = await freeFile(parameters);
  const purpose = ownerType
    ? { ownerType, purpose: 'EVIDENCE', resolutionNo: 1 }
    : { ownerType: 'RESIDENT', purpose: 'REPORT' };
  const response = await fetch(`${service.url}/internal/media/attachments`, {
    method: 'POST',
    headers: { [SERVICE_TOKEN_HEADER]: TOKENS.complaint, 'content-type': 'application/json' },
    body: JSON.stringify({ complaintId, ownerId, cityId, ...purpose, mediaIds: [id] }),
  });
  if (response.status !== 200) throw new Error(`Not attached: ${response.status}`);
}

test('media-service honours the complaint-service contract', { timeout: 60_000 }, async () => {
  const file = '../../../../pacts/complaint-service-media-service.json';
  await new Verifier({
    provider: 'media-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = TOKENS.complaint;
      next();
    },
    stateHandlers: {
      'a ready file of a resident is not attached': async (parameters) => {
        await freeFile(parameters);
      },
      'the file is attached to the complaint': attached,
      'a ready file of an executor is not attached': async (parameters) => {
        await freeFile(parameters);
      },
      'the file is attached to a closing': attached,
    },
    logLevel: 'warn',
  }).verifyProvider();
});

/** The event of a file that has really been processed, as the relay sends it. */
const eventOf = async (bytes: Buffer): Promise<unknown> => {
  await h.rows('DELETE FROM outbox');
  await service.process(people.resident, 'PHOTO', bytes);
  const events: unknown[] = [];
  await outboxStore(service.service.pool, h.clock).publishBatch(10, (event) => {
    events.push(event);
    return Promise.resolve();
  });
  if (events.length !== 1) throw new Error(`${events.length} events instead of one`);
  return events[0];
};

test('media-service publishes the agreed events', { timeout: 60_000 }, async () => {
  const file = '../../../../pacts/complaint-service-media-service-events.json';
  await new MessageProviderPact({
    provider: 'media-service-events',
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    messageProviders: {
      'a ready file': async () => eventOf(await photo('jpg')),
      'a failed file': () => eventOf(Buffer.from('not a photo')),
    },
    stateHandlers: { 'files have been processed': () => Promise.resolve() },
    logLevel: 'warn',
  }).verify();
});
