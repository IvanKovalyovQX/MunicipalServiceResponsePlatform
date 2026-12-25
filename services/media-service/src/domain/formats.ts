import type { MediaKind } from '@msrp/contracts';

export type Format = 'JPEG' | 'PNG' | 'WEBP' | 'HEIC' | 'MP4' | 'WEBM';

/** How much of a file `detectFormat` needs. */
export const HEAD_BYTES = 4096;

const text = (bytes: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...bytes.subarray(from, to));
const startsWith = (bytes: Uint8Array, ...expected: number[]) =>
  expected.every((byte, index) => bytes[index] === byte);

const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis'];
/** Files of old cameras have no `ftyp` and start with one of these. */
const QUICKTIME_ATOMS = ['moov', 'mdat', 'wide'];

function isoFormat(head: Uint8Array): Format | null {
  const length = new DataView(head.buffer, head.byteOffset).getUint32(0);
  const end = Math.min(length, head.length);
  const brands: string[] = [];
  // The second word is a version, not a brand.
  for (let at = 8; at + 4 <= end; at += 4) if (at !== 12) brands.push(text(head, at, at + 4));
  if (brands.some((brand) => HEIC_BRANDS.includes(brand))) return 'HEIC';
  // Other still pictures: AVIF, and HEIF with a coding that is not accepted.
  if (['avif', 'avis', 'mif1', 'msf1'].includes(brands[0] ?? '')) return null;
  return 'MP4';
}

/** CMP-03, DF-02: the content decides, never a name or a declared type. MOV counts as MP4. */
export function detectFormat(head: Uint8Array): Format | null {
  if (startsWith(head, 0xff, 0xd8, 0xff)) return 'JPEG';
  if (startsWith(head, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'PNG';
  if (text(head, 0, 4) === 'RIFF' && text(head, 8, 12) === 'WEBP') return 'WEBP';
  // Matroska has the same start. Only its WebM profile is accepted.
  if (startsWith(head, 0x1a, 0x45, 0xdf, 0xa3)) {
    return text(head, 0, 64).includes('webm') ? 'WEBM' : null;
  }
  const atom = text(head, 4, 8);
  if (atom === 'ftyp') return isoFormat(head);
  return QUICKTIME_ATOMS.includes(atom) ? 'MP4' : null;
}

export const kindOf = (format: Format): MediaKind =>
  format === 'MP4' || format === 'WEBM' ? 'VIDEO' : 'PHOTO';

export const VIDEO_CODECS = ['h264', 'hevc', 'vp8', 'vp9', 'av1'];
