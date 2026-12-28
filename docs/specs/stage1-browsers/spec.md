# Specification: stage1-browsers (slice 9d-2)

Date: 2026-12-28, code at `c2acb78` plus the uncommitted work of 9d-1. Tier: Standard.

Sources: `reviews/reconcile.stage1-browsers.md`; `reviews/ba-business.stage1-missed-checks.md` (BA; sections 3, 4.2, 5), `reviews/ba-technical.stage1-missed-checks.md` (BT; 4.1, 4.2, 4.4, 5 to 7), `reviews/reconcile.stage1-missed-checks.md`; `REQUIREMENTS.md` NFR-01 to NFR-03; `TESTING.md`; `tests/e2e`, `tests/api/stack`, `packages/ui/.storybook`.

## 1. Goal and user value

Residents and city staff use other browsers than Chromium, and either of two languages. The main journeys are shown to work in WebKit, the engine of Safari, and every story with actions is used in Ukrainian and in English, so that a release can repeat both proofs with one command each.

## 2. Scope

**In scope**

- The 17 browser journeys run in WebKit over local `https`, by a new command.
- The story command runs every `play` function in `uk` and in `en`.
- The test tooling this needs: a configuration, a runner with a certificate and a proxy, addresses of the test stack, helpers of the journeys.
- Repairs within section 4.6, the record of section 4.7, and short additions to `README.md`, `TESTING.md` and `ARCHITECTURE.md`.

**Out of scope**

- Firefox: taken out by the human on 2026-12-28 ("skip FF"), a person tries it in 9e.
- Real Safari, a real phone, a real screen reader (9e). Release rules (9f).
- New journeys or stories. Any planned change of product code, contract, permission, cookie or migration.
- `https` for development, production or the API tests. CI for the new command (run by hand).

## 3. Decisions

| ID   | Source                        | Decision                                                                                                                                                                                                                                                                                                                      |
| ---- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | M-4                           | Repairs in closed steps: blockers and small majors (one application or service; no change of contract, migration, permission or approved text), each with a test that fails without it. Shared packages: ask first. More than five blockers and majors together, a returning finding or one still open after the recheck: ask |
| D-02 | M-5                           | Sign-in in WebKit uses local `https`, for the browser tests only. Cookies stay as they are                                                                                                                                                                                                                                    |
| D-03 | M-6, changed 2026-12-28       | Nine main journeys must pass in WebKit: five of residents, two of the portal, one of both, one of the admin panel. The other eight are run and recorded                                                                                                                                                                       |
| D-04 | M-7                           | Every story with actions runs its actions in `uk` and in `en`, in the usual story command                                                                                                                                                                                                                                     |
| D-05 | M-8, changed 2026-12-28       | Firefox does not start on this computer and is left out ("skip FF"). A person tries it in 9e                                                                                                                                                                                                                                  |
| D-06 | Default of the reconciliation | WebKit has its own command, run before a release and after changes to map, sign-in or dialogs, not in every regression                                                                                                                                                                                                        |
| D-07 | 2026-12-28                    | After a repair that only affects screens the service integration tests are not repeated; the complete set runs once at the end                                                                                                                                                                                                |

## 4. Functional behavior

The product behaves as before. This section is the behaviour of the two commands.

### 4.1 The command for WebKit

`pnpm test:webkit` runs the 17 journeys in WebKit. Any argument is refused and nothing runs.

- Before the journeys the runner starts WebKit once and closes it. If that fails, the result is `NOT RUN`, with the first lines of the error and what to do (`pnpm --filter e2e-tests exec playwright install webkit`).
- The test stack is prepared again (empty databases). One worker, **no retries**, also with `CI` set.
- The end of the output has one line: browser, version, `PASSED`, `FAILED` or `NOT RUN`; main journeys passed out of 9; the other journeys passed out of 8, with the titles that failed.
- `PASSED` means: the browser started, all nine main journeys ran and passed, and all 17 ran (none skipped or missing). A failure among the other eight is listed and does not change `PASSED` (D-03).
- Exit code 0 only for `PASSED`. A browser that did not run is never counted as passed.
- Main journeys carry the Playwright tag `@main`; titles do not change. The runner fails if it does not find exactly 9 tagged and 17 in all.

### 4.2 The journeys

Main, must pass in WebKit (files in `tests/e2e/src`):

| No  | File                        | Test title                                                                                            |
| --- | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| J-1 | `sign-in.spec.ts`           | `AC-25 AUTH-05: register on a district page, confirm elsewhere, land there`                           |
| J-2 | `sign-in.spec.ts`           | `AC-24 AUTH-05: password and Google both return to the district page`                                 |
| J-3 | `map-object.spec.ts`        | `AC-01 AC-02 AC-29 MAP-04 MAP-05: a click opens the object that is drawn on top`                      |
| J-4 | `submit-complaint.spec.ts`  | `stage1-complaints AC-60 AUTH-05 CMP-07 CMP-08: a guest who registers first submits a complaint`      |
| J-5 | `followed-rejected.spec.ts` | `stage1-moderation AC-52 AC-53 HIS-05 HIS-07: the own complaint, and a followed one that is rejected` |
| J-6 | `sign-in.spec.ts`           | `AC-44 STF-01 STF-03 STF-05: from an access request to the portal`                                    |
| J-7 | `resolve-complaint.spec.ts` | `stage1-queue AC-58 LIF-04 LIF-05 HIS-03: from the list to the evidence on a phone`                   |
| J-8 | `reopen-journey.spec.ts`    | `stage1-moderation AC-49 AC-51 PRV-06 LIF-09: hidden, reopened and resolved again`                    |
| J-9 | `admin-categories.spec.ts`  | `stage1-admin-categories AC-01 AC-04 AC-07 AC-08 ADM-06 ADM-07: a category from adding to deleting`   |

Run and recorded:

| No  | File                       | Test title                                                                                   |
| --- | -------------------------- | -------------------------------------------------------------------------------------------- |
| R-1 | `keyboard-object.spec.ts`  | `AC-34 AC-NFR-04 MAP-07: search, open, look around and close by keyboard, 1280 px`           |
| R-2 | `keyboard-object.spec.ts`  | the same title, `360 px`                                                                     |
| R-3 | `keyboard-object.spec.ts`  | the same title, `320 px`                                                                     |
| R-4 | `map-object.spec.ts`       | `AC-10 AC-11 AC-37 MAP-04: the link of an object, and three ways to close it`                |
| R-5 | `map-object.spec.ts`       | `AC-08 AC-49 MAP-02 MAP-06: on a phone, what was chosen in a list is in sight`               |
| R-6 | `map-object.spec.ts`       | `AC-12 AUTH-05: a guest signs in from the window and is back at the object`                  |
| R-7 | `submit-complaint.spec.ts` | `stage1-complaints AC-60 AUTH-05 CMP-07 CMP-08: a guest with an account submits a complaint` |
| R-8 | `submit-complaint.spec.ts` | `stage1-complaints AC-66 CMP-04: discarding with Back leaves nothing behind`                 |

### 4.3 Differences of browsers that the tests may absorb

Each one is explicit in the code, chosen by browser name, and written in the record. No test is skipped, no assertion removed, no threshold or tolerance widened, no wait lengthened for one browser without a written measured reason.

| Difference                                                            | Treatment                                                                                                                                                                                                              |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab in WebKit skips links and buttons (a Safari setting)              | `tabTo` presses `Alt+Tab` (Option+Tab) in WebKit and `Tab` elsewhere. Same targets, same limit of 60 presses, same focus checks. The record says that Safari with default settings needs Option+Tab for these journeys |
| "Desktop Safari" draws at density 2, which would halve the map limits | The WebKit project sets `deviceScaleFactor: 1` (BT F-4)                                                                                                                                                                |
| Test certificate                                                      | `ignoreHTTPSErrors` in the WebKit project only                                                                                                                                                                         |

A helper changed for one browser also serves Chromium: its checks must still be able to fail (the map measure stays 0 before a selection; `tabTo` still throws for an element it cannot reach).

### 4.4 Stories in both languages

- `pnpm test:storybook` keeps its name, builds once and runs the runner twice: `uk`, then `en`. The second runs also if the first failed. It ends with the result and the story count of each language; exit code 0 only if both pass.
- **Clean start:** before **each** story the language of the run is set. No story inherits the language of the story before. After its `play`, the runner fails the story if the page is not in the language of the run.
- The `uk` run keeps all present checks after `play` (both languages, 360 and 1280 px, axe). The `en` run adds only `play` and the language guard, because those checks already cover `en`.
- **Text or data of one language:** a `play` takes expected text from the current language (as `texts(globals)` does). Typed data (names, addresses, search queries in Cyrillic) stays in both runs. No story is excluded from a language or pins one. A story that by its purpose can hold in only one language is brought to the human.
- A failure caused by an expected word of the other language is a test defect and is corrected. A wrong or missing text for the user, a control not found by its name, or a lost focus is a product defect (4.6).
- **Run time:** not measured before; the second run has no axe or width checks, so it should cost less than the first (assumption). Both times are recorded. The CI job `storybook` has a limit of 15 minutes; if the measured time comes near it, tell the human.

### 4.5 Errors of the tooling

| Case                          | Result                                                                     |
| ----------------------------- | -------------------------------------------------------------------------- |
| `openssl` is missing or fails | Message naming `openssl`; WebKit does not run, `NOT RUN`; exit code not 0  |
| A proxy port is taken         | Message with the port; `NOT RUN`; nothing is reused                        |
| Infrastructure is not up      | The preparation fails; `NOT RUN`, never `PASSED`                           |
| The run is interrupted        | No `PASSED` line; the proxy stops and the certificate directory is removed |

### 4.6 What may be repaired, what goes to the human

| Found                                                                                                       | What happens                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A difference of the test tool or browser setting, and the product still gives the user what the test proves | Handled in the test (4.3), reason recorded                                                                                                              |
| Blocker: a main journey cannot be finished, hidden or personal data gets out, data is lost                  | Repaired here if within D-01, with a test that fails without the fix; otherwise ask                                                                     |
| Major: a realistic action gives a wrong result                                                              | Repaired here if it stays in one application or service with no change of contract, migration, permission or approved text; otherwise the human decides |
| The repair is in a shared package (`packages/*`, among them `ui`, `map`, `i18n`)                            | Ask first                                                                                                                                               |
| It would need a weaker cookie or any change of sign-in                                                      | Ask; never done on the agent's own decision                                                                                                             |
| Minor                                                                                                       | `reviews/backlog.stage1-browsers.md`                                                                                                                    |

Ask also when D-01 says so: more than five blockers and majors, a returning finding, or one open after the recheck.

### 4.7 The record

`reviews/checks.stage1-browsers.md`: date; commit and whether the tree had uncommitted changes; computer system; version of WebKit as the runner prints it; a table of the 17 journeys (`passed`, `failed`, `not run`); story files, stories and time for `uk` and for `en`; every difference of 4.3 that was used; every repair and exception; the section "Not proved" (4.9). It never says "works in Safari".

### 4.8 Firefox (D-05)

Not part of this slice. Firefox 1589 cannot create its folder in `~/Library/Application Support` when it is started from this terminal. NFR-01 to NFR-03 name no browser, so no requirement changes. Whether the product works in Firefox stays unproved until a person tries it in 9e.

### 4.9 Not proved by this slice

Firefox; real Safari; a real phone; a screen reader; the built files, because the journeys use the Vite development server (BT F-6); playback of video; browsers on other systems than this computer; `https` of a real installation; Chromium over `https`; good English, real server errors or emails in stories.

## 5. Technical design

No module boundary, public contract or data ownership changes, so this stays short.

### 5.1 `https`: a proxy in the test tooling

| Address                                                    | In the WebKit run                                                                                             | Why                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| citizen-web                                                | `https://localhost:5373` to Vite `http` 5273                                                                  | `__Host-` cookies in WebKit                                 |
| service-portal                                             | `https://localhost:5374` to 5274                                                                              | the same                                                    |
| admin-panel                                                | `https://localhost:5375` to 5275                                                                              | the same                                                    |
| API as the browser sees it                                 | `/api` on the application's own `https` address, passed by the existing Vite proxy to `http://localhost:4000` | no separate address needed                                  |
| File storage and map tiles                                 | `https://localhost:5379` to MinIO `http://localhost:9000`                                                     | an `https` page may not load or upload over `http`          |
| Gateway for fixtures, services, Google stand-in, mail stub | stay `http`                                                                                                   | not mixed content: server calls, or a whole-page navigation |

**Trade-off:** a small proxy (`node:https`, no dependency) needs no product setting and no change of a `vite.config.ts`; the cost is an extra hop that a real installation does not have. Setting up `https` in Vite would cover the applications only, not storage.

The proxy listens on the loopback addresses only, because the test stack has publicly known passwords and the storage also holds development files. It keeps the `Host` header (the signature of a storage link covers it), passes `Range` and WebSocket upgrades, and adds no `X-Forwarded-For` (the gateway trusts one hop, which the fixtures use).

**Certificate:** made at the start of each run with the `openssl` program found on the path (here OpenSSL 4.1.1), self-signed, for `localhost` and `127.0.0.1`, valid one day, in a new directory of the system's temporary folder, removed at the end. The key is never in the repository or a log. The computer's trust settings are not touched. WebKit uses `ignoreHTTPSErrors`; the Node process of Playwright, whose fixtures upload and download files, gets `NODE_EXTRA_CA_CERTS`. `NODE_TLS_REJECT_UNAUTHORIZED` is not used.

### 5.2 Addresses that depend on the application address

One switch, set only by the new runner, read in `tests/api/stack/env.ts` and `services.ts`. When set, these follow the `https` addresses:

- `CITIZEN_WEB_URL`, `SERVICE_PORTAL_URL`, `ADMIN_PANEL_URL` (links in emails; return addresses of sign-in)
- `ALLOWED_ORIGINS` and `ADMIN_PANEL_URL` (the CSRF guard compares `Origin`); the fixtures' `Visitor` takes its origin from the same `url()`
- `VITE_SERVICE_PORTAL_URL`, `GOOGLE_CALLBACK_URL`
- `S3_PUBLIC_ENDPOINT` and `TILES_PUBLIC_URL` (today inherited from the environment of development)

Vite still listens on 5273 to 5275 and is waited for there. When the switch is not set, every value is as today; `pnpm test:e2e`, `pnpm test:api` and `pnpm test:speed` never set it.

### 5.3 Affected files

| Where                                                                                                                 | Change                                    |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `tests/e2e`: new configuration for `webkit`, new runner and proxy                                                     | 4.1, 5.1                                  |
| `tests/e2e/src`                                                                                                       | `@main` tags, `tabTo`, the phone settings |
| `tests/api/stack/env.ts`, `services.ts`                                                                               | the switch                                |
| `package.json` (root and `tests/e2e`)                                                                                 | `test:webkit`                             |
| `packages/ui/.storybook/test-runner.ts`, `run-tests.mjs`                                                              | 4.4                                       |
| `README.md`, `TESTING.md` (which browsers run when; language of `play`), `ARCHITECTURE.md` ("three browser journeys") | documents                                 |

`playwright.config.ts` behaves as before: one project `chromium`, `http`. No data model, API, contract, event or migration change.

### 5.4 Read in the code

- The four cookies are `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax` (`packages/service-kit/src/cookies.ts`).
- The applications call `/api` through their Vite development proxy; no Vite configuration sets `https`.
- A change needs `x-msrp-csrf` and an `Origin` from `ALLOWED_ORIGINS` or the admin panel's; `origins.ts` accepts `https`.
- Storage links are signed for `S3_PUBLIC_ENDPOINT`; tiles come from `TILES_PUBLIC_URL`; email links from the application URLs.
- The identity service accepts an `http` Google issuer only with its local-issuer allowance of test starts; the stand-in redirects to `GOOGLE_CALLBACK_URL`.
- The story runner switches the language after each story to `uk`, then `en`, and never back.

### 5.5 Assumptions to prove first in the build, in this order

| ID  | Assumption                                                                                                                              | If false                                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-1 | WebKit keeps the cookies and signs in through the proxy with `ignoreHTTPSErrors` (tried only on a throw-away page)                      | Ask                                                                                                                                                                                                               |
| A-2 | A signed upload and download work through the storage proxy in WebKit and from Node; map tiles load with `Range`                        | Change the proxy; else ask                                                                                                                                                                                        |
| A-3 | The Google journey returns from the `http` stand-in to the `https` callback with the sign-in cookie                                     | Put the stand-in behind the proxy too (test tooling)                                                                                                                                                              |
| A-4 | `Alt+Tab` in Playwright WebKit reaches links and buttons                                                                                | Ask; no computer setting is changed. Tried on 2026-12-28 on a small page: true, also backwards with `Alt+Shift+Tab`                                                                                               |
| A-5 | Setting the language before a story makes its `play` run in it, also for the first story of a file, without disturbing the story before | Set it another way in the runner. Tried on 2026-12-28 with the built stories: later stories play in the language set before them; the first one after opening the page still showed `lang="en"` when `uk` was set |
| A-7 | Ports 5373, 5374, 5375, 5379 are free                                                                                                   | Choose others                                                                                                                                                                                                     |

### 5.6 Checks at hand-off

Lint, type check, unit tests of the changed packages; `pnpm test:e2e`, `pnpm test:api` (shared stack files), `pnpm test:storybook`, `pnpm test:webkit`, one after another, never together. Service integration tests follow D-07.

## 6. Non-functional requirements

- **NFR-01:** all `play` functions pass in `uk` and `en` (AC-05).
- **NFR-02:** J-7 and J-8 keep their 360 px overflow checks in WebKit (AC-02).
- **NFR-03:** the story run keeps axe at `wcag2a` to `wcag22aa` (AC-05). The keyboard journeys are recorded (AC-03).
- **Security:** AC-06.

## 7. Open items

None.

## 8. As built

Accepted by the human on 2026-12-28, with one known failure of a test helper (below). Results: `reviews/checks.stage1-browsers.md`.

- **`pnpm test:webkit`:** `tests/e2e/browsers/` (runner, certificate, proxy, verdict) and `tests/e2e/webkit.config.ts`. The configuration lies beside the usual one, because the folder of the servers is relative to it. The tests of the runner use `node --test`, not Vitest as planned, so that no dependency is added.
- **Address switch:** `MSRP_TEST_HTTPS` in `tests/api/stack/env.ts`; only the WebKit runner sets it.
- **Journeys, every browser:** the windows of earlier journeys are closed (`tests/e2e/src/fixtures/browser.ts`), because the recorded traces of open windows slow WebKit down.
- **Stories:** `pnpm test:storybook` plays every story in `uk`, then in `en`; the checks after `play` belong to the `uk` run.
- **D-1, product repair:** the date filters of the staff portal accept a typed date (`day-field.tsx`, story `DateTyped`). No contract, permission, text or migration changed.
- **Known failure:** the integration tests of `complaint-service` sometimes stop with "The service did not start" (W-13); repaired separately from this slice.

13 minors are in `reviews/backlog.stage1-browsers.md`.
