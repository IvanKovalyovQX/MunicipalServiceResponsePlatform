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

test('stage3-map-publish AC-NFR-01 AC-02 (imports only) ADM-01: a publication reaches storage and Docker, and neither downloads nor stages', () => {
  const publication = [...reachedFrom('publish-job.ts')];
  expect(publication).toEqual(
    expect.arrayContaining([
      ...['map-import/publication.ts', 'map-import/publish.ts', 'map-import/tiles.ts'],
      ...['map-import/containers.ts', '@aws-sdk/client-s3', 'node:child_process'],
    ]),
  );
  const fetching = /(download|overpass|stage|import-city|command|features)\.ts$/;
  expect(publication.filter((name) => fetching.test(name))).toEqual([]);
  // The names above are those of files that the preparation reaches.
  expect([...reachedFrom('import-job.ts')].filter((name) => fetching.test(name))).toHaveLength(4);
  for (const entry of ['main.ts', 'import-job.ts']) {
    const reached = [...reachedFrom(entry)];
    expect(
      reached.filter((name) => /(tiles|containers)\.ts$|^@aws-sdk\/|child_process$/.test(name)),
      entry,
    ).toEqual([]);
  }
});
