// Runs in the code of an earlier commit, see `old-code.ts`. It uses only what is there.
import { randomUUID } from 'node:crypto';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { ComplaintFixture } from 'complaint-service/test-fixture';
import pg from 'pg';
import { toChangeEvent } from '../../../../../services/complaint-service/src/application/change-event.ts';
import type { Change } from '../../../../../services/complaint-service/src/domain/transitions.ts';
import { inTransaction } from '../../../../../services/complaint-service/src/infrastructure/database.ts';
import { addEvent } from '../../../../../services/complaint-service/src/infrastructure/outbox.ts';
import { DATABASES } from '../../../src/domain/databases.ts';
import { DataD, MIGRATE, type Urls } from '../data-d.ts';

const setting = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};
const urls = Object.fromEntries(
  DATABASES.map((name) => [name, setting(`${name.toUpperCase()}_DATABASE_URL`)]),
) as Urls;
for (const name of DATABASES) await MIGRATE[name](urls[name]);

const s3 = new S3Client({
  ...{ endpoint: setting('S3_ENDPOINT'), region: setting('S3_REGION'), forcePathStyle: true },
  credentials: {
    accessKeyId: setting('S3_ACCESS_KEY'),
    secretAccessKey: setting('S3_SECRET_KEY'),
  },
});
const buckets = { media: setting('MEDIA_BUCKET'), tiles: setting('TILES_BUCKET') };
for (const Bucket of [...Object.values(buckets), setting('MEDIA_UPLOAD_BUCKET')]) {
  await s3.send(new CreateBucketCommand({ Bucket }));
}

const pool = new pg.Pool({ connectionString: urls.complaint, max: 2 });
// The test data of that commit wrote no events. The service did, by these functions.
type Work = (this: ComplaintFixture, ...args: unknown[]) => Promise<Change>;
const fixture = ComplaintFixture.prototype as unknown as { change: Work };
const { change } = fixture;
fixture.change = async function (...args) {
  const made = await change.apply(this, args);
  await inTransaction(pool, (client) =>
    addEvent(client, toChangeEvent(made), randomUUID(), made.log.createdAt),
  );
  return made;
};

const data = new DataD(urls, s3, buckets);
const { open, closed } = await data.fill(setting('TOTP_ENCRYPTION_KEY'));
const c2 = await data.submit(100_003, 'Taken');
const c4 = await data.submit(100_004, 'Closed twice');
const c5 = await data.submit(100_005, 'Rejected');
const [staff] = (await data.sql('identity', 'SELECT id FROM staff')) as { id: string }[];
const staffId = staff?.id ?? '';
// It attaches no files here.
const work = new ComplaintFixture({ pool, mediaUrl: 'http://127.0.0.1', mediaToken: 'none' });
await work.take(c2, { staffId });
await data.close(c4);
await work.reopen(c4, 'Not solved at all');
await data.close(c4);
await work.take(c5, { staffId });
await work.reject(c5, { staffId, reason: 'SPAM', comment: 'Not of the city' });

const { rows } = await pool.query<{ data: object; at: Date }>(
  `SELECT jsonb_build_object('complaintId', id, 'cityId', city_id, 'districtId', district_id,
     'categoryId', category_id, 'unitId', unit_id) AS data, created_at AS at FROM complaint`,
);
for (const row of rows) {
  const event = { type: 'complaint.created.v1', data: row.data } as Parameters<typeof addEvent>[1];
  await inTransaction(pool, (client) => addEvent(client, event, randomUUID(), row.at));
}
await pool.end();
s3.destroy();
console.log(JSON.stringify({ c1: open, c2, c3: closed, c4, c5 }));
