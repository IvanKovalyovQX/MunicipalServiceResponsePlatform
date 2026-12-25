import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { photo, pngHeader, probe, tool, video, videoFrom } from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let listener: Server;
let address = '';
const requests: string[] = [];
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  listener = createServer((req, res) => {
    requests.push(req.url ?? '');
    res.end('SECRET-CONTENT');
  });
  await new Promise<void>((resolve) => listener.listen(0, resolve));
  const { port } = listener.address() as { port: number };
  address = `http://host.docker.internal:${port}/secret`;
});
afterAll(async () => {
  listener.close();
  await h.close();
});

/** Two short streams of different size after each other, as a raw stream in one container. */
async function growsTo8K(): Promise<Buffer> {
  const h264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-bsf:v', 'h264_mp4toannexb'];
  const plain = (size: string) => `color=c=gray:s=${size}:r=5:d=1,format=yuv420p`;
  await videoFrom('small.ts', plain('640x360'), ...h264, '-f', 'mpegts');
  await videoFrom('huge.ts', plain('7680x4320'), ...h264, '-f', 'mpegts');
  await tool('sh', '-c', 'cat small.ts huge.ts > both.ts');
  return videoFrom2('grows.mp4', '-i', 'both.ts', '-c', 'copy');
}
async function videoFrom2(name: string, ...args: string[]): Promise<Buffer> {
  await tool('ffmpeg', '-v', 'error', '-y', ...args, name);
  return Buffer.from(await tool('sh', '-c', `base64 -w0 ${name}`), 'base64');
}

/** An MP4 whose track says that its data is in another file. */
async function withReference(target: string): Promise<Buffer> {
  const bytes = await video({ name: 'reference.mov', seconds: 1 });
  const at = bytes.indexOf('url \0\0\0\x01', 0, 'latin1');
  if (at < 0) throw new Error('No data reference');
  // The flag "in this file" is taken away and a name put in; the boxes around it grow with it.
  const name = Buffer.from(`${target}\0`);
  const changed = Buffer.concat([
    bytes.subarray(0, at),
    Buffer.from('url \0\0\0\0', 'latin1'),
    name,
    bytes.subarray(at + 8),
  ]);
  for (const type of ['moov', 'trak', 'mdia', 'minf', 'dinf', 'dref']) {
    const box = changed.indexOf(type, 0, 'latin1') - 4;
    changed.writeUInt32BE(changed.readUInt32BE(box) + name.length, box);
  }
  changed.writeUInt32BE(changed.readUInt32BE(at - 4) + name.length, at - 4);
  return changed;
}

const playlist = () => Buffer.from(`#EXTM3U\n#EXTINF:1,\n${address}\n#EXT-X-ENDLIST\n`);
const list = () => Buffer.from(`ffconcat version 1.0\nfile '${address}'\nfile /etc/passwd\n`);
const svg = () =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xlink"><image x:href="${address}"/></svg>`,
  );
const manyStreams = async () => {
  const maps = Array.from({ length: 100 }, () => ['-map', '0:v']).flat();
  await video({ name: 'one.mp4', width: 64, height: 64, seconds: 1 });
  return videoFrom2('many.mp4', '-i', 'one.mp4', ...maps, '-c', 'copy');
};
const manyFrames = () =>
  videoFrom('frames.webp', 'testsrc=s=64x64:r=100:d=100', '-c:v', 'libwebp_anim', '-loop', '0');

test.each<[string, 'PHOTO' | 'VIDEO', () => Buffer | Promise<Buffer>, string[]]>([
  ['a decompression bomb', 'PHOTO', () => pngHeader(30_000, 30_000), ['FAILED TOO_LARGE']],
  [
    'a WebP with 10,000 pictures',
    'PHOTO',
    manyFrames,
    ['READY', 'FAILED DAMAGED', 'FAILED TOO_LARGE'],
  ],
  ['a video with 100 streams', 'VIDEO', manyStreams, ['READY', 'FAILED DAMAGED']],
  ['a video that grows to 8K', 'VIDEO', growsTo8K, ['FAILED TOO_LARGE']],
  [
    'an MP4 with data on the web',
    'VIDEO',
    () => withReference(address),
    ['READY', 'FAILED DAMAGED', 'FAILED UNSUPPORTED_FORMAT'],
  ],
  [
    'an MP4 with data in a local file',
    'VIDEO',
    () => withReference('file:///etc/passwd'),
    ['READY', 'FAILED DAMAGED', 'FAILED UNSUPPORTED_FORMAT'],
  ],
  ['a playlist', 'VIDEO', playlist, ['FAILED UNSUPPORTED_FORMAT']],
  ['a list of files', 'VIDEO', list, ['FAILED UNSUPPORTED_FORMAT']],
  ['an SVG', 'PHOTO', svg, ['FAILED UNSUPPORTED_FORMAT']],
])('AC-NFR-03 ROLE-02: %s', async (_name, kind, make, allowed) => {
  const actor = resident();
  const item = await service.process(actor, kind, await make());
  expect(allowed).toContain([item.status, item.reason].filter(Boolean).join(' '));
  expect(await h.row(item.id)).toMatchObject({ attempts: 1 });
  if (item.status === 'READY') {
    const { file, preview } = await service.result(actor, item.id);
    if (kind === 'VIDEO') expect((await probe(file)).streams).toHaveLength(1);
    for (const bytes of [file, preview]) {
      expect(bytes.toString('latin1')).not.toMatch(/SECRET-CONTENT|root:x/);
    }
  }
  expect(requests).toEqual([]);
});

test('AC-NFR-03: a body of 10 MB is refused, and everything still works afterwards', async () => {
  const actor = resident();
  const answer = await service.as(actor, 'POST', '/uploads', { kind: 'x'.repeat(10_000_000) });
  expect(answer.status).toBeGreaterThanOrEqual(400);
  expect(answer.status).toBeLessThan(500);
  expect((await service.process(actor, 'PHOTO', await photo('png'))).status).toBe('READY');
  // The listener itself does answer, so an empty list means that nobody asked.
  await fetch(address.replace('host.docker.internal', '127.0.0.1'));
  expect(requests).toEqual(['/secret']);
});
