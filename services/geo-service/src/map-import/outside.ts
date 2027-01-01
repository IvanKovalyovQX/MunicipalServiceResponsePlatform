import { requireEnv } from '@msrp/service-kit';
import { checkImage, removeLeftovers, runDocker, type RunDocker } from './containers.ts';

/** Of the import process only. It may put objects into the bucket and nothing else. */
export const storageSettings = () => ({
  endpoint: requireEnv('S3_ENDPOINT'),
  region: requireEnv('S3_REGION'),
  accessKeyId: requireEnv('MAP_S3_ACCESS_KEY'),
  secretAccessKey: requireEnv('MAP_S3_SECRET_KEY'),
});

/** Everything outside the database that a publication needs, before anything is locked. */
export async function checkOutside(instance: string, run: RunDocker = runDocker): Promise<void> {
  storageSettings();
  requireEnv('TILES_BUCKET');
  await checkImage(run);
  await removeLeftovers(instance, run);
}
