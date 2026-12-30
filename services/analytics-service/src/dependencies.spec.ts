import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sources = readdirSync(new URL('.', import.meta.url), { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
  .map((name) => ({ name, text: read(name) }));

test('stage2-city-statistics spec 5.1: only the test entry point has a clock that can be set', () => {
  const settable = sources.filter(({ text }) => /TEST_CLOCK|main\.test/.test(text));
  expect(settable.map(({ name }) => name)).toEqual(['main.test.ts']);
  const { scripts } = JSON.parse(read('../package.json')) as { scripts: Record<string, string> };
  const users = Object.entries(scripts).filter(([, command]) => command.includes('main.test'));
  expect(users.map(([name]) => name)).toEqual(['start:test']);
});
