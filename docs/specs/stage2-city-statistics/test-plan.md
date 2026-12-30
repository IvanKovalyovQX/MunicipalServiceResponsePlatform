# Test plan: stage2-city-statistics (slice 11b)

Base `d71fb7e`. Inputs: `spec.md`, `acceptance-criteria.md` (12), `risk.md`, [the reference dataset](../stage2-facts/reference-dataset.md). Layers: unit, contract, API, Storybook. **No integration test is written or run at any stage** (no suite, no single file), no browser journey, no browser tester. E2E budget 0. Nothing below has been run.

Short paths: `AS` = `services/analytics-service`, `GW` = `services/api-gateway`, `SP` = `apps/service-portal`, `API` = `tests/api/src`. `stats.spec` = the new `API/analytics-statistics.spec.ts`; `pages.stories` = the new `SP/src/statistics-pages.stories.tsx`.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) and title | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Figures of the dataset | api | Only the real SQL can give them | `stats.spec`: `stage2-city-statistics AC-01 ANL-01 ANL-02 ANL-03 LIF-11: the figures of the reference dataset` | automated |
| AC-02 | Period borders; the default answer (two behaviours) | unit; api | Borders are pure rules; the answer needs the city zone and facts | `AS/src/domain/periods.spec.ts`: `AC-02 ANL-02: borders of a period and of the one before` (every row of the AC and of dataset 5.2). `stats.spec`: `AC-02 ANL-03: without a period, the present month of the city` | automated |
| AC-03 | Who may read | api | Session, gateway, assertion and guard together | `stats.spec`: `AC-03 ROLE-01 ROLE-02 ANL-07: each role reads what it may` (own city, `cityId`, exact field names); `API/gateway-bypass.spec.ts`: `AC-03 ROLE-02: analytics-service answers nobody but the gateway`; `API/permissions/matrix.ts`; `API/log-scan.spec.ts` | automated |
| AC-04 | Bad input, unknown city, service stopped, database failure | api | Status and code through the public address | `stats.spec`: `AC-04 D-2: refused periods and cities`; 502 in `API/analytics-outage.spec.ts`: `AC-04 NFR-06: stopped statistics answer 502`; 503 in `AS/src/application/summary.spec.ts`: `AC-04: a failing store gives no figures` | automated |
| AC-05 | Time zone memory and failure; two zones | unit | Needs a `geo-service` that leaves or fails after a start | `AS/src/application/city-zones.spec.ts`: `AC-05 ANL-03: the last known zone, never UTC`. Supporting: pact `AS/test/contract/geo.consumer.spec.ts`; two zones are read in the AC-01 test | automated |
| AC-06 | Fresh figures; the update-time rule (two behaviours) | api; unit | The chain needs the stack; queue states need a stand-in channel and set time | `stats.spec`: `AC-06 ANL-08: a closed complaint is counted within 5 minutes`. `AS/src/domain/freshness.spec.ts` and `packages/service-kit/src/events/event-consumer.spec.ts`: `AC-06 D-1: the update time never passes a waiting event` | automated |
| AC-07 | History state (a) to (d) | unit | (a), (b), (d) need a controlled history reading and restarts | `AS/src/domain/history-state.spec.ts` and `AS/src/application/read-history.spec.ts`: `AC-07 D-1: preparing, incomplete, complete`; (c) in `stats.spec`: `AC-07 D-1: a refused message marks the figures incomplete` | automated |
| AC-08 | Figures, texts and formats on the page | storybook | What a person sees; no server rule | `pages.stories`: stories `January`, `EmptyPeriodBefore` (`AC-08 ANL-02`); `packages/contracts/src/statistics.spec.ts`: `AC-08: shares, averages, differences, half up` (3,599 and 3,600 s, both languages) | automated |
| AC-09 | Menu, choices, address | storybook | Page behaviour | `pages.stories`: `Choices`, `AddressDefaults`, `PlatformAdmin`, `Executor`, `SignInKeepsChoice`; `SP/src/access.spec.ts` (menu, `canOpen`, `toPortalPath`) | automated |
| AC-10 | States, refresh, no timer | storybook | Page behaviour | `pages.stories`: one story per state of spec 4.9, `Refresh`, `ReturnToWindow`, `ChangePeriod`; `SP/src/queries.spec.ts`: `AC-10 D-4: read on opening and on return, never by a timer` | automated |
| AC-NFR-01 | Read time, 100,000 complaints | api | Real SQL, real volume, through the gateway | `stats.spec`: `AC-NFR-01 NFR-04: a year of 100,000 complaints is read in time` | automated |
| AC-NFR-02 | Accessibility | storybook | axe, width and keyboard run there | `pages.stories`: stories of AC-08 and AC-10 plus `Keyboard` | automated |

### Supporting tests (spec behaviour, not a second proof of an AC)

| Where | What |
|---|---|
| `AS/src/api/access.spec.ts` | Route without a mark refused, health open; wrong and missing credential; assertion expired, of a resident, for another audience; order of errors; upper-case `cityId`; account without a city |
| `AS/src/settings.spec.ts` | New settings; `readSources` (rebuild) needs none of them |
| `GW/src/app.spec.ts` | Only this path; audience `analytics-service`; query unchanged; 502 |
| `AS/test/fixtures/reference-dataset.ts` + `AS/src/application/reference-figures.spec.ts` | Reads section 5 city rows; checks them against hand-typed rows of AC-01 |
| Contract | `SP/test/contract/statistics.spec.ts` to the gateway; `GW/test/contract/analytics.consumer.spec.ts` and `analytics-stub.ts` for `provider.spec.ts`; new `AS/test/contract/provider.spec.ts` (stand-in store and clock, no database); `AS/test/contract/geo.consumer.spec.ts`, verified by the `geo-service` provider |

`turbo.json`: `analytics-service#test:contract` depends on `api-gateway#test:contract`; `geo-service#test:contract` also depends on `analytics-service#test:contract`. No cycle.

## 2. API tests: the dataset, the clock, the order

**Loading.** Fixture `API/fixtures/statistics.ts`:
- Takes the 88 events from the existing parser (add an export `analytics-service/test-dataset`, and the dev dependency in `tests/api`).
- Replaces city A and B with own cities: `ownCity()` gets an optional time zone (London for B). A third own city C holds one `reopened` event of January 2026.
- Replaces every complaint ID and event ID with new random ones. With the fixed IDs a restarted worker would have its events dropped by `processed_event`.
- Publishes through `amq.default` with routing key `analytics.complaints` (as `fill` in the outage test does), never the exchange, so no other service sees them.
- Waits with `expect.poll` until `processed_event` holds all its event IDs.

**Clock.** New `AS/src/main.test.ts`, port `analyticsClock: 4018` in `PORTS`, `ANALYTICS_TEST_CLOCK_PORT` in `stackEnv`, service started with `start:test`. It must handle `SIGTERM`, because `stopAnalytics` signals the listener of 4008. `stackEnv` also gets `ANALYTICS_SERVICE_URL` and `ANALYTICS_GATEWAY_TOKEN` (`stack/env.spec.ts` fails without the URL).

**Project.** New `analytics-statistics` (`stats.spec` only, serial), in `testIgnore` of `api`, `dependencies: ['catalog-sync']`; `analytics-outage` then depends on it. So nothing runs beside it.

**Order inside `stats.spec`:**
1. System clock: AC-06 (seeded `CITY_A`; read the month first and keep that `period` in the later reads).
2. Set clock to `2026-03-30T12:00:00Z`; load the dataset; AC-01, AC-02, AC-03, AC-04.
3. Reset the clock (`finally`/`afterAll`, also on failure). Then `upToDateAt` is old until the next check, up to 30 s; nothing here may assert it after the move.
4. AC-NFR-01 on the system clock, where 2026 and 2025 are both almost or fully whole years. Remove its rows.
5. History state against the real table: set `last_read_at` NULL in `analytics_api`, expect `PREPARING` with null figures, restore it (supports AC-07(a)).
6. Last: AC-07(c). Publish one unreadable message, expect `INCOMPLETE` at once, then take that one message off `analytics.complaints.dead-letter`. The outage test expects that queue empty. The flag stays until `analytics-outage` restarts the program, so nothing that expects `COMPLETE` may follow.

After `analytics-outage` the program runs from `main.ts` (system clock), and `facts:rebuild` has emptied the dataset facts. No later test may need either.

If a test of an earlier project is red, Playwright skips the later projects. A run with skipped tests is not a pass.

**One file in the build loop** (unconfirmed, try it once): `pnpm --filter api-tests prepare:stack && pnpm --filter api-tests exec playwright test --project=setup --project=analytics-statistics --no-deps --workers=1`.

**Read time (AC-NFR-01).** The test inserts with `generate_series` 100,000 facts and 80,000 closings spread over 2025 and 2026 for one own city, runs `ANALYZE` on both tables, reads year 2026 100 times, 5 at a time, asserts 100 answers of 200 and at least 95 under 500 ms, then deletes exactly its rows by city. It should end in about a minute. `tests/perf/speed` is not run.

## 3. Test data and environment

Own cities A, B, C (closed in `afterAll`); controller, portal admin, executor of city A and a resident through `fixtures/people.ts`; platform admin `root`. `submitAndClose` moves from the outage spec to a fixture for AC-06. `.env` gains `ANALYTICS_GATEWAY_TOKEN` and `ANALYTICS_SERVICE_URL` through `pnpm infra:up`. No credential in a test beyond the existing stack stand-ins. Storybook answers come from the `answers` map of `SP/src/portal-story-kit.tsx`, with January 2026 and 2025-Q3 typed from the AC.

Storybook notes: `ReturnToWindow` sends a `visibilitychange` event; the statistics query must set `refetchOnWindowFocus: 'always'` (the portal default is off). Cards are checked with `windowSize` 360. `Keyboard` asserts the focused element and a visible outline, also after `Try again`.

## 4. Present tests and helpers that change

| File | Change |
|---|---|
| `API/permissions/matrix.ts`, `permissions.spec.ts` | New row, success 200; platform admin sends `cityId` |
| `API/gateway-bypass.spec.ts` | Exclude the new path from the "identity-service answers nobody but the gateway" list, or it gets 404 and turns red; add the analytics test |
| `API/log-scan.spec.ts` | `ANALYTICS_GATEWAY_TOKEN` among the secrets |
| `API/analytics-outage.spec.ts` | 502 test; shared helper moved |
| `API/fixtures/analytics.ts`, `own-city.ts`; `tests/api/stack/env.ts`, `env.spec.ts`, `services.ts`; `playwright.config.ts` | Section 2 |
| `SP/src/access.spec.ts`, `queries.spec.ts`, `header.stories.tsx`, `frame.stories.tsx`, `help-pages.stories.tsx` | New menu entry and path |
| `AS/src/settings.spec.ts`, `scripts/env-file.spec.mjs`, `.env.example`, `scripts/check-upgrade.mjs` if it lists settings | New settings |
| `tests/perf/speed/reads.ts`, `mix.spec.ts` | 37 reads; unit tests of the speed tool only, no speed run |
| Look pictures with the menu | Taken again in 11h with the new page (approved at GATE 2). `pnpm test:look` is not run in this slice |

Any other red test is a finding, not an edit.

### Integration tests and helpers touched but NOT run

`pnpm typecheck` must pass for them. Type checking does not see missing environment variables, so the first three are edited by reading the code and stay unproven.

| File | Effect of the slice |
|---|---|
| `AS/test/integration/harness.ts` | Gives the program no `ANALYTICS_GATEWAY_TOKEN`, `ASSERTION_PUBLIC_KEY`, `GEO_SERVICE_URL`: every analytics integration test would fail at start. Add them |
| `tools/backup/test/support/statistics.ts` | Same, for backup integration and system tests. Add them |
| `tools/backup/test/support/system-env.ts` | Add `ANALYTICS_SERVICE_URL` and `ANALYTICS_GATEWAY_TOKEN`, or the gateway does not start in backup, speed and hand-testing systems. Its guard `tools/backup/test/safety.spec.ts` is in `test:integration`, so it is not run |
| `GW/test/integration/harness.ts` | New sixth argument is optional; no change |
| `EventConsumer` users: complaint, media, notification integration tests | Additions are optional; consumption against a real broker is shown only by the API stack |

The first two files are not in spec 5.4 (SPEC-ISSUE, minor; no AC changes).

## 5. Deliberate breaks (P1 must be able to fail)

Each is made once by hand, seen red, reverted. No retries.

| AC | Break | Red in |
|---|---|---|
| AC-01 | `closed_at <= due_at` as on time; end of range `<=`; closings without `sla_started_at` counted; city filter dropped from closings; `sum` left as text | `stats.spec` AC-01 |
| AC-02 | UTC instead of the city zone; an unfinished month compared with the whole previous month; `N` without today | `periods.spec`; `stats.spec` AC-02 |
| AC-03 | Executor allowed; controller's `cityId` ignored instead of 400; audience check removed; history token accepted | `stats.spec` AC-03, `gateway-bypass`, `access.spec` |
| AC-06 | Only the broker count checked (in-work state ignored); time taken after the check; late at 300 s; check never scheduled | `event-consumer.spec`, `freshness.spec`; the last also `stats.spec` AC-06 |
| AC-08 | Difference from unrounded values; a dash drawn as `0.0%`; `-` for U+2212; `uk` comma dropped | `statistics.spec`, stories `January`, `EmptyPeriodBefore` |
| AC-NFR-01 (P2) | `pg_sleep(0.6)` in the statement | `stats.spec` AC-NFR-01 |

## 6. Regression and running order

Use `caffeinate -u -i -s`, on mains power, `pnpm dev` stopped before the API run.

| Step | Together | Alone |
|---|---|---|
| 1 | `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` | |
| 2 | `pnpm test:contract` beside `pnpm test:storybook` | |
| 3 | | `pnpm test:api` (fixed ports, one broker space) |

- **Build loop:** only the affected files (`--filter analytics-service`, `pnpm test:storybook statistics`, section 2 command).
- **Whole set (steps 1 to 3):** once before acceptance; once before sign-off only if code changed since.
- If a pair is red only when paired, run it singly and record the cause.
- Not run, to be named in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, CI.
- At risk: permission matrix, `gateway-bypass`, outage test (dead-letter queue), portal frame stories, speed-tool unit tests, `env.spec`.

## 7. Specialist passes

No browser, no integration test.

| Pass | What |
|---|---|
| Security | AC-03 results; direct calls to port 4008 (no token, history token, assertion for `complaint-service`, resident assertion); read of guard, route list and query key (account, city, period); no token in logs or in the diff |
| Performance (narrow) | Reuse the AC-NFR-01 data: `EXPLAIN (ANALYZE, BUFFERS)` of the real statement and the measured 95th percentile; one connection and one statement per request; `geo-service` not asked on each request (unit call count); queue check does not stop consumption. No speed run (11h) |
| Accessibility | Code and Storybook only: table name and headers, dash read as `no data`, live regions, labels, focus, no colour-only meaning, 360 px, both languages |

## 8. Gaps: what stays unproven

| Behaviour | Why, and what is proven instead |
|---|---|
| AC-10: an open page sends nothing for **10 minutes** | No story waits that long. The query options (unit) and a few quiet seconds |
| AC-10, AC-09: real return to the window, real reload, sign-in after session expiry in a browser | Simulated event, memory router and stand-in server |
| AC-06: a real broker dropping the connection, or the database failing mid-message | Stand-in channel only; the API shows the healthy path |
| AC-04: a real database failure gives 503 | Stand-in store only |
| AC-05(b): `geo-service` down against an empty memory in a running system | Stand-in and pact only |
| AC-07(b), (d): refused history event and restart on the real service | Unit only; the integration tests are excluded |
| AC-NFR-02: speech of a real screen reader | axe, roles and names |
| Spec 4.3: all figures from one statement, so one moment | No test can see it reliably; code review |
| Upgrade of an existing installation (R-7), restore with the new settings | Not run; explored by the human (risk, charter 4) |
| Data shapes outside the dataset; volumes above 100,000 | Not covered |

No criterion is wholly untestable within the limits; AC-10's 10 minutes is proven only indirectly.

## 9. Counts

- Primary layer per AC (12): api 5 (AC-01, 03, 04, 06, NFR-01), unit 3 (AC-02, 05, 07), storybook 4 (AC-08, 09, 10, NFR-02), integration 0, contract 0 (supporting only), e2e 0, acceptance-only 0.
- Acceptance check: `ui` 0; `automated` 12.
- **E2E budget: 0.** Nothing for the Playwright agents.
