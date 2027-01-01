import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import {
  readPrivateKey,
  readPublicKey,
  requireEnv,
  requirePort,
  type Clock,
} from '@msrp/service-kit';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Context } from './application/context.ts';
import { createIdentityApp } from './app.ts';
import { STAFF_IDLE_MS } from './domain/session-policy.ts';
import { HttpCatalogDirectory } from './infrastructure/catalog-directory.ts';
import { openDatabase } from './infrastructure/database.ts';
import { HttpGeoDirectory } from './infrastructure/geo-directory.ts';
import {
  GOOGLE_ISSUER,
  GoogleProvider,
  type GoogleConfig,
} from './infrastructure/google-provider.ts';
import { OutboxRelay } from './infrastructure/outbox-relay.ts';
import { openRedis, RateLimiter, type RateLimits } from './infrastructure/rate-limiter.ts';
import { LinkTokens, TotpCipher } from './infrastructure/secrets.ts';

function requireCount(name: string): number {
  const value = Number(requireEnv(name));
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} is not a positive number`);
  return value;
}

export const readRateLimits = (): RateLimits => ({
  loginAccountMax: requireCount('RATE_LOGIN_ACCOUNT_MAX'),
  loginIpMax: requireCount('RATE_LOGIN_IP_MAX'),
  loginWindowSeconds: requireCount('RATE_LOGIN_WINDOW_SECONDS'),
  registerMax: requireCount('RATE_EMAIL_REGISTER_MAX'),
  recoveryMax: requireCount('RATE_EMAIL_RECOVERY_MAX'),
  staffRecoveryMax: requireCount('RATE_EMAIL_STAFF_RECOVERY_MAX'),
  accessRequestMax: requireCount('RATE_EMAIL_ACCESS_REQUEST_MAX'),
  emailWindowSeconds: requireCount('RATE_EMAIL_WINDOW_SECONDS'),
  publicIpMax: requireCount('RATE_PUBLIC_IP_MAX'),
  publicIpWindowSeconds: requireCount('RATE_PUBLIC_IP_WINDOW_SECONDS'),
});

export function readCommonPasswords(): ReadonlySet<string> {
  // From SecLists (MIT licence), Pwdb_top-1000000, entries of 12 characters and more.
  const file = new URL('infrastructure/common-passwords.txt', import.meta.url);
  return new Set(readFileSync(file, 'utf8').split('\n').filter(Boolean));
}

/** A warning longer than the idle limit would never go away. */
export function readSessionWarning(): number {
  const seconds = requireCount('STAFF_SESSION_WARNING_SECONDS');
  if (seconds * 1000 >= STAFF_IDLE_MS) {
    throw new Error('STAFF_SESSION_WARNING_SECONDS must be shorter than the idle limit');
  }
  return seconds;
}

/** Each caller has its own routes, which equal credentials would open to both. */
export function readTokens() {
  const gatewayToken = requireEnv('IDENTITY_GATEWAY_TOKEN');
  const notificationToken = requireEnv('IDENTITY_NOTIFICATION_TOKEN');
  const complaintToken = requireEnv('IDENTITY_COMPLAINT_TOKEN');
  if (new Set([gatewayToken, notificationToken, complaintToken]).size < 3) {
    throw new Error(
      'IDENTITY_GATEWAY_TOKEN, IDENTITY_NOTIFICATION_TOKEN and IDENTITY_COMPLAINT_TOKEN must differ',
    );
  }
  return { gatewayToken, notificationToken, complaintToken };
}

/** What this service shows to others. None of them opens anything else. */
export function readOutgoingTokens(own: ReturnType<typeof readTokens>) {
  const geoToken = requireEnv('GEO_IDENTITY_TOKEN');
  const catalogToken = requireEnv('CATALOG_IDENTITY_TOKEN');
  if ([...Object.values(own), catalogToken].includes(geoToken)) {
    throw new Error('GEO_IDENTITY_TOKEN must differ from every other token of identity-service');
  }
  return { geoToken, catalogToken };
}

/** Null when Google is not configured (DF-30). A half-configured one is an error. */
export function readGoogleConfig(allowLocalIssuer: boolean): GoogleConfig | null {
  if (!process.env.GOOGLE_CLIENT_ID) return null;
  const issuer = requireEnv('GOOGLE_ISSUER');
  const callbackUrl = requireEnv('GOOGLE_CALLBACK_URL');
  if (!allowLocalIssuer && (issuer !== GOOGLE_ISSUER || !callbackUrl.startsWith('https://'))) {
    throw new Error(`Only ${GOOGLE_ISSUER} with an https callback is allowed here`);
  }
  return {
    issuer,
    callbackUrl,
    clientId: requireEnv('GOOGLE_CLIENT_ID'),
    clientSecret: requireEnv('GOOGLE_CLIENT_SECRET'),
    allowHttp: allowLocalIssuer,
  };
}

export interface StartOptions {
  readonly clock: Clock;
  /** Only the development and test entry points allow the local Google stand-in. */
  readonly allowLocalIssuer: boolean;
}

export async function startIdentityService(options: StartOptions): Promise<NestExpressApplication> {
  const { clock } = options;
  const google = readGoogleConfig(options.allowLocalIssuer);
  const tokens = readTokens();
  const { geoToken, catalogToken } = readOutgoingTokens(tokens);
  const { db } = openDatabase(requireEnv('IDENTITY_DATABASE_URL'));
  const redis = openRedis(requireEnv('REDIS_URL'));
  const context: Context = {
    db,
    clock,
    limiter: new RateLimiter(redis, readRateLimits(), requireEnv('RATE_KEY_HMAC_KEY')),
    links: new LinkTokens(requireEnv('LINK_HMAC_KEY')),
    cipher: new TotpCipher(requireEnv('TOTP_ENCRYPTION_KEY'), requireEnv('TOTP_KEY_ID')),
    geo: new HttpGeoDirectory(requireEnv('GEO_SERVICE_URL'), geoToken),
    catalog: new HttpCatalogDirectory(requireEnv('CATALOG_SERVICE_URL'), catalogToken),
    commonPasswords: readCommonPasswords(),
    google: google && new GoogleProvider(google),
    citizenWebUrl: requireEnv('CITIZEN_WEB_URL'),
    servicePortalUrl: requireEnv('SERVICE_PORTAL_URL'),
    sessionWarningSeconds: readSessionWarning(),
  };
  const app = await createIdentityApp({
    context,
    ...tokens,
    assertionPrivateKey: readPrivateKey(requireEnv('ASSERTION_PRIVATE_KEY')),
    assertionPublicKey: readPublicKey(requireEnv('ASSERTION_PUBLIC_KEY')),
  });
  new OutboxRelay(db, requireEnv('RABBITMQ_URL'), clock).start();
  app.enableShutdownHooks();
  await app.listen(requirePort('IDENTITY_SERVICE_PORT'));
  return app;
}
