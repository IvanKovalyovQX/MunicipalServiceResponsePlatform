import { join } from 'node:path';
import type { MediaKind } from '@msrp/contracts';
import { RefusedError, type MediaProcessor, type ProcessorResult } from '../application/ports.ts';
import {
  isTooLarge,
  MAX_SECONDS,
  PHOTO_SIDE,
  PREVIEW_SIDE,
  videoResultSize,
} from '../domain/limits.ts';
import {
  readVideoFacts,
  refuseDecoded,
  refuseVideo,
  type Probed,
  type VideoFacts,
} from '../domain/video.ts';
import { isCutOff } from './cut-off.ts';
import { ToolError, type ContainerTools, type RunTool } from './container-tools.ts';

const INPUT = '/in/file';
/** Written as new files: nothing of the source is copied through, and no tag is kept. */
const JPEG = '[Q=85,keep=none,background=255]';

/** Only local files, and only the accepted formats: never a playlist or a list of files. */
const READ_ONLY_THESE = [
  ...['-protocol_whitelist', 'file'],
  ...['-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm'],
];
/**
 * For the conversion only. ffprobe opens a decoder for every stream and fails as a whole when one
 * is not listed, which would refuse each video with sound.
 */
const DECODE_ONLY_THESE = ['-codec_whitelist', 'h264,hevc,vp8,vp9,av1,libdav1d'];
/** A little over 4096×2160, because coded sizes are rounded up to whole blocks. */
const MAX_CODED_PIXELS = String(4096 * 2304);

/** HLG and PQ to ordinary BT.709. Scaled first, which is several times faster. */
const TONE_MAP = [
  'zscale=transfer=linear:npl=203',
  'format=gbrpf32le',
  'zscale=primaries=bt709',
  'tonemap=mobius:desat=0',
  'zscale=transfer=bt709:matrix=bt709:range=tv',
];

export function videoFilter({ shown, isHdr, framesPerSecond }: VideoFacts): string {
  const { width, height } = videoResultSize(shown);
  return [
    ...(framesPerSecond > 60 ? ['fps=60'] : []),
    `scale=${width}:${height}${isHdr ? '' : ':out_color_matrix=bt709:out_range=tv'}`,
    'setsar=1',
    ...(isHdr ? TONE_MAP : []),
    'format=yuv420p',
    // Says what the values already are, also for a source that did not say it.
    'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv',
  ].join(',');
}

/** The sizes that the decoder reported, when a stream changes its size on the way. */
function changedToTooLarge(log: string): boolean {
  if (/exceeds specified max pixel count|Picture size \d+x\d+ is invalid/.test(log)) return true;
  return [...log.matchAll(/parameters changed to [^\n]*?(\d+)x(\d+)/g)].some(([, width, height]) =>
    isTooLarge('VIDEO', { width: Number(width), height: Number(height) }),
  );
}

/** The container keeps running, so an error of a tool means that it cannot read the file. */
async function orDamaged<T>(work: Promise<T>): Promise<T> {
  return work.catch((error: unknown) => {
    throw error instanceof ToolError ? new RefusedError('DAMAGED') : error;
  });
}

async function convertPhoto(run: RunTool): Promise<void> {
  const size = async (field: string) =>
    Number((await orDamaged(run('vipsheader', '-f', field, INPUT))).stdout.trim());
  const [width, height] = [await size('width'), await size('height')];
  if (isTooLarge('PHOTO', { width, height })) throw new RefusedError('TOO_LARGE');
  await orDamaged(thumbnail(run, INPUT, '/out/file.jpg', PHOTO_SIDE));
  await thumbnail(run, '/out/file.jpg', '/out/preview.jpg', PREVIEW_SIDE);
}

/**
 * Turns the picture upright, converts its colours to sRGB and never enlarges it. With `warning`
 * a JPEG whose data is damaged is refused; extra bytes before its end are not a warning.
 */
const thumbnail = (run: RunTool, from: string, to: string, side: number) =>
  run(
    ...(['vips', 'thumbnail', from, `${to}${JPEG}`, String(side)] as const),
    ...['--size', 'down', '--export-profile', 'srgb', '--fail-on', 'warning'],
  );

async function probe(run: RunTool, path: string): Promise<VideoFacts | null> {
  const { stdout } = await run(
    'ffprobe',
    ...['-v', 'error', ...READ_ONLY_THESE],
    ...['-show_streams', '-show_format', '-of', 'json', path],
  );
  return readVideoFacts(JSON.parse(stdout) as Probed);
}

async function convertVideo(run: RunTool): Promise<void> {
  const facts = await orDamaged(probe(run, INPUT));
  const refusal = refuseVideo(facts);
  if (refusal || !facts) throw new RefusedError(refusal ?? 'UNSUPPORTED_FORMAT');

  const converted = await run(
    'ffmpeg',
    ...['-hide_banner', '-nostdin', '-nostats', '-loglevel', 'info', ...READ_ONLY_THESE],
    ...DECODE_ONLY_THESE,
    ...['-max_pixels', MAX_CODED_PIXELS, '-max_error_rate', '0.01', '-i', INPUT],
    ...['-map', `0:${facts.index}`, '-map_metadata', '-1', '-map_chapters', '-1'],
    ...['-vf', videoFilter(facts), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23'],
    ...['-maxrate', '8M', '-bufsize', '16M', '-threads', '4'],
    ...['-fflags', '+bitexact', '-flags:v', '+bitexact', '-write_tmcd', '0'],
    // Enough to see that a file is longer than its header says, but not to decode for hours.
    ...['-t', String(MAX_SECONDS + 1.5), '-movflags', '+faststart', '/out/file.mp4'],
  ).catch((error: unknown) => {
    if (!(error instanceof ToolError)) throw error;
    throw new RefusedError(changedToTooLarge(error.output) ? 'TOO_LARGE' : 'DAMAGED');
  });
  if (changedToTooLarge(converted.stderr)) throw new RefusedError('TOO_LARGE');

  const decoded = await orDamaged(probe(run, '/out/file.mp4'));
  const second = decoded ? refuseDecoded(facts.seconds, decoded.seconds ?? 0) : 'DAMAGED';
  if (second) throw new RefusedError(second);

  await run('ffmpeg', '-v', 'error', '-i', '/out/file.mp4', '-frames:v', '1', '/tmp/frame.png');
  await thumbnail(run, '/tmp/frame.png', '/out/preview.jpg', PREVIEW_SIDE);
}

/** Decides with the rules of the domain; everything that reads the file runs in the container. */
export class ContainerMediaProcessor implements MediaProcessor {
  constructor(private readonly tools: ContainerTools) {}

  async process(kind: MediaKind, folder: string, signal: AbortSignal): Promise<ProcessorResult> {
    const convert = kind === 'PHOTO' ? convertPhoto : convertVideo;
    if (kind === 'PHOTO' && (await isCutOff(join(folder, 'in', 'file')))) {
      throw new RefusedError('DAMAGED');
    }
    await this.tools.use(kind, folder, signal, convert);
    const out = join(folder, 'out');
    const preview = join(out, 'preview.jpg');
    return kind === 'PHOTO'
      ? { file: join(out, 'file.jpg'), preview, contentType: 'image/jpeg' }
      : { file: join(out, 'file.mp4'), preview, contentType: 'video/mp4' };
  }
}
