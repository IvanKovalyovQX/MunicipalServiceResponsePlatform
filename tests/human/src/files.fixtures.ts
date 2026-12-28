import type { Format } from './files.ts';

const box = (brand: string) => Buffer.from(`\0\0\0\x18ftyp${brand}\0\0\0\0`, 'latin1');
/** The first bytes of each format. */
export const photoFormats: [Format, Buffer][] = [
  ['JPEG', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])],
  ['PNG', Buffer.from('\x89PNG\r\n\x1a\n', 'latin1')],
  ['WEBP', Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1')],
  ['HEIC', box('heic')],
  ['HEIC', box('mif1')],
  ['MP4', box('isom')],
  ['MOV', box('qt  ')],
  ['WEBM', Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0])],
  ['unknown', Buffer.from('hello, this is a text')],
];
