import { resolve } from 'node:path';
import { requireEnv } from '@msrp/service-kit';
import type { ObjectCatalogOptions } from './infrastructure/postgres-object-catalog.ts';
import { SEARCH_LIMITS, type SearchLimits } from './domain/search-text.ts';

export interface GeoSettings extends ObjectCatalogOptions {
  readonly searchTimeoutMs: number;
  readonly searchLimits: SearchLimits;
}

function readNumber(name: string, byDefault: number, max: number): number {
  const text = process.env[name];
  if (text === undefined || text === '') return byDefault;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} must be a whole number from 1 to ${max}`);
  }
  return value;
}

/** Upper bounds follow the public contract, and the gateway, which waits 5 seconds. */
export const readSettings = (): GeoSettings => ({
  searchTimeoutMs: readNumber('SEARCH_TIMEOUT_MS', 2_000, 2_400),
  searchLimits: {
    minChars: readNumber('SEARCH_MIN_CHARS', SEARCH_LIMITS.minChars, 10),
    maxChars: readNumber('SEARCH_MAX_CHARS', SEARCH_LIMITS.maxChars, 150),
    maxWords: readNumber('SEARCH_MAX_WORDS', SEARCH_LIMITS.maxWords, 20),
  },
  nearbyRadiusMetres: readNumber('NEARBY_RADIUS_METRES', 100, 1_000),
  nearbyLimit: readNumber('NEARBY_LIMIT', 20, 20),
});

/** The import process. Each installation needs a folder of its own, because it is cleaned. */
export const readImportSettings = (defaultFolder: string) => ({
  // Docker takes a relative path for the name of a volume.
  folder: resolve(process.env.MAP_UPDATE_DIR || defaultFolder),
  pollMs: readNumber('MAP_UPDATE_POLL_SECONDS', 2, 30) * 1_000,
});

/** Each caller has its own routes, which equal credentials would open to both. */
export function readTokens() {
  const gatewayToken = requireEnv('GEO_GATEWAY_TOKEN');
  const callerTokens = {
    analytics: requireEnv('GEO_ANALYTICS_TOKEN'),
    identity: requireEnv('GEO_IDENTITY_TOKEN'),
    complaint: requireEnv('GEO_COMPLAINT_TOKEN'),
    catalog: requireEnv('GEO_CATALOG_TOKEN'),
  };
  if (new Set([gatewayToken, ...Object.values(callerTokens)]).size < 5) {
    throw new Error(
      'GEO_GATEWAY_TOKEN, GEO_ANALYTICS_TOKEN, GEO_IDENTITY_TOKEN, GEO_COMPLAINT_TOKEN ' +
        'and GEO_CATALOG_TOKEN must differ',
    );
  }
  return { gatewayToken, callerTokens };
}
