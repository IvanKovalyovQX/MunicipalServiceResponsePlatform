import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('D-04 AC-35: nothing in this process can decode a picture or video', () => {
  const file = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
  const { dependencies } = JSON.parse(file) as { dependencies: Record<string, string> };
  // A new package is added here on purpose, after a look at what it reads.
  expect(Object.keys(dependencies).sort()).toEqual([
    ...['@aws-sdk/client-s3', '@aws-sdk/s3-presigned-post', '@aws-sdk/s3-request-presigner'],
    ...['@msrp/contracts', '@msrp/service-kit'],
    ...['@nestjs/common', '@nestjs/core', '@nestjs/platform-express'],
    ...['drizzle-orm', 'pg', 'reflect-metadata', 'rxjs', 'tsx'],
  ]);
});
