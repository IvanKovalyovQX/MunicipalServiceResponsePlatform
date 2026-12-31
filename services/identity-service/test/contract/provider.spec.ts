import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MessageProviderPact, Verifier } from '@pact-foundation/pact';
import { desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, test } from 'vitest';
import { toEvent } from '../../src/infrastructure/outbox-relay.ts';
import {
  accessRequest,
  citizen,
  emailRequest,
  outbox,
  session,
  staff,
  staffRole,
} from '../../src/infrastructure/schema.ts';
import { sha256 } from '../../src/infrastructure/secrets.ts';
import { CITY_A, Harness, HOUR, newAddress, PASSWORD, unitOf } from '../integration/harness.ts';

/** Fixed values in `api-gateway/test/contract/identity.consumer.spec.ts`. */
const SESSION = 'contract-session';
const EMAIL = 'olena@example.test';

let h: Harness;
beforeAll(async () => {
  h = await Harness.create();
  await h.resident(EMAIL);
  const [account] = await h.context.db.select().from(citizen).where(eq(citizen.email, EMAIL));
  await h.context.db.insert(session).values({
    id: '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10',
    tokenHash: sha256(SESSION),
    accountId: account?.id ?? '',
    accountType: 'RESIDENT',
    createdAt: h.now,
    lastSeenAt: h.now,
    expiresAt: new Date(h.now.getTime() + HOUR),
  });
});
afterAll(() => h.close());

const pact = (name: string) =>
  fileURLToPath(new URL(`../../../../pacts/${name}.json`, import.meta.url));

async function assertion(): Promise<string> {
  const res = await fetch(`${h.url}/internal/sessions/introspect`, {
    method: 'POST',
    headers: { [SERVICE_TOKEN_HEADER]: h.tokens.gateway, 'content-type': 'application/json' },
    body: JSON.stringify({ token: SESSION, accountType: 'RESIDENT', audience: 'identity-service' }),
  });
  return ((await res.json()) as { assertion: string }).assertion;
}

const nothing = () => Promise.resolve();

test('identity-service honours the api-gateway contract', { timeout: 60_000 }, async () => {
  const signed = await assertion();
  await new Verifier({
    provider: 'identity-service',
    providerBaseUrl: h.url,
    pactUrls: [pact('api-gateway-identity-service')],
    // The contract holds example credentials: the real ones are made for each run.
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = h.tokens.gateway;
      if (req.headers[ASSERTION_HEADER]) req.headers[ASSERTION_HEADER] = signed;
      next();
    },
    stateHandlers: {
      'a resident session exists': nothing,
      'the session does not exist': nothing,
      'the resident exists': nothing,
    },
    logLevel: 'warn',
  }).verifyProvider();
});

test('identity-service honours the notification contract', { timeout: 60_000 }, async () => {
  const { db } = h.context;
  const confirmation = async (id: string, cancelledAt: Date | null) => {
    await db.delete(emailRequest).where(eq(emailRequest.id, id));
    await db.insert(emailRequest).values({
      id,
      kind: 'email-confirmation',
      accountType: 'RESIDENT',
      recipient: EMAIL,
      locale: 'uk',
      linkHours: 24,
      expiresAt: new Date(h.now.getTime() + 24 * HOUR),
      cancelledAt,
      createdAt: h.now,
    });
  };
  const idOf = (parameters: unknown) => (parameters as { id: string }).id;
  const controllerIn = async (parameters: unknown, status: 'ACTIVE' | 'BLOCKED') => {
    const { id, cityId } = parameters as { id: string; cityId: string };
    await db.delete(staffRole).where(eq(staffRole.staffId, id));
    await db.delete(staff).where(eq(staff.id, id));
    await db.insert(staff).values({
      ...{ id, email: newAddress(), name: 'Olena', passwordHash: 'not-used', status },
      ...{ locale: 'en', createdAt: h.now },
    });
    await db.insert(staffRole).values({ staffId: id, role: 'CONTROLLER', cityId });
  };
  await new Verifier({
    provider: 'identity-service',
    providerBaseUrl: h.url,
    pactUrls: [pact('notification-service-identity-service')],
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = h.tokens.notification;
      next();
    },
    stateHandlers: {
      'an email confirmation request can be sent': (params) => confirmation(idOf(params), null),
      'an email request is cancelled': (params) => confirmation(idOf(params), h.now),
      'the email request does not exist': async (params) => {
        await db.delete(emailRequest).where(eq(emailRequest.id, idOf(params)));
      },
      'an access request is rejected with a reason': async (params) => {
        const { id: decidedBy } = await h.staff('PORTAL_ADMIN');
        await db.insert(accessRequest).values({
          id: idOf(params),
          name: 'Petro',
          email: 'staff@example.test',
          cityId: CITY_A.city.id,
          role: 'EXECUTOR',
          unitIds: [unitOf(CITY_A).id],
          locale: 'en',
          status: 'REJECTED',
          reason: 'Unknown person',
          decidedBy,
          decidedAt: h.now,
          createdAt: h.now,
        });
      },
      'a resident with this ID exists': async (params) => {
        await db.insert(citizen).values({
          ...{ id: idOf(params), email: newAddress(), locale: 'en', createdAt: h.now },
        });
      },
      'the resident does not exist': async (params) => {
        await db.delete(citizen).where(eq(citizen.id, idOf(params)));
      },
      'the city has an active controller': (params) => controllerIn(params, 'ACTIVE'),
      'the person is not a controller of the city': (params) => controllerIn(params, 'BLOCKED'),
    },
    logLevel: 'warn',
  }).verifyProvider();
});

test(
  'LIF-10 D-08: identity-service honours the complaint-service contract',
  {
    timeout: 60_000,
  },
  async () => {
    await new Verifier({
      provider: 'identity-service',
      providerBaseUrl: h.url,
      pactUrls: [pact('complaint-service-identity-service')],
      requestFilter: (req, _res, next) => {
        req.headers[SERVICE_TOKEN_HEADER] = h.tokens.complaint;
        next();
      },
      stateHandlers: {
        'a staff member exists': async (params) => {
          await h.context.db.insert(staff).values({
            ...{ id: (params as { id: string }).id, email: newAddress(), name: 'Olena' },
            ...{ status: 'ACTIVE', locale: 'uk', createdAt: h.now },
          });
        },
      },
      logLevel: 'warn',
    }).verifyProvider();
  },
);

const newest = async () => {
  const [row] = await h.context.db.select().from(outbox).orderBy(desc(outbox.id)).limit(1);
  if (!row) throw new Error('No event was stored');
  return toEvent(row);
};

async function deletedAccount() {
  const email = await h.resident();
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  await browser.call('DELETE', '/me', undefined, 204);
  return newest();
}

test.each(['media-service', 'complaint-service'])(
  'stage1-media D-05, stage1-complaints PRV-07: %s learns about a deleted account',
  { timeout: 60_000 },
  async (consumer) => {
    await new MessageProviderPact({
      provider: 'identity-service-events',
      pactUrls: [pact(`${consumer}-identity-service-events`)],
      messageProviders: {
        'a deleted account': deletedAccount,
        'a changed access': async () => {
          const person = await h.staff('EXECUTOR');
          const admin = await h.signedIn(await h.staff('PORTAL_ADMIN'));
          await admin.post(`/staff/accounts/${person.id}/block`, {}, 200);
          const stored = await h.context.db.select().from(outbox).orderBy(desc(outbox.id)).limit(2);
          const changed = stored.find(({ type }) => type === 'staff.access-changed.v1');
          if (!changed) throw new Error('No event was stored');
          return toEvent(changed);
        },
      },
      stateHandlers: {
        'a resident has deleted the account': nothing,
        'a staff member has been blocked': nothing,
      },
      logLevel: 'warn',
    }).verify();
  },
);

test('identity-service publishes the agreed events', { timeout: 60_000 }, async () => {
  await new MessageProviderPact({
    provider: 'identity-service-events',
    pactUrls: [pact('notification-service-identity-service-events')],
    messageProviders: {
      'a deleted account': deletedAccount,
      'an email request': async () => {
        const body = { email: newAddress(), password: PASSWORD, locale: 'uk' };
        await h.browser().post('/auth/register', body, 202);
        return newest();
      },
      'an access decision': async () => {
        const email = newAddress();
        const cityId = CITY_A.city.id;
        const body = { name: 'Petro', email, cityId, role: 'CONTROLLER', locale: 'uk' };
        await h.browser().post('/staff/access-requests', body, 202);
        const approver = await h.signedIn(await h.staff('PORTAL_ADMIN'));
        const { id } = await h.pendingRequest(approver, email);
        const decision = { decision: 'REJECT' };
        await approver.post(`/staff/access-requests/${id}/decision`, decision, 200);
        return newest();
      },
    },
    stateHandlers: {
      'a resident has registered': nothing,
      'a resident has deleted the account': nothing,
      'an access request has been decided': nothing,
    },
    logLevel: 'warn',
  }).verify();
});
