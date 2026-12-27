import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { POSTGRES_IMAGE } from './databases.ts';

test('AC-02 P-8: infra/compose names the same PostgreSQL digest as the tool', () => {
  const path = new URL('../../../../infra/compose/docker-compose.yml', import.meta.url);
  const images = readFileSync(path, 'utf8').match(/image: \S*postgis\S*/g);
  expect(images).toEqual([`image: ${POSTGRES_IMAGE}`]);
});
