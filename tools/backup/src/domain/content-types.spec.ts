import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { MAP_HEADERS, mediaHeaders, publicReadPolicy } from './content-types.ts';

test('AC-01: photos and all previews are JPEG, videos are MP4', () => {
  expect(mediaHeaders('PHOTO', false).contentType).toBe('image/jpeg');
  expect(mediaHeaders('PHOTO', true).contentType).toBe('image/jpeg');
  expect(mediaHeaders('VIDEO', true).contentType).toBe('image/jpeg');
  expect(mediaHeaders('VIDEO', false).contentType).toBe('video/mp4');
});

test('AC-01 D-15: the map gets the headers and the policy that its import gives it', () => {
  const path = new URL('../../../../services/geo-service/src/map-import/tiles.ts', import.meta.url);
  const importer = readFileSync(path, 'utf8');
  expect(importer).toContain(`ContentType: '${MAP_HEADERS.contentType}'`);
  expect(importer).toContain(`CacheControl: '${MAP_HEADERS.cacheControl}'`);
  expect(importer).toContain(`Action: 's3:GetObject'`);
  expect(JSON.parse(publicReadPolicy('tiles'))).toEqual({
    Version: '2012-10-17',
    Statement: [
      {
        ...{ Effect: 'Allow', Principal: '*', Action: 's3:GetObject' },
        Resource: 'arn:aws:s3:::tiles/*',
      },
    ],
  });
});
