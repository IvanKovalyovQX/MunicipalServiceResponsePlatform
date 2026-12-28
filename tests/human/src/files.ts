/* What browsers have really sent. The product deletes an original after its processing. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GetObjectCommand,
  ListObjectVersionsCommand,
  S3Client,
  type ListObjectVersionsCommandOutput,
} from '@aws-sdk/client-s3';
import type { Machine } from './machine.ts';
import { FOLDER, type Notes } from './system.ts';

export type Format = 'HEIC' | 'JPEG' | 'PNG' | 'WEBP' | 'MP4' | 'MOV' | 'WEBM' | 'unknown';

/** By the first bytes, never by the name. */
export function formatOf(bytes: Buffer): Format {
  const text = (from: number, to: number) => bytes.toString('latin1', from, to);
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'JPEG';
  if (text(1, 4) === 'PNG') return 'PNG';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'WEBP';
  if (bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return 'WEBM';
  if (text(4, 8) !== 'ftyp') return 'unknown';
  if (/^(heic|heix|heim|heis|mif1|msf1)/.test(text(8, 12))) return 'HEIC';
  return text(8, 12) === 'qt  ' ? 'MOV' : 'MP4';
}

export interface VideoFacts {
  readonly codec: string;
  readonly isHdr: boolean;
  readonly hasLocation: boolean;
}
interface Probed {
  readonly streams?: readonly {
    readonly codec_type?: string;
    readonly codec_name?: string;
    readonly color_transfer?: string;
    readonly tags?: object;
  }[];
  readonly format?: { readonly tags?: object };
}
export function videoFacts({ streams = [], format }: Probed): VideoFacts {
  const video = streams.find((it) => it.codec_type === 'video');
  const tags = [format?.tags, ...streams.map((it) => it.tags)].flatMap((it) =>
    Object.keys(it ?? {}),
  );
  return {
    codec: video?.codec_name ?? 'unknown',
    isHdr: ['arib-std-b67', 'smpte2084'].includes(video?.color_transfer ?? ''),
    hasLocation: tags.some((name) => /location|gps/i.test(name)),
  };
}

export interface Original {
  readonly at: Date;
  readonly bytes: Buffer;
}
/** One line without a name, a place or a picture. */
export async function lineOf(
  { at, bytes }: Original,
  tool: (...args: string[]) => Promise<string>,
) {
  const format = formatOf(bytes);
  const size = `${(bytes.length / 1024 / 1024).toFixed(2)} MB`;
  const parts = [at.toISOString(), format];
  let hasLocation: boolean;
  if (['MP4', 'MOV', 'WEBM'].includes(format)) {
    const args = ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', '/in/file'];
    const facts = videoFacts(JSON.parse(await tool('ffprobe', ...args)) as Probed);
    parts.push(facts.codec, facts.isHdr ? 'HDR' : 'not HDR');
    ({ hasLocation } = facts);
  } else {
    // Fails when the picture has no such field.
    hasLocation = /exif-ifd3-GPS(Latitude|Longitude)/.test(
      await tool('vipsheader', '-a', '/in/file'),
    );
  }
  return [...parts, size, `location ${hasLocation ? 'present' : 'absent'}`].join(' | ');
}

type Storage = NonNullable<Notes['system']>['storage'];
async function originals({ uploads: Bucket, endpoint, ...credentials }: Storage) {
  const s3 = new S3Client({
    ...{ endpoint, region: 'us-east-1', forcePathStyle: true },
    credentials,
  });
  try {
    const found: { at: Date; Key: string; VersionId: string }[] = [];
    let [KeyMarker, VersionIdMarker]: (string | undefined)[] = [];
    do {
      const page: ListObjectVersionsCommandOutput = await s3.send(
        new ListObjectVersionsCommand({ Bucket, KeyMarker, VersionIdMarker }),
      );
      for (const { Key, VersionId, LastModified } of page.Versions ?? []) {
        if (Key && VersionId) found.push({ at: LastModified ?? new Date(0), Key, VersionId });
      }
      [KeyMarker, VersionIdMarker] = [page.NextKeyMarker, page.NextVersionIdMarker];
    } while (KeyMarker);
    found.sort((one, other) => one.at.getTime() - other.at.getTime());
    const files: Original[] = [];
    for (const { at, ...it } of found) {
      const { Body } = await s3.send(new GetObjectCommand({ Bucket, ...it }));
      files.push({ at, bytes: Buffer.from((await Body?.transformToByteArray()) ?? []) });
    }
    return files;
  } finally {
    s3.destroy();
  }
}

export async function listFiles(machine: Machine, storage: Storage, folder = FOLDER) {
  const lines: string[] = [];
  for (const original of await originals(storage)) {
    const place = join(folder, 'tmp', randomUUID());
    mkdirSync(place, { recursive: true });
    try {
      writeFileSync(join(place, 'file'), original.bytes);
      const limits = ['--rm', '--network', 'none', '--user', String(process.getuid?.() ?? 0)];
      const tool = (...args: string[]) =>
        machine.docker('run', ...limits, '-v', `${place}:/in:ro`, 'msrp-media-tools', ...args);
      lines.push(
        await lineOf(original, tool).catch(
          () => `${original.at.toISOString()} | ${formatOf(original.bytes)} | cannot be read`,
        ),
      );
    } finally {
      rmSync(place, { recursive: true, force: true });
    }
  }
  return lines;
}
