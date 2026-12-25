import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  systemClock,
} from '@msrp/service-kit';
import { Verifier } from '@pact-foundation/pact';
import { keys } from 'media-service/test-harness';
import { afterAll, beforeAll, test } from 'vitest';
import {
  CITY_A,
  content,
  GATEWAY_TOKEN,
  Harness,
  O1,
  portalAdmin,
  resident,
  staff,
  UNIT,
  UNIT_E,
  type Actor,
  type Instance,
} from '../integration/harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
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
  // The log is append-only and refers to complaints, whose IDs are changed here.
  await h.rows('ALTER TABLE complaint_log DROP CONSTRAINT complaint_log_complaint_id_fkey');
  await h.rows(
    'ALTER TABLE complaint_media DROP CONSTRAINT IF EXISTS complaint_media_complaint_id_fkey',
  );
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
