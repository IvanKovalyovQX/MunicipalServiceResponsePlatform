# Code review: stage1-speed (slice 9c), round 1

Date: 2026-12-28. Verdict: **CHANGES REQUESTED** (0 blockers, 2 majors, 9 minors).

## Scope

`git diff HEAD` plus the untracked files of the slice, against the locked criteria, spec, test plan and risk report. Callers in `tools/backup/test/support` were read where the slice depends on them. The absence of the full run is known and not a finding. `reviews/acceptance-state/` was ignored.

## Majors

### M1. Ctrl+C while complaints are made, or during the mix, crashes the command in the middle of the removal

- **Where:** `tests/perf/speed/data.ts:40-48` (`withClient`) and `tests/perf/speed/cli.ts:118-120` (`counting`). AC-06 (P2). Confidence: high for the crash, reproduced with stand-ins; not tried with Docker.
- **Defect:** the removal ends PostgreSQL while the interrupted stage still uses it. Two errors then have no handler, and Node ends the process:
  1. `withClient` opens a `pg.Client` without an `error` listener. When the server goes away, the client emits `error`, which is thrown as an uncaught exception. The `catch` on the stage in `orchestrate.ts:61` cannot see it.
  2. In the mix, `counting` gets a handler only after `mixed` has ended. The sampler asks every 250 ms and is refused while `mixed` still collects its failed requests, so it is an unhandled rejection.
- **Scenario:** `pnpm test:speed`, Ctrl+C in the stage `data` or `mix`. The process ends as soon as the PostgreSQL container is gone, so `downSystem` and the deletion of the folder are never reached. Left: the named volumes `msrp-bktest-speed-<id>_postgres` and `_minio`, and the temporary folder with logs. The exit code is 1 instead of 130 and `SPEED: INTERRUPTED` is not printed.
- **Evidence:** the real `orchestrate` with a stand-in database that is cut during the removal, once with a `pg.Client` used as in `withClient`, three times with the real `mixed`, `withPool` and the groups of the real list. All four: "removal begun", then a crash with exit code 1; "removal ended" never appears. Live case L3 interrupts only the district maps, which hold no database connection, so it could not show this.
- **Smallest fix:** `client.on('error', () => undefined)` in `withClient` (the query still rejects), and `counting.catch(() => undefined)` directly after `const counting = count()` (the later `await counting` still reports it). As a second line, let `orchestrate` treat `uncaughtException` and `unhandledRejection` as a reason that ends the stages and still removes. Add a test in `lifecycle.spec.ts` with a stage whose connection is cut by the removal, and repeat a live Ctrl+C in `data` and in `mix`.

### M2. No test shows that the command uses its judges

- **Where:** `tests/perf/speed/cli.ts:53`, `:86`, `:96-99`, `:125`, `:137`. AC-03 and AC-NFR-02 (P1). Confidence: high.
- **Defect:** `judge.spec.ts` and `mix.spec.ts` test the judges as separate functions. The lines that hand their reasons to the verdict are in the class `Run` of `cli.ts`. No test imports that file, and the only test that starts it uses `--only maps`, which ends before any stage.
- **Change that every test would miss:** `return judgeCount('main set', count)` replaced by `return []` at `cli.ts:53`, or `...judgeLogs(database, services)` left out at `cli.ts:125`. The first lets a run with 99,999 complaints print `SPEED: PASSED`, the second a run with refused connections. The full run cannot show it either, because a healthy system gives no reasons.
- **Smallest fix:** move the bodies of the stages `waiting`, `data`, `reads`, `mix` and `map` from `cli.ts` to a module without side effects that receives the system and the programs, and run them through `orchestrate` and `verdictOf` with stand-ins: 99,999 in either set, one read without a result, one log line of a refused connection, one failed district. Each has to end in `SPEED: FAILED` with exit code 1, beside a healthy twin that passes.

## Minors (do not affect the verdict)

1. `orchestrate.ts:49` and `system.ts:243`: after a signal, an error of the removal is dropped, so the command says `INTERRUPTED` and nothing about what is left. If the wait for the import tools exceeds 120 s, or a `docker` call fails, `downSystem` is skipped as well. Report removal errors also when interrupted, and call `downSystem` in a `finally`.
2. `system.ts:68-81`: `isStopped` is not looked at after `Scenario.build`. A signal in the few milliseconds before the import and the build start lets the build run on after `programs.stop()`, and it can write its folder again. Check `isStopped` before line 77.
3. `safety.spec.ts:87-89`: the refusal cases check the message and exit code, not that nothing was connected, which test plan 3.1 asks for. `start` returns `ports`, but the concurrent cases share one probe file. Give each case its own file and expect no ports.
4. `contract-list.spec.ts`: nothing tests the order in `checkAll`. With `checkDocker` first, a wrong contract would be found only after the `df` container has run (AC-04: no container started). The fake `docker` on `PATH` of the test plan is missing.
5. `report.ts:76` and `judge.ts:29`: rounding can show a figure on the other side of its limit, against the comment at `judge.ts:28`. A passing 499.96 ms is shown as `500 ms`, and a failing 3,001 ms as `3.00 s` in the table of districts.
6. `report.spec.ts` tests only `clean`. A column left out of `reportOf` (slowest load, connections) is not noticed by a test.
7. `cli.ts:122-125`: refused connections are searched for only after the mix. Those during the district maps, which come later, are not seen by the log check of spec 4.3.
8. `cli.ts:164-171`: a signal before `orchestrate` has set its handlers ends with exit code 1 and without `SPEED: INTERRUPTED`. Nothing has been started by then.
9. `turbo.json:49`: `build.spec.ts` builds `apps/citizen-web` and the scripts load the domain of `complaint-service`, but neither source is an input, so a cached green result can hide a break.

## What was checked and is in order

- **False passes:** errors count whatever their speed; the content of every measured answer is checked; no request, no figure or `NaN` fails; percentiles are judged unrounded; a program without a figures file fails, also with an old file there; a partial run cannot print `PASSED`.
- **Map:** one shared line slows page, API and tiles. The district style draws nothing but the background without tile data, and `geo-service` gets the slowed address at the restart. The build goes to a folder of the run.
- **Isolation:** `bin.mjs` drops the caller's settings, programs get an own environment, and every address passes `assertOwnTargets` with the ports of the run. No path to `.env` or to `msrp-*-1` was found. The removal works by ID or by the exact name of the run.
- **Defaults of the shared backup support** are unchanged.

## AC to test

| AC | Planned layer | Test found | Can it fail when the behaviour breaks? |
| --- | --- | --- | --- |
| AC-01 (P1) | integration + unit | `verdict.spec.ts:15`; full run to come | Yes for the verdict |
| AC-02 (P1) | integration + unit | `safety.spec.ts:74, 93, 103, 111, 125, 146`; comparison around the full run to come | Yes; "no connection" is not asserted (minor 3) |
| AC-03 (P1) | unit | `judge.spec.ts:22-75`, `verdict.spec.ts:27`, `build.spec.ts:64` | The judges: yes. Their use by the command: **no (M2)** |
| AC-04 (P2) | unit | `contract-list.spec.ts:9, 14` | Yes; "no container started" is not tested (minor 4) |
| AC-05 (P2) | integration + unit | `verdict.spec.ts:48-78`, `map.browser.spec.ts:61-94`, `build.spec.ts:23, 55` | Yes |
| AC-06 (P2) | integration + unit | `lifecycle.spec.ts:19-59`, `build.spec.ts:78`, `contract-list.spec.ts:30`; live L1 to L4 (developer's record) | Not for a signal in `data` or `mix` (**M1**) |
| AC-07 (P2) | unit | `cli.spec.ts:5, 18`, `safety.spec.ts:146` | Yes |
| AC-08 (P2) | document + unit | `report.spec.ts:5`; `TESTING.md` section 7 is there; `SPEED.md` section 3 to come | Yes for secrets |
| AC-09 (P2) | api | `tests/api/src/status-seen.spec.ts:5`, `traceability.md` | Yes |
| AC-NFR-01 (P1) | integration + unit | `judge.spec.ts:79`; full run to come | Yes for the limit |
| AC-NFR-02 (P1) | integration + unit | `mix.spec.ts:8, 35, 43`, `judge.spec.ts:89`; full run to come | The judges: yes. Refused connections in the command: **no (M2)** |
| AC-NFR-03 (P1) | integration + unit | `verdict.spec.ts:80`; full run to come | Yes for the limit |

## Checks

| Check | Result |
| --- | --- |
| `node .claude/hooks/guard.mjs verify stage1-speed` | exit 0, criteria intact |
| `pnpm --filter perf-tests typecheck` | exit 0 |
| `pnpm --filter perf-tests test:unit` | exit 0, 9 files, 77 tests |
| ESLint on `tests/perf`, `status-seen.spec.ts`, `vite.config.ts`, the backup support and `own-scanner.ts` | exit 0 |
| Simulations for M1 (local stand-ins, no Docker) | 4 of 4 crashed with exit code 1 |

Not run: `pnpm test:speed`, `test:browser`, live cases, integration, system and API suites. Their results in `reviews/pipeline.stage1-speed.md` are the developer's and were not repeated.

## Verdict

**CHANGES REQUESTED**: 0 blockers, 2 majors, 9 minors. Both majors touch `cli.ts` or `data.ts`, so fix them before the full run.

# Round 2

Date: 2026-12-28. Verdict: **PASS** (0 blockers, 0 majors open, 2 new minors).

Scope: M1, M2 and the lines their fix changed (`data.ts`, `run.ts`, `cli.ts`, `orchestrate.ts`, `lifecycle.spec.ts`, `run.spec.ts`). The slice is not committed, so there was no fix diff; the files were read against the round 1 findings.

## Open findings

| Finding | State | Evidence |
| --- | --- | --- |
| M1 | **FIXED** | `data.ts:46` takes the lost connection. `run.ts:138` gives the sampler a handler at once, and `run.ts:140` still reports its error. `orchestrate.ts:44-47` keeps a stray error from ending the program before the removal, and `:75` takes the handlers away again. Without the client listener or without the stray handlers, `lifecycle.spec.ts` fails. |
| M2 | **FIXED** | `run.spec.ts` drives the real `Run` through `orchestrate` and `verdictOf`. Each judge call that was removed made it fail (table below). |

The live Ctrl+C in `data` and `mix` is the developer's record; it was not repeated.

## Deliberate breaks

Made in a copy outside the repository, with `run.spec.ts` and `lifecycle.spec.ts`. Unchanged: 24 of 24 pass.

| Removed | Noticed by a test |
| --- | --- |
| `judgeCount` of the main set | yes |
| `judgeCount` of the waiting list | yes |
| `judgeLogs` | yes, 2 tests |
| `judgeReads` of the waiting list | yes |
| `judgeReads` of the mix | yes |
| `judgeMap` of the weak connection | yes |
| `error` listener of the client | yes |
| handlers for stray errors | yes |
| `counting.catch` of the sampler | **no** (minor 10) |

In one of these runs an unrelated case also failed, after 63 s. The power log shows the computer asleep for 65 s at that moment (10:09:58 to 10:11:03). It did not come back in 3 repeats of the same break, and the unchanged `run.spec.ts` passed 12 of 12 times. This is not counted as a flaky test.

## New minors (backlog, do not affect the verdict)

10. `run.ts:138`: no test notices when the handler of the sampler is removed. The effect is small, because the handlers in `orchestrate` are a second line and drop stray errors after a signal.
11. `orchestrate.ts:44-46`: a stray error becomes a reason but does not end the stage under way. If that stage waits for the very thing that failed, the run would hang until Ctrl+C instead of failing. No such place was found in the present stages. Confidence: low.

## AC to test, changed rows

| AC | Test found | Can it fail when the behaviour breaks? |
| --- | --- | --- |
| AC-01 (P1) | also `run.spec.ts:89` | Yes |
| AC-03 (P1) | also `run.spec.ts:129` | Yes, with the use by the command |
| AC-05 (P2) | also `run.spec.ts:129` | Yes |
| AC-06 (P2) | also `lifecycle.spec.ts:64, 77`; live in `data` and `mix` (developer's record) | Yes |
| AC-07 (P2) | also `run.spec.ts:136` | Yes |
| AC-NFR-02 (P1) | also `run.spec.ts:129` | Yes, with refused connections; full run to come |

## Checks

| Check | Result |
| --- | --- |
| `node .claude/hooks/guard.mjs verify stage1-speed` | criteria intact |
| `pnpm --filter perf-tests typecheck` | exit 0 |
| `pnpm --filter perf-tests test:unit` | exit 0, 10 files, 94 tests |
| ESLint on `tests/perf/speed` | exit 0 |

Not run: `pnpm test:speed`, `test:browser`, live cases, integration, system and API suites.

## Verdict

**PASS**: 0 blockers, 0 majors, 11 minors in all (9 from round 1, 2 new). The full run can start.
