# Risk triage: stage1-browsers (slice 9d-2)

Date: 2026-12-28. By reading only: nothing was started, `.env` was not read. Written without `spec.md` or the acceptance criteria. Inputs: `reviews/reconcile.stage1-browsers.md` (M-4 to M-8, measured facts), `ba-business.stage1-missed-checks.md` (3, 4.2, 5), `ba-technical.stage1-missed-checks.md` (4.1, 4.2, 4.4, 5 to 7), targeted code reads.

## 1. Tier: Standard

The slice adds test tooling and repairs only what it finds. It changes no rule of auth, permissions, personal data or money, no migration and no contract; cookies stay as they are (M-5). A repair that touches cookies, origins, sessions, permissions, visibility or file links is not a small repair under M-4: ask the human, and treat that point as Critical.

## 2. Risk labels

| Label             | Applies              | Evidence                                                                                             |
| ----------------- | -------------------- | ---------------------------------------------------------------------------------------------------- |
| `auth`            | yes, test settings   | `https` changes `ALLOWED_ORIGINS`, the app addresses and the Google callback of the test stack (M-5) |
| `pii`             | no                   | Made-up accounts only; no change to what is stored or shown                                          |
| `money`           | no                   | Nothing billed                                                                                       |
| `data-integrity`  | yes, narrow          | Browsers in one run share one stack; `prepare.ts` drops databases and empties buckets                |
| `external-input`  | no                   | No new input path                                                                                    |
| `perf`            | no                   | No product change; only the run time of commands grows                                               |
| `ui`              | only through repairs | No new screen. WebKit findings, or a second language, may lead to repairs                            |
| `public-contract` | no                   | M-4 forbids contract changes. `test:e2e` and `test:storybook` are used by CI (`ci.yml`): keep names  |

## 3. Required specialist passes

| Pass          | Required? | Triggered by                 | Reason                                                                                                                                                                                                                                                                                          |
| ------------- | --------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | **no**    | `auth` in test settings only | No product behaviour changes, so there is nothing running to attack. The risks are in the diff (key, origins, TLS checks, listen address): code review checks section 4. Reopen if a file under `services/` or `apps/*/src` that handles cookies, origins, session, visibility or links changes |
| performance   | **no**    | no trigger                   | No query, route or bundle change. Command duration is a measurement (criterion 3), not a pass                                                                                                                                                                                                   |
| accessibility | **no**    | no planned UI change         | The story run already applies axe at 360 and 1280 px in both languages (`test-runner.ts`); M-7 adds the actions. Keyboard walks and zoom were the subject of 9d-1; a screen reader is 9e. Reopen if a repair changes focus, a dialog or a shared component in `packages/ui`                     |

## 4. Risks

| Risk                                                       | Evidence                                                                                                                     | What holds it                                                                                                                                                                                                                                |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Certificate or key is committed                            | `.gitignore` has no `*.pem`, `*.key`, `*.crt`; only `test-results/` is covered                                               | Make it at run time in an ignored folder (not in `outputDir`, which Playwright empties). No CA added to the macOS or system trust store. `git status --untracked-files=all` shows no key or certificate                                      |
| Test settings reach other suites or production             | `url()` and `stackEnv()` in `tests/api/stack/env.ts` are also used by `test:api` and `tests/perf/*.mjs`                      | Apply `https` only to the browser-test servers. No switch in product code that relaxes cookies, origins or TLS. `ignoreHTTPSErrors` only in `tests/e2e`; never `NODE_TLS_REJECT_UNAUTHORIZED=0`                                              |
| A TLS front exposes the test stack or MinIO to the network | The stack has a public root password and raised limits; MinIO also holds development buckets with `.env.example` credentials | Listen on loopback only. Vite keeps its default host                                                                                                                                                                                         |
| File links and tiles stay `http`                           | `S3_PUBLIC_ENDPOINT` and `TILES_PUBLIC_URL` come from `.env`, not from `stackEnv()`                                          | Set both for the `https` run. The storage front must keep the `Host` header, or signed uploads and links fail. Fail a journey on any `http` request made by an `https` page: localhost exceptions can hide it in one browser and not another |
| Green without a browser                                    | WebKit does not start; `test.skip` by `browserName`; `retries: 1` in CI                                                      | Result lists tests passed per browser with versions: 9 main per browser, 0 retries, 0 unexplained skips. WebKit not started means "not verified", never passed                                                                               |
| Green without the language                                 | `test-runner.ts` inherits the language of the previous story                                                                 | Set it before each story and assert it when `play` starts. `run-tests.mjs` must fail if either run fails; the second exit status must not replace the first                                                                                  |
| Checks weakened for WebKit                                 | Density 2 halves the meaning of the width limits (`canvas.ts`); Tab skips controls                                           | Density 1. A different key only in WebKit, with the same order and focus assertions. No longer timeouts, wider colour tolerance or retries for Chromium                                                                                      |
| Another run spoils this one                                | `admin-categories.spec.ts` expects 5 categories; journeys reuse buildings                                                    | A freshly prepared stack                                                                                                                                                                                                                     |
| Usual commands grow                                        | 613 stories run twice; a second browser would double `test:e2e`                                                              | WebKit in its own command (reconcile, default); record story run time before and after against the CI limit of its job                                                                                                                       |
| Shared development system                                  | Same PostgreSQL, RabbitMQ, Redis, MinIO, Mailpit                                                                             | Keep `assertSeparate`; no `pnpm dev`, `test:api` or story run beside the browser run; no `infra:down`. Test mail in the shared Mailpit and reading development tiles are existing behaviour                                                  |

## 5. NFR criteria needed

1. **Contained.** The repository gets no key or certificate; cookies and product defaults for origins and TLS are unchanged; every new listener is on loopback; `test:api` and `test:speed` still use their `http` addresses.
2. **Really run.** Each result names browser and version and the counts of passed, failed and skipped, with no retry; the story result shows every story with `play` run in `uk` and in `en`, and either failing run fails the command.
3. **Cost known.** `test:e2e` runs no new browser; the durations of the story command (before and after) and of the WebKit command are written down.

## 6. Exploratory charters

1. Explore the `https` run of WebKit with the browser network and console log open, through upload, gallery, video preview, map and Google sign-in, to discover blocked or `http` content and errors that no journey asserts.
2. Explore the nine main journeys by eye in WebKit at 360 px and 1280 px in `uk`, with dialogs, date and file fields and the map, to discover broken layout or focus that role locators pass over.
3. Explore the repository and the computer after a normal, a failed and an interrupted run (`git status`, ignored folders, listening ports, processes), to discover a left key, a server still listening or a next run that uses an old one.

## 7. Gaps that need a criterion or a decision

1. Which scheme Chromium uses: `test:e2e` should stay as it is, or the change of the usual gate must be stated.
2. Firefox: settled. The human took it out on 2026-12-28 ("skip FF"); a person tries it in 9e.
3. Which browsers CI installs and runs; `ci.yml` installs only Chromium and has never run.
4. A pass in WebKit is not "works in Safari", and journeys use the Vite development server, not the release build. Name both in the result.
