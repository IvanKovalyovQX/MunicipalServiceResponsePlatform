# Test plan: stage1-browsers (slice 9d-2)

Date: 2026-12-28. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md` (Standard, no specialist pass). Written by reading only. The slice builds test tooling, so this plan says for each criterion what proves the tooling and what proves the product in WebKit. Firefox was taken out by the human on 2026-12-28 (AC-01 is not used).

## 1. Where the tooling tests live

The layout follows `tests/perf/speed`: a folder of TypeScript modules with `*.spec.ts` beside them, run by Vitest from the package's `test:unit`, so the root `pnpm test:unit` and the CI job `checks` run them.

| Planned location                             | Holds                                                                                | Run by                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `tests/e2e/browsers/*.spec.ts`               | Tests of the runner and the proxy. Not under `src/`, which is Playwright's `testDir` | New `test:unit` of `e2e-tests`: `vitest run browsers` (Vitest as in `perf-tests`; add `browsers` to `tsconfig.json`) |
| `tests/api/stack/env.spec.ts` (extend)       | The address switch                                                                   | Existing `test:unit` of `api-tests` (`node --test`)                                                                  |
| `packages/ui/.storybook/run-result.spec.mjs` | Result of the two story runs                                                         | Append `node --test` of this file to `test:unit` of `@msrp/ui` (`vitest run src` does not reach `.storybook`)        |

The unit tests need no `.env`, infrastructure or browser, so they must not import a Playwright configuration (it loads `.env`). The runner takes its outside programs (browser start, `openssl`, stack preparation, Playwright, proxy) as parameters, as `speed/lifecycle.spec.ts` does with stand-ins.

### 1.1 Unit tests of the runner (`tests/e2e/browsers`)

| ID        | Cases                                                                                                                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U-ARGS    | No argument runs WebKit; any argument is refused and no program is called                                                                                                                                                                             |
| U-VERDICT | All 9 main and 17 in all passed: `PASSED`. One main failed: `FAILED`, code not 0. One of the eight failed: `PASSED`, code 0, its title named. A main or other test skipped, missing or passed only on a retry: not `PASSED`                           |
| U-COUNT   | 8 or 10 tagged `@main`, 16 or 18 in all: the runner fails                                                                                                                                                                                             |
| U-NOTRUN  | Browser start fails: `NOT RUN` with the first lines of the error and what to do, code not 0. Preparation fails, a port is taken: `NOT RUN`. `openssl` absent (spawn error) or exiting non-zero: message names `openssl`, `NOT RUN`, no browser starts |
| U-SUMMARY | One line with name and version, main x of 9, other y of 8                                                                                                                                                                                             |
| U-CLEAN   | The certificate directory is gone and the proxy stopped after success, after a failed run, after a thrown error and after `SIGINT`/`SIGTERM`; an interrupted run prints no `PASSED` line                                                              |
| U-CHILD   | The child gets the switch and `NODE_EXTRA_CA_CERTS`, never `NODE_TLS_REJECT_UNAUTHORIZED`; no retries also with `CI` set; the stack is prepared once                                                                                                  |

### 1.2 Integration test of the proxy (`tests/e2e/browsers/proxy.spec.ts`)

Real loopback sockets, free ports, a throw-away certificate made by `openssl` in a temporary directory, a small local upstream. No infrastructure, so it stays in `test:unit`.

- The upstream receives the `Host` header the client sent, and no `X-Forwarded-For`.
- A `Range` request returns 206 with the asked bytes.
- A WebSocket upgrade passes and one message goes each way.
- It listens on loopback only: a connection to another address of this computer is refused (both `127.0.0.1` and `::1` work).
- A taken port gives an error that names the port; nothing is reused.
- A missing certificate or key makes it refuse to start; it never falls back to `http`.

### 1.3 Address switch (`tests/api/stack/env.spec.ts`)

- **Off:** `stackEnv()`, `url()` and the commands and ready addresses of `webApps()` equal literal values as today. `S3_PUBLIC_ENDPOINT` and `TILES_PUBLIC_URL` are absent from `stackEnv()`. These are also the values of `test:api`, `test:e2e` and `test:speed`.
- **On:** the set of changed keys is exactly the list of spec 5.2 (the three application URLs, `ALLOWED_ORIGINS`, `VITE_SERVICE_PORTAL_URL`, `GOOGLE_CALLBACK_URL`, `S3_PUBLIC_ENDPOINT`, `TILES_PUBLIC_URL`). `url()` of the three applications is `https` on 5373 to 5375. Gateway, services, Google stand-in, internal storage address and the ports Vite is started and waited for on are unchanged.
- The switch must be read at call time, so the test can set and unset it.
- `tests/perf`: only `complaint-emails.mjs` and `complaint-overdue.mjs` import `env.ts`, and neither sets the switch. `pnpm test:speed` does not import it, so no speed run is needed for this slice.

### 1.4 Story runner

- U-STORIES (`run-result.spec.mjs`): the `en` run starts also when `uk` failed; exit code 0 only if both pass, in all four combinations; the output has result and story count of each language; a run that ended without a count is not a pass.
- The hook itself (language set before each story, also the first; guard after `play`) can only be proved against the built Storybook: probe run P-3 in section 7.

## 2. Layer map

No criterion is marked `ui`: each is about a command, its output or its record, and a tester does not rerun suites. What a tester looks at on screen is in section 8.

| AC-ID | Behavior (short)                                               | Layer           | Why this layer                                                                                                                          | Test location (planned)                                             | Acceptance check |
| ----- | -------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------- |
| AC-02 | 9 main journeys pass in WebKit over `https`                    | e2e             | `__Host-` cookies, redirects, storage links and map depend on the engine and the origin; an API client proves none of it                | Same; recorded run R-1                                              | automated        |
| AC-03 | The other 8 run, are named, do not change `PASSED`             | unit            | A verdict rule. That all 17 run shows in run R-1; `Alt+Tab` with the same focus checks shows in R-1 to R-3 of `keyboard-object.spec.ts` | U-VERDICT, U-SUMMARY; probe P-1                                     | automated        |
| AC-04 | `NOT RUN`, `FAILED`, exit code, missing `openssl`              | unit            | Each failure is produced by a stand-in; one real run per case confirms the wiring                                                       | U-NOTRUN, U-VERDICT; runs R-0, P-2, P-4                             | automated        |
| AC-05 | Each `play` in `uk` and `en`; either failure fails the command | integration     | The hook needs the built Storybook and a browser; the combination of results is U-STORIES                                               | `test-runner.ts` (guard), `run-result.spec.mjs`; run R-2; probe P-3 | automated        |
| AC-06 | No key left, proxy local only and stopped, cookies unchanged   | integration     | Listening and closing are socket behaviour (1.2). Second behaviour, removal of the directory: U-CLEAN                                   | `proxy.spec.ts`, U-CLEAN; checks in section 8                       | automated        |
| AC-07 | `test:e2e`, `test:api`, `test:speed` keep `http`               | unit            | The addresses are pure values of the switch; the final `test:e2e` and `test:api` runs confirm                                           | `env.spec.ts`                                                       | automated        |
| AC-08 | Record and `README.md`                                         | acceptance-only | A document; read it against the outputs of the runs                                                                                     | `reviews/checks.stage1-browsers.md`, `README.md`                    | automated        |

For AC-08 `automated` means "not observable in the running app": the evidence is the tester's reading, as no test proves it.

## 3. Placement rules applied

- Verdicts, arguments, counts, cleanup order and address values: `unit`.
- Sockets and the story hook: `integration`.
- `e2e` only for WebKit, with the existing journeys. No check of the tooling is repeated as a journey.
- Product behaviour is not retested. A repair brings its own test at the lowest layer that fails without it (D-01).

## 4. E2E budget

17 tests (J-1 to J-9, R-1 to R-8). No new journey, no new test file under `src/`; only `@main` tags, `tabTo` and the phone settings change. Nothing goes to `playwright-test-planner` or `-generator`.

## 5. Build order

First, before any change: run the current `pnpm test:storybook` once and note its time (nothing measured exists; `risk.md` 5.3 asks for before and after).

| Step | Work                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------- |
| 1    | A-7: ports 5373, 5374, 5375, 5379 free (tried 2026-12-28)                                             |
| 2    | Proxy with test 1.2, certificate, switch with tests 1.3: what A-1 needs                               |
| 3    | A-1: WebKit keeps the cookies and signs in. If false, stop and ask                                    |
| 4    | A-2: signed upload and download in WebKit and from Node, map tiles with `Range`                       |
| 5    | A-3: Google journey back to the `https` callback                                                      |
| 6    | A-4: `Alt+Tab` in the real journeys (tried on a small page: true)                                     |
| 7    | A-5: language before the first story of a file (the plain way was seen not to work for the first one) |
| 8    | Runner with its unit tests, tags, `tabTo`, phone settings, documents                                  |
| 9    | Run R-0, then WebKit runs and probes                                                                  |
| 10   | Run R-1 on the final code                                                                             |

**R-0:** `PLAYWRIGHT_BROWSERS_PATH` points to an empty folder outside the repository, so WebKit really cannot start. `pnpm test:webkit` runs in that state and the output is kept.

## 6. Regression scope

- `tests/api/stack/env.spec.ts`; `pnpm test:api` (shared `env.ts`, `services.ts`).
- `pnpm test:e2e`: helpers and settings of the journeys change. A changed helper must still fail: in a temporary probe, `tabTo` throws for an element that cannot be reached and the map measure is 0 before a selection, in Chromium and WebKit.
- `pnpm test:storybook`: the runner changes. CI uses the names `test:storybook` and `test:e2e`; keep them.
- `pnpm typecheck` covers the two `tests/perf/*.mjs` importers as far as their types are included; otherwise check them by reading.
- `tests/e2e/playwright.config.ts`: the diff shows no change of behaviour.

## 7. Proving that the commands can fail

Temporary changes, made by the developer after code review and before acceptance, never while a tester or another suite runs.

1. Before: keep the output of `git status --porcelain --untracked-files=all` and a checksum of `git diff`.
2. Keep each change as a patch or file in the session scratchpad; apply, run, remove with `git apply -R` or delete the one added file. Never `git checkout`, `restore` or `stash`: the tree holds uncommitted work.
3. After: both outputs of step 1 are identical. Note the probe, the command, its exit code and the quoted lines in the record.

| Probe | Temporary change                                                                                                                                                                                                                  | Expected                                                      |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| P-1   | One assertion of one of the eight journeys made false; `pnpm test:webkit`                                                                                                                                                         | `PASSED`, 9 of 9, the title named, exit 0                     |
| P-2   | One assertion of one main journey made false; same command                                                                                                                                                                        | `FAILED`, exit not 0                                          |
| P-3   | An added story file: the first story's `play` checks that the page language equals the language of the run at its start (passes twice); the second expects a Ukrainian word only, so it fails in `en` only. `pnpm test:storybook` | `uk` passes, `en` fails, story and language named, exit not 0 |
| P-4   | No file change: run the runner with `node` by its absolute path and a `PATH` without `openssl` (a `PATH` without `/usr/bin` would break `pnpm` itself)                                                                            | Message names `openssl`, `NOT RUN`, exit not 0                |
| P-5   | No file change: interrupt a run during the journeys (signal only the process that was started)                                                                                                                                    | No `PASSED` line; section 8 checks hold                       |

Do not add a journey file for P-1 or P-2: the count of 17 would fail the runner for another reason. The failure of `uk` alone is covered by U-STORIES.

## 8. Acceptance

One tester is enough: `risk.md` asks for no specialist pass, and the three charters are independent of each other only in order. The tester works alone on the computer, after the recorded runs.

| Proved by recorded runs (read, not rerun) | Done by the tester                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-02, AC-03 (R-1: `pnpm test:webkit`)    | Charter 1: `https` run in WebKit with network and console open: upload, gallery, video preview, map, Google sign-in; any blocked or `http` request by an `https` page is a finding                                                                                                                                                                  |
| AC-04 (R-0, P-2, P-4, unit tests)         | Charter 2: the nine main journeys by eye in WebKit, 360 and 1280 px, `uk`: dialogs, date and file fields, map, focus                                                                                                                                                                                                                                |
| AC-05 (R-2: `pnpm test:storybook`, P-3)   | Charter 3 and AC-06: after a passed, a failed and an interrupted run (the developer's R-1, P-2, P-5, or short runs of the tester's own): `git status --untracked-files=all --ignored` shows no key or certificate, the temporary directory is gone, nothing listens on 5373 to 5375 and 5379, no process left, no certificate added to the keychain |
| AC-07 (final `test:e2e`, `test:api`, 1.3) | AC-06 cookies: on a signed-in `https` visit the four cookies keep `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`                                                                                                                                                                                                                         |
|                                           | AC-08: the record and `README.md` against the run outputs, including the 17 results, the version, story counts and times, differences, repairs, "not proved"                                                                                                                                                                                        |

Charters 1 and 2 need the `https` stack to stay up, and the runner stops it when the journeys end. The developer must hand over a way to hold it: the certificate, proxy and switch usable from a temporary script or a temporary pausing test, removed as in section 7.

## 9. Test data and environment

- `pnpm infra:up` done, `pnpm dev` stopped, ports of 5.1 free. Playwright 1.66.1 with Chromium and WebKit installed. `openssl` on the path.
- Data: that of the journeys, a freshly prepared stack. No new accounts, roles, flags or external stubs.
- Long runs: keep the computer awake (`caffeinate -i`); a sleep has spoiled runs before (`reviews/pipeline.stage1-restore.md`, and the API run of 2026-12-26).

## 10. After a repair (D-07)

| Repair                                                      | Run                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screens only (application or, after asking, shared package) | Its new test, unit tests of the package, `pnpm test:storybook` if a component or story changed, `pnpm test:webkit` if it was found there, `pnpm test:e2e` if a journey touches the screen. **No service integration tests** |
| Test tooling                                                | Its unit tests and the command it serves                                                                                                                                                                                    |
| A service (within D-01, otherwise ask)                      | Unit, integration and contract of that service, `pnpm test:api`, `pnpm test:webkit`                                                                                                                                         |

A finding is rechecked at its point only. **The complete set runs once, after the last repair**, on the final tree, one command after another:

1. `pnpm --filter @msrp/contracts check:generated`
2. `pnpm lint`
3. `pnpm typecheck`
4. `pnpm test:unit`
5. `pnpm build`
6. `pnpm test:contract`
7. `pnpm test:integration` (runs identity, complaint, media, backup and the backup system test in turn)
8. `pnpm test:api`
9. `pnpm test:e2e`
10. `pnpm test:storybook`
11. `pnpm test:webkit`

`pnpm test:speed` is not in the set: it is run by hand before a release (`TESTING.md` 7) and this slice does not change what it uses.

**Never beside each other:** none of 6 to 11 runs while another of them runs, and none beside `pnpm dev`, another agent's run or `pnpm infra:down`. Recorded reasons: the database server has 100 connections; integration and API tests timed out while the story run was going. `test:webkit`, `test:e2e` and `test:api` also share databases, broker space and ports.

**Times:** the only figure found for journeys is 24 s for 11 journeys plus preparation (`stage1-media/test-plan.md:224`), too old to predict 17 journeys in a browser. No measured duration was found for the story command or the complete set, so none is stated. The record takes the story times (before the change and per language) and the time of `test:webkit`. CI limits the story job to 15 minutes (not a measurement).

## 11. Gaps

| ID  | Gap                                                                                                                                                         | Proposed handling                                                                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| G-1 | AC-04 (a) needs a computer state in which WebKit cannot start                                                                                               | R-0 makes it with an empty browser folder                                                                                |
| G-2 | AC-04 (c) says `pnpm test:webkit` without `openssl` on the path; `pnpm` needs the system path, which on macOS has an `openssl`                              | P-4 starts the runner directly; U-NOTRUN covers the absent program                                                       |
| G-3 | AC-05 "every story with a `play` function": the guard looks at the language after `play`, and the runner output does not count plays                        | Equal story counts in both runs, probe P-3 for the first story of a file; no proof story by story at the start of `play` |
| G-4 | `risk.md` asks to fail a journey on an `http` request from an `https` page; neither the spec nor a criterion has it                                         | Charter 1 only; a browser may let such a request pass on `localhost`. Add it only if the human wants it                  |
| G-5 | An interrupted run, a taken port, infrastructure down and the count of 9 and 17 are in spec 4.1 and 4.5 but in no criterion (AC-06 says "passed or failed") | Unit tests and P-5                                                                                                       |
| G-6 | Real Safari, a real phone, a screen reader, built files, video playback, other systems (spec 4.9)                                                           | Not testable here; named in the record                                                                                   |

No contradiction between the criteria was found. The criteria and the specification were not changed.

## 12. Counts

- By layer (7 criteria): e2e 1 (AC-02), unit 3 (AC-03, AC-04, AC-07), integration 2 (AC-05, AC-06), acceptance-only 1 (AC-08), contract 0, api 0.
- Acceptance check: `ui` 0, `automated` 7 (AC-06 and AC-08 also checked by the tester by hand).
- E2E budget: 17 existing tests, 0 new.
