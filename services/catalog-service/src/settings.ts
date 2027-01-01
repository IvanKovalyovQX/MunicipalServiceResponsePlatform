import { requireEnv } from '@msrp/service-kit';

function readSeconds(name: string, byDefault: number): number {
  const text = process.env[name];
  if (text === undefined || text === '') return byDefault;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1 || value > 3_600) {
    throw new Error(`${name} must be a whole number from 1 to 3600`);
  }
  return value;
}

/** DF-02: a change in geo-service is visible within two minutes. */
export const readSyncSettings = () => ({
  everySeconds: readSeconds('CATALOG_SYNC_SECONDS', 60),
  retrySeconds: readSeconds('CATALOG_SYNC_RETRY_SECONDS', 5),
});

/** Each caller has its own routes, which equal tokens would open to both. */
export function readTokens() {
  const gateway = requireEnv('CATALOG_GATEWAY_TOKEN');
  const identity = requireEnv('CATALOG_IDENTITY_TOKEN');
  const media = requireEnv('CATALOG_MEDIA_TOKEN');
  const complaint = requireEnv('CATALOG_COMPLAINT_TOKEN');
  const analytics = requireEnv('CATALOG_ANALYTICS_TOKEN');
  const notification = requireEnv('CATALOG_NOTIFICATION_TOKEN');
  if (new Set([gateway, identity, media, complaint, analytics, notification]).size < 6) {
    throw new Error(
      'CATALOG_GATEWAY_TOKEN, CATALOG_IDENTITY_TOKEN, CATALOG_MEDIA_TOKEN, ' +
        'CATALOG_COMPLAINT_TOKEN, CATALOG_ANALYTICS_TOKEN and CATALOG_NOTIFICATION_TOKEN must differ',
    );
  }
  return { gateway, identity, media, complaint, analytics, notification };
}

/** What geo-service expects from this service. Equal to none that this service accepts or sends. */
export function readGeoSettings() {
  const token = requireEnv('GEO_CATALOG_TOKEN');
  const others = [...Object.values(readTokens()), requireEnv('COMPLAINT_CATALOG_TOKEN')];
  if (others.includes(token)) {
    throw new Error(
      'GEO_CATALOG_TOKEN must differ from COMPLAINT_CATALOG_TOKEN and every CATALOG_*_TOKEN',
    );
  }
  return { url: requireEnv('GEO_SERVICE_URL'), token };
}

/** For the admin routes. The credential is what complaint-service expects from this service. */
export const readAdminSettings = () => ({
  complaintUrl: requireEnv('COMPLAINT_SERVICE_URL'),
  usageToken: requireEnv('COMPLAINT_CATALOG_TOKEN'),
  assertionPublicKey: requireEnv('ASSERTION_PUBLIC_KEY'),
});
