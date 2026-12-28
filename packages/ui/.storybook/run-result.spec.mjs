import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAll } from './run-result.mjs';

const story = (title, status = 'passed') => ({ ancestorTitles: ['Group', title], status });
const report = (...assertionResults) => ({
  numTotalTests: assertionResults.length,
  numPassedTests: assertionResults.filter(({ status }) => status === 'passed').length,
  testResults: [{ name: 'a.stories.tsx', message: '', assertionResults }],
});
const good = { code: 0, report: report(story('One'), story('Two')) };
const bad = { code: 1, report: report(story('One'), story('Two', 'failed')) };

async function run(results) {
  const asked = [];
  const lines = [];
  const code = await runAll(
    async (locale) => {
      asked.push(locale);
      return results[locale];
    },
    (line) => lines.push(line),
  );
  return { code, asked, output: lines.join('\n') };
}

void test('stage1-browsers AC-05: both languages run and pass', async () => {
  const { code, asked, output } = await run({ uk: good, en: good });
  assert.equal(code, 0);
  assert.deepEqual(asked, ['uk', 'en']);
  assert.match(output, /uk: PASSED, 2 of 2 stories.*\n.*en: PASSED, 2 of 2 stories/);
});

for (const [name, uk, en] of [
  ['uk', bad, good],
  ['en', good, bad],
  ['both', bad, bad],
])
  void test(`stage1-browsers AC-05: a failure in ${name} fails the command and is named`, async () => {
    const { code, asked, output } = await run({ uk, en });
    assert.equal(code, 1);
    assert.deepEqual(asked, ['uk', 'en']);
    for (const [locale, result] of Object.entries({ uk, en })) {
      const isNamed = output.includes(`failed in ${locale}: Group › Two`);
      assert.equal(isNamed, result === bad, output);
      assert.match(output, new RegExp(`${locale}: ${result === bad ? 'FAILED' : 'PASSED'}`));
    }
  });

for (const [name, en] of [
  ['no report', { code: 0 }],
  ['no story', { code: 0, report: report() }],
  ['fewer stories', { code: 0, report: report(story('One')) }],
  ['another exit code', { ...good, code: 1 }],
])
  void test(`stage1-browsers AC-05: ${name} in one language is not a pass`, async () => {
    assert.equal((await run({ uk: good, en })).code, 1);
  });
