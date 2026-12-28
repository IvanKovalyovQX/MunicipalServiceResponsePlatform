# Code review: stage1-browsers, round 1

Verdict: **PASS**. Blockers 0, majors 0, minors 8.

Scope: the uncommitted change (tooling, journeys, story runner, address switch, documents) against `spec.md`, the locked criteria and `test-plan.md`. Whitespace-only changes were read with `git diff -w`. Product code is unchanged.

## Blockers and majors

None.

## Minors (do not affect the verdict)

| ID | Where | Defect and scenario | Confidence | Suggested change |
| --- | --- | --- | --- | --- |
| CR-1 | `tests/e2e/browsers/programs.ts:45` | `webkit.launch()` keeps Playwright's own SIGINT handler, which ends the process with 130 after closing the browser. Ctrl+C during the start check (about a second) can therefore end the runner before the `finally` of `run.ts:63`, leaving the certificate directory with its key in the temporary folder and no `INTERRUPTED` line (spec 4.5). The key lives one day and nothing trusts it. The unit test uses stand-ins and cannot see this. | Medium: read in Playwright 1.66.1, not run; the two clean-ups race | `webkit.launch({ handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false })` |
| CR-2 | `tests/e2e/browsers/verdict.ts:33` | `isPassed` uses `status === 'expected'` and never asks that the one result is `passed`. A main journey marked `test.fail()` that fails is `expected` with a `failed` result, so it counts as passed. No journey has this today. | High | Also require `results[0].status === 'passed'`; add the case to `run.spec.ts` |
| CR-3 | `tests/e2e/browsers/verdict.ts:47`, `programs.ts:66` | The comment says the verdict comes from the report "and its exit code", but the exit code is dropped. Dropping it alone is reasonable, since a failure of the other eight also gives 1. But if Playwright exits non-zero with a clean report, the result is `PASSED`. No concrete way to reach that state was found: setup, server and worker errors appear in the report. | High for the comment, low for the effect | If no journey failed, require exit code 0; otherwise correct the comment |
| CR-4 | `packages/ui/.storybook/run-result.mjs:15` | A story skipped in both languages (for example tagged `skip-test`) gives `PASSED, 612 of 613` and exit 0. AC-05 says no story is left out. No story is skipped today (613 and 613). | High | Require `numPassedTests === numTotalTests`; add a test case |
| CR-5 | `packages/ui/.storybook/test-runner.ts:57,66` | In `uk` the checks after `play` always leave the window at 1280 x 800. In `en` they are left out, so stories after one with `windowSize` 360 x 640 on the same page play in the small window. The two runs then differ in more than language, and a later story that depends on width could fail or pass only in `en`. All pass today. | High for the state, low for the effect | In `preVisit`, set the usual size when a story has no `windowSize` |
| CR-6 | `tests/e2e/browsers/programs.ts:31` | Children get their own group, but the signal goes only to the direct child. Interrupting the preparation signals `pnpm`, not the programs below it, so a migration or seed may run on after the prompt returns, and an immediate second run could meet it. | Medium, not run | `process.kill(-child.pid, 'SIGINT')` for the preparation. Leave Playwright as it is, since it ends its own servers |
| CR-7 | `tests/e2e/browsers/cli.ts:9` | Without `.env`, `loadEnvFile` throws before the runner starts: a stack trace and exit 1, with no `NOT RUN` line. Never a false pass. | High | Catch it and print `NOT RUN` with the reason |
| CR-8 | `tests/e2e/browsers/proxy.ts:42` | The `head` argument of the client's upgrade is ignored, so bytes sent together with the upgrade request would be lost. Browsers wait for the 101 answer, so no journey is affected. | High for the code, low for the effect | Write `head` to the inner socket after the upgrade |

## What was looked for and not found

- **False `PASSED`:** retries are 0, and a flaky result would fail anyway. A skipped, missing or extra journey, a failed setup, a server that did not start and a missing report all give `FAILED` or `NOT RUN`. An old report cannot be read: it lives in the new directory of each run.
- **Story runner:** the exit code and the JSON report are both required, counts must match, and the report directory is new each time. A story that ends in the wrong language fails.
- **Proxy:** both loopback addresses only; `Host` kept, nothing added; a cut answer or upload is destroyed, not ended as complete. A partly opened proxy is closed again.
- **Switch:** only `childEnv` in `programs.ts` sets it. `test:api`, `test:e2e`, `test:speed` and the product do not.
- **Journeys:** no assertion, limit or wait was weakened. `Alt+Tab` is chosen by browser name with the same 60 presses and focus check. Closing earlier windows only touches windows of another test, and no file shares a page between tests. It also applies to Chromium.
- **`en` run without the later checks:** agreed in spec 4.4, and the `uk` run still checks texts, widths and axe in both languages. Not covered: axe and width in the state an English `play` itself leaves, if it differs from the Ukrainian one switched to English.
- **Documents:** `README.md`, `TESTING.md`, `ARCHITECTURE.md` and `SLICES.md` claim no more than is proved; Safari is explicitly not claimed.
- **Vitest replaced by `node --test`:** same cases, same root command; accepted.

## AC to test

| AC | Planned layer | Test found | Can it fail? |
| --- | --- | --- | --- |
| AC-02 | e2e | Nine `@main` journeys through `webkit.config.ts`; `proxy.spec.ts:74-103`; `env.spec.ts:92`; `run.spec.ts:83,176` | Yes |
| AC-03 | unit | `run.spec.ts:93,103-108`; `keyboard-object.spec.ts:14` | Yes |
| AC-04 | unit | `run.spec.ts:99-142,185`; `proxy.spec.ts:121,138` | Yes, except CR-2 |
| AC-05 | integration | Guard `test-runner.ts:63`; `run-result.spec.mjs:27-58`; probe P-3 (reported by the developer) | Yes, except CR-4 |
| AC-06 | integration | `proxy.spec.ts:105,134,138`; `run.spec.ts:83,118,144,164`; cookies are left to acceptance, as planned | Yes, except CR-1 |
| AC-07 | unit | `env.spec.ts:78,92` | Yes |
| AC-08 | acceptance-only | `reviews/checks.stage1-browsers.md` does not exist yet; `README.md` is done | Open until the record is written |

## Checks

- Run by the reviewer: `node .claude/hooks/guard.mjs verify stage1-browsers`, exit 0, criteria intact.
- Run by the reviewer: a throw-away script against the proxy on a free port. A client connection reset during a WebSocket upgrade did not stop the proxy.
- Not run: every suite, lint and type check. Their results in this report are the developer's.

## Verdict

**PASS**: 0 blockers, 0 majors, 8 minors.
