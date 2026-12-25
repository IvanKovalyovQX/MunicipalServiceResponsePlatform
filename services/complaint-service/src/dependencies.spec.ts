import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sources = readdirSync(new URL('.', import.meta.url), { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
  .map((name) => ({ name, text: read(name) }));

test('spec 2.3: nothing that only tests need can reach production', () => {
  expect(sources.length).toBeGreaterThan(20);
  for (const { name, text } of sources) {
    expect(text, name).not.toMatch(/from '[^']*(\/test\/|test-kit|media-service)/);
  }
  const { dependencies } = JSON.parse(read('../package.json')) as { dependencies: object };
  expect(Object.keys(dependencies)).not.toContain('@msrp/test-kit');
  expect(Object.keys(dependencies)).not.toContain('media-service');
});

test('spec 2.3: only the test entry point has a clock that can be set', () => {
  const settable = sources.filter(({ text }) => /TEST_CLOCK|main\.test/.test(text));
  expect(settable.map(({ name }) => name)).toEqual(['main.test.ts']);
  const { scripts } = JSON.parse(read('../package.json')) as { scripts: Record<string, string> };
  const users = Object.entries(scripts).filter(([, command]) => command.includes('main.test'));
  expect(users.map(([name]) => name)).toEqual(['start:test']);
});

test('invariant 2: only the domain names a new status', () => {
  const writers = sources.filter(({ text }) =>
    /SET[^`;]*\bstatus = '(OPEN|IN_|CLOSED|REJ)/.test(text),
  );
  expect(writers).toEqual([]);
});
