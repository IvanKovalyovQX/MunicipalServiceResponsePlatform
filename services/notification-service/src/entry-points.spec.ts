import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

/** All files of this service that `file` imports, directly or not. */
function importsOf(file: URL, found = new Set<string>()): Set<string> {
  if (found.has(file.pathname)) return found;
  found.add(file.pathname);
  for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?'(\.[^']+)'/g))
    importsOf(new URL(path!, file), found);
  return found;
}
const reaches = (entry: string, part: string) =>
  [...importsOf(new URL(entry, import.meta.url))].some((path) => path.includes(part));

test('spec 5.11: main.ts never imports clock control', () => {
  expect(reaches('./main.ts', '/src/app.ts')).toBe(true);
  expect(reaches('./main.ts', '/src/testing/')).toBe(false);
  expect(reaches('./main.ts', 'main.test.ts')).toBe(false);
  // Proves that the search finds it where it is used.
  expect(reaches('./main.test.ts', '/src/testing/')).toBe(true);
});
