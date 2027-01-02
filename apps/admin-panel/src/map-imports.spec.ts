import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { MAP_COLOURS } from '@msrp/map/colours';

const SOURCE = new URL('.', import.meta.url);
/** Statements that bring code of the map into the file. Types are gone after the build. */
const STATIC =
  /(?:^|[;\n])\s*(?:import|export)\s+(?!type\b)(?:[^;'"()]*?\bfrom\s*)?['"](?:@msrp\/map|maplibre-gl|pmtiles)[^'"]*['"]/;

test('the scanner knows a static import from the others', () => {
  for (const text of [
    "import { BoundaryMap } from '@msrp/map';",
    "import {\n  BoundaryMap,\n  CityMap,\n} from '@msrp/map';",
    "import { a } from './a.ts';\nimport { MAP_COLOURS } from '@msrp/map/colours';",
    "import '@msrp/map';",
    "export { BoundaryMap } from '@msrp/map';",
    "export * from 'maplibre-gl';",
  ]) {
    expect(STATIC.test(text), text).toBe(true);
  }
  for (const text of [
    "import type { BoundaryMapProps } from '@msrp/map';",
    "const load = () => import('@msrp/map');",
    "type Map = typeof import('@msrp/map');",
    "import { a } from './map.ts';\nconst b = '@msrp/map';",
  ]) {
    expect(STATIC.test(text), text).toBe(false);
  }
});

test('stage3-boundary-page AC-NFR-02 ADM-02 NFR-02 G-8: the map code is loaded only when it is asked for, and no other library draws', () => {
  const files = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' }).filter(
    (name) => /\.tsx?$/.test(name) && !/\.(spec|stories)\.tsx?$|story-kit\.tsx$/.test(name),
  );
  expect(files).toContain('boundary-map.tsx');
  const source = (name: string) => readFileSync(new URL(name, SOURCE), 'utf8');
  expect(files.filter((name) => STATIC.test(source(name)))).toEqual([]);
  expect(files.filter((name) => source(name).includes("=> import('@msrp/map')"))).toEqual([
    'boundary-map.tsx',
  ]);
  const { dependencies } = JSON.parse(source('../package.json')) as {
    dependencies: Record<string, string>;
  };
  expect(Object.keys(dependencies)).toEqual([
    ...['@msrp/contracts', '@msrp/i18n', '@msrp/map', '@msrp/ui', '@tanstack/react-query'],
    ...['react', 'react-dom', 'react-router'],
  ]);
});

test('stage3-boundary-page AC-02 AC-NFR-01 (the styles only) ADM-02 NFR-03: the legend has the colours and kinds of line of the map', () => {
  const css = readFileSync(new URL('boundary.module.css', SOURCE), 'utf8');
  const rule = (name: string) =>
    [...css.matchAll(/^\.(\w+) \{\n([^}]+)\}/gm)]
      .filter(([, found]) => found === name)
      .map(([, , body]) => body)
      .join('');
  expect(rule('published')).toContain(`solid ${MAP_COLOURS.outline}`);
  expect(rule('draft')).toContain(`dashed ${MAP_COLOURS.draft}`);
  // Slanted lines and level ones.
  expect(rule('overlap')).toContain(`repeating-linear-gradient(135deg, ${MAP_COLOURS.overlap} `);
  expect(rule('gap')).toContain(`repeating-linear-gradient(0deg, ${MAP_COLOURS.gap} `);
});
