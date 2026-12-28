// stage1-look-base AC-07: no style keeps a colour of the look before it. The map has its own colours.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const OLD =
  /#(?:17303a|47606a|f7f8f5|cfd8d4|0f5a63|dcebe9|9c2f1f)\b|rgba?\(\s*23[\s,]+48[\s,]+58\b/gi;
const SOURCES = ['packages/ui/src', 'apps/citizen-web', 'apps/service-portal', 'apps/admin-panel'];

const oldColours = (text) => text.match(OLD) ?? [];

test('the search finds an old colour however it is written', () => {
  assert.equal(
    oldColours('a { color: #17303A; b: rgb(23 48 58 / 60%); c: rgba(23,48,58,.6) }').length,
    3,
  );
  assert.deepEqual(oldColours('a { color: #11252c }'), []);
});

test('no page or component keeps a colour of the old look', () => {
  const files = SOURCES.flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true })
      .filter(
        (file) => /\.(?:css|tsx|html)$/.test(file) && !/(?:^|\/)(?:node_modules|dist)\//.test(file),
      )
      .map((file) => join(folder, file)),
  );
  assert.ok(files.length > 100, `only ${files.length} files were read`);
  const found = files.flatMap((file) =>
    oldColours(readFileSync(join(root, file), 'utf8')).map((colour) => `${file}: ${colour}`),
  );
  assert.deepEqual(found, []);
});
