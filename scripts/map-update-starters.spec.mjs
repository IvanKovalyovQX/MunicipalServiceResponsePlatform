import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const scriptsOf = (path) => JSON.parse(read(path)).scripts;

test('stage3-map-prepare AC-NFR-01 (the text of the starters only) ADM-01 G-10: every starter of geo-service runs its import process', () => {
  const geo = scriptsOf('services/geo-service/package.json');
  assert.match(geo['dev:import'], /src\/import-main\.ts$/);
  assert.match(geo['start:import'], /src\/import-main\.ts$/);
  // The HTTP process is not the one that imports.
  assert.doesNotMatch(geo.dev + geo.start, /import-main/);
  assert.match(scriptsOf('package.json').dev, /^turbo run dev dev:import /);
  assert.equal(JSON.parse(read('turbo.json')).tasks['dev:import'].persistent, true);

  assert.match(read('tests/api/stack/services.ts'), /--filter geo-service start:import/);
  const shared = read('tools/backup/test/support/services.ts');
  assert.match(shared, /IMPORT_PROCESS = 'src\/import-main\.ts'/);
  assert.match(shared, /this\.spawn\(folderOf\('geo'\), importing/);
  // These start the services by themselves.
  for (const path of ['tools/backup/test/support/stack-system.ts', 'tests/human/src/start.ts']) {
    assert.ok(read(path).split('IMPORT_PROCESS').length > 2, path);
  }
  // The speed tests start them with the class of the backup tests.
  assert.match(read('tests/perf/speed/system.ts'), /processes\.startAll\(SERVICES/);
});

test('stage3-map-prepare AC-NFR-01 (the text of the starters only) D-10 G-2 G-10: no test system names the public source, and each has its own folder', () => {
  const source = 'overpass-api.de';
  assert.ok(read('.env.example').includes(source));
  const starters = [
    ...['services.ts', 'stack-system.ts', 'system-env.ts'].map(
      (name) => `tools/backup/test/support/${name}`,
    ),
    ...['tests/api/stack/env.ts', 'tests/human/src/start.ts', 'tests/perf/speed/system.ts'],
  ];
  for (const path of starters) assert.ok(!read(path).includes(source), path);
  assert.match(
    read('tools/backup/test/support/system-env.ts'),
    /const web = local\(places\.webPort\);[^]*OVERPASS_URL: `\$\{web\}\/`/,
  );
  for (const path of [
    'tools/backup/test/support/services.ts',
    'tools/backup/test/support/stack-system.ts',
    'tests/human/src/start.ts',
  ]) {
    assert.match(read(path), /MAP_UPDATE_DIR: join\([\w.]+, 'map-updates'\)/i, path);
  }
  assert.match(read('tests/api/stack/env.ts'), /MAP_UPDATE_DIR: fileURLToPath\(MAP_UPDATES\)/);
});
