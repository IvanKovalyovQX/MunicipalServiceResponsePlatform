import { requireEnv, requirePort } from '@msrp/service-kit';

function readSeconds(name: string, byDefault: number, most = 86_400): number {
  const text = process.env[name];
  if (text === undefined || text === '') return byDefault;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1 || value > most) {
    throw new Error(`${name} must be a whole number from 1 to ${most}`);
  }
  return value;
}

/** Technical times. The limits of files are settings of the city, in the catalog. */
export const readTimes = () => ({
  retrySeconds: readSeconds('MEDIA_RETRY_SECONDS', 30),
  leaseSeconds: readSeconds('MEDIA_LEASE_SECONDS', 60),
  sweepSeconds: readSeconds('MEDIA_SWEEP_SECONDS', 60),
  cleanupSeconds: readSeconds('MEDIA_CLEANUP_SECONDS', 3_600),
  timeoutSeconds: {
    PHOTO: readSeconds('MEDIA_PHOTO_TIMEOUT_SECONDS', 60),
    VIDEO: readSeconds('MEDIA_VIDEO_TIMEOUT_SECONDS', 1_200),
  },
});

/** Each caller has its own routes, which equal tokens would open to both. */
export function readTokens() {
  const gatewayToken = requireEnv('MEDIA_GATEWAY_TOKEN');
  const complaintToken = requireEnv('MEDIA_COMPLAINT_TOKEN');
  if (gatewayToken === complaintToken) {
    throw new Error('MEDIA_GATEWAY_TOKEN and MEDIA_COMPLAINT_TOKEN must differ');
  }
  return { gatewayToken, complaintToken };
}

/** Uploads are never linked and results are never deleted by their age, so they do not mix. */
export function readBuckets() {
  const uploadBucket = requireEnv('MEDIA_UPLOAD_BUCKET');
  const resultBucket = requireEnv('MEDIA_BUCKET');
  if (new Set([uploadBucket, resultBucket, process.env.TILES_BUCKET]).size < 3) {
    throw new Error('MEDIA_UPLOAD_BUCKET, MEDIA_BUCKET and TILES_BUCKET must differ');
  }
  return { uploadBucket, resultBucket };
}

export const readSettings = () => ({
  port: requirePort('MEDIA_SERVICE_PORT'),
  databaseUrl: requireEnv('MEDIA_DATABASE_URL'),
  rabbitUrl: requireEnv('RABBITMQ_URL'),
  catalogUrl: requireEnv('CATALOG_SERVICE_URL'),
  catalogToken: requireEnv('CATALOG_MEDIA_TOKEN'),
  assertionPublicKey: requireEnv('ASSERTION_PUBLIC_KEY'),
  toolsImage: requireEnv('MEDIA_TOOLS_IMAGE'),
  scanner: { host: requireEnv('CLAMAV_HOST'), port: requirePort('CLAMAV_PORT') },
  storage: {
    endpoint: requireEnv('S3_ENDPOINT'),
    publicEndpoint: requireEnv('S3_PUBLIC_ENDPOINT'),
    region: requireEnv('S3_REGION'),
    accessKeyId: requireEnv('S3_ACCESS_KEY'),
    secretAccessKey: requireEnv('S3_SECRET_KEY'),
    ...readBuckets(),
  },
  ...readTokens(),
  ...readTimes(),
});
export type Settings = ReturnType<typeof readSettings>;
