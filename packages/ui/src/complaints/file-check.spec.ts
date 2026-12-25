import { expect, test } from 'vitest';
import { checkFiles, kindOf } from './file-check.ts';

const limits = {
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
  complaintsPerDay: 10,
};
const file = (name: string, type: string, size = 1000) => ({ name, type, size });
const photo = (name: string, size?: number) => file(name, 'image/jpeg', size);

test('stage1-complaints AC-62 CMP-04: refuses what is over a limit and keeps the rest', () => {
  const { accepted, refused } = checkFiles(
    [
      photo('good.jpg'),
      photo('largest.jpg', 10_485_760),
      photo('large.jpg', 10_485_761),
      file('paper.pdf', 'application/pdf'),
      photo('sixth.jpg'),
      file('second.mp4', 'video/mp4'),
      photo('empty.jpg', 0),
    ],
    ['PHOTO', 'PHOTO', 'PHOTO', 'VIDEO'],
    limits,
  );
  expect(accepted.map((it) => [it.file.name, it.kind])).toEqual([
    ['good.jpg', 'PHOTO'],
    ['largest.jpg', 'PHOTO'],
  ]);
  expect(refused).toEqual([
    { name: 'large.jpg', reason: 'TOO_LARGE' },
    { name: 'paper.pdf', reason: 'UNSUPPORTED_FORMAT' },
    { name: 'sixth.jpg', reason: 'TOO_MANY' },
    { name: 'second.mp4', reason: 'TOO_MANY' },
    { name: 'empty.jpg', reason: 'DAMAGED' },
  ]);
});

test.each([
  ['a.JPG', '', 'PHOTO'],
  ['IMG_1.HEIC', '', 'PHOTO'],
  ['a.heic', 'image/heic', 'PHOTO'],
  ['a.webp', 'image/webp', 'PHOTO'],
  ['a.mov', 'video/quicktime', 'VIDEO'],
  ['a.webm', 'video/webm', 'VIDEO'],
  ['a.gif', 'image/gif', null],
  ['jpeg', '', 'PHOTO'],
  ['notes', '', null],
])('CMP-03: %s with the type "%s" is %s', (name, type, kind) => {
  expect(kindOf(file(name, type))).toBe(kind);
});
