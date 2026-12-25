# Test plan: stage1-complaints

Tier: critical. Inputs: `acceptance-criteria.md` (80 criteria: AC-01 to AC-74, AC-NFR-01 to AC-NFR-06), `spec.md`, `risk.md`, `docs/app-core/TESTING.md`, `reviews/ba-technical.stage1-complaints.md` section 6 and the existing tests. Planned only: nothing here has been run, and no suite time has been measured.

## 1. Layer map

Each AC appears once, at the layer that carries its proof. "Split:" marks a second behaviour proved elsewhere. All paths are planned unless marked "exists". Test titles start with the AC-ID and requirement ID.

| Key | Path | Runs against |
|---|---|---|
| `U-CMP` | `services/complaint-service/src/` | Nothing external |
| `I-CMP` | `services/complaint-service/test/integration/service/` | In-process complaint app with injected `Clock`; real PostgreSQL (own database per file), RabbitMQ (own vhost); HTTP stand-ins for geo and catalog; real media-service as a child process (own database, `-test` buckets, real tools container and ClamAV) |
| `F-CMP` | `services/complaint-service/test/integration/faults/` | As `I-CMP`, with complaint-service as a child process (`kill -9`) and the fault proxy. Serial |
| `I-CAT`, `I-MED`, `I-ID`, `I-GW` | `services/{catalog,media,identity}-service/test/integration/`, `services/api-gateway/test/integration/` | As today |
| `API` | `tests/api/src/` | Full stack through the gateway, database `complaint_api` |
| `SB-UI`, `SB-APP` | `packages/ui/src/complaints/*.stories.tsx`, `apps/citizen-web/src/*.stories.tsx` | Storybook test runner; API functions injected as fakes, as in today's `story-kit.tsx` |
| `E2E` | `tests/e2e/src/` | Real browser, API stack and both web applications |

Geo and catalog are stand-ins in `I-CMP` because their data would otherwise be changed by SQL under other tests. What the real services do with that data is a split in `I-CAT` or the contract run. Media is real everywhere: attach, release and the evidence rule are what is being proved.

### Submission (part A)

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-01 | Submit: 201, stored values, log, attach, event | api | Whole chain; real routing and settings | `API/complaints.spec.ts` |
| AC-02 | Description and `mediaIds` boundaries | integration | HTTP answer, stored text, no rows. Split: length rule, `U-CMP` | `I-CMP/submit-input.spec.ts`; `U-CMP/domain/submit.spec.ts` (exists) |
| AC-03 | Extra fields, missing or double key | api | The gateway chooses which headers and body pass. Two key headers are sent with `node:http` | `API/complaints-input.spec.ts` |
| AC-04 | `PROCESSING` accepted, later `READY` | integration | Needs a stopped scanner: own small ClamAV, never the shared one | `I-CMP/processing-files.spec.ts` |
| AC-05 | `FAILED` and `UPLOADING` refused and named | api | Real media states through the whole chain. Split: rule, `U-CMP` | `API/complaints-files.spec.ts`; `U-CMP/domain/submit.spec.ts` |
| AC-06 | Six kinds of unavailable file look the same | api | Real accounts and media; bodies compared | `API/complaints-files.spec.ts` |
| AC-07 | Photo and video counts | api | Counts come from the real catalog. Split: rule, `U-CMP` (exists) | `API/complaints-files.spec.ts` |
| AC-08 | Disabled, foreign, unknown category | integration | Stand-in sets each case. Split: `category` null or `enabled` false, `I-CAT` | `I-CMP/submit-refusals.spec.ts`; `I-CAT/submission-rules.spec.ts` |
| AC-09 | Unknown, hidden object; city off | integration | Stand-in sets each case; city copy sync 1 s | `I-CMP/submit-refusals.spec.ts` |
| AC-10 | No route or inactive unit: saved unrouted | integration | Split: the catalog really returns `unitId` null for both, `I-CAT` | `I-CMP/routing.spec.ts`; `I-CAT/submission-rules.spec.ts` |
| AC-11 | `due_at` follows the current setting | integration | Setting changed between two submissions | `I-CMP/routing.spec.ts` |
| AC-12 | Each dependency down: 502 within 5 s, nothing saved | integration | Outages per dependency. Split: real catalog answers 503 for database refused and setting deleted, `I-CAT` | `I-CMP/dependencies-down.spec.ts`; `I-CAT/submission-rules.spec.ts` |
| AC-13 | RabbitMQ down: 201, event later | integration | `TcpProxy` on the service's broker URL | `I-CMP/broker-outage.spec.ts` |

### Repeats and failures

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-14 | Repeat returns the first complaint | integration | Changes settings and stops dependencies. Split: API-04, key passes the gateway, `API` | `I-CMP/repeats.spec.ts`; `API/complaints.spec.ts` |
| AC-15 | Same key, other content: `REUSED` | integration | Rows and files compared | `I-CMP/repeats.spec.ts` |
| AC-16 | Same moment, one complaint; keys per resident | integration | Gated interleaving (2.2) | `I-CMP/concurrency.spec.ts` |
| AC-17 | Killed while attach is held | integration | `kill -9` and proxy (SI-2) | `F-CMP/crash-before-attach.spec.ts` |
| AC-18 | Attach done, answer held or lost | integration | As AC-17 (SI-2) | `F-CMP/crash-after-attach.spec.ts` |
| AC-19 | Attach arrives after the caller gave up | integration | Proxy forwards after the first release is seen | `F-CMP/late-attach.spec.ts` |
| AC-20 | Save fails at `outbox` or `complaint_log` | integration | SQL trigger in the file's own database (SI-3) | `I-CMP/save-failure.spec.ts` |
| AC-21 | Saved, answer lost at the gateway | api | The criterion is about the gateway. The test starts its own gateway, pointed at the proxy before the stack's complaint-service. Second run (commit answer lost): integration | `API/complaint-lost-answer.spec.ts`; `F-CMP/lost-commit.spec.ts` |
| AC-22 | Time budget under slow dependencies | integration | Real delays: time is the behaviour | `F-CMP/time-budget.spec.ts` |
| AC-23 | Unfinished attempt, new content | integration | Needs the unfinished state | `F-CMP/unfinished.spec.ts` |
| AC-24 | Recovery while media is down | integration | Proxy refuses; release calls counted | `F-CMP/unfinished.spec.ts` |
| AC-25 | One photo, two keys, 20 times | integration | Both attach calls gated, so both passed the file check | `I-CMP/concurrency.spec.ts` |

### Daily limit

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-26 | 10th accepted, 11th 429; rejected counts | integration | Fixed noon on `Clock`, so a real midnight cannot break it. Split: `Retry-After` passes the gateway, `API` | `I-CMP/daily-limit.spec.ts`; `API/complaints.spec.ts` |
| AC-27 | Five at once; limit 12 and 0 | integration | The lock is proved only if all five pass the early check (2.2) | `I-CMP/daily-limit.spec.ts` |
| AC-28 | City day over both clock changes | integration | Injected `Clock`. Split: day bounds, `U-CMP` | `I-CMP/daily-limit.spec.ts`; `U-CMP/domain/local-day.spec.ts` |

### Reads, own complaints, subscriptions

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-29 | Public answers identical for everybody | api | Cookies and roles are decided by the gateway (API-05) | `API/complaints-public.spec.ts` |
| AC-30 | Moderation and hidden-file table | integration | SQL sets each row; links downloaded from storage. Split: which IDs are sent to media, `U-CMP` | `I-CMP/visibility.spec.ts`; `U-CMP/domain/visibility.spec.ts` |
| AC-31 | Rejected is in no public list, 404 as unknown | integration | Fixture rejects; bodies compared (SI-1) | `I-CMP/visibility.spec.ts` |
| AC-32 | History order and paging | integration | Fixture and `Clock`. Split: API-12, one ordering case, `API`; cursor, `U-CMP` | `I-CMP/history.spec.ts`; `API/complaints-public.spec.ts`; `U-CMP/domain/history-cursor.spec.ts` |
| AC-33 | Bad paging parameters | integration | Parsing and empty answer | `I-CMP/history.spec.ts` |
| AC-34 | Snapshots survive renames and hiding | integration | Stand-ins change, reads must not follow | `I-CMP/snapshots.spec.ts` |
| AC-35 | Own list, filter, cursor | integration | Split: foreign access, AC-36 | `I-CMP/own.spec.ts` |
| AC-36 | Permission table, CSRF | api | Gateway and service decide together | `API/permissions/permissions.spec.ts` (exists, extend); `API/complaint-access.spec.ts`. Split: assertion audience, `I-CMP/access.spec.ts` |
| AC-37 | Rejection reason, comments, evidence | integration | Fixture; real evidence links | `I-CMP/own.spec.ts` |
| AC-38 | `failedFiles` `ALL` and `SOME`, `UNSAFE` | integration | Only the own scanner knows the test signature | `I-CMP/processing-files.spec.ts` |
| AC-39 | Similar complaints | integration | Set of rows and closed public fields | `I-CMP/similar.spec.ts` |
| AC-40 | Subscribe and unsubscribe rules | integration | Rows and events counted. Split: API-19, `API` | `I-CMP/subscriptions.spec.ts`; `API/complaints-public.spec.ts` |
| AC-41 | City switched off | integration | Stand-in and 1 s sync | `I-CMP/snapshots.spec.ts` |
| AC-42 | Public limits | integration | Catalog reads its own settings. Split: one read and the 503 through the gateway, `API` | `I-CAT/limits.spec.ts`; `API/complaints-public.spec.ts` |
| AC-43 | List of unattached files | integration | Media's own states and expiry. Split: roles, in the AC-36 matrix | `I-MED/list.spec.ts` |

### Outages, events, account deletion, installation

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-44 | Reads during outages | integration | Stand-ins and proxies per dependency. Split: identity stopped is a gateway case, `I-GW` | `I-CMP/reads-degraded.spec.ts`; `I-GW/dependency-down.spec.ts` (exists, extend) |
| AC-45 | `media.ready` between attach and save | integration | Attach answer held until the event is in `processed_event`, then released | `F-CMP/event-race.spec.ts` |
| AC-46 | Unknown, repeated, late, malformed messages | integration | Real queues and dead-letter queues | `I-CMP/media-events.spec.ts` |
| AC-47 | Events wait before the first start | integration | Three proofs: both relays declare the queues; the service consumes what waited | `I-ID/complaint-queue.spec.ts`; `I-MED/complaint-queue.spec.ts`; `I-CMP/first-start.spec.ts` |
| AC-48 | No complaint event reaches other queues | api | Bindings, queues and mail stub of the whole stack. No email is sent: nothing consumes | `API/complaint-events.spec.ts` |
| AC-49 | Failing file event does not block deletion | integration | SQL trigger; asserted while the message is still being retried | `I-CMP/account-events.spec.ts` |
| AC-50 | Deletion unlinks, keeps everything else | api | identity, broker, complaint and media together (API-20) | `API/complaint-deletion.spec.ts` |
| AC-51 | Deleted-account message, session still valid | integration | Publish to one queue, assertion signed by the test | `I-CMP/account-events.spec.ts` |
| AC-52 | Submit, subscribe and delete race | integration | Both orders held by gates (2.2). Split: the burst of 20 residents as written, `API` | `F-CMP/deletion-race.spec.ts`; `API/complaint-deletion.spec.ts` |
| AC-53 | Deletion while service or broker is down | integration | Child stopped; `TcpProxy`. Split: deletion succeeds with broker down, identity | `F-CMP/deletion-offline.spec.ts`; `I-ID/complaint-queue.spec.ts` |
| AC-54 | Log is append-only, no resident ID | integration | Database rules, on the service's connection | `I-CMP/log-rules.spec.ts` |
| AC-55 | Internal routes and credentials | api | Real ports and gateway paths | `API/gateway-bypass.spec.ts` (exists, extend). Split: audience, `I-CMP/access.spec.ts` |
| AC-56 | Upgrade of an installation | acceptance-only | Needs the previous release's volumes. Split: variables, `scripts/env-file.spec.mjs` | Acceptance, 6.3 |
| AC-57 | Suites leave development data alone | acceptance-only | Compares development rows. Split: names refused, `tests/api/stack/env.spec.ts` | Acceptance |

### Screens (part B)

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-58 | Window, tabs, groups, evidence | storybook | Component states; real data is AC-32 and E2E-6 | `SB-UI/object-complaints.stories.tsx` |
| AC-59 | Empty, guest, error, hidden, show more | storybook | Faked answers reach every state | `SB-UI/object-complaints.stories.tsx` |
| AC-60 | Guest to sent complaint | e2e | See section 3 | `E2E/submit-complaint.spec.ts` |
| AC-61 | Field errors, focus, no call | storybook | `play` asserts the fake was not called | `SB-UI/complaint-form.stories.tsx` |
| AC-62 | Files refused at once; failed file | storybook | Split: pre-check rule, unit beside the component | `SB-UI/complaint-files.stories.tsx` |
| AC-63 | Send during upload, processing, retry | storybook | Faked upload breaks on demand. Split: upload state machine, unit | `SB-UI/complaint-files.stories.tsx` |
| AC-64 | Double click, lost answer, `REUSED` | storybook | Fake counts calls and compares keys. Split: one complaint exists, AC-14 and AC-21 | `SB-APP/report.stories.tsx` |
| AC-65 | Message per refusal; input kept | storybook | Table of errors to texts | `SB-APP/report.stories.tsx` |
| AC-66 | Unsaved work | storybook | Close, Escape, Back, link in a memory router; `beforeunload` registered. Split: real Back, `E2E`; browser warning, acceptance | `SB-APP/report.stories.tsx` |
| AC-67 | Session ends; draft only in memory | storybook | `play` reads storage, address and history after sign-in | `SB-APP/report.stories.tsx` |
| AC-68 | Earlier files | storybook | State by city and status | `SB-UI/complaint-files.stories.tsx` |
| AC-69 | Similar block and join | storybook | Split: kept after reload, AC-40 | `SB-UI/complaint-form.stories.tsx` |
| AC-70 | My complaints and own page | storybook | Split: return path, `return-path.spec.ts` (exists); foreign ID, AC-36 | `SB-APP/my-complaints.stories.tsx` |
| AC-71 | Public page per viewer | storybook | Split: same public answer, AC-29 | `SB-APP/complaint-page.stories.tsx` |
| AC-72 | Deletion dialog text | storybook | Exact text in both languages | `SB-APP/account.stories.tsx` (exists, extend) |
| AC-73 | Texts, languages, city time zone | storybook | Runner already fails on the other language. Split: every key of spec 4.11 against the table, and date format under `TZ=America/New_York`, unit | All new stories; `packages/i18n` spec |
| AC-74 | Required stories exist and pass axe | storybook | A unit spec lists the required story names, so a missing story fails | `pnpm test:storybook`; `packages/ui/src/complaints/story-list.spec.ts` |

### Non-functional

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-NFR-01 | No ID, text or secret in log, events, logs | api | Logs of real processes. Split: the AC-18 failure path, captured output in `F-CMP` | `API/log-scan.spec.ts` (exists, extend); `F-CMP/crash-after-attach.spec.ts` |
| AC-NFR-02 | Public answers match closed schemas | api | Real answers validated. Split: every public schema is closed, `packages/contracts` spec | `API/complaints-public.spec.ts` |
| AC-NFR-03 | Read p95 under 500 ms | acceptance-only | Machine dependent (SI-6) | `tests/perf/complaint-reads.mjs` |
| AC-NFR-04 | Submission p95 under 2 s | acceptance-only | Machine dependent | `tests/perf/complaint-submit.mjs` |
| AC-NFR-05 | Keyboard and screen reader | acceptance-only | VoiceOver or NVDA in `uk`. Split: tab keys, focus, announcements in `play` | Acceptance and accessibility pass |
| AC-NFR-06 | 360 px and 200% zoom | storybook | Runner already checks overflow at 360 px; add long-text and long-name stories. Split: zoom, acceptance (SI-5) | All new stories |

## 2. Placement rules and supporting tests

- Rules (submission checks, local day, visibility, cursor, key comparison, log entry): `unit`. Database, attach, recovery, queues, crashes: `integration`. Access, routing, cross-service chains, logs: `api`. Screens: `storybook`. One journey: `e2e`.
- New pacts and matrix rows come before the code (2.5).

### 2.1 Design requirements on the implementation

- `Clock` for every domain time. Recovery age and leases use database time, so tests move `updated_at` and `lease_until` by SQL instead of waiting.
- Callable runs: `runRecovery()`, `publishPending()`, `handle(event)`, city sync. Timers start only from `main.ts` or a test that asks.
- The lease outlives a request (over 5 s) and ends before the recovery age of the tests (10 s): about 6 s (SI-2).
- A failed or unknown save frees the lease (SI-3).
- Recovery records nothing in logs that pairs account and complaint.

### 2.2 Determinism: gates, not sleeps

- The fault proxy gate has `arrived` (a promise), `release()`, `discard()`, and it records every call. A test awaits `arrived`, acts, then releases. A gate never reached fails the test.
- Calls are limited to 1.5 s by the product, so a gate is released at once after the act. Real delays are used only where time is the behaviour (AC-22, the 409 branch of AC-16).

| Race | Gates | Fails if |
|---|---|---|
| AC-16 | (a) first attach held until the second request is in: second answers 200. (b) geo, catalog and media each delayed 1.1 s: second answers 409 with `Retry-After: 1` | Either branch is missing; two complaints |
| AC-19 | Attach held; forwarded only after the first `release` call is seen; then the second is awaited | There is no second release |
| AC-25 | Both attach calls held until both arrived | The loser releases the winner's files |
| AC-27 | All five attach calls held until five arrived | The limit is checked only before the lock |
| AC-52 submit | Attach held, deletion delivered and consumed, released: 401. Other order: submit, then delete | No erased check in the saving transaction |
| AC-52 subscribe | Test session holds `LOCK TABLE complaint_subscriber IN SHARE MODE`; `PUT` waits inside its transaction (seen in `pg_locks`); deletion published; lock dropped. Other order: delete, then `PUT`: 401 | No per-resident lock |
| AC-45 | Attach answer held until `processed_event` has the event | The attach answer overwrites `READY` |

- "Still attached 60 s later" (AC-21, AC-25) is proved by a canary: an aged unfinished record is inserted and awaited until recovery removes it. Recovery has then run over everything older.
- "Within 40 s" uses intervals of 1 s and 10 s with `vi.waitUntil` or `expect.poll`.
- Each row's "Fails if" column is checked once by breaking the code on purpose before review (`pipeline-eval` seeds).

### 2.3 Helpers to build first

| Helper | Where | Used by | Kept out of production |
|---|---|---|---|
| HTTP fault proxy (hold, delay, drop, discard, record), with its own spec | `packages/test-kit/src/http-fault-proxy.ts` | `F-CMP`, `I-CMP`, AC-21 | `test-kit` stays a dev dependency |
| Harness: stand-ins, media child, signed assertions, child complaint-service, canary, event collector | `services/complaint-service/test/integration/` | `I-CMP`, `F-CMP` | Under `test/` |
| Test clock entry point | `services/complaint-service/src/main.test.ts`, script `start:test`, port `COMPLAINT_TEST_CLOCK_PORT`, bound to 127.0.0.1 (as identity) | Acceptance, API stack | `main.ts` and `start` never import it |
| `complaint-fixture` (`take`, `close`, `reject` at a given time) | `services/complaint-service/test/fixture/`, exported as `./test-fixture` | `I-CMP`, `API`, `E2E`, acceptance | Under `test/`; uses the domain and the store; evidence goes through media `attach`; no status by SQL; publishes no event |
| Own scanner export | `media-service` export of `test/integration/own-scanner.ts` | AC-04, AC-38 | Test export, as `./test-files` |

Guard, `U-CMP/dependencies.spec.ts`: no file in `src/` imports from `test/` or `@msrp/test-kit`; neither is in `dependencies`; `main.ts` and `start.ts` mention no test clock. The fixture has its own spec: it cannot close without `READY` evidence.

Media children of parallel files get their own port (which names the job label and work folder), database, buckets and vhost.

### 2.4 Silent and permanent failures of `risk.md` 2.1

| Risk | Test that catches it |
|---|---|
| S1 ID or text in the log | `log-rules.spec.ts` (AC-54); `log-scan.spec.ts` searches log and outbox rows for IDs and marker (AC-NFR-01) |
| S2 Files of a saved complaint released | `complaint-lost-answer.spec.ts` (AC-21); `crash-after-attach.spec.ts` (AC-18). AC-21, second run: `F-CMP/lost-commit.spec.ts` (the store commits, then throws), recovery run, then `Clock` moved past 24 h and media cleanup run: files still there |
| S3 Release overtakes a slow attach | `late-attach.spec.ts` (AC-19) |
| S4 Saved after account deletion | `deletion-race.spec.ts` (AC-52), `account-events.spec.ts` (AC-51) |
| S5 Deletion misses a place | `complaint-deletion.spec.ts` (AC-50) plus a sweep of every column of `complaint`, `complaint_subscriber`, `submission`, `complaint_log`, `outbox`, queues and complaint log for the ID. `erased_citizen` holds only the hash |
| S6 Events lost or blocked | `complaint-queue.spec.ts` twice and `first-start.spec.ts` (AC-47); `account-events.spec.ts` (AC-49); `media-events.spec.ts`, each type, repeat and reverse order (AC-46) |
| S7 Status never ends | `event-race.spec.ts` (AC-45), `media-events.spec.ts` (AC-46) |
| S8 Wrong routing | `submit-refusals.spec.ts` (AC-08), `dependencies-down.spec.ts` (AC-12), AC-03 (city from client). Added: district unknown to the catalog saves unrouted (OI-06), `routing.spec.ts` and `submission-rules.spec.ts` |
| S9 Wrong stored facts | `routing.spec.ts` (AC-11), `snapshots.spec.ts` (AC-34), AC-01 values and `PENDING` |
| S10 Log or event missing or wrong | `save-failure.spec.ts` (AC-20); exact data keys in `packages/contracts/src/events.spec.ts`; AC-48 bindings |

Also without a criterion: media `links` is called only on the two pages, never once per history item (risk E2), in `I-CMP/history.spec.ts`.

### 2.5 Contract and matrix

- Pacts: gateway to complaint; complaint to geo, catalog, media; message pacts identity and media to complaint; `citizen-web` to gateway (part B, `apps/citizen-web/test/contract/complaints.spec.ts`).
- `turbo.json`: add `complaint-service#test:contract` after `api-gateway`; `geo`, `catalog`, `media` and `identity` also after complaint. Run once from a tree without `pacts/`.
- `check:generated`; OpenAPI diff shows only additions.

### 2.6 Existing tests and files that must change

No assertion may be removed or widened without an equal or stronger replacement in the same change.

| Existing test or file | Change | What keeps it strict |
|---|---|---|
| `services/complaint-service/vitest.config.ts`, `package.json` | `include` gains `test/`; `test:unit` becomes `vitest run src --coverage`; add `test:integration`, `test:contract`, `start`, `start:test`, `dev`, `db:migrate` | Without it integration files are not found, or run as unit tests. Domain branch threshold stays 90 |
| `domain/submit.spec.ts`, `transitions.spec.ts`, `fixtures.ts` | Submit returns complaint and log entry; `UPLOADING` and `FAILED` refused; resident entry has no ID; new fields | All old expectations kept on the new shape |
| `API/gateway-bypass.spec.ts` | Exclude complaint paths, `/cities/{cityId}/limits` and `GET /media` from the identity loop by exact path; loop for complaint-service (own, other, no credential, wrong audience); media list in the media loop (the pattern does not match `/media`; count 8 becomes 10); complaint credential on catalog routes; internal variants | No widened regex, exact counts |
| `API/log-scan.spec.ts` | `complaint-service.log` and the AC-21 gateway log in the exact list; complaint tokens and database; kinds for marker, idempotency key, resident ID (resident ID checked in the complaint log only) | List stays exact |
| `API/permissions/matrix.ts`, `permissions.spec.ts` | New operations; targets own and another resident's complaint; `Idempotency-Key` and a valid body for allowed `POST`; expected success status listed per operation (201, 204) | `completeness.spec.ts` (unchanged) fails without rows; no "any 2xx" |
| `tests/api/stack/env.ts`, `prepare.ts`, `services.ts`, `env.spec.ts` | Port 4007, `complaint_api`, tokens, recovery 1 s and 10 s, sync 1 s, `start:test`; name pattern and minimum count cover complaint | `tests/e2e` imports `services()`, so journeys start it too. No API test sets the shared clock or changes city settings |
| `API` fixtures, `package.json` | Submit helper, fixture import, event queue bound at preparation | None |
| `I-CAT/harness.ts`, `src/settings.spec.ts`, bypass catalog cases | Fourth token; all six pairs of equal tokens refused | Each token opens only its routes |
| `catalog-service/test/contract/provider.spec.ts`; identity and media `provider.spec.ts`; `api-gateway` `provider.spec.ts`, `harness.ts`, `app.spec.ts` | New consumer or upstream | Credential, assertion, key passed, no cookie on public routes |
| `I-GW/dependency-down.spec.ts` | Complaint stopped and hanging | Map and sign-in still work |
| `packages/contracts/src/events.spec.ts` | `complaint.created.v1`, exact keys | New |
| `packages/ui/.storybook/test-runner.ts` | New invented story data in `TYPED_DATA` | Literal values only |
| `account.stories.tsx` | New deletion text | Exact text |
| `tests/e2e/src/map-object.spec.ts` | Run unchanged; adjust only locators the new tabs make ambiguous | Same assertions |
| `scripts/ensure-databases.mjs`, `env-file.spec.mjs`, `.env.example`, `package.json`, `turbo.json`, `ci.yml` | Databases, `db:migrate` filter, variables and secrets, suite order, contract order, CI job | Section 4 |

## 3. E2E budget

**One new journey, E2E-6** (six in the repository): guest opens an object, "Submit a complaint", signs in (second run: registers, confirms, signs in), sends with a photo, sees the number, closes to the district map, Back does not reopen the form, finds it under "My complaints"; one Discard check with real Back.

An API test is not enough: the browser upload to storage (CORS, signed form), the return to the form after sign-in, the address history and the chain map, form, list exist only in a browser. Only this journey may go to `playwright-test-planner` / `-generator`. The five existing journeys are regression.

## 4. Test data, environment, order

- Each test creates its own accounts, objects of the test city and files with a unique marker, and deletes only what it created. SQL changes in `API` touch only rows the test made. Settings, categories, routes and city state change only through stand-ins or a file's own database. No run against a shared environment.
- Shared PostgreSQL, RabbitMQ, MinIO and ClamAV are never stopped or reconfigured: outages use a proxy, an own container or an own database.
- New dependencies: none.

### 4.1 What may run together

| Files | Together? |
|---|---|
| `U-CMP`, unit specs, pacts consumers | Yes |
| `I-CMP/*` | With each other, at most 4 files (each has a media child; PostgreSQL has 100 connections) |
| `F-CMP/*` | No: one at a time, after `I-CMP` (`--no-file-parallelism`); they measure time and kill processes |
| `complaint-service` integration and any other package's | No. Root `test:integration`: the others, then complaint, then media |
| `API/complaint*.spec.ts` | Yes, in the parallel `api` project. Only `complaint-lost-answer.spec.ts` starts a gateway of its own (own port) |
| `API/log-scan.spec.ts` | Last, as today |
| Integration or contract with API or E2E | Never |

### 4.2 CI

The `integration` job (15 min) also runs contracts and three other suites, and would now need media containers for about 25 complaint files. Add a job `integration-complaint` (`infra:up`, `db:migrate`, `pnpm test:integration:complaint`, limit 15 min) and exclude complaint from the `integration` job. Nothing is measured: record each file's duration on the first run. If the job exceeds 15 minutes, split `I-CMP` and `F-CMP` into two jobs; no test is skipped. The `api` and `e2e` jobs (25 min) keep their limits.

### 4.3 Order

**Part A**

1. Fault proxy and its spec; vitest and script set-up.
2. Contracts, pacts, matrix rows.
3. Domain changes with unit tests.
4. `submission-rules` and limits (`I-CAT`), media list and queue (`I-MED`), identity queue (`I-ID`).
5. Harness, stand-ins, media child; submission, refusals, limit, repeats.
6. Recovery, crashes and races (`F-CMP`), consumers.
7. Fixture; reads, visibility, history, own, subscriptions.
8. Gateway, API suite, bypass, log scan, environment scripts, CI. Full gate, then review.

**Part B**

1. Texts in `packages/i18n` and their spec.
2. `packages/ui` components with stories.
3. Application screens with stories; `citizen-web` pact.
4. E2E-6. Full gate, manual upgrade.

## 5. Regression scope

Before each hand-off: `pnpm lint`, `typecheck`, `test:unit`, `test:contract`, `test:integration`, `test:api`, `test:e2e`, `test:storybook`, one after another, `build`, contracts `check:generated`.

| Existing behaviour | Guard |
|---|---|
| Sign-in emails, account deletion, file removal (relays gain a queue) | Identity, notification and media suites unchanged and green; `media-queue.spec.ts`; upgrade on the existing RabbitMQ volume |
| Gateway, shared prefixes `/objects` and `/cities`, `/me` | Gateway suites, matrix, bypass, `objects.spec.ts`, `map.spec.ts` |
| Object window, Back, Escape, focus, return path | Existing stories, `return-path.spec.ts`, E2E-4, E2E-5 |
| Catalog access | `I-CAT`, contract run |
| Logs, separation from development | `log-scan.spec.ts`, `env.spec.ts` |

## 6. Acceptance, specialist passes, upgrade

### 6.1 Only acceptance can show (gaps)

- AC-56, AC-57, AC-NFR-03, AC-NFR-04, AC-NFR-05; screen reader part of AC-74; browser zoom and the reload warning (AC-NFR-06, AC-66).
- Real waits with default intervals (recovery at 120 s), a real phone over a poor network, charters of `risk.md` 6.
- Performance data: 100,000 complaints are generated through domain and store (SI-6). AC-NFR-04 needs 600 processed files and 100 residents, prepared before timing.

### 6.2 Required passes (local or test stack only)

Security, performance and accessibility (`risk.md` 3).

### 6.3 Upgrade check

On the previous release with the data of AC-56: `pnpm env:start` twice, no volume deleted; queues unchanged, account, session and files intact, a complaint submitted, one sign-in email. Also on a clean clone.

## 7. SPEC-ISSUEs

| ID | Criterion | Problem | Proposed wording |
|---|---|---|---|
| SI-1 | AC-31 against AC-36, spec 4.1 | A guest gets 401, not 404, on subscription routes (and on the similar list) | "a guest or R2 ... R2's subscription `GET` and `PUT` answer 404; a guest's answer 401 as in 4.1" |
| SI-2 | AC-17, AC-18 run 1, spec 4.3 | The lease length is not given. A killed process still holds it, so the repeat answers 409 until it ends; if it ends after recovery (10 s), the repeat no longer finds the same complaint ID | Spec: "the lease lasts 6 s". AC: "the repeat, sent again while it answers 409, answers 201" |
| SI-3 | AC-20, spec 4.3 step 6 | Not said that a failed save frees the lease; an immediate repeat would get 409 | "A database failure frees the lease" |
| SI-4 | AC-44, spec 4.8 | History and own list carry no links or files, so `filesUnavailable` has no meaning there | "the two complaint pages answer without links and with `filesUnavailable` true; the lists answer as usual" |
| SI-5 | AC-NFR-06 | "360 px and 200% zoom" can mean both at once (180 CSS px) | "at 360 px, and separately at 200% zoom on 1280 px" |
| SI-6 | AC-NFR-03 against test conditions | 100,000 complaints with statuses cannot be made by SQL, and the fixture one at a time is slow | "A generator may insert rows built by the domain model" |

**All six are resolved** (2026-12-25, before approval) in `acceptance-criteria.md` and in `spec.md` 4.3, 4.4, 4.8 and 4.10. The table shows the wording before that.

## 8. Totals

| Layer | Criteria |
|---|---|
| unit | 0 (split proofs only) |
| integration | 44 |
| contract | 0 (pacts support, 2.5) |
| api | 13 |
| storybook | 17 |
| e2e | 1 |
| acceptance-only | 5 |
| **Total** | **80** (part A 61, part B 19) |

E2E budget: 1 new journey (E2E-6), six in the repository.
