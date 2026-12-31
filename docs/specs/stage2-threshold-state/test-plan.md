# Test plan: stage2-threshold-state (slice 11e-2)

Base `3b973ee`. Inputs: `spec.md`, `acceptance-criteria.md` (12), `risk.md`, the present tests. Layers: unit, contract, API (`tests/api`, Playwright), Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`), no browser journey, no browser tester, no CI. E2E budget 0. No suite was run for this plan; statements about the code come from reading it.

Short paths: `AN` = `services/analytics-service`, `BK` = `tools/backup/src`, `API` = `tests/api/src`, `CON` = `packages/contracts/src`. `th.spec` = the new `API/analytics-thresholds.spec.ts`; `check.spec` = the new `AN/src/application/check-thresholds.spec.ts`. New titles start with `stage2-threshold-state AC-NN` and the requirement IDs. Names of new modules are proposals.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | One event when a unit goes above, none while it stays | api; unit for 199, 200, 201 of 1000 and the transition table | State, outbox, relay and broker together | `th.spec` AC-01; `AN/src/domain/alerts.spec.ts` | automated |
| AC-02 | Normal again, a second event; no count left | api; unit for "no count row" | Same chain | `th.spec` AC-02; `domain/alerts.spec.ts` | automated |
| AC-03 | A changed threshold; asked at each check; catalog silent | api (25, 24); unit (stand-in). Two behaviours | A stand-in is the only way to silence the catalog | `th.spec` AC-03; `AN/src/application/alerts.spec.ts`; `city-structure.spec.ts` | automated |
| AC-04 | No judgement without facts | unit | Nine states that no public action makes to order | `check.spec` | automated |
| AC-05 | Switched off, hidden, deleted, two districts, no department, emptied city | unit; api only for the emptied city (section 9, 1) | Rule over typed facts; the city list is SQL | `check.spec`, `domain/alerts.spec.ts`; `th.spec` AC-02 | automated |
| AC-06 | No second event after restart and rebuild | api | Real restart, real rebuild, real history | `API/analytics-outage.spec.ts` | automated |
| AC-07 | The setting, the loop, a failed check | unit | Fake timers and a throwing store | `AN/src/settings.spec.ts`; `check.spec` | automated |
| AC-08 | Seven fields, schema, log lines, no queue | contract; unit and api support | The schema is the contract; the rest is what leaves the service | `CON/events.spec.ts`; `check.spec`; `th.spec` AC-02 | automated |
| AC-09 | (a) complaints work with the service down; (b) a failing check stops nothing | api | Needs a stopped or failing running service | (a) present test in `analytics-outage.spec.ts`; (b) `th.spec` AC-09 | automated |
| AC-10 | The backup tool: event, tables, not migrated, damaged | unit | Pure rules and texts | `BK/domain/event-window.spec.ts`, new `databases.spec.ts`, `messages.spec.ts` | automated |
| AC-NFR-01 | Reads in time with the check beside them | api | Needs the service and 100,000 facts | `API/analytics-statistics.spec.ts`, present speed test | automated |
| AC-NFR-02 | Pool 7, sum 120 of 200 | unit | Reads the code and the compose file | `scripts/connections.spec.mjs` | automated |

Placement: rules and states go to unit; one API test per chain that unit cannot prove; no behaviour is asserted twice beyond the boundary or wiring named above.

## 2. Unit and contract

### Unit

| Where | What |
|---|---|
| `AN/src/domain/alerts.spec.ts` | AC-01: add 199 and 200 of 1000 (not above), 201 (above) |
| same | AC-02, AC-05: the judging function. 0 of 0 without a count row is normal; hidden district, deleted department judged; 1 of 4 and 0 of 1 is 1 of 5; no department counts nowhere; unit, district or department missing from the structure is left out |
| same | AC-01, AC-02: every row of the table of spec 4.2, with "not judged" |
| new `check.spec` | AC-04: `test.each` over the nine states of the criterion. Each starts with both units (reported and normal by counts; not reported and above), so a kept state and a missing event are both visible. Also 300,000 ms is judged |
| same | AC-05: the three events, none for the other two, the emptied city turns false **for what the store returns** |
| same | AC-06: a second instance of the check over the same stored state writes nothing |
| same | D-08: a store whose lock is taken changes nothing |
| same | AC-07: fake timers. A run at the start; the next one the interval after the previous one **ended**; a run held open longer than the interval starts no second one; abort ends the loop |
| same | AC-07: the store throws once. Exactly one line "the overdue thresholds could not be checked", the next run judges |
| same | AC-08: the two log lines parsed and compared with `toEqual` (all keys); no line for "not judged" or unchanged |
| `AN/src/application/alerts.spec.ts` (extend) | AC-03: real `CityStructures` and `Summaries`, stand-in directory. One question per city per run also seconds after the last; then the stand-in fails: judged with the last threshold, and the summary shows it |
| `AN/src/application/city-structure.spec.ts` (extend) | The new method: asks a fresh entry; one question at a time; no question for 30 s after a failure; last value kept |
| `AN/src/settings.spec.ts` | AC-07: unset and empty 60; `1`, `5`, `86400` taken; `0`, `1.5`, `86401` throw the exact message of spec 5.7. `readSources` needs no value |
| `BK/domain/event-window.spec.ts` | AC-10: the new type at the end of `EMAIL` |
| new `BK/domain/databases.spec.ts` | AC-10: `OWN_TABLES.analytics` is exactly six tables; the decision: (a) not migrated, with exit code 2 and the exact text; (b), (c), and one new table of two present, are damaged |
| `BK/domain/messages.spec.ts` | AC-10: the new first line and the same three commands; the refusal of (a) holds no `dropdb` |
| `scripts/connections.spec.mjs` | AC-NFR-02: size 7, sum 120 |

Time comes from a set `Clock`. No `new Date()` in expectations, no sleep.

### Contract

`CON/events.spec.ts`: one accepted `threshold.exceeded.v1`; refused: an extra field, `active` 0, `overdue` 0, `thresholdPercent` 0 and 100, `unitId` that is no ID. The snapshot gets the one new schema. **No pact**: there is no consumer until 11e-3. Present pacts are rerun unchanged.

## 3. Storybook

None. No screen, text or component changes.

## 4. API tests

### 4.1. Stack

| File | Change |
|---|---|
| `tests/api/stack/env.ts` | `ANALYTICS_THRESHOLD_SECONDS: '5'`; `export const THRESHOLD_EVENTS = 'api-tests.threshold-events'` |
| `tests/api/stack/prepare.ts` | Declare it durable and bind it to `threshold.exceeded.v1` only, before any service starts |
| `tests/api/playwright.config.ts` | New project `analytics-threshold`: `dependencies: ['api']`, `testMatch: 'analytics-thresholds.spec.ts'`, `fullyParallel: false`. `analytics-breakdown` then depends on `['catalog-sync', 'analytics-threshold']`. The file joins `testIgnore` of `api` |
| new `API/fixtures/thresholds.ts` | The reader of the queue, `stateOf`, `outboxOf`, the event builders for "overdue" and "closed" |

The new project runs **beside `catalog-sync`** and before every project that moves the clock of `analytics-service`. So its data are never late by a clock jump, and it adds little to the wall time. It moves no clock. It adds cities and changes a catalog of its own, as `catalog-sync` does.

**The queue spoils no other test.** It is a queue of its own, bound to the new type only. The reader copies the present `complaintEvents`: management `get` with `ack_requeue_true`, count 10,000, fails if full, `parseEvent` on each message (so the schema is checked), then filters by `data.cityId`. It takes nothing away. Its two readers (`th.spec`, the outage spec) never run at the same time. Events of other tests' cities stay in it and are ignored.

### 4.2. How "a check has run" is proven

A check leaves no trace when nothing changes. So "no event" is said only after a **later positive sign from a check**:

1. Apply the facts of the case under test (`apply` waits until they are stored).
2. Then make a second unit of the same city cross (a "sentinel": one complaint created and overdue, a unit not used before), or cause another change that must show.
3. Poll for its event or its row. One transaction judges all cities from one statement, so a check that saw the later facts saw the earlier ones too.
4. Assert "nothing" on the **`outbox` and `threshold_state` tables** (written in that transaction, so no timing is left), then poll until no outbox row of the city is unpublished and compare the IDs in the queue with those of the outbox.

Polls: `expect.poll`, 40 s. No fixed pause. No assertion such as "no event after 10 s".

### 4.3. `th.spec` (4 new tests, serial)

Data: own city P, own city L (the one that empties), platform admin on `adminPanel`, facts through the queue with `apply`. Units of P, one use each: U, S1, S2, V, W, X. Both cities are closed in `afterAll`. A unit's facts are sent `created` first, so no middle state is above by accident.

| Test | Steps and assertions |
|---|---|
| `AC-01` | U: 5 created, 1 overdue (1 of 5). S1 crosses. No row and no outbox row for U. Close another (1 of 4): one event; row with city P, `true`, `changed_at`. Second overdue (2 of 4), S2 crosses: still one event for U, row identical |
| `AC-02` `AC-05 (the emptied city)` `AC-08` | V: 1 of 4, and L: its only complaint 1 of 1: both events. V's data `toEqual` the seven fields. Close V's overdue one and L's complaint: both rows turn `false` with a new `changed_at`, one outbox row each. In `analytics-service.log` exactly one "above" and one "no longer above" line of V, each with the exact keys. Another V complaint overdue (1 of 3): a second event, another `eventId`. Management `GET bindings` of the exchange: the only queue for `threshold.exceeded.v1` is the test queue |
| `AC-03` | W: 1 of 4, event. Threshold to 25 through `PUT /admin/units/{id}/overdue-threshold`: row turns `false`, still one event. Threshold to 24: second event with `thresholdPercent` 24. No clock move |
| `AC-09 (b)` | In `try/finally`: `ALTER TABLE threshold_state RENAME`. Poll the log for two **new** error lines (every run fails). Make X cross: the facts are stored, the summary of P answers 200, health answers. Rename back: the event of X arrives, so the loop went on |

### 4.4. `analytics-outage.spec.ts`

- **AC-09 (a):** the present test `stage2-facts AC-NFR-01` already stops the service, submits and closes with equal statuses, starts it and checks the fact and the closing. Add `stage2-threshold-state AC-09 (a)` to its title. No new assertion, no added time.
- **AC-06, 1 new test**, placed after the facts test. Own city, one resident and four complaints **held by `complaint-service`**, in four units (two categories, two districts; the `report` helper of `analytics-facts.spec.ts` moves to a fixture). Overdue as API-08 does it: `UPDATE complaint SET due_at = now() - interval '1 second'`; no clock is moved.
  1. Two made overdue: two events; remember both rows.
  2. `stopAnalytics()`, `again = await startAnalytics()`. Third made overdue (sentinel), wait for its event. First two units: one outbox row each, rows identical.
  3. `rebuildFacts()` with the service running. Fourth made overdue, wait. Same assertions for the first three.
- The facts test (AC-NFR-02 of `stage2-facts`) also searches the text of `outbox` and `threshold_state` for the same hidden values (ANL-07).

### 4.5. Speed (AC-NFR-01)

Extend the present test; add the AC ID to its title. Keep every present assertion per series of 100 (200s only, 100 times, 95th under 500 ms).

**Proof that checks ran beside the reads.** A probe: a `threshold_state` row for one unit of the large city with `is_exceeded = true` and `changed_at` at the epoch (that city has nothing overdue). Only a whole check (counts and transaction) sets it to `false`.

1. After `fillCity`, set the probe and poll until it is `false`. This absorbs the up to 15 s of late data after `setClock(null)`.
2. For each kind of series: set the probe again, repeat series until 10 s have passed, then read it once: it must be `false`, with a newer `changed_at`.
3. Delete the probe row before `emptyCity`.

The row is written by the test only; the plan of the statement and its duration belong to the performance pass.

### 4.6. Time

The last local run took about 4 minutes (times of its log files). Estimate, not measured: `th.spec` about 60 s of waits beside `catalog-sync`; AC-06 about 30 s; speed about 17 s more. So about 1 minute more. If it is more, shorten by sharing waits inside `th.spec`, not by changing the interval or dropping a proof.

### 4.7. Traps

- **`analytics-breakdown.spec.ts` AC-05 becomes flaky without an edit** (section 5, first row).
- The check reads `catalog-service` every 5 s into the memory of the page. `TESTING.md` says that memory "does not age" after the clock is set back; that no longer holds for cities with active complaints. A test must change a catalog **before the city has active facts**, not only before the first reading.
- The 30 s pause after a failed catalog question is measured by the service clock. A failure at a later time, then the clock set back, keeps that city paused. No planned test makes one.
- Just after a clock jump the figures are late and nothing is judged. Only the speed test meets this.
- `facts:rebuild` removes facts that came through the queue only, of all earlier tests. AC-06 therefore uses complaints of `complaint-service`, and it runs in the last analytics project.
- No test assumes an empty `threshold_state` or `outbox`.

## 5. Present tests, pinned numbers and typed fixtures that change by design

| File | Change | Why | In spec 5.12 |
|---|---|---|---|
| `API/analytics-breakdown.spec.ts`, AC-05 | Move the `apply([...])` block of city `changed` **after** the catalog changes and the `isKnown` poll. No assertion changes; the unit IDs are read before the removal as now. Else a check reads the structure before the rename, and the summary, read at once, shows the old names | The check is a new reader | **no** |
| `AN/src/settings.spec.ts` | `MOST_CONNECTIONS` `toBe(5)` becomes 7, with the title "at most five"; plus the setting cases | D-14 | **pin not named** |
| `CON/__snapshots__/events.spec.ts.snap` | One new entry. Update once and read the diff: additions only | New schema | **no** |
| `CON/events.spec.ts` | New cases | New type | yes |
| `scripts/connections.spec.mjs` | 5 to 7, 118 to 120 | D-14 | yes |
| `BK/domain/event-window.spec.ts` | The `EMAIL` list | D-11 | yes |
| `BK/domain/messages.spec.ts` | The repair text | Spec 5.9 | yes |
| `tests/api/stack/env.ts`, `prepare.ts`, `playwright.config.ts` | Section 4.1 | | partly |
| `API/analytics-statistics.spec.ts`, speed test | Section 4.5; only additions | AC-NFR-01 | - |
| `API/analytics-outage.spec.ts` | Section 4.4; only additions | AC-06, AC-09 | - |
| `AN/test/integration/schema.spec.ts` | Spec asks to add both tables. Section 9, 5 | | yes |

**Typed fixtures:** none changes. No present type gets a new required field; `EventData` and `eventDataSchemas` get one key each, and `BK` `TREATMENT` must get it or the code does not compile.

**Must stay unchanged:** all pacts and `test/contract` files; `analytics-alerts.spec.ts` (city B has no active complaint until after its threshold is set, so the trap of spec 5.12 does not need an edit there); `AN/src/domain/breakdown.spec.ts`, `application/summary.spec.ts`, `reference-figures.spec.ts`, `read-history.spec.ts`, `completeness.spec.ts`, `api/access.spec.ts`, `test/fixtures/reference-dataset.ts`; the present cases of `alerts.spec.ts` (both) and `city-structure.spec.ts`; `scripts/env-file.spec.mjs`; `API/permissions/*`, `log-scan.spec.ts` (same list of log files), `complaint-events.spec.ts`; `apps/*`, `packages/ui`, `packages/service-kit`, `catalog-service`, `notification-service`. Any other red test is a finding, not an edit.

## 6. May be claimed only in part

| AC | Claim only | Not shown |
|---|---|---|
| AC-01, AC-02 | One instance, working broker and database | State and outbox in one transaction after a crash (review only; a double cannot show it); two instances |
| AC-03 | Stand-in for the silent catalog | A real stop of `catalog-service` |
| AC-04 | The rule over what the store returns | That one statement reads `history_state` and the counts, and the interleaving with `clear()` (review); a real outage |
| AC-05 | The rule over typed facts and structures; the emptied city through the API | Switched-off, hidden and deleted cases against a real database; the city list for a switched-off city |
| AC-06 | Restart and rebuild on the test stack | A check falling inside the rebuild; a real restore |
| AC-07 | Settings throw; the loop with fake timers | The process refusing to start; the time to notice on an installation |
| AC-09 | (b) with a failing store | Database down, broker down, pool exhausted; the stop order (review) |
| AC-10 | The rules and texts | `source-databases.ts` asking the database, the call of the refusal from `create` and `verify`, `markEvents` for `analytics` in `restore.ts`, a real restore |
| AC-NFR-01 | This computer, this data, nothing crossing during the reads | A real installation |
| AC-NFR-02 | The sum of the sizes in the code | Connections used under load |

## 7. Deliberate breaks (P1)

Each made once by hand, seen red, reverted. No retries.

| AC | Break | Red in |
|---|---|---|
| AC-01 | `>=` for `>` | `domain/alerts.spec`; `th.spec` AC-01 (row at 1 of 5) |
| AC-01 | An event also for reported and above | transition table; `th.spec` AC-01 (second outbox row) |
| AC-02 | A unit without a count row is "not judged" | `domain/alerts.spec`; `th.spec` AC-02 (L stays `true`) |
| AC-02 | Read only cities with active complaints | `th.spec` AC-02 (L stays `true`); no unit test can see it |
| AC-02 | Never set `false` | `th.spec` AC-02 (no second event) |
| AC-04 | A unit missing from the structure is "normal"; ignore a null `last_read_at`; `>=` for late | `check.spec` |
| AC-09 | Remove the catch of the loop | `check.spec` (AC-07); `th.spec` AC-09 |

AC-09 (a) has no useful break: this slice adds no call from a complaint service to `analytics-service`.

Also once, to show the proofs can fail: the loop of the check not started (every `th.spec` poll and the probe of the speed test turn red).

## 8. Data, regression scope and commands

Data and needs: the local test stack only; own cities with random IDs; the reference stack accounts of the present fixtures; no new secret, flag or stub. Direct SQL is limited to the test databases: `due_at` of own complaints, the probe row, the rename in AC-09 (b).

Regression scope: `analytics-service`, `@msrp/contracts` and everything that imports it, `backup`, `scripts/*.spec.mjs`, all pacts, the whole API suite (new project order, new reader of the catalog, a new binding).

Mains power, `caffeinate -u -i -s`, `pnpm dev` stopped before an API run, `pnpm infra:up` once. Never two API runs at the same time.

Build loop, narrowest first:

```bash
pnpm --filter @msrp/contracts test:unit
pnpm --filter analytics-service test:unit
pnpm --filter backup test:unit
node --test scripts/connections.spec.mjs scripts/env-file.spec.mjs
pnpm test:contract
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=analytics-threshold --no-deps --workers=1 root.setup analytics-thresholds
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=analytics-breakdown --project=analytics-statistics --project=analytics-outage --no-deps --workers=1 root.setup analytics-breakdown analytics-statistics analytics-outage
```

Gate, once before acceptance and again only if code changed: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api`. A run with skipped tests is not a pass.

Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, `test:storybook` (no file of an application or `packages/ui` changes; if one does, run it), CI.

Specialist pass (`risk.md`): performance, narrow.

## 9. Problems and criteria that cannot be tested as written

No criterion is wholly untestable. The spec and criteria were not edited.

1. **AC-05, "the last city is looked at".** "Observed by: unit", but the list of cities is one SQL statement (spec 5.3, step 2). A double only repeats what it is told. The plan adds this case to the API test of AC-02.
2. **AC-NFR-01, "so at least one check ran beside each kind".** 10 s do not prove it: an unchanged check leaves no trace, and late data or a slow check judge nothing. The probe of 4.5 proves it; the criterion can stay.
3. **AC-08, "the relay declares no queue".** Not observable by unit (the relay is made in `start.ts`). The plan reads the bindings of the broker.
4. **Spec 5.12 is incomplete:** `analytics-breakdown.spec.ts` AC-05, the pin in `settings.spec.ts`, the contract snapshot (section 5). Spec 5.11 also misses the sentence of `TESTING.md` about the memory after the clock is set back (4.7).
5. **Spec 5.12 asks to change `AN/test/integration/schema.spec.ts`,** an integration test. The owner allows none at any stage. Proposal: the orchestrator decides; either add the two names unrun and say so, or leave the file and record it as stale. It is not evidence for any AC.
6. **AC-10 (a) "is refused".** Only the pure decision and the text are unit-testable; the path from the command is review only (section 6). `verify` calls the same function with another default refusal today, so the reviewer must check both callers.

## 10. Counts

- Primary layer per AC (12): unit 5 (AC-04, 05, 07, 10, NFR-02), contract 1 (AC-08), api 6 (AC-01, 02, 03, 06, 09, NFR-01), storybook 0.
- Acceptance check: `ui` 0; `automated` 12.
- New tests: API 5 (4 in `th.spec`, 1 in the outage spec) and 2 present ones extended; about 16 unit tests (a `test.each` counts as one); contract 7 schema cases, 0 pacts; Storybook 0; integration 0.
- **E2E budget: 0.** Nothing for the Playwright agents.
