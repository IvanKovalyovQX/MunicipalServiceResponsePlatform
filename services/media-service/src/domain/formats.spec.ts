import { expect, test } from 'vitest';
import { detectFormat, kindOf } from './formats.ts';

const bytes = (text: string) => new Uint8Array(Buffer.from(text, 'latin1'));
const ftyp = (...brands: string[]) => {
  const [major = '', ...compatible] = brands;
  const body = Buffer.from(`ftyp${major}\0\0\0\0${compatible.join('')}`, 'latin1');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length + 4);
  return new Uint8Array(Buffer.concat([length, body, Buffer.from('....moov')]));
};

test.each([
  ['JPEG', bytes('\xff\xd8\xff\xe0'), 'JPEG', 'PHOTO'],
  ['PNG', bytes('\x89PNG\r\n\x1a\n'), 'PNG', 'PHOTO'],
  ['WebP', bytes('RIFF\0\0\0\0WEBPVP8 '), 'WEBP', 'PHOTO'],
  ['HEIC', ftyp('heic', 'mif1', 'heic'), 'HEIC', 'PHOTO'],
  ['HEIC with a general main brand', ftyp('mif1', 'mif1', 'heic'), 'HEIC', 'PHOTO'],
  ['MP4', ftyp('isom', 'isom', 'avc1'), 'MP4', 'VIDEO'],
  ['MOV', ftyp('qt  '), 'MP4', 'VIDEO'],
  ['old MOV', bytes('\0\0\0\x08wide'), 'MP4', 'VIDEO'],
  ['WebM', bytes('\x1a\x45\xdf\xa3\x01\0\0\0\x42\x82\x84webm'), 'WEBM', 'VIDEO'],
])('AC-16 CMP-03: %s is recognised by its content', (_name, head, format, kind) => {
  expect(detectFormat(head)).toBe(format);
  expect(kindOf(format as 'JPEG')).toBe(kind);
});

test.each([
  ['nothing', bytes('')],
  ['one byte', bytes('\xff')],
  ['a GIF', bytes('GIF89a')],
  ['an AVIF', ftyp('avif', 'avif', 'mif1')],
  ['a PDF', bytes('%PDF-1.7')],
  ['a ZIP', bytes('PK\x03\x04')],
  ['an SVG', bytes('<svg xmlns=')],
  ['a playlist', bytes('#EXTM3U\n')],
  ['a list of files', bytes("ffconcat version 1.0\nfile 'a'")],
  ['Matroska that is not WebM', bytes('\x1a\x45\xdf\xa3\x01\0\0\0\x42\x82\x88matroska')],
  ['another RIFF file', bytes('RIFF\0\0\0\0WAVEfmt ')],
])('AC-16 DF-02: %s is not accepted', (_name, head) => {
  expect(detectFormat(head)).toBeNull();
});
