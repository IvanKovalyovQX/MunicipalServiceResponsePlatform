import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { requireEnv } from '@msrp/service-kit';

const run = promisify(execFile);
/** Made once per test process and removed at its end. */
const PREFIX = 'msrp-media-files-';
const folder = join(tmpdir(), `${PREFIX}${process.pid}`);
const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
// Test runners often end their workers without an exit event, so the next one tidies up.
for (const name of readdirSync(tmpdir()).filter((known) => known.startsWith(PREFIX))) {
  if (!isRunning(Number(name.slice(PREFIX.length)))) {
    rmSync(join(tmpdir(), name), { recursive: true, force: true });
  }
}
mkdirSync(folder, { recursive: true });
process.on('exit', () => rmSync(folder, { recursive: true, force: true }));

export const RED = [180, 40, 40];
export const GREEN = [40, 160, 60];
export const BLUE = [40, 70, 180];
export const GREY = [200, 200, 200];

/** Tools of the product image, without a network. Used for own files and for results. */
export async function tool(...args: string[]): Promise<string> {
  const user = `${process.getuid?.() ?? 0}`;
  const { stdout } = await run(
    'docker',
    [
      ...['run', '--rm', '--network', 'none', '--user', user, '-v', `${folder}:/w`, '-w', '/w'],
      ...[requireEnv('MEDIA_TOOLS_IMAGE'), ...args],
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  return stdout;
}

const made = new Map<string, Promise<Buffer>>();
/** Makes a file with a tool, once. */
function make(name: string, ...args: string[]): Promise<Buffer> {
  let file = made.get(name);
  if (!file) {
    file = tool(...args).then(() => readFile(join(folder, name)));
    made.set(name, file);
  }
  return file;
}
const ffmpeg = (name: string, ...args: string[]) =>
  make(name, 'ffmpeg', '-v', 'error', '-y', ...args, name);

const hex = (color: readonly number[]) => `0x${Buffer.from(color).toString('hex')}`;
/** Red and green above blue and grey. */
export function quadrants(width: number, height: number, seconds = 1, rate = 1): string {
  const size = `${width / 2}x${height / 2}`;
  const parts = [RED, GREEN, BLUE, GREY].map(
    (color, index) => `color=c=${hex(color)}:s=${size}:r=${rate}:d=${seconds}[p${index}]`,
  );
  return `${parts.join(';')};[p0][p1]hstack[t];[p2][p3]hstack[b];[t][b]vstack,format=gbrp`;
}

export const photo = (extension: string, width = 800, height = 600) =>
  ffmpeg(
    `photo-${width}x${height}.${extension}`,
    ...['-filter_complex', quadrants(width, height), '-frames:v', '1'],
    ...(extension === 'jpg' ? ['-q:v', '2'] : []),
  );

/** One colour, also with odd sides, which the pattern above cannot have. */
export const plainPhoto = (width: number, height: number) => {
  const name = `plain-${width}x${height}.png`;
  return make(name, 'vips', 'black', name, String(width), String(height));
};

export interface VideoOptions {
  readonly name: string;
  readonly width?: number;
  readonly height?: number;
  readonly seconds?: number;
  readonly rate?: number;
  /** Another size for the finished picture, also an odd one. The pattern needs even sides. */
  readonly scaledTo?: readonly [number, number];
  readonly codec?: readonly string[];
  readonly extra?: readonly string[];
}
const H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'];
const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];

export function video({
  name,
  width = 640,
  height = 360,
  seconds = 2,
  rate = 10,
  codec = H264,
  scaledTo,
  extra = [],
}: VideoOptions): Promise<Buffer> {
  const scale = scaledTo ? `scale=${scaledTo.join(':')}:` : 'scale=';
  const picture =
    `${quadrants(width, height, seconds, rate)},` +
    `${scale}out_color_matrix=bt709:out_range=tv,setsar=1`;
  return ffmpeg(name, '-filter_complex', picture, ...codec, ...BT709, ...extra);
}

/** 10 s with sound, tags, a chapter, subtitles and cover art. */
export async function videoWithEverything(): Promise<Buffer> {
  await writeFile(
    join(folder, 'chapters.txt'),
    ';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=5000\ntitle=TestChapter\n',
  );
  await writeFile(join(folder, 'words.srt'), '1\n00:00:01,000 --> 00:00:03,000\nTestSubtitle\n');
  await photo('png');
  await video({ name: 'plain.mp4', width: 1920, height: 1080, seconds: 10 });
  return ffmpeg(
    'everything.mp4',
    ...['-i', 'plain.mp4', '-f', 'lavfi', '-i', 'sine=d=10', '-i', 'words.srt'],
    ...['-i', 'photo-800x600.png', '-i', 'chapters.txt', '-map_metadata', '4'],
    ...['-map', '0:v', '-map', '1:a', '-map', '2:s', '-map', '3:v'],
    ...['-c:v:0', 'copy', '-c:a', 'aac', '-c:s', 'mov_text', '-c:v:1', 'mjpeg'],
    ...['-disposition:v:1', 'attached_pic', '-metadata', 'location=+10.5000+020.5000/'],
    ...['-metadata', 'title=TestTitle', '-metadata', 'creation_time=2001-02-03T04:05:06Z'],
  );
}

/** Sound without any picture. */
export const sound = () => ffmpeg('sound.mp4', '-f', 'lavfi', '-i', 'sine=d=2');

export const fixture = (name: 'heic-tiled.heic' | 'mov-hdr.mov') =>
  readFile(new URL(`../fixtures/${name}`, import.meta.url));

// --- pictures with every kind of tag

const segment = (marker: number, data: Buffer) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
};

/** A small TIFF structure: orientation, camera, time, GPS and an embedded thumbnail. */
function exif(orientation: number, thumbnail: Buffer): Buffer {
  const le16 = (value: number) => Buffer.from([value & 255, value >> 8]);
  const le32 = (value: number) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32LE(value);
    return bytes;
  };
  const text = (value: string) => Buffer.from(`${value}\0`);
  const degrees = (whole: number) => Buffer.concat([whole, 1, 30, 1, 0, 1].map(le32));
  const directory = (start: number, tags: [number, number, number, Buffer][], next: number) => {
    let at = start + 2 + tags.length * 12 + 4;
    const extra: Buffer[] = [];
    const entries = tags.map(([tag, type, count, value]) => {
      const isLong = value.length > 4;
      const field = isLong ? le32(at) : Buffer.concat([value, Buffer.alloc(4 - value.length)]);
      if (isLong) {
        extra.push(value);
        at += value.length;
      }
      return Buffer.concat([le16(tag), le16(type), le32(count), field]);
    });
    return Buffer.concat([le16(tags.length), ...entries, le32(next), ...extra]);
  };
  const MAIN = 8;
  const GPS = 400;
  const SMALL = 600;
  const main = directory(
    MAIN,
    [
      [0x010f, 2, 8, text('TestCam')],
      [0x0112, 3, 1, le16(orientation)],
      [0x0131, 2, 9, text('TestSoft')],
      [0x0132, 2, 20, text('2001:02:03 04:05:06')],
      [0x013b, 2, 12, text('Test Author')],
      [0x8825, 4, 1, le32(GPS)],
    ],
    SMALL,
  );
  const gps = directory(
    GPS,
    [
      [1, 2, 2, text('N')],
      [2, 5, 3, degrees(10)],
      [3, 2, 2, text('E')],
      [4, 5, 3, degrees(20)],
    ],
    0,
  );
  const DATA = 700;
  const small = directory(
    SMALL,
    [
      [0x0201, 4, 1, le32(DATA)],
      [0x0202, 4, 1, le32(thumbnail.length)],
    ],
    0,
  );
  const body = Buffer.alloc(DATA + thumbnail.length);
  Buffer.from('II*\0\x08\0\0\0', 'latin1').copy(body);
  main.copy(body, MAIN);
  gps.copy(body, GPS);
  small.copy(body, SMALL);
  thumbnail.copy(body, DATA);
  return Buffer.concat([Buffer.from('Exif\0\0'), body]);
}

/** Text that must not be found in any result. */
export const MARKERS = [
  ...['TestCam', 'TestSoft', 'Test Author', 'TestComment', 'TestTitle', 'TestChapter'],
  ...['TestSubtitle', '2001:02:03', '2001-02-03', '10.5000', 'photoshop', 'xmpmeta', 'ICC_PROFILE'],
];

/** As a phone makes it, with a short video after the end of the picture (Motion Photo). */
export async function photoWithEverything(orientation = 6): Promise<Buffer> {
  await photo('png', 4000, 3000);
  const profiled = await make(
    'profiled.jpg',
    ...['vips', 'icc_transform', 'photo-4000x3000.png', 'profiled.jpg[Q=90]', 'p3'],
    ...['--input-profile', 'srgb'],
  );
  const thumbnail = await photo('jpg', 160, 120);
  const motion = await videoWithEverything();
  return Buffer.concat([
    profiled.subarray(0, 2),
    segment(0xe1, exif(orientation, thumbnail)),
    segment(
      0xe1,
      Buffer.from(
        'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/">Test Author</x:xmpmeta>',
      ),
    ),
    segment(
      0xed,
      Buffer.from(
        'Photoshop 3.0\x008BIM\x04\x04\0\0\0\0\0\x10\x1c\x02\x50\0\x0bTest Author',
        'latin1',
      ),
    ),
    segment(0xfe, Buffer.from('TestComment')),
    profiled.subarray(2),
    motion,
  ]);
}

/** The same tags in another format. */
export async function taggedPhoto(extension: 'jpg' | 'png' | 'webp'): Promise<Buffer> {
  const source = await photoWithEverything();
  if (extension === 'jpg') return source;
  await writeFile(join(folder, 'tagged.jpg'), source);
  const name = `tagged.${extension}`;
  return make(name, 'vips', 'copy', 'tagged.jpg', name);
}

const VP9 = ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8'];
export const taggedWebm = () =>
  video({
    ...{ name: 'tags.webm', codec: VP9 },
    extra: ['-metadata', 'title=TestTitle', '-metadata', 'location=+10.5000+020.5000/'],
  });

// --- sizes and harmful content

const MARK = ['MSRP-TEST-', 'SIGNATURE-7f3a'].join('');
/** Found by the scanner of the test environment anywhere in a file. */
export const testSignature = () => Buffer.from(MARK);
/** The standard test file, joined here so that no scanner reports this repository. */
export const eicar = () =>
  Buffer.from(
    ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR', '-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'].join(''),
  );

/** Bytes after the end of a JPEG are ignored by every reader. */
export const padJpeg = (jpeg: Buffer, size: number, end: Buffer = Buffer.alloc(0)) =>
  Buffer.concat([jpeg, randomBytes(size - jpeg.length - end.length), end]);

/** A box named `free` is ignored by every reader. */
export function padMp4(mp4: Buffer, size: number, end: Buffer = Buffer.alloc(0)): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(size - mp4.length);
  head.write('free', 4);
  return Buffer.concat([mp4, head, randomBytes(size - mp4.length - 8 - end.length), end]);
}

// --- reading results

/** Start, pixel tables and sizes: nothing that could describe the picture. */
const PLAIN = ['e0', 'db', 'c0', 'c2', 'c4', 'dd'];
/** Known texts, unusual segments and anything after the end. Empty for a clean JPEG. */
export function tagsOfJpeg(jpeg: Buffer): string[] {
  const { markers, afterEnd } = jpegParts(jpeg);
  const unusual = markers.filter((marker) => !PLAIN.includes(marker));
  return [...unusual, ...(afterEnd ? [`${afterEnd} bytes after the end`] : []), ...marksIn(jpeg)];
}
export const marksIn = (bytes: Buffer) => {
  const text = bytes.toString('latin1');
  return MARKERS.filter((marker) => text.includes(marker));
};

interface Stream {
  readonly codec_type: string;
  readonly [name: string]: unknown;
}
export async function probe(bytes: Buffer): Promise<{
  streams: Stream[];
  chapters: unknown[];
  format: { duration: string; tags?: object };
}> {
  const name = randomUUID();
  await writeFile(join(folder, name), bytes);
  const args = ['-v', 'error', '-show_streams', '-show_format', '-show_chapters', '-of', 'json'];
  return JSON.parse(await tool('ffprobe', ...args, name)) as Awaited<ReturnType<typeof probe>>;
}

export interface Picture {
  readonly width: number;
  readonly height: number;
  /** The colour at a place given as parts of the width and height. */
  at(x: number, y: number): readonly number[];
}

/** The first picture of a photo or video as plain colours. */
export async function picture(bytes: Buffer): Promise<Picture> {
  const name = randomUUID();
  await writeFile(join(folder, name), bytes);
  const args = ['-v', 'error', '-y', '-i', name, '-frames:v', '1', '-pix_fmt', 'rgb24'];
  await tool('ffmpeg', ...args, '-f', 'image2', '-c:v', 'ppm', `${name}.ppm`);
  const file = await readFile(join(folder, `${name}.ppm`));
  const head = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(file.subarray(0, 40).toString('latin1'));
  const [width, height] = [Number(head?.[1]), Number(head?.[2])];
  const pixels = file.subarray(head?.[0].length);
  return {
    width,
    height,
    at(x, y) {
      const start = 3 * (Math.floor(y * height) * width + Math.floor(x * width));
      return [...pixels.subarray(start, start + 3)];
    },
  };
}

export const isNear = (one: readonly number[], other: readonly number[], allowed = 25) =>
  one.length === 3 &&
  one.every((value, index) => Math.abs(value - (other[index] ?? -999)) <= allowed);

/** Names of the segments of a JPEG and what follows its end. */
export function jpegParts(jpeg: Buffer): { markers: string[]; afterEnd: number } {
  const markers: string[] = [];
  let at = 2;
  while (at < jpeg.length && jpeg[at + 1] !== 0xda) {
    markers.push((jpeg[at + 1] ?? 0).toString(16));
    at += 2 + jpeg.readUInt16BE(at + 2);
  }
  return { markers, afterEnd: jpeg.length - (jpeg.indexOf(Buffer.from([0xff, 0xd9]), at) + 2) };
}

/** A video from any filter graph. */
export const videoFrom = (name: string, graph: string, ...args: string[]) =>
  ffmpeg(name, '-filter_complex', graph, ...args);

/** A PNG whose header claims a size, with almost no data behind it. */
export function pngHeader(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, check]);
  };
  const size = Buffer.alloc(13);
  size.writeUInt32BE(width);
  size.writeUInt32BE(height, 4);
  size.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', size),
    chunk('IDAT', deflateSync(Buffer.alloc(1000))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
