import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import {
  CreateBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { requireEnv } from '@msrp/service-kit';
import { cityTilesKey, districtTilesKey } from 'geo-service/tiles';
import type pg from 'pg';

const run = promisify(execFile);
const LAYERS = [
  { name: 'buildings', type: 'BUILDING' },
  { name: 'streets', type: 'STREET_SEGMENT' },
  { name: 'areas', type: 'AREA' },
] as const;

async function writeFeatures(
  db: pg.ClientBase,
  file: string,
  select: string,
  params: unknown[],
): Promise<void> {
  const { rows } = await db.query<{ feature: string }>(select, params);
  await writeFile(file, rows.map((row) => row.feature).join('\n'));
}

async function tippecanoe(dir: string, output: string, args: string[]): Promise<void> {
  const mount = ['run', '--rm', '--network', 'none', '-v', `${dir}:/data`, 'msrp-tippecanoe'];
  await run('docker', [...mount, 'tippecanoe', '-q', '--force', '-o', output, ...args], {
    maxBuffer: 16 * 1024 * 1024,
  });
}

/** Creates one archive for the city and one per district, and returns storage key → file. */
export async function buildTiles(
  db: pg.ClientBase,
  cityId: string,
  releaseId: string,
  dir: string,
): Promise<Map<string, string>> {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  for (const [layer, geometry] of [
    ['districts', 'boundary'],
    // One point inside each district, so a name is drawn once and not in every tile.
    ['district_labels', 'ST_PointOnSurface(boundary)'],
  ]) {
    await writeFeatures(
      db,
      `${dir}/${layer}.ndjson`,
      `SELECT json_build_object('type', 'Feature', 'geometry', ST_AsGeoJSON(${geometry}, 7)::json,
         'properties', json_build_object('id', id, 'name_uk', name ->> 'uk', 'name_en', name ->> 'en')
       )::text AS feature
       FROM district WHERE city_id = $1 AND status = 'ACTIVE'`,
      [cityId],
    );
  }
  await tippecanoe(dir, 'city.pmtiles', [
    '-Z7',
    '-z13',
    '-r1',
    '--no-simplification-of-shared-nodes',
    ...['-L', 'districts:districts.ndjson'],
    ...['-L', 'district_labels:district_labels.ndjson'],
  ]);
  const files = new Map([[cityTilesKey(cityId, releaseId), `${dir}/city.pmtiles`]]);

  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM district WHERE city_id = $1 AND status = 'ACTIVE' ORDER BY id`,
    [cityId],
  );
  for (const { id } of rows) {
    const layers: string[] = [];
    for (const { name, type } of LAYERS) {
      const file = `${id}-${name}.ndjson`;
      await writeFeatures(
        db,
        `${dir}/${file}`,
        `SELECT json_build_object('type', 'Feature', 'geometry', ST_AsGeoJSON(geometry, 7)::json,
           'properties', json_strip_nulls(json_build_object('id', id, 'address', address))
         )::text AS feature
         FROM geo_object WHERE district_id = $1 AND type = $2 AND status = 'ACTIVE'`,
        [id, type],
      );
      layers.push('-L', `${name}:${file}`);
    }
    // Overview zooms may drop or merge small objects. The highest zoom must keep every one,
    // because residents select objects there.
    await tippecanoe(dir, `${id}.pmtiles`, [
      '-Z10',
      '-z15',
      '--drop-densest-as-needed',
      '--no-tiny-polygon-reduction-at-maximum-zoom',
      ...layers,
    ]);
    files.set(districtTilesKey(cityId, releaseId, id), `${dir}/${id}.pmtiles`);
  }
  return files;
}

export async function uploadTiles(files: ReadonlyMap<string, string>): Promise<void> {
  const Bucket = requireEnv('TILES_BUCKET');
  const s3 = new S3Client({
    endpoint: requireEnv('S3_ENDPOINT'),
    region: requireEnv('S3_REGION'),
    forcePathStyle: true,
    credentials: {
      accessKeyId: requireEnv('S3_ACCESS_KEY'),
      secretAccessKey: requireEnv('S3_SECRET_KEY'),
    },
  });
  try {
    await s3.send(new CreateBucketCommand({ Bucket })).catch((error: unknown) => {
      if (!(error instanceof Error) || error.name !== 'BucketAlreadyOwnedByYou') throw error;
    });
    // Map tiles are public data. Complaint files will use a separate private bucket.
    const Policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: '*',
          Action: 's3:GetObject',
          Resource: `arn:aws:s3:::${Bucket}/*`,
        },
      ],
    });
    await s3.send(new PutBucketPolicyCommand({ Bucket, Policy }));
    for (const [Key, file] of files) {
      await s3.send(
        new PutObjectCommand({
          Bucket,
          Key,
          Body: await readFile(file),
          ContentType: 'application/vnd.pmtiles',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
    }
  } finally {
    s3.destroy();
  }
}
