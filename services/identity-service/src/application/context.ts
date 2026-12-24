import type { Clock } from '@msrp/service-kit';
import type { Database } from '../infrastructure/database.ts';
import type { CatalogDirectory } from '../infrastructure/catalog-directory.ts';
import type { GeoDirectory } from '../infrastructure/geo-directory.ts';
import type { RateLimiter } from '../infrastructure/rate-limiter.ts';
import type { LinkTokens, TotpCipher } from '../infrastructure/secrets.ts';
import type { IdentityProvider } from './identity-provider.ts';

/** Everything the use cases need from outside. Built once, in `create-identity.ts`. */
export interface Context {
  readonly db: Database;
  readonly clock: Clock;
  readonly limiter: RateLimiter;
  readonly links: LinkTokens;
  readonly cipher: TotpCipher;
  readonly geo: GeoDirectory;
  readonly catalog: CatalogDirectory;
  readonly commonPasswords: ReadonlySet<string>;
  /** Null when Google sign-in is not configured. */
  readonly google: IdentityProvider | null;
  readonly citizenWebUrl: string;
  readonly servicePortalUrl: string;
  /** DF-33: how long before its end the portal warns about a staff session. */
  readonly sessionWarningSeconds: number;
}

export interface RequestInfo {
  readonly ip: string;
  readonly correlationId: string;
}
