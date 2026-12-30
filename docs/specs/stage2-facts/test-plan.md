# Test plan: stage2-facts (slice 11a-1)

Base `8d978dc`. Inputs: `spec.md`, `acceptance-criteria.md` (12), `reference-dataset.md`, `risk.md` (the spec wins; R-1 is settled by spec 7). Layers allowed: unit, contract, API, Storybook, the integration tests of the services, the backup system tests. No browser journeys, browser testers or CI. Nothing below has been run.

Short paths: `AS` = `services/analytics-service`, `CS` = `services/complaint-service`, `API` = `tests/api/src`.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | 88 events, in order and reversed plus doubled, give the dataset facts | integration | Needs the real queue, store and constraints; no public way in | `AS/test/integration/dataset.spec.ts` | automated |
| AC-02 | Real actions reach the facts, all eight kinds | api | The chain from a public action to a fact row | `API/analytics-facts.spec.ts` | automated |
| AC-03 | History of an existing installation; overlap with live events; time of M | integration (two behaviours) | The overlap needs a history page held back on purpose | overlap: `AS/test/integration/history.spec.ts`; `created_at` for old rows, paging: `CS/test/integration/service/analytics-history.spec.ts`; upgrade from `8d978dc`: manual, section 7 | automated + manual command |
| AC-04 | `complaint-service` down at first start; analytics killed while reading | integration | Needs a stand-in that is down or holds a page, and a process to kill | `AS/test/integration/history.spec.ts` | automated |
| AC-05 | Restart repairs; `facts:rebuild` with service running or source down | integration | Facts changed by hand; exit status of the command | `AS/test/integration/rebuild.spec.ts` | automated |
| AC-06 | Bad message goes to the dead-letter queue, content not logged | integration | Real broker and the output of the service | `AS/test/integration/dead-letter.spec.ts` | automated |
| AC-07 | History read access | api + integration (two behaviours) | api: caller matrix through the gateway. integration: the token opens no other route, with the routes listed from the running app so a new one cannot be missed | api: `API/analytics-history-access.spec.ts`; integration: `CS/test/integration/service/analytics-access.spec.ts` | automated |
| AC-08 | Overdue job: default 60 s, 300 gives 240 with one line, 601 refused | unit + integration (two behaviours) | Limits are pure settings; "the job really runs when unset" needs the running service | unit: `CS/src/settings.spec.ts`; integration: `CS/test/integration/service/overdue/interval.spec.ts` (variable unset, deadline passes after the start, event within 90 s) | automated |
| AC-09 | New and upgraded installation with `pnpm env:start` | acceptance-only | Needs containers, volumes and `.env` of a second installation | section 7 | manual command |
| AC-NFR-01 | Analytics stopped, 1,000 events waiting; submit, close, emails; catch-up | api | Statuses and emails are public behaviour | `API/analytics-outage.spec.ts` | automated |
| AC-NFR-02 | Only the columns of 5.4; no personal data or secrets | integration + api (two behaviours) | integration: `information_schema` equals 5.4. api: markers need real submit, close, reopen, reject, live and rebuilt | `AS/test/integration/schema.spec.ts`; `API/analytics-outage.spec.ts`, `API/log-scan.spec.ts` | automated |
| AC-NFR-03 | Pools add up to 118 of 200 | unit | Reads source and compose file, needs nothing running | `scripts/connections.spec.mjs` | automated |

### Supporting tests (spec behaviour, not a second proof of an AC)

| Where | What |
|---|---|
| `AS/src/domain/apply-event.spec.ts` | Rules 4.1 one by one; dataset in order, reversed, **each event applied twice** (no `processed_event` here); all orders of one complaint with overdue, transfer, reopen; random parts in random order never throw; earlier of two submission times is kept |
| `AS/src/application/read-history.spec.ts` | Delays grow to at most 30 s (fake timers); "complete" only if every event applied |
| `AS/src/settings.spec.ts` | Required settings, pool at most 5 |
| `AS/test/integration/resilience.spec.ts` | Random parts of the dataset **against the real store** (a domain test cannot see a column or constraint, spec 4.5); database outage retries and never dead-letters; broker down, history waits for the binding; bad history row logged by ID, rest applied, not "complete"; second rebuild or reading waits on the lock; rebuild with events arriving; failure after emptying exits non-zero and the next start finishes |
| `AS/test/contract/events.consumer.spec.ts` | Message pacts, eight events |
| `AS/test/contract/history.consumer.spec.ts` | HTTP pact of the history read |
| `CS/test/contract/provider.spec.ts` | Verifies both pacts; add the five message kinds it does not produce yet |
| `packages/contracts/src/events.spec.ts` | New queue: all eight bindings, quorum arguments equal to `eventQueue`, no length limit, no `x-overflow` |
| `CS/test/integration/service/analytics-history.spec.ts` | Also: 400, 401, 503, `no-store`, `limit` 500 max, non-`complaint.*` outbox rows absent, unpublished rows present, the relay declares the queue with the same arguments as the consumer, `occurredAt` of a new `created` equals `created_at` |

`turbo.json`: `complaint-service#test:contract` must depend on `analytics-service#test:contract`, or the provider verifies a missing or old pact.

### Harness

- `AS/test/integration/harness.ts`, copied in shape from the complaint and notification harnesses: own database `analytics_test_<id>` (refuse any base other than `/analytics_test`), own vhost through `createVirtualHost`, a `complaint-service` stand-in that can be down, hold page N and serve bad rows, the program as a child process (`start`, `SIGKILL`, captured output).
- `AS/test/fixtures/reference-dataset.ts`: the 88 events and the expected rows typed **by hand from the markdown**, never produced by the code under test. It asserts its own counts first: 88 events, 8 kinds, 27, 16, 5.
- Waiting for "queue empty": `checkQueue` counts only ready messages. Wait for 0, stop the service (`EventConsumer.stop` finishes the one in hand), then compare. Expected rows are compared as a whole set, so an extra row fails.
- API stack: `tests/api/stack` gets analytics on 4008, `analytics_api` in `prepare.ts`, `COMPLAINT_ANALYTICS_TOKEN`; fixture `API/fixtures/analytics.ts` reads `analytics_api` with `expect.poll`.

## 2. Placement in the API run

- `analytics-facts.spec.ts` takes a route away (complaint Y), so it uses its own city (`fixtures/own-city.ts`) and joins `CHANGE_CATALOG`.
- New project `analytics-outage`, after `catalog-sync` and before `log-scan`, alone and serial. It kills the analytics process on port 4008, checks submit and close against the statuses with it running (201, 200), publishes 1,000 valid events, restarts it as a child that writes to `test-results/logs/` (so `log-scan` reads it) and ends that child itself. It also holds the marker flow of AC-NFR-02 and runs `facts:rebuild`, which would empty the facts under another test if run elsewhere.

## 3. Deliberate breaks that must turn a test red

Each is made once by hand in the build, seen red, and reverted.

| Break | Red in |
|---|---|
| `overdue` dropped as not newer than the state (`version <= state_version`) | AC-01 (C15 and C18 lose the mark), unit |
| `overdue` dropped as older than a later transfer | AC-01 reversed (C14) |
| A reopening does not remove the mark | AC-01 (C20) |
| State or place from the last arrival instead of the highest version | AC-01 reversed |
| First unit or district from the first arrival | AC-01 reversed (C04, C10, C14) |
| `reopened` writes its own `slaStartedAt`/`dueAt` into the closing | AC-01 |
| Applying twice adds or changes something, with dedupe out of the way | unit; second reading in AC-05 |
| History read before the queue is bound | AC-03 overlap: W and N are published while page 2 is held, with no queue at the start |
| History reading skips events listed in `processed_event` | AC-05 (P not restored) |
| Rebuild keeps `processed_event` and applying relies on it | AC-05 (rebuild with filled table) |
| Rebuild does not clear "complete", or empties before page 1 answers | resilience; AC-05 with source down |
| "Complete" set after a failed or partly failed reading | AC-04, resilience |
| Stored `occurred_at` returned for `created` rows | AC-03 (M falls into February) |
| Analytics kind falls back to the gateway token, or the analytics token accepted on another route | AC-07 both files |
| Access added without the "four tokens differ" check | `CS/src/settings.spec.ts` |
| History route added to the gateway | AC-07 api |
| Extra column, or content in the dead-letter log line | AC-NFR-02 schema, AC-06 |
| A pool added or enlarged, a `pg` default not counted, limit left at 100 | AC-NFR-03 |
| Default stays 300, or 300 refused | AC-08 |
| Submit waits for analytics (a call added) | AC-NFR-01 |

For AC-NFR-03 the test counts every `new pg.Pool(` and `openPool(` outside migrations, and a pool without `max` counts as 10 (the three geo pools).

## 4. Present tests that change on purpose

| Test | Change |
|---|---|
| `CS/src/settings.spec.ts` | Default 60; 240 no line; 241, 300, 600 give 240 and one line; 601 refused; four tokens differ. Replaces the default of AC-NFR-01 of `stage1-deadline` |
| `scripts/env-file.spec.mjs` | New installation `60`; an old `.env` with `300` keeps the line; new settings and the fourth token (distinct) added |
| `tests/human/src/settings.spec.ts` | `COMPLAINT_OVERDUE_SECONDS` `60` |
| `packages/contracts/src/events.spec.ts`, `API/complaint-events.spec.ts` | Eight bindings of `analytics.complaints` added to the expected list; dead-letter queue count rises. Changes a criterion proof of `stage1-emails` (spec 5.6) |
| `CS/test/integration/child.ts`, `harness.ts` | Fourth token. `overdueSeconds: 600` is passed straight into `Settings`; confirm it still holds the job back where the environment path now caps at 240 (child process) |
| `CS/test/contract/provider.spec.ts` | Section 1 |
| `API/gateway-bypass.spec.ts`, `API/log-scan.spec.ts` | History path; analytics database URL, password, token, log |
| `tests/api/stack/env.ts`, `services.ts`, `prepare.ts`, `env.spec.ts` | New service |
| `tools/backup/test/support/system-env.ts` | Token; `services.ts` only if the backup stacks must run analytics (see gaps) |

No other expectation changes. A further red test is a finding, not an edit.

## 5. Security and performance passes

**Security** (auth, pii): no browser. AC-07 matrix (none, gateway, notification, catalog, analytics; direct and both gateway forms; also a gateway request with a resident and a staff session); every other route refuses the analytics token; AC-06 and AC-NFR-02 markers in database, both service logs, queue and dead-letter queue (read through the test copy queue `api-tests.complaint-events` and the management API); `log-scan` with the new secrets; a read of the diff for committed secrets, SQL built from `after`/`limit`, and error bodies of the history.

**Performance** (perf, data-integrity): by hand, on `_api` or `_test` databases only, nothing else running.
- Seeder `tests/perf/analytics-history-data.mjs`: about 100,000 complaints with about 500,000 outbox rows (the speed data has none).
- Runner `node tests/perf/analytics-history.mjs`, records in spec section 8:

| Measure | Pass |
|---|---|
| Time of a full history read | recorded, no target (spec 5.8) |
| 95th percentile of complaint reads and submissions meanwhile | under 500 ms (NFR-04) |
| History requests open at once; page time against the 5 s limit | 1; no timeout |
| Connections of analytics, and peak of all (`pg_stat_activity`) | at most 5; recorded against 200 |
| Drain of 1,000 and of 10,000 waiting events | 1,000 within 5 minutes; 10,000 recorded |
| Queue bytes per event | recorded against the estimate of 1 kB |

`pnpm test:speed` is not part of this slice: no release follows, and its data gets no facts. Its programs must still build and their unit tests pass.

## 6. Running order: what may run together

Use `caffeinate -u -i -s` for every long run, on mains power. 10 cores, 16 GB. No durations were measured.

| Step | Runs together | Alone, and why |
|---|---|---|
| 1 | `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` | |
| 2 | `pnpm test:contract` beside `pnpm test:storybook` | Contract order inside turbo is fixed by `dependsOn` |
| 3 | `turbo run test:integration` for all but media, complaint, identity, backup (analytics joins here, `--maxWorkers=4`, own database and vhost per file) | Notification uses one fixed database: never two runs of it |
| 4 | none | identity, then complaint, then media, as the root script has them: timing and fault tests, shared ClamAV and MinIO |
| 5 | none | backup integration, then backup system: they make their own containers and use most memory |
| 6 | none | `pnpm test:api`: one stack, one broker space, one mailbox, fixed ports |

Faster without losing a check: stop `pnpm dev` and unrelated containers before steps 3 to 6; in the build loop run only the affected files (`--filter analytics-service`, one complaint folder, one API file). Do not raise worker counts and do not add retries. The pairs of steps 2 and 3 are new: if one turns red only when paired, find the cause, run them one after another and record it.

## 7. Manual commands (AC-09, AC-03 upgrade)

On this Mac a second installation is a second compose project: `name: msrp` gives way to `COMPOSE_PROJECT_NAME`, so volumes are new. Ports are fixed, so stop the present stack first with `pnpm infra:down` (its volumes stay). Never remove volumes of `msrp`.

1. `git worktree add <scratch>/upgrade 8d978dc`; `export COMPOSE_PROJECT_NAME=msrp-upgrade` in that shell.
2. AC-09(b): `pnpm install && pnpm env:start` at `8d978dc` (writes `COMPLAINT_OVERDUE_SECONDS=300`). Stop `pnpm dev`, keep containers. Seed with `analytics-history-data.mjs` and its named cases (closed, unrouted open, closed and reopened, W, M with the two timestamps). Use far more than 1,200 events (the performance volume) so that the reading lasts long enough to act in.
3. Move the worktree to the slice, `pnpm install && pnpm env:start`. While the history is being read, take and close W and submit N.
4. `node scripts/check-upgrade.mjs` (new, read only): `/health/ready` on 3008 is 200; `max_connections` 200; one fact row per complaint and equal closings; W, N, M as AC-03 says; history complete; `.env` still has `=300`.
5. AC-09(a): a second worktree of the slice, project `msrp-fresh`, `pnpm env:start`, the same health and `max_connections` checks.
6. Remove only the `msrp-upgrade` and `msrp-fresh` projects and worktrees.

The first start downloads the map of Kyiv (`map:import`), so it needs the network.

## 8. Regression before the first acceptance round

`pnpm lint`, `pnpm typecheck`, `pnpm test:unit` (includes `scripts/*.spec.mjs`), `pnpm test:contract`, `pnpm test:storybook`, `pnpm test:integration` (ends with backup integration and system), `pnpm test:api`, then section 7 and section 5. The full set, because the slice touches events, settings, the database server, shared test stacks and a public-contract package. Not run, to be named in the hand-off: `test:e2e`, `test:webkit`, `test:look`, `test:speed`, CI.

At risk and to watch: backup tests (the relay now declares an eighth queue that a restore neither checks nor empties), `tests/human` and `tests/perf` unit tests (shared service list), `scripts/dev-start.spec.mjs`, complaint overdue suites.

## 9. Data and environment

City and people of the criteria through existing API fixtures; dataset IDs are fixed and live only in per-test databases; every API test creates its own data. `.env` gains `ANALYTICS_DATABASE_URL`, `ANALYTICS_TEST_DATABASE_URL`, `ANALYTICS_SERVICE_PORT`, `COMPLAINT_ANALYTICS_TOKEN`. `infra:up` restarts PostgreSQL once for `max_connections=200`.

## 10. Gaps and things hard to prove

| Item | Effect |
|---|---|
| AC-03 by hand: "while it reads" cannot be timed exactly | The overlap proof is the automated test with a held page; the manual run shows the upgrade, with a large volume to widen the window |
| AC-09(a) asks for a computer with nothing | A new compose project on this Mac stands in: images, the pnpm store and tools are already there |
| AC-01 doubled pass | `processed_event` absorbs the repeats, so it does not prove that applying is idempotent; the unit test and AC-05 do |
| AC-02, AC-04, AC-NFR-01 "within 5 minutes", AC-04 "2 minutes" | Tests use shorter limits and a shorter outage; the 30 s cap of the delays is proven by unit test with fake time |
| AC-NFR-02 "no log line holds an ID of staff" | Searched for the IDs the run knows, not for every possible one |
| Way back to old code (spec 5.7) | Not tried until 11h; no test |
| Restore on this slice (spec 2) | No test; `BACKUP.md` steps are explored by the human; the rebuild they rely on is AC-05 |
| Settled in the spec, 2026-12-30 | Spec 5.1 lists the permission matrix, which is built from `api.yaml`; an internal route there fails its completeness check. The plan covers access in the AC-07 tests and leaves the matrix unchanged |
| Settled in the spec, 2026-12-30 | Spec 5.1 asks to update the service list of the backup test stack. Running analytics there needs an `analytics` database that the backup does not know until 11a-2. Proposed: add only the token, unless a stack fails without the service |

## 11. Counts

- Primary layer per AC (12): integration 5 (AC-01, 03, 04, 05, 06), api 4 (AC-02, 07, NFR-01, NFR-02), unit 2 (AC-08, NFR-03), acceptance-only 1 (AC-09). Contract tests support, and are primary for none.
- Acceptance check: `ui` 0; `automated` 11 (AC-03 also has a manual upgrade run); manual command only 1 (AC-09).
- E2E budget: none. No screen, no new journey, nothing for the Playwright agents. Storybook: no new story.
