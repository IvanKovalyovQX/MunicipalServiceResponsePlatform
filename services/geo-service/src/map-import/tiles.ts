import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import {
  CreateBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { requireEnv } from '@msrp/service-kit';
import { cityTilesKey, districtTilesKey } from '../domain/map.ts';
import type pg from 'pg';
import { commandTool, type RunTool } from './containers.ts';
import { checkTiles, type TileObject } from './domain/tile-check.ts';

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

const tippecanoe = (tool: RunTool, dir: string, output: string, args: string[]) =>
  tool(dir, ['tippecanoe', '-q', '--force', '-o', output, ...args]);

interface DecodedFeature {
  readonly tippecanoe: { readonly layer: string };
  readonly properties: { readonly id: string; readonly area: number };
}

/** The objects of the zoom at which residents select them. */
export async function readTiles(
  dir: string,
  file: string,
  tool: RunTool = commandTool(),
): Promise<TileObject[]> {
  const zoom = ['-Z15', '-z15'];
  const lines = (await tool(dir, ['tippecanoe-decode', '-c', ...zoom, file])).split('\n');
  return lines
    .filter((line) => line.includes('"area"'))
    .map((line) => {
      const feature = JSON.parse(line.trim().replace(/,$/, '')) as DecodedFeature;
      return { layer: feature.tippecanoe.layer, ...feature.properties };
    });
}

/**
 * Creates one archive for the city and one per district, and returns storage key → file, with the number of objects
 * that are too small to be drawn.
 */
export async function buildTiles(
  db: pg.ClientBase,
  cityId: string,
  releaseId: string,
  dir: string,
  tool: RunTool = commandTool(),
): Promise<{ files: Map<string, string>; notDrawn: number }> {
  let notDrawn = 0;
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
  await tippecanoe(tool, dir, 'city.pmtiles', [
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
    if (given.length === 0) {
      // The tool refuses data without any geometry, and one such district would stop the whole map.
      // No map draws this layer.
      const file = `${id}-empty.ndjson`;
      await writeFeatures(
        db,
        `${dir}/${file}`,
        `SELECT json_build_object('type', 'Feature',
           'geometry', ST_AsGeoJSON(ST_PointOnSurface(boundary), 7)::json,
           'properties', json_build_object())::text AS feature
         FROM district WHERE id = $1`,
        [id],
      );
      layers.push('-L', `empty:${file}`);
    }
    // The first zoom must be below the one a phone opens the largest district at.
    // Overview zooms may drop or merge small objects. The highest zoom must keep every one,
    // because residents select objects there.
    await tippecanoe(tool, dir, `${id}.pmtiles`, [
      '-Z8',
      '-z15',
      '--drop-densest-as-needed',
      '--no-tiny-polygon-reduction-at-maximum-zoom',
      ...layers,
    ]);
    const { missing, mistaken } = checkTiles(given, await readTiles(dir, `${id}.pmtiles`, tool));
    if (mistaken.length > 0) {
      throw new Error(`The tiles of district ${id} mix up objects: ${mistaken.join(', ')}`);
    }
    notDrawn += missing.length;
    if (missing.length > 0) {
      console.warn(`Not on the map of district ${id}: ${missing.join(', ')}`);
    }
    files.set(districtTilesKey(cityId, releaseId, id), `${dir}/${id}.pmtiles`);
  }
  return { files, notDrawn };
}

export interface StorageSettings {
  readonly endpoint: string;
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}
export const openStorage = ({ endpoint, region, ...credentials }: StorageSettings) =>
  new S3Client({ endpoint, region, forcePathStyle: true, credentials });

/** Only puts objects, so a key that may do nothing else is enough. */
export async function putTiles(
  files: ReadonlyMap<string, string>,
  Bucket: string,
  send: (command: PutObjectCommand) => Promise<unknown>,
): Promise<void> {
  for (const [Key, file] of files) {
    await send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body: await readFile(file),
        ContentType: 'application/vnd.pmtiles',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }
}

type BucketCommand = CreateBucketCommand | PutBucketPolicyCommand | PutObjectCommand;

/** For the command: also makes the bucket, which everybody may read. */
export async function uploadTiles(
  files: ReadonlyMap<string, string>,
  given?: (command: BucketCommand) => Promise<unknown>,
): Promise<void> {
  const Bucket = requireEnv('TILES_BUCKET');
  const s3 = openStorage({
    endpoint: requireEnv('S3_ENDPOINT'),
    region: requireEnv('S3_REGION'),
    accessKeyId: requireEnv('S3_ACCESS_KEY'),
    secretAccessKey: requireEnv('S3_SECRET_KEY'),
  });
  // The client has one signature for each command.
  const send = given ?? ((command: BucketCommand) => s3.send(command as PutObjectCommand));
  try {
    await send(new CreateBucketCommand({ Bucket })).catch((error: unknown) => {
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
    await send(new PutBucketPolicyCommand({ Bucket, Policy }));
    await putTiles(files, Bucket, send);
  } finally {
    s3.destroy();
  }
}
