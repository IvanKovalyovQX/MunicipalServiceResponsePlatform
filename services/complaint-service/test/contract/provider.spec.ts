import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  systemClock,
} from '@msrp/service-kit';
import { MessageProviderPact, Verifier } from '@pact-foundation/pact';
import type { EventType } from '@msrp/contracts/events';
import { keys } from 'media-service/test-harness';
import { afterAll, beforeAll, test } from 'vitest';
import {
  ANALYTICS_TOKEN,
  CATEGORY_TOKEN,
  CITY_A,
  content,
  DISTRICT,
  GATEWAY_TOKEN,
  Harness,
  KE,
  MAP_TOKEN,
  NOTIFICATION_TOKEN,
  O1,
  portalAdmin,
  resident,
  staff,
  UNIT,
  UNIT_E,
  type Actor,
  type Instance,
} from '../integration/harness.ts';
import { outboxStore } from '../../src/infrastructure/outbox.ts';
import { overdue } from '../integration/overdue-support.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  // The log is append-only and refers to complaints, whose IDs are changed here.
  await h.rows('ALTER TABLE complaint_log DROP CONSTRAINT complaint_log_complaint_id_fkey');
  await h.rows(
    'ALTER TABLE complaint_media DROP CONSTRAINT IF EXISTS complaint_media_complaint_id_fkey',
  );
});
afterAll(() => h.end());

/** The IDs of `api-gateway/test/contract/complaint.consumer.spec.ts`. */
interface Ids {
  readonly complaint: string;
  readonly object: string;
  readonly category: string;
  readonly file: string;
  readonly target: string;
  readonly district: string;
}
/** New ones for each interaction, so that no state is left over from the one before. */
let caller = resident();
let executor = staff();
let admin = portalAdmin();

function prepare(parameters: unknown): Ids {
  const ids = parameters as Ids;
  const known = h.geo.objects.get(O1);
  if (known) h.geo.objects.set(ids.object, { ...known, id: ids.object });
  const name = { uk: 'Дорожнє покриття', en: 'Road surfacing' };
  h.catalog.categories.set(ids.category, { cityId: CITY_A, name, enabled: true });
  caller = resident();
  admin = portalAdmin();
  return ids;
}
/** Submitted as usual. Only then its ID becomes the agreed one. */
async function complaintOf(author: Actor, { complaint, object, category }: Ids) {
  await h.rows('TRUNCATE complaint_media, complaint_subscriber');
  await h.rows('UPDATE complaint SET object_id = gen_random_uuid(), id = gen_random_uuid()');
  const photo = await h.photo(author);
  const wish = { objectId: object, categoryId: category };
  const id = await service.submitted(author, content([photo], wish));
  await h.rows('UPDATE complaint SET id = $2 WHERE id = $1', [id, complaint]);
  await h.rows('UPDATE complaint_media SET complaint_id = $2 WHERE complaint_id = $1', [
    ...[id, complaint],
  ]);
}

/** A complaint in the unit of the executor, and a category of another unit. */
async function waiting(parameters: unknown, author = resident()): Promise<Ids> {
  const ids = prepare(parameters);
  caller = author;
  executor = staff();
  const known = h.geo.objects.get(ids.object);
  if (known) h.geo.objects.set(ids.object, { ...known, districtId: ids.district });
  const name = { uk: 'Електрика', en: 'Electrical' };
  h.catalog.categories.set(ids.target, { cityId: CITY_A, name, enabled: true });
  h.catalog.districts.set(ids.district, { cityId: CITY_A, name });
  h.catalog.route(ids.category, ids.district, UNIT);
  h.catalog.route(ids.target, ids.district, UNIT_E);
  await complaintOf(author, ids);
  return ids;
}
/** Gives a file the agreed ID, in both services. */
async function rename(id: string, wanted: string) {
  await h.media.rows('DELETE FROM media WHERE id = $1', [wanted]);
  await h.media.rows('UPDATE media SET id = $2 WHERE id = $1', [id, wanted]);
  await h.rows('UPDATE complaint_media SET media_id = $2 WHERE media_id = $1', [id, wanted]);
}
const reportOf = async (id: string) => (await h.filesOf(id))[0]?.media_id ?? '';
const HIDE_TEXT = async (id: string) => ({ ...(await h.showAll(id)), text: 'HIDE' });
/** Resolved with one photo, by a caller of its own. */
async function closed(parameters: unknown) {
  const ids = await waiting(parameters, resident());
  const evidence = await h.closed(service, executor, ids.complaint, { comment: 'Repaired' });
  return { ...ids, evidence };
}
/** Who calls a staff route. The moderation section is for portal admins. */
let worker = executor;

const workerOf = (path: string) => (path.endsWith('/moderation') ? admin : worker);

test('complaint-service honours the api-gateway contract', { timeout: 60_000 }, async () => {
  const file = '../../../../pacts/api-gateway-complaint-service.json';
  await new Verifier({
    provider: 'complaint-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    // The contract holds examples: a real credential and identity are made for each request.
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = GATEWAY_TOKEN;
      if (req.headers[ASSERTION_HEADER]) {
        req.headers[ASSERTION_HEADER] = signAssertion(
          ...([
            req.path.includes('/staff/') ? workerOf(req.path) : caller,
            'complaint-service',
            keys.privateKey,
            systemClock,
          ] as const),
        );
      }
      next();
    },
    stateHandlers: {
      'a resident has a ready file': async (parameters) => {
        const { file: wanted } = prepare(parameters);
        await rename(await h.photo(caller), wanted);
      },
      'a complaint of the resident exists': async (parameters) => {
        const ids = prepare(parameters);
        await complaintOf(caller, ids);
      },
      'a complaint waits in the unit of the executor': async (parameters) => {
        const { complaint, file } = await waiting(parameters);
        await rename(await reportOf(complaint), file);
        worker = executor;
      },
      'a closed complaint of the resident exists': async (parameters) => {
        await closed(parameters);
      },
      'a decided complaint has evidence that can be hidden': async (parameters) => {
        const { complaint, file, evidence } = await closed(parameters);
        await h.decided(service, admin, complaint, await h.showAll(complaint));
        await rename(evidence, file);
      },
      'a reopened complaint of the resident exists': async (parameters) => {
        const { complaint } = await closed(parameters);
        await h.decided(service, admin, complaint, await HIDE_TEXT(complaint));
        // The agreed ID has a log already, in which the same reason would be a repeat.
        await h.reopened(service, caller, complaint, { reason: `Again ${randomUUID()}` });
        worker = admin;
      },
      'the resident follows a rejected complaint': async (parameters) => {
        const { complaint } = await waiting(parameters);
        const follower = resident();
        await service.subscribe(follower, complaint);
        const reject = { reason: 'DUPLICATE', comment: 'x' };
        await h.done(service, executor, complaint, 'reject', reject);
        caller = follower;
      },
      'the executor works on a complaint and has a ready file': async (parameters) => {
        const { complaint, file: wanted } = await waiting(parameters);
        await h.done(service, executor, complaint, 'take');
        await rename(await h.photo(executor), wanted);
        worker = executor;
      },
      'a complaint of somebody else exists': async (parameters) => {
        await complaintOf(resident(), prepare(parameters));
      },
    },
    logLevel: 'warn',
  }).verifyProvider();
});

/** The IDs of `notification-service/test/contract/complaint.consumer.spec.ts`. */
interface People {
  readonly complaint: string;
  readonly author: string;
  readonly follower: string;
}
/** A complaint with these people, on which the executor has not begun. */
async function followed(parameters: unknown): Promise<string> {
  const { complaint, author, follower } = parameters as People;
  const made = { object: randomUUID(), category: randomUUID(), file: randomUUID() };
  const ids: Ids = { complaint, ...made, target: randomUUID(), district: randomUUID() };
  const detail = { uk: 'під’їзд 2', en: 'entrance 2' };
  const known = h.geo.objects.get(O1);
  if (known) h.geo.objects.set(O1, { ...known, detail });
  await waiting(ids, { ...resident(), accountId: author });
  await service.subscribe({ ...resident(), accountId: follower }, complaint);
  return complaint;
}

test('stage1-emails D-01: complaint-service honours the notification contract', async () => {
  const file = '../../../../pacts/notification-service-complaint-service.json';
  await new Verifier({
    provider: 'complaint-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = NOTIFICATION_TOKEN;
      next();
    },
    stateHandlers: {
      'a closed complaint has a follower': async (parameters) => {
        await h.closed(service, executor, await followed(parameters));
      },
      'the closing of the complaint was undone': async (parameters) => {
        const id = await followed(parameters);
        await h.closed(service, executor, id);
        await h.reopened(service, caller, id, { reason: `Again ${randomUUID()}` });
      },
      'a rejected complaint has a follower': async (parameters) => {
        const reject = { reason: 'DUPLICATE', comment: 'x' };
        await h.done(service, executor, await followed(parameters), 'reject', reject);
      },
      'nobody follows the closed complaint': async (parameters) => {
        await h.closed(service, executor, await followed(parameters));
        await h.rows('TRUNCATE complaint_subscriber');
      },
    },
    logLevel: 'warn',
  }).verifyProvider();
}, 60_000);

test('stage1-admin-categories ADM-07: complaint-service honours the catalog contract', async () => {
  const file = '../../../../pacts/catalog-service-complaint-service.json';
  const idsOf = (parameters: unknown): Ids => ({
    ...(parameters as { category: string }),
    ...{ complaint: randomUUID(), object: randomUUID(), file: randomUUID() },
    ...{ target: randomUUID(), district: randomUUID() },
  });
  await new Verifier({
    provider: 'complaint-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = CATEGORY_TOKEN;
      next();
    },
    stateHandlers: {
      'a category has complaints': async (parameters) => {
        await waiting(idsOf(parameters));
      },
      'a category has no complaints': async (parameters) => {
        const { category } = idsOf(parameters);
        await h.rows(
          'UPDATE complaint SET category_id = gen_random_uuid() WHERE category_id = $1',
          [category],
        );
      },
    },
    logLevel: 'warn',
  }).verifyProvider();
}, 60_000);

test('stage3-map-publish AC-01 AC-07 (answers only) ADM-04: complaint-service honours the contract of geo-service', async () => {
  const file = '../../../../pacts/geo-service-complaint-service.json';
  await new Verifier({
    provider: 'complaint-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    requestFilter: (req, _res, next) => {
      if (req.headers[SERVICE_TOKEN_HEADER] !== 'wrong') {
        req.headers[SERVICE_TOKEN_HEADER] = MAP_TOKEN;
      }
      next();
    },
    stateHandlers: {
      'a city has open complaints': async (parameters) => {
        const { city } = parameters as { city: string };
        const id = await h.complaint(service, resident());
        await h.rows('UPDATE complaint SET city_id = $2 WHERE id = $1', [id, city]);
      },
      'nobody knows the city': async (parameters) => {
        const { city } = parameters as { city: string };
        await h.rows('UPDATE complaint SET city_id = gen_random_uuid() WHERE city_id = $1', [city]);
      },
      'the credential is wrong': () => Promise.resolve(),
    },
    logLevel: 'warn',
  }).verifyProvider();
}, 60_000);

test('stage2-facts D-15: complaint-service honours the analytics contract', async () => {
  const file = '../../../../pacts/analytics-service-complaint-service.json';
  await new Verifier({
    provider: 'complaint-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = ANALYTICS_TOKEN;
      next();
    },
    stateHandlers: {
      'one complaint was submitted': async () => {
        await h.rows('TRUNCATE outbox');
        await h.complaint(service, resident());
      },
    },
    logLevel: 'warn',
  }).verifyProvider();
}, 60_000);

/** The event of an action that has really been done, as the relay sends it. */
async function eventOf(
  type: EventType,
  action: (id: string) => Promise<unknown>,
  submit = () => h.complaint(service, resident()),
) {
  executor = staff();
  await action(await submit());
  const events: { readonly type: string }[] = [];
  await outboxStore(service.service.pool, h.clock).publishBatch(1_000, (event) => {
    events.push(event);
    return Promise.resolve();
  });
  const found = events.findLast((event) => event.type === type);
  if (!found) throw new Error('No event was stored');
  return found;
}
const submittedEvent = () => eventOf('complaint.created.v1', () => Promise.resolve());
const closedEvent = () => eventOf('complaint.closed.v1', (id) => h.closed(service, executor, id));
const rejectedEvent = () =>
  eventOf('complaint.rejected.v1', (id) =>
    h.done(service, executor, id, 'reject', { reason: 'DUPLICATE', comment: 'x' }),
  );

test('stage2-facts ANL-08: complaint-service publishes what the statistics need', async () => {
  const file = '../../../../pacts/analytics-service-complaint-service-events.json';
  await new MessageProviderPact({
    provider: 'complaint-service-events',
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    messageProviders: {
      'a submitted complaint': submittedEvent,
      'a closed complaint': closedEvent,
      'a rejected complaint': rejectedEvent,
      'a taken complaint': () =>
        eventOf('complaint.taken.v1', (id) => h.done(service, executor, id, 'take')),
      'a returned complaint': () =>
        eventOf('complaint.released.v1', async (id) => {
          await h.done(service, executor, id, 'take');
          await h.done(service, executor, id, 'release');
        }),
      'a transferred complaint': () =>
        eventOf('complaint.transferred.v1', (id) =>
          h.done(service, executor, id, 'transfer', {
            ...{ categoryId: KE, districtId: DISTRICT, comment: 'Electricity' },
          }),
        ),
      'a reopened complaint': () => {
        const author = resident();
        return eventOf(
          'complaint.reopened.v1',
          async (id) => {
            await h.closed(service, executor, id);
            await h.reopened(service, author, id);
          },
          () => h.complaint(service, author),
        );
      },
      'an overdue complaint': () =>
        eventOf(
          'complaint.overdue.v1',
          () => service.service.markOverdue(),
          () => overdue(h, service),
        ),
    },
    stateHandlers: { 'complaints are handled': () => Promise.resolve() },
    logLevel: 'warn',
  }).verify();
}, 60_000);

test('stage1-emails NOT-01 NOT-02 NOT-03: complaint-service publishes the agreed events', async () => {
  const file = '../../../../pacts/notification-service-complaint-service-events.json';
  await new MessageProviderPact({
    provider: 'complaint-service-events',
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    messageProviders: {
      'a submitted complaint': submittedEvent,
      'a closed complaint': closedEvent,
      'a rejected complaint': rejectedEvent,
    },
    stateHandlers: { 'complaints are handled': () => Promise.resolve() },
    logLevel: 'warn',
  }).verify();
}, 60_000);
