import { expect, test } from 'vitest';
import { reachedFrom } from './test-imports.ts';

test('stage3-map-prepare AC-09 AC-NFR-01 (imports of the HTTP process) ADM-01: it reaches no import code', () => {
  const reached = [...reachedFrom('main.ts')];
  // The walk really follows the imports.
  expect(reached).toEqual(
    expect.arrayContaining(['app.ts', 'infrastructure/postgres-city-store.ts', 'pg']),
  );
  expect(
    reached.filter((name) => /^map-import\/|^@aws-sdk\/|^(node:)?child_process$/.test(name)),
  ).toEqual([]);

  const importer = [...reachedFrom('map-import/import-city.ts')];
  expect(importer).toEqual(
    expect.arrayContaining(['map-import/tiles.ts', '@aws-sdk/client-s3', 'node:child_process']),
  );

  const job = [...reachedFrom('import-job.ts')];
  expect(job).toEqual(expect.arrayContaining(['map-import/stage.ts', 'map-import/count.ts']));
  // It can neither draw nor store a map.
  expect(job.filter((name) => /tiles\.ts$|^@aws-sdk\/|^(node:)?child_process$/.test(name))).toEqual(
    [],
  );
});
