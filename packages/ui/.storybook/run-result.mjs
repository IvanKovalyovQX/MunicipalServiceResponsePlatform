/** The two runs of the stories, one for each language, and the one result they give together. */
export const LOCALES = ['uk', 'en'];

/**
 * Runs the stories in every language, also when an earlier run has failed.
 * `runIn(locale)` gives the exit code of the runner and its report, if it wrote one.
 */
export async function runAll(runIn, say = console.log) {
  const runs = [];
  for (const locale of LOCALES) {
    const started = performance.now();
    const { code, report } = await runIn(locale);
    runs.push({ locale, code, report, seconds: (performance.now() - started) / 1000 });
  }
  const isPassed = ({ code, report }) => code === 0 && report?.numPassedTests > 0;
  const counts = new Set(runs.map(({ report }) => report?.numTotalTests));
  say('');
  for (const run of runs) {
    const { locale, report, seconds } = run;
    const count = report
      ? `${report.numPassedTests} of ${report.numTotalTests} stories`
      : 'no result';
    say(`${locale}: ${isPassed(run) ? 'PASSED' : 'FAILED'}, ${count}, ${seconds.toFixed(0)} s`);
    for (const title of failuresOf(report)) say(`  failed in ${locale}: ${title}`);
  }
  if (counts.size > 1) say('FAILED: the languages did not run the same number of stories');
  return runs.every(isPassed) && counts.size === 1 ? 0 : 1;
}

function failuresOf(report) {
  const files = report?.testResults ?? [];
  return files.flatMap(({ name, message, assertionResults = [] }) => {
    const failed = assertionResults.filter(({ status }) => status === 'failed');
    if (failed.length > 0) return failed.map(({ ancestorTitles }) => ancestorTitles.join(' › '));
    // A file that could not be read has no stories in the report.
    return assertionResults.length === 0 && message ? [name] : [];
  });
}
