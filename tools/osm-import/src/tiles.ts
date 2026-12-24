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
import { checkTiles, type TileObject } from './domain/tile-check.ts';

const run = promisify(execFile);
const LAYERS = [
  { name: 'buildings', type: 'BUILDING' },
  { name: 'streets', type: 'STREET_SEGMENT' },
  { name: 'areas', type: 'AREA' },
] as const;

/** Remains of a street beside a building can be thinner than the tiles can show. */
const DRAWN = `CASE WHEN ST_Area(geometry::geography) < 1
  THEN ST_Buffer(geometry::geography, 0.5)::geometry ELSE geometry END`;

async function writeFeatures(
  db: pg.ClientBase,
  file: string,
  select: string,
  params: unknown[],
): Promise<string[]> {
  const { rows } = await db.query<{ feature: string }>(select, params);
  await writeFile(file, rows.map((row) => row.feature).join('\n'));
  return rows.map((row) => row.feature);
}

async function inDocker(dir: string, args: string[]): Promise<string> {
  const mount = ['run', '--rm', '--network', 'none', '-v', `${dir}:/data`, 'msrp-tippecanoe'];
  const { stdout } = await run('docker', [...mount, ...args], { maxBuffer: 256 * 1024 * 1024 });
  return stdout;
}

const tippecanoe = (dir: string, output: string, args: string[]) =>
  inDocker(dir, ['tippecanoe', '-q', '--force', '-o', output, ...args]);

interface DecodedFeature {
  readonly tippecanoe: { readonly layer: string };
  readonly properties: { readonly id: string; readonly area: number };
}

/** The objects of the zoom at which residents select them. */
export async function readTiles(dir: string, file: string): Promise<TileObject[]> {
  const zoom = ['-Z15', '-z15'];
  const lines = (await inDocker(dir, ['tippecanoe-decode', '-c', ...zoom, file])).split('\n');
  return lines
    .filter((line) => line.includes('"area"'))
    .map((line) => {
      const feature = JSON.parse(line.trim().replace(/,$/, '')) as DecodedFeature;
      return { layer: feature.tippecanoe.layer, ...feature.properties };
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
    const given: TileObject[] = [];
    for (const { name, type } of LAYERS) {
      const file = `${id}-${name}.ndjson`;
      const features = await writeFeatures(
        db,
        `${dir}/${file}`,
        `SELECT json_build_object('type', 'Feature', 'geometry', ST_AsGeoJSON(${DRAWN}, 7)::json,
           'properties', json_build_object('id', id, 'area', round(ST_Area(geometry::geography)))
         )::text AS feature
         FROM geo_object WHERE district_id = $1 AND type = $2 AND status = 'ACTIVE'`,
        [id, type],
      );
      for (const feature of features) {
        const { properties } = JSON.parse(feature) as Pick<DecodedFeature, 'properties'>;
        given.push({ layer: name, ...properties });
      }
      layers.push('-L', `${name}:${file}`);
    }
    // The first zoom must be below the one a phone opens the largest district at.
    // Overview zooms may drop or merge small objects. The highest zoom must keep every one,
    // because residents select objects there.
    await tippecanoe(dir, `${id}.pmtiles`, [
      '-Z8',
      '-z15',
      '--drop-densest-as-needed',
      '--no-tiny-polygon-reduction-at-maximum-zoom',
      ...layers,
    ]);
    const { missing, mistaken } = checkTiles(given, await readTiles(dir, `${id}.pmtiles`));
    if (mistaken.length > 0) {
      throw new Error(`The tiles of district ${id} mix up objects: ${mistaken.join(', ')}`);
    }
    if (missing.length > 0) {
      console.warn(`Not on the map of district ${id}: ${missing.join(', ')}`);
    }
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
