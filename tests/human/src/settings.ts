/* The settings of the programs that stay. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import type { Env } from 'backup/test/support/targets.ts';
import { REPOSITORY, url } from './system.ts';

export const PUBLIC_HOSTS = ['localhost'];
const NOT_A_LIMIT = /_PORT$|^TRUSTED_PROXY_HOPS$|^TOTP_KEY_ID$/;

/** Limits, job times and session times of a real system. The tests of the backup have others. */
export function realLimits(): Env {
  const example = parseEnv(readFileSync(join(REPOSITORY, '.env.example'), 'utf8'));
  return Object.fromEntries(
    Object.entries(example).filter(
      ([name, value]) => /^\d+$/.test(value ?? '') && !NOT_A_LIMIT.test(name),
    ),
  );
}

export type Web = Readonly<Record<'citizen' | 'portal' | 'admin' | 'storage' | 'google', number>>;
/** Known before anything starts, so that the first emails have the right links too. */
export const webSettings = ({ citizen, portal, admin }: Web): Env => ({
  ...{ CITIZEN_WEB_URL: url(citizen), SERVICE_PORTAL_URL: url(portal) },
  ...{ ADMIN_PANEL_URL: url(admin), ALLOWED_ORIGINS: `${url(citizen)},${url(portal)}` },
});

export interface Google {
  readonly port: number;
  readonly secret: string;
}
export const finalSettings = (made: Env, web: Web, google: Google): Env => ({
  ...{ ...made, ...realLimits(), ...webSettings(web) },
  S3_PUBLIC_ENDPOINT: url(web.storage),
  TILES_PUBLIC_URL: url(web.storage, `/${made.TILES_BUCKET}`),
  ...{ GOOGLE_ISSUER: url(web.google), GOOGLE_CLIENT_ID: 'msrp-try' },
  GOOGLE_CLIENT_SECRET: google.secret,
  GOOGLE_CALLBACK_URL: url(web.citizen, '/api/v1/auth/google/callback'),
});
export const buildSettings = ({ portal }: Web, cityId: string): Env => ({
  ...{ VITE_DEFAULT_CITY_ID: cityId, VITE_SERVICE_PORTAL_URL: url(portal) },
});
