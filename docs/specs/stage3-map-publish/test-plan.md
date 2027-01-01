# Test plan: stage3-map-publish (slice 12b-1b)

Base `ee65672`. Inputs: `spec.md`, `acceptance-criteria.md` (12, not locked), `risk.md` (tier critical). Layers: unit, contract, API, Storybook. **No integration, system, browser, WebKit, look or speed test is written or run** (`test/integration` is only type-correct), no browser tester, no CI. E2E budget 0. No suite was run for this plan. **No test may reach the public Overpass server.**

Short paths: `GEO` = `services/geo-service/src`, `CS` = `services/complaint-service`, `GW` = `services/api-gateway`, `AP` = `apps/admin-panel/src`, `CT` = `packages/contracts`, `API` = `tests/api/src`. New titles start with `stage3-map-publish AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets. Names marked "new" are proposals.

**Read section 8 before locking the criteria.** Rows below assume its proposed wordings.

## 1. Layer map

Where a row names several layers, they prove different behaviours of the criterion.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Who may confirm, read figures and call the internal read | api; unit; contract | Session, roles, credentials need the stack | `API/permissions/matrix.ts`, `API/gateway-bypass.spec.ts`, new `API/map-publish.spec.ts`; new `CS/src/api/access.spec.ts` | automated |
| AC-02 | Exactly the report is published; IDs, hidden object, complaint, disabled city | api; unit | Only a real publication proves it | `API/map-publish.spec.ts`; new `GEO/map-import/publication.spec.ts` | automated |
| AC-03 | A stale report is not published | unit; api | Each fact, the order and `Clock` are pure; the command is real | `publication.spec.ts`, `GEO/domain/map-update.spec.ts`; `map-publish.spec.ts` | automated |
| AC-04 | One publication, no cancel, limits, crashes | unit; api | Time and crashes need `Clock` and fakes; the index needs the database | `domain/map-update.spec.ts`, `application/map-update.spec.ts`, `map-import/supervisor.spec.ts`, `infrastructure/migrations.spec.ts`; `map-publish.spec.ts` | automated |
| AC-05 | All or nothing; others go on | api; unit | A real rollback and real locks; failure at each step needs fakes | `map-publish.spec.ts` (held); `publication.spec.ts` | automated |
| AC-06 | Warnings and the tick | unit; api; storybook | Boundary is pure; the server refuses; the dialog asks | `GEO/domain/map-report.spec.ts`, `application/map-update.spec.ts`; `map-publish.spec.ts`; `AP/map-update.stories.tsx` | automated |
| AC-07 | Open complaints affected | api; unit; contract; storybook | Figures need both databases; outage needs a fake | `map-publish.spec.ts`; new `GEO/infrastructure/http-complaints.spec.ts`, new `GEO/application/map-effects.spec.ts`; pacts; stories | automated |
| AC-08 | One log entry | api; unit | Rows; same transaction is a statement order | `map-publish.spec.ts`; `publication.spec.ts` | automated |
| AC-09 | Saved data and the command | api; unit | The command is real; crash points need a temporary folder | `map-publish.spec.ts`; new `GEO/map-import/saved-data.spec.ts` | automated |
| AC-10 | Page, dialog, states, texts, help | storybook; unit | Page behaviour; articles are pure | `map-update.stories.tsx`; `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | automated |
| AC-NFR-01 | Containers, variables, storage calls, imports, connections | unit | They are arguments, environment and code | `publication.spec.ts`, new `map-import/{containers,upload}.spec.ts`, `supervisor.spec.ts`, `http-entry.spec.ts`, `scripts/{connections,map-update-starters}.spec.mjs` | automated |
| AC-NFR-02 | axe, 360/1280, keyboard, live text, focus | storybook | They run there | parameters and asserts of the AC-10 stories | automated |

**Placement rules applied:** rules, order of statements and limits in unit; shape between services in contract; stored state, locks and access in API; page behaviour in Storybook. No check is planned twice. Roles are proven by the matrix only.

## 2. Seams the build must give

| Seam | Why |
|---|---|
| `stateOf` takes `confirmedAt`; `warningsOf(report)` is pure | AC-04, AC-06 |
| `runPublication(db, { update, clock, dataVersion, draw, upload, ready, saveMark, wait })`, as `runJob` with a fake client | AC-02, AC-03, AC-05, AC-08 without Docker or storage; `MAP_DATA_VERSION` cannot be raised in a test |
| Pure `containerArguments(...)`; runner of `docker` injected into draw and into `removeLeftovers(run, instance)` | AC-NFR-01, 10 minute limit, removal by label |
| `upload(files, send)` with an injected S3 `send` | "only `PutObject`" is proven by the recorded commands |
| `publishEnv(parentEnv, folder)` beside `jobEnv` | AC-NFR-01 |
| Saved data in its own module: base folder, newest release and file operations injected | AC-09 crash points; `cacheDir` is fixed at `.cache/osm` |
| `TakenUpdate` carries `kind` and `confirmedAt` | The parent must count 60 minutes from confirmation |
| Port `OpenComplaints.count(cityId)` with the 2 s limit | AC-07 503 |
| The publication connection uses `jobName(updateId)` | The parent ends it; the API test finds and terminates it |
| `publish-job.ts` does not reach `stage.ts`, `download.ts`, `overpass.ts` (so not `import-city.ts` as it is) | "no download, no stage" (AC-02) as an import graph |

## 3. Titles and content

### Unit

Titles are after `stage3-map-publish `.

| # | File | Title | Content |
|---|---|---|---|
| 1 | `domain/map-update.spec.ts` | `AC-04 ADM-01: limits of a confirmed update` | 60 min from `confirmedAt` (minus 1 s / exactly), with `startedAt` 3 days old; 5 min for `CONFIRMED`; lease for `PUBLISHING`; `TIMED_OUT` wins; `READY` rules do not apply after confirmation |
| 2 | `domain/map-report.spec.ts` | `AC-06 (the rule only) ADM-01: more than 10 percent, and a district that disappears` | 10 and 11 of 100 per type, city and district; `now` 0; 1 of 5; moved only; no `MANY_HIDDEN` for a disappearing district; city-level one still counts it |
| 3 | `application/map-update.spec.ts` | `AC-04 AC-06 (rules only) ADM-01: when a confirmation is refused` | Order of spec 4.4, one case each and in pairs; silent at 30 s; `reviewed` absent, false, true, and ignored without warnings; **a dead update of another city is stored `FAILED` first** (SPEC-ISSUE 2); refusals write nothing |
| 4 | `application/map-update.spec.ts` | `AC-04 (rules only) ADM-01: no cancel and no start while one publishes` | `CONFIRMED`, `PUBLISHING`, `PUBLISHED` cancel 409; start 409 in the running two, open after `PUBLISHED`, `FAILED`, and after a dead one |
| 5 | `infrastructure/migrations.spec.ts` | `AC-04 AC-09 (text only) NFR-07: 0005 only adds, and widens the running index` | Seven states, index over four, new columns nullable, Kyiv `kyiv`, no row deleted, journal `when` after `0004` |
| 6 | `infrastructure/postgres-map-update-store.spec.ts` | `AC-04 (statements only) ADM-01: a confirmation holds the updates and is guarded` | Lock, read, then `READY` to `CONFIRMED` with actor and time; `FIND` counts four running states |
| 7 | `map-import/supervisor.spec.ts` | `AC-04 (with a made-up job) ADM-01: a confirmed update is taken once and counted from its confirmation` | Report started 3 days ago is not ended; 60 min after confirmation kills; lost lease and stop; nothing restarts; leftovers removed after a kill and at start, and a failing `docker` does not stop preparation |
| 8 | same | `AC-04 AC-05 (statements only) ADM-01: the queue guards every change of a publication` | `take` of `CONFIRMED` only within 5 minutes; `renew`, `fail` accept `PREPARING`, `PUBLISHING`; `kept` holds `READY` under 7 days, `CONFIRMED`, `PUBLISHING`; `fail` matches no row after `PUBLISHED` |
| 9 | same | `AC-NFR-01 (settings only) ADM-01: what a publication job knows` | `publishEnv` is exactly the list of spec 5.8, `DOCKER_HOST` only when set, no `S3_ACCESS_KEY`, `OVERPASS_URL` or token; `jobEnv` unchanged |
| 10 | `map-import/publication.spec.ts` | `AC-02 AC-03 (statements only) ADM-01: locks first, then checks, then the merge` | `try` lock, `BEGIN`, city `FOR UPDATE`, checks, merge, `ANALYZE`, draw, upload, `map_release`, log, mark, guarded `PUBLISHED`, `COMMIT`; the job row is written only for waiting and in the last statement; nothing written to `osm_import` staging except `object_id` |
| 11 | same | `AC-03 ADM-01: each changed fact stops it` | Mark of each staged table, empty table, newest release, data version, each of created, updated, hidden differs: `ROLLBACK`, `MAP_CHANGED`, nothing drawn or uploaded after a failed check |
| 12 | same | `AC-05 ADM-01: a failure at each step undoes everything` | Table: merge, mixed-up tiles (`INTERNAL`), container and upload (`PUBLISH_UNAVAILABLE`), log, mark, 0 rows in the last statement (`ROLLBACK`, no failure claimed), `COMMIT` that throws (no `PUBLISHED` rewritten; see 8) |
| 13 | same | `AC-NFR-01 AC-05 ADM-01: without Docker, image or storage settings nothing is locked` | `PUBLISH_UNAVAILABLE`; no lock, no `BEGIN` |
| 14 | same | `AC-08 (statements only) ADM-10: the entry is written with the release` | One insert; actor `confirmed_by`, time from `Clock`, exactly the fields of spec 5.6, no object list |
| 15 | same | `AC-NFR-01 (codes only): the failure line and state` | A database error carrying a marker, path and key: the line has codes, IDs, error class or code only |
| 16 | `map-import/containers.spec.ts` | `AC-NFR-01 (arguments only): each container is named, limited and offline` | Every argument of spec 5.4, one mount, no `-e`; removal at 10 min; only the own label; instance differs per folder; the command keeps its present arguments |
| 17 | `map-import/upload.spec.ts` | `AC-NFR-01: a publication only uploads objects` | Only `PutObject`, headers as before; the command path still creates and sets the bucket |
| 18 | `map-import/saved-data.spec.ts` | `AC-09 ADM-01: a swap stopped after any step is finished later` | Real temporary folder; stop after each of copy, two renames, two removals; no old `buildings-*`; also when the update row was replaced |
| 19 | same | `AC-09 ADM-01: when the automatic update publishes` | Release with and without `update_id`; folder gone, no mark, other mark, missing layer: nothing published, **no `fetch`**, warning; match: reads files, new release keeps `update_id` |
| 20 | same | `AC-09 ADM-01: which run writes a mark` | Publication, command publish, `--refresh`; **`--refresh` without `--publish` on a panel city leaves no mark** (SPEC-ISSUE 1); no download name: publishes, one line |
| 21 | `infrastructure/http-complaints.spec.ts` | `AC-07 ADM-01: the read of complaint-service` | Fake `fetch`: 2 s, non-200, invalid body |
| 22 | `application/map-effects.spec.ts` | `AC-07 AC-01 (rules only) ADM-04: figures and their refusals` | Counts only objects of `effects`; disappearing district by district ID; no call when nothing is hidden; 404, 409, 503 |
| 23 | `api/map-update.controller.spec.ts` | `AC-01 AC-02 (the answer only) ADM-01: new fields name nobody` | Bad IDs and `reviewed: "yes"` 400; `confirmedByMe`; `report` in four states; `warnings`, `notDrawn`, `publishedAt`; `no-store` |
| 24 | `http-entry.spec.ts` | `AC-NFR-01 (imports only): who reaches storage and Docker` | Present asserts stay; `publish-job.ts` reaches tiles, upload, not download or stage (title adds AC-02 part) |
| 25 | `CS/src/api/access.spec.ts` (new) | `AC-01 (the guard only) ROLE-02: the open complaints are for geo-service` | No, wrong and each other token 401; own 200; own token opens no other kind |
| 26 | `CS/src/settings.spec.ts` | `AC-01 ROLE-02: geo-service has a credential of its own` | `COMPLAINT_GEO_TOKEN` required and differs from every other |
| 27 | `scripts/map-update-starters.spec.mjs` | `AC-NFR-01 (the text of the starters only)` | Every starter of `geo` and `complaint` gives `COMPLAINT_GEO_TOKEN`; backup, perf, human give the import process no `MAP_S3_*`; each name of `.env.example` is made or listed in `system-env.ts` (the present check is in a suite that is never run) |
| 28 | `scripts/help.spec.mjs` | `AC-10 (the help only) DOC-03 DOC-05: the article of spec 4.10` | Both languages, each sentence, the new bullet; "cannot be published" / "поки не можна" in neither help nor `packages/i18n` |

`scripts/env-file.spec.mjs`: assert `COMPLAINT_GEO_TOKEN` is generated (additive, title adds the ID).

### Contract

`CT`: `api.yaml` 0.21.0, `internal.yaml` 0.12.0, additions only; `check:generated`.

| Pact | Interactions |
|---|---|
| `admin-panel` to `api-gateway` | state `READY` with warnings, `PUBLISHING`, `PUBLISHED`; publish 202 and 409; effects 200, 409, 503 |
| `api-gateway` to `geo-service` | publish (body with `reviewed`) 202, 409; effects 200, 503 |
| `geo-service` to `complaint-service` (new file) | read 200 with objects and districts, empty for an unknown city, 401 |
| Providers | `GEO` `test/contract/provider.spec.ts`; `GW` `provider.spec.ts`; `CS` `provider.spec.ts`; `GW/src/app.spec.ts`: both routes, only `reviewed` forwarded, bad `updateId` |

**Turbo:** `geo-service#test:contract` already depends on `complaint-service#test:contract`, so the reverse would be a cycle. Give `geo-service` a `test:contract:consumer` script and let `complaint-service#test:contract` depend on it, as for `catalog-service`.

### Storybook (`map-update.stories.tsx`, `map-update-story-kit.tsx`)

Mocked answers; `uk` and `en`; the runner does axe and overflow at 360 and 1280. The kit gets `publishMapUpdate`, `getMapEffects`, button keys `publish` and `retry`.

| Story | Asserts |
|---|---|
| `CountingComplaints`, `Ready` (figures), `EffectsUnavailable` | Buttons of spec 4.7; "could not be counted" announced, no "Publish map"; "Try again" reads again and shows figures, focus not lost |
| `EffectsOnce` | A second reading of the same `READY` report does not read figures |
| `OtherCityRuns*` (present) | Also no "Publish map" |
| `Confirmed`, `ConfirmedSilent`, `Publishing`, `PublishingOtherImport`, `Published`, `PublishedAll` (not drawn, new districts), `DisabledPublished` | Texts of 4.9, exact buttons, "Confirmed: by you / another", focus and live region |
| `FailedMapChanged`, `FailedPublishUnavailable` | Text with "The map has not changed." |
| `Dialog`, `DialogDisabledCity` | Name and description, "cannot be undone"; no checkbox; body without `reviewed`; success announced |
| `DialogWithWarnings` | Each warning as text with district and type; submit without tick keeps it open, error tied and announced; with tick sends `reviewed: true`; keyboard only |
| `DialogDismissed` (publish) | Escape and Cancel; focus on "Publish map"; nothing sent |
| `PublishRefused409`, `PublishUnavailable503` | Refused: dialog closes, refusal text, new read; 503: stays open with the problem |
| `RefusalCleared` | The message goes when the state changes (backlog A-3) |
| `PollsWhilePublishing` | 5 s reads in `CONFIRMED`, `PUBLISHING`; none in `PUBLISHED`; short `everyMs`, no 5 s waits |
| `FocusWhenPublishGoes` | Focus on the heading |

## 4. API tests

New `API/map-publish.spec.ts`, `mode: 'serial'`, helpers in `fixtures/map-update.ts`. **Own Playwright project `map-publish`**, `dependencies: ['catalog-sync', 'analytics-outage']`; `log-scan` depends on it. Reason: the hold below blocks every insert into `map_release`, and `ownCity()` of other files inserts there; and it must never run beside `map-update.spec.ts`, which also starts updates.

### Stack: can the import process publish?

Read in the code: Playwright 1.66 starts each server with `{ ...process.env, ...options.env }`, and `playwright.config.ts` loads `.env` first. So `geo-import` inherits `PATH`, `HOME`, `DOCKER_HOST`, `S3_*`, `TILES_BUCKET` and, once `.env` has them, `MAP_S3_*`. The seed in `prepare.ts` already needs Docker and `msrp-tippecanoe`. Needed: `pnpm infra:up` once (today's `.env` has no `MAP_S3_*` and no `COMPLAINT_GEO_TOKEN`); `COMPLAINT_GEO_TOKEN: 'api-tests-complaint-geo'` in `stackEnv()`. Work folders are under `tests/api/test-results`, so Docker Desktop can mount them and the label differs from `dev`. Tiles go into the development bucket, as the seed's do; no test deletes there. Nothing was run to confirm this.

**No public server:** the three guards of 12b-1a stay (`env.spec.ts` loopback, `command` throws otherwise, `.invalid` in units).

### How a publication is held and ended

1. Own `pg.Client` on `GEO_DATABASE_URL`: `BEGIN`; `SET LOCAL lock_timeout = '10s'`; `SET LOCAL idle_in_transaction_session_timeout = '90s'`; `LOCK TABLE map_release IN EXCLUSIVE MODE`. Take it **before** confirming. Plain reads still pass.
2. Confirm. Poll (200 ms, at most 60 s) `pg_stat_activity` joined to `pg_locks` for `application_name = 'map-update-<id>'`, `relation = 'map_release'::regclass`, `NOT granted`. No fixed sleep. At that point merge, tiles and upload are done and the city row is held.
3. Assert. Then `pg_terminate_backend(pid)` of that session (a real rollback), or `ROLLBACK` of the holder (the publication goes on).
4. `finally` and `afterEach` always end the holder. If the worker dies, the connection closes and the lock goes.

The job's `statement_timeout` is 10 minutes, so a short hold cannot trip it. Nothing else of the test may insert into `map_release` meanwhile (no `command` during a hold).

### Scenarios

Data: City M as in 12b-1a; second city = a second `mapCity()` with a `READY` report; third = `ownCity()` with source columns (never starts, used for the 409). Two platform admins. Complaints in M: on house 8 one `OPEN`, one taken (`IN_PROGRESS`), one closed with evidence (`closeAs`, an executor of M); one open on a building that stays; three on East buildings. Wait for the catalog and `complaint-service` to know M.

| # | Title (after `stage3-map-publish `) | Content |
|---|---|---|
| 0 | `beforeAll` | Both cities published by the command, admins, complaints; note house IDs and the old `releaseId` |
| 1 | `AC-07 AC-04 (up to date) ADM-04: the figures of each report` | Edition 2: `openOnHidden` 2, no district. Cancel. East absent: East 3, `openOnHidden` 3; answer has only these fields; cancel. Same data: publish 409 |
| 2 | `AC-06 (the server only) AC-01 AC-03 D-05: a report with a warning, and refusals that change nothing` | East absent: warnings; publish without and with `reviewed: false` 409; guest, executor, no CSRF, `reviewed: "yes"`, unknown ID, direct call without credential: refused; still `READY`, rows equal. Then the command without `--publish`: publish 409, `OUT_OF_DATE` |
| 3 | `AC-05 AC-04 (one at a time) ADM-01: a held publication changes nothing and blocks only its city` | Second city's report ready first. M edition 2; hold; two publishes at once: one 202, one 409; cancel 409; start (third city) and publish (second) 409; residents' cities, districts, object, search equal to before; state 200; cancel of the second's report 200; rename M 503 within 4 s. Terminate: `FAILED` `INTERNAL`; `liveRows`, log rows, saved folder hashes equal; no `MAP_PUBLISHED` row |
| 4 | `AC-02 AC-08 AC-09 ADM-01: exactly the report is published` | Edition 2; a stale `buildings-*` file put in the saved folder; note the stand-in request count; publish by the other admin; `PUBLISHED`; request count unchanged; created, changed+returned, hidden rows equal the report; 1А has the ID of 1; house 8 hidden, refuses a complaint, the old one keeps unit, district, status, deadline; search finds house 10; new `releaseId` in the public list; one log row with that actor and spec 5.6 fields, no complaint or email; poll until `release.json` names the release; the stale file gone; old tile address still 200 |
| 5 | `AC-09 D-08: the command and the automatic update keep the published data` | `--publish`: same IDs. `data_version = 1` by SQL, `--publish --if-missing`: publishes, **no request** to the stand-in. Remove `release.json`, set version 1: warning, exit 0, no new release; `--publish` fails with the advice, nothing changed; `--publish --refresh` works, release without `update_id` |
| 6 | `AC-02 (a disabled city) AC-06 (with the tick) AC-01 ADM-01 D-04: a district goes, and the city stays disabled` | Disable M; edition without East; publish with `reviewed: true` 202; `PUBLISHED`; house 8 returned or hidden as reported, East hidden, complaints unchanged, still disabled and not in the public list |

`close()` also removes `.cache/osm/<name>.next` and `.old`. `ended()` waits through `CONFIRMED` and `PUBLISHING` too.

**Also:** matrix gets publish (platform admin 404, `{}`) and effects (404). Bypass gets both paths, counts 5 to 7 (two places), and the internal read with no, wrong and each other credential, directly 401/200 and 404 through the gateway.

**Added run time (estimate, not measured):** about 7 preparations, 7 command runs, 4 publications: **2 to 3 minutes**, serial after the other projects.

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `GEO/map-import/supervisor.spec.ts` | Fake queue gets `kind`; statement patterns accept `PUBLISHING`, `CONFIRMED`; `kept` | Patterns stay anchored and exact; preparation cases unchanged |
| `GEO/application/map-update.spec.ts`, `api/map-update.controller.spec.ts`, `test/contract/provider.spec.ts` | New constructor arguments and fields; four running states | Every present case and expectation stays |
| `GEO/map-import/job.spec.ts` | `READY` write stores `effects`; `isStaged` reads both tables | Same guard asserted; the check is stricter |
| `GEO/domain/map-update.spec.ts` | `confirmedAt: null` in inputs | Same expectations |
| `GEO/map-import/cache-dir.spec.ts` | Import path only, if `cacheDir` moves | Same folder |
| `CS/src/settings.spec.ts` | `readTokens()` has five keys | Still exact equality |
| `CS/test/integration/harness.ts` | New token | Type only; never run |
| `CS/test/contract/provider.spec.ts`, `GW` `app.spec.ts`, `provider.spec.ts`, `test/contract/consumer.spec.ts`; `AP` `api.spec.ts`, `test/contract/consumer.spec.ts` | New routes and interactions | Additive |
| `AP/map-update.stories.tsx`, kit | `noPublish` assert removed; `Ready`, `Polls`, `DoesNotPoll`, dialog stories list `publish` too | Replaced by spec 5.13; button lists stay exact, absence of "Publish" stays asserted in every other state |
| `API/map-update.spec.ts`, `fixtures/map-update.ts` | `ended()` states; `close()` folders; command flags | Helper waits longer, asserts the same |
| `API/gateway-bypass.spec.ts` | Counts 5 to 7, new paths | Still exact |
| `API/permissions/matrix.ts` | Two operations | Additive |
| `API/log-scan.spec.ts` | `COMPLAINT_GEO_TOKEN` and `MAP_S3_SECRET_KEY` among secrets. **File list unchanged** (no new process) | Stricter |
| `tests/api/playwright.config.ts` | Project `map-publish`; `log-scan` after it | Publication logs are scanned too |
| `tests/api/stack/env.ts`, `env.spec.ts` | Token; assert it differs | Stronger |
| `scripts/connections.spec.mjs` | `publish-job.ts` in the list of `pg.Client`; **sum stays 125** | List stays exact; one job at a time |
| `scripts/map-update-starters.spec.mjs` | Row 27 | Additive |
| `scripts/help.spec.mjs` `stage3-map-prepare AC-10` | Approved text is read from this spec 4.10; new bullet; "поки не можна" out, row 28 asserts its absence | Same sentence-by-sentence comparison with the newer approved text |
| `packages/ui/src/help/articles.spec.ts` | Bold names of `map-update` gain `publish` | Still exact set. No count changes in `help.stories.tsx` or `apps/service-portal`: same 13 articles, block counts come from the files |
| `tools/backup/test/support/system-env.ts` | `COMPLAINT_GEO` in `TOKENS`; `MAP_S3_*` in `NOT_USED` with the reason | Required by `perf-tests` `contract-list.spec.ts` (unit), which compares tokens exactly |
| `tests/perf/speed/reads.ts`, `contract-list.spec.ts` | The new `effects` GET joins `NOT_READS`: the speed system has no `READY` report, so it cannot answer 200 | List stays exact. **It exempts one read from speed measurement, which is never run; the human should know.** `mix.spec.ts` (39 reads) unchanged |

Backup needs no change: `pg_dump` takes the whole database and leaves out only the data of `osm_import.*`, names no column of `city` or `map_release`, and `LIVE_MAP` reads IDs. So the new columns are carried (read in `source-databases.ts`; not run). `content-types.spec.ts` reads the header and policy texts in `tiles.ts`: keep them there. Any other red test is a finding, not an edit.

## 6. Build order

| Step | Work | Check before the next |
|---|---|---|
| 1 | `CT`: both YAML files and types | `contracts` unit, `check:generated` |
| 2 | Perf list, `TOKENS`, `.env.example`, starters, env checks | unit of scripts, `perf-tests`, `backup` |
| 3 | `CS`: settings and guard tests, then the read | its unit |
| 4 | `GEO` domain: states, limits, `warningsOf` | domain unit |
| 5 | Migration `0005`, store, confirm, cancel/start rules | geo unit |
| 6 | Effects: `effects` stored by `job.ts`, HTTP client, port | geo unit |
| 7 | Controllers, gateway routes, pacts, turbo consumer script | `test:contract` |
| 8 | Containers, upload, `tiles.ts` options (command unchanged) | units, `http-entry` |
| 9 | `publication.ts` with fakes, then `publish-job.ts` | units, connections |
| 10 | Queue and supervisor for the second kind, `import-main` | units |
| 11 | Saved data, mover, command and `--if-missing` | units |
| 12 | Panel stories red, then page; texts, help | Storybook, help specs |
| 13 | Stack, `map-publish.spec.ts` one scenario at a time (3 first) | section 7 |
| 14 | Documents; full gate | |

Steps 3, 4, 8 and 12 can go in parallel after 1 and 2. One owner of the panel.

## 7. Commands

Mains power, `caffeinate -u -i -s`, `pnpm infra:up` once, `pnpm dev` stopped before an API run. Never two API runs or two Storybook builds at once.

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm turbo run test:unit --filter=geo-service --filter=complaint-service --filter=api-gateway \
  --filter=@msrp/i18n --filter=admin-panel --filter=@msrp/ui --filter=backup --filter=api-tests \
  --filter=perf-tests     # unit tests of the speed tool; no speed run
node --test scripts/*.spec.mjs
pnpm test:contract
pnpm test:storybook map-update
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup map-update
pnpm --filter api-tests exec playwright test --project=setup --project=map-publish --no-deps --workers=1 root.setup map-publish
```

Before review (critical lane), once:

```bash
pnpm lint && pnpm typecheck
pnpm test:unit
pnpm test:contract
pnpm test:storybook
pnpm test:api            # alone
```

A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Deliberate breaks** (each once by hand, seen red, reverted):

| AC | Break | Must turn red |
|---|---|---|
| AC-01 | The internal read accepts the gateway token | `access.spec`; bypass |
| AC-02 | The job calls `stageCity` before the merge | `publication.spec` 10; `http-entry.spec` |
| AC-03 | The check reads `district` staging only | unit 11 |
| AC-03 | The count comparison is dropped | unit 11 |
| AC-04 | The parent counts 60 minutes from `startedAt` | unit 7 |
| AC-04 | `take` ignores the age of `CONFIRMED` | unit 8 |
| AC-05 | `PUBLISHED` is written after `COMMIT` | unit 10; API 3 |
| AC-05 | The job writes its row right after `BEGIN` | unit 10; API 3 (cancel elsewhere 503) |
| AC-06 | `>=` instead of `>` at 10% | unit 2 |
| AC-06 | The server ignores `reviewed` | unit 3; API 2 |
| AC-07 | `IN_PROGRESS` not counted | API 1 |
| AC-08 | Actor is `started_by` | unit 14; API 4 |
| AC-09 | Layers are copied into the old saved folder | unit 18; API 4 |
| AC-09 | `--if-missing` downloads a missing layer | unit 19; API 5 |
| AC-10 | Polling stops at `CONFIRMED` | `PollsWhilePublishing` |
| AC-NFR-01 | `publishEnv` spreads the environment; `--network none` removed; bucket call left in | units 9, 16, 17 |
| AC-NFR-02 | Checkbox error not tied | `DialogWithWarnings` |
| Harness | The hold is not taken | API 3 fails at the wait, not passes |

**Regression scope:** the command and seed (`tiles.ts`, upload and `publish.ts` are shared); `map-update.spec.ts`; map, object, search, disabled-city, complaint, matrix, bypass and log-scan API tests; backup content types; connections; help; all admin-panel stories.

**Specialist passes** (`risk.md` 2), by reading code and tests: security, performance, accessibility.

## 8. SPEC-ISSUES (nothing is locked yet)

All ten are settled in the draft as proposed here (3: the first way). Where 1 says "removes the mark", every download by the command does so.

1. **Blocker, spec 5.7 against D-08 and AC-09.** The mark also means "downloaded while it was the newest". After `--publish`-less `--refresh` on a panel city (only to see a report) the folder names the newest release but holds data nobody published, and the next `env:start` after a raised version publishes it. Proposed: "The mark means: this data is the data of that release. A `--refresh` without `--publish`, for a city whose newest release has an `update_id`, removes the mark." Add to AC-09: "after a `--refresh` without `--publish` the automatic update publishes nothing."
2. **Major, spec 4.4, AC-04.** A publication or preparation of city A that is only *read* as failed still holds the one-running index, so confirming city B would break it. Proposed in 4.4: "Confirmation first saves as `FAILED` what already reads as failed, as a start does." Add to AC-04: "after it, a waiting report of another city can be confirmed".
3. **Major, AC-10 and spec 4.7.** "The update changes while the dialog is open" cannot be noticed: a `READY` page does not poll and the panel has `refetchOnWindowFocus: false`. Proposed: "a confirmation that the server refuses closes the dialog, shows the refusal text and reads the state again". Other way: "while the dialog is open the state is read every 5 s".
4. **AC-01.** "After every refusal the update is still `READY`" cannot hold for the matrix, which has no update. Proposed: "after a refusal of each kind (guest, other staff, direct, CSRF, body, ID) the update is still `READY`".
5. **AC-02.** "Enabled in one case and disabled in another, with the report of edition 2" needs two cities and two complaints sets, or a second edition. Proposed: "enabled with the report of edition 2, and disabled with a later `READY` report; the disabled city stays disabled".
6. **AC-05.** "Says that the map has not changed" is a text of the page, not of the API; the codes are not named. Proposed: "the update ends `FAILED` (`INTERNAL`; storage or Docker `PUBLISH_UNAVAILABLE`; limit `TIMED_OUT`; stop `INTERRUPTED`), the page says the map has not changed (AC-10); when the last write changes no row, everything is rolled back and no state is written by the job".
7. **AC-07.** The second report's `openOnHidden` is not stated, and "not with the 5 s polling" is empty, as `READY` is not polled. Proposed: "the second gives East with 3 and `openOnHidden` 3"; "reading the state again with the same report does not read the figures again".
8. **AC-09, spec 5.7.** "Refuses" and "prints the warning" give no exit status, and `env:start` is an `&&` chain. Proposed: "the automatic update warns and ends successfully; the command by hand ends with an error; neither changes anything".
9. **AC-NFR-01.** "Answers ... hold codes and IDs only" is false of reports, warnings and figures, which hold district names. Proposed: "the failure fields of answers and states and the failure log line hold codes, IDs and the district names of `DISTRICT_EMPTIED` only".
10. **AC-06, minor.** "No second warning of its own": say "no `MANY_HIDDEN` for that district; its hidden objects still count for the city".

Checked and consistent: a hold on `map_release` blocks no plain read and no start or cancel (no foreign key points to it); the order of spec 5.2 puts the hold after upload; 125 connections stay.

## 9. Unproven

`spec.md` 7.3 and `risk.md` 5 stand. In addition: that `geo-import` really builds and uploads tiles in the API stack (read in code, not run); a real 10 minute or 60 minute limit; removal of real leftover containers; Docker, storage or settings missing on a real server; a silent or stopped import process; `ANALYZE` and search speed; the backup carrying the new columns (read only); `tools/backup` `safety.spec.ts` and `CS` integration harness (type-checked only); the speed of `effects`; `pnpm dev` and `env:start` end to end; update and going back; a screen reader.

## 10. Test data, environment, counts

Local disposable stack only (`*_api`), Docker with `msrp-tippecanoe`, object storage; new settings `MAP_S3_ACCESS_KEY`, `MAP_S3_SECRET_KEY`, `COMPLAINT_GEO_TOKEN`. No new role or flag; second admin and executor are made by the test. No credentials in code. Data is synthetic. Operator's limited key: not used by tests.

- Primary layer per criterion (12): api 6 (AC-01, 02, 05, 07, 08, 09), unit 4 (AC-03, 04, 06, NFR-01), storybook 2 (AC-10, NFR-02); contract, integration, e2e, acceptance-only 0.
- Tests, about: unit 28 titles; contract 1 new consumer file and about 14 new interactions; API 6 new tests plus matrix and bypass additions; Storybook about 20 new stories.
- Acceptance check: `ui` 0, `automated` 12 (owner's rule: no browser testers).
- **E2E budget: 0.** Nothing for the Playwright agents.
