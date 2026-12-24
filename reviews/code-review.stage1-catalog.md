# Code review: stage1-catalog

**Current verdict (round 3, final): PASS. Blockers: 0. No open findings.** Rounds 1 and 2 are kept below as they were written; everything they found is fixed.

# Round 3

Scope: the fixes for M-3 and m-3 only.

| Finding | Result | Why |
|---|---|---|
| M-3, half of a city's initial data committed after a stall | Fixed | When `ROLLBACK` fails, the writer refuses every later transaction and the unlock, so `exclusively` closes the connection and the server drops the unfinished work. This also covers a single city, because the check runs before the unlock |
| m-3, performance script without executors | Fixed | The script stops unless at least 50 accounts have units, and only executors have units |

**Cases I followed through the M-3 fix, by reading:**

- `BEGIN` or a statement reaches the limit and the connection recovers in time: `ROLLBACK` is sent and clears the transaction, so the run may go on.
- `COMMIT` reaches the limit but was carried out: the city is stored completely and only reported as failed. The next run changes nothing.
- The connection is lost after an earlier city was applied: `markSynced` can still be sent. It is not committed on its own if the old transaction is open, and the check that follows closes the connection. The readiness mark then comes with the next run, which is harmless.

**The new test** (`database-outage.spec.ts`, "a connection that stalls and comes back leaves no city half filled") stops the first city in the middle of its initial data. It lets the connection recover only when the second city is read, which is after the first has given up on its rollback too. It then expects no department at all, and complete reasons for both cities after the next run. That is the failure of M-3. `TcpProxy.thaw()` resumes each socket towards its own partner and leaves the other methods' behaviour unchanged.

**Checks I ran:** typecheck for catalog and `packages/test-kit`, exit 0; catalog unit tests, 25 passed; syntax check of the performance script, exit 0; `guard.mjs verify stage1-catalog`, criteria intact.

**Reported by the coordinator, not run by me:** catalog integration suite with real PostgreSQL, 38 passed; the outage file passed three more times; without the `isLost` assignment the new test fails.

**Not run, as instructed:** integration, API and browser suites. I did not repeat my stand-in check from round 2.

**Round 3: PASS. Blockers: 0.**

# Round 2

**Verdict of round 2: CHANGES REQUESTED. Blockers: 0. Major: 1 (M-3, new). Minor: 1 (m-3, new).** All four findings of round 1 are fixed, but the fix for m-2 opened a new way to store half of a city's initial data.

## Fixes of round 1

| Finding | Result | Why |
|---|---|---|
| M-1, second catalog read after the commit | Fixed | The units read for the decision are passed to the view. The new test waits 2.6 s for each catalog answer, so two reads would exceed its 5 s limit, and it also counts the calls |
| M-2, retry interval not tested | Fixed | The new test uses 0.2 s and 3,600 s. Swapped intervals would never reach the second run; always using the short one would add runs after success |
| m-1, password in the log scan | Fixed | The decoded password of both databases is searched for, and the scan fails if none was collected |
| m-2, silently lost connection | Fixed for reads and for a run that never recovers. **A connection that recovers late causes M-3** | `query_timeout` is set on both pools and tested with `freeze()` |

**Units shown as current when they should not be:** I found no such case. The passed units are used only for the city they were read for, and only within the same request. Other cities are still asked. A controller or admin role has no stored units, so its empty list is never shown as "inactive". A rejection passes nothing and asks the catalog as before.

## New findings

### M-3 (major, confidence high): after a client time limit, half of a city's initial data can be committed for good

- **Where:** `services/catalog-service/src/infrastructure/postgres-catalog-writer.ts:178-181`, together with the new `query_timeout` in `pools.ts:14-23`.
- **Defect:** when a statement reaches the client limit, it is still running on the connection. `ROLLBACK` waits behind it, reaches the same limit, and the `pg` library removes it from the queue without sending it. The error is ignored, and the run goes on with the next city on the same connection. If the connection then recovers, the old transaction is still open. The next `BEGIN` does nothing and the next `COMMIT` stores both cities' work.
- **Scenario:** the first run is giving city A its initial data when the database connection stalls for about 21 to 31 s and then recovers. City A is stored with `initial_data_at` set but without most of its departments, categories, settings and reasons. The mark means that no later run repairs it. The run reports city A as failed, so the log looks harmless.
- **With one city:** from the code, the same can happen, because the unlock can succeed after the recovery and the connection goes back to the pool with the transaction open. I did not run this case.
- **Evidence:** I ran the real `synchronise`, `PostgresWriterLock` and `openWritePool` (limit 500 ms) against a small in-memory stand-in for the PostgreSQL protocol that stalls once for 2.5 s. It received city A's mark and one department, no `ROLLBACK`, then city B's `BEGIN`, its data and `COMMIT`. The outcome was `APPLIED` with city A listed as failed. A real PostgreSQL was not used.
- **Rule broken:** spec 4.3 step 4 (one transaction for each city), DF-01 and AC-16.
- **Origin:** round 1 suggested `query_timeout` without naming this consequence.
- **Suggested fix:** when `ROLLBACK` fails, stop using the connection: end the run with an error that the per-city handling does not catch, so `exclusively` closes the connection. Do the same when `BEGIN` or `COMMIT` reaches the limit. Add a test that stalls the connection in the middle of the initial data, lets it recover after both limits, and expects no row of that city, then a complete city after the next run. `TcpProxy.freeze()` needs a way to resume for this.

### m-3 (minor, confidence high): the performance script can pass without measuring unit lookups

- **Where:** `tests/perf/catalog-reads.mjs:32-33`.
- **Defect:** it checks for 100 accounts, but AC-NFR-01 also requires 50 executors.
- **Scenario:** with 100 controllers, the staff list never asks the catalog, and the script reports a good time for the wrong case.
- **Suggested fix:** also require at least 50 accounts with the role `EXECUTOR`.

The rest of the script is sound: 100 requests, 10 at a time, errors counted, a non-zero exit on failure, and the cookie is read from the environment and never printed.

## Checks in round 2

| Check | Result |
|---|---|
| Typecheck: catalog, identity, `tests/api`, `packages/test-kit` | Exit 0 |
| Unit tests: catalog, identity | Exit 0: 25 and 172 |
| `guard.mjs verify stage1-catalog` | Exit 0 |
| Stalled connection against the in-memory stand-in | Reproduced M-3 |

Not run, as instructed: integration, API and browser suites, so the new integration tests were read, not executed. No running service was used.

No class of defect has repeated, so no skill improvement is proposed.

**Round 2: CHANGES REQUESTED. Blockers: 0.** Only M-3 needs another look.

# Round 1

**Verdict of round 1: PASS, with comments. Blockers: 0. Major: 2. Minor: 2.**

I found no loss of staff units, access-control gap or wrong synchronisation result. Fix M-1 and M-2 before the testers start; neither needs a design change.

## Scope

- Target: all uncommitted changes on `main`, staged, unstaged and untracked.
- Read in full: `catalog-service` source, migration and tests; gateway and identity source changes; the new identity tests; portal form logic and screens; test stack changes.
- Read as diffs only: contracts, i18n, help, architecture documents, stories.
- Not reviewed: `pnpm-lock.yaml`, generated types (typecheck only), and `tests/perf/catalog-reads.mjs`, which appeared while this review was running.
- Locked criteria: `guard.mjs verify stage1-catalog` reports them intact, exit 0.

## Findings

### M-1 (major, confidence high): a role change or approval can be saved and then reported as failed

- **Where:** `services/identity-service/src/application/staff-views.ts:39`, reached after the commit from `staff-administration.ts:148` and `access-requests.ts:158`. The first read is at `staff-administration.ts:111` and `access-requests.ts:139`.
- **Defect:** saving an executor now asks the catalog twice, one after the other: once for the decision, and again after the commit to describe the result. Each read may take up to 3 s, so together they can exceed the gateway's 5 s. Before this change the second read came from the memory that the first had just filled.
- **Scenario:** the catalog is slow but answers, at 2.7 s per read. A portal admin approves an executor. The account, audit entry and email are committed, then the gateway answers 502. The admin tries again and gets "already decided".
- **Evidence:** I ran the real `HttpCatalogDirectory`, `readActiveUnits` and `describeScopes` against a local stand-in that answers after 2.7 s. The decision read took 2,718 ms; both together took 5,421 ms, with 2 calls. This excludes the database work. The AC-27 tests cover "down" and "hangs", where the first read already fails, so they cannot see this.
- **Rule broken:** spec 5.8, "identity answers within the gateway's 5 s".
- **Suggested fix:** describe the saved result with the units that were read for the decision, or give the whole request one time budget. Add a stand-in mode that answers after about 2.7 s and assert status 200 in under 5 s for a role change and an approval.

### M-2 (major, confidence high): no test proves the retry interval that AC-13 (P1) depends on

- **Where:** `services/catalog-service/src/infrastructure/sync-loop.ts:37-39`.
- **Defect in the tests:** the code is correct, but nothing would fail if it broke. The only `SyncLoop` test sets both intervals to 3,600 s (`sync-failures.spec.ts:109-110`) and stops after one line. The API stack sets both to 1 s (`tests/api/stack/env.ts:51-52`). `readiness.spec.ts` calls the synchronisation by hand.
- **Scenario:** someone swaps the two intervals, or always uses the long one. Every automated test stays green. A first start with `geo-service` down then stays at 503 for up to 60 s after it returns, not the 30 s of AC-13. With a swap, the catalog also asks `geo-service` every 5 s for ever.
- **Suggested fix:** a `SyncLoop` test with different intervals, such as 1 s for retry and 3,600 s for normal: fail the first run, restore the stand-in, expect readiness within a few seconds, then expect no further run.

### m-1 (minor, confidence high): the log scan does not look for a database password on its own

- **Where:** `tests/api/src/log-scan.spec.ts:10-14`.
- **Defect:** test plan 2.4 and AC-NFR-03 name database passwords. The scan searches only for the two complete connection strings.
- **Scenario:** a service prints its `pg` configuration as an object, with `password` as a separate field. The scan passes. `database-outage.spec.ts` does check the password, but only for `console.error` lines of the catalog during one outage.
- **Suggested fix:** also search for `new URL(value).password` of each database URL.

### m-2 (minor, confidence medium): a silently lost database connection can stop synchronisation

- **Where:** `services/catalog-service/src/infrastructure/pools.ts:14-19`.
- **Defect:** only `statement_timeout` is set, and the database server enforces that. There is no limit on the client side. `notification-service` sets `query_timeout: 10_000` for its pool.
- **Scenario:** the network to the database drops without a reset while a run is active. The query never settles, so `SyncLoop` never plans the next run and writes no line. Readiness can return to 200 through new read connections while districts stay out of date until the operating system drops the connection or the service restarts. I reasoned this from the code and did not reproduce it. A refused or reset connection is handled and tested (AC-34).
- **Suggested fix:** add `query_timeout` to both pools, slightly above each `statement_timeout`.

## What I checked and found sound

- **Synchronisation:** every page is read before anything is applied; a failed or partial read leaves the city as it was; one transaction per city; initial data and routes are given once through stored marks.
- **Lock:** the lock and the writes share one connection, and a failed run closes it, so the lock is not left behind.
- **Races on role changes:** the held-unit rule runs again on the row inside the writing transaction, under the lock that all staff changes take. No other service is called inside that transaction.
- **Loss of units:** `describeUnits` returns one entry for each stored ID. The form drops only IDs without a checkbox, and only once the list is loaded.
- **Access:** two separate credentials, refusal by default, city ID checked before forwarding, no client header or cookie passed to the catalog.
- **Logs:** a run writes city IDs, counts and error kinds. `describeError` leaves out messages.
- **Form focus:** I suspected that refreshing the list after a refusal could remove the focused checkbox. A small check with the installed query library showed the new list arrives before the refusal is handled, so this is not a finding.

## Existing tests that changed (test plan 2.4)

I found no weakened assertion, new skip or added retry.

- The unit ID snapshot has the same value after its move to the catalog.
- The paging test moved from `access.spec.ts` to `public-reads.spec.ts:52`.
- `geo-down.spec.ts` now expects the exact units where it expected an empty list.
- The identity bypass check excludes two exact paths, requires more than 25 remaining operations, and has a catalog counterpart.
- The exact count of 10 units in `staff.spec.ts` is unchanged.
- The one planned item not fully done is m-1.

## Criteria to tests

This table shows round 1. After round 3, AC-13, AC-27 and AC-NFR-03 are fully covered by reading, and the stall of M-3 has its own test beside AC-16.

"Can fail" means that, from reading, the test would fail if the behaviour broke. Paths: `I-CAT` is `services/catalog-service/test/integration`, `U-CAT` is `services/catalog-service/src/domain`, `I-ID` is `services/identity-service/test/integration`, `API` is `tests/api/src`, `SB` is `apps/service-portal/src/screens`, `U-PORT` is `apps/service-portal/src`.

| AC | Planned layer | Test found | Can fail |
|---|---|---|---|
| AC-01 | integration | `I-CAT/initial-data.spec.ts:16`; `U-CAT/initial-data.spec.ts` | Yes |
| AC-02 | integration | `I-CAT/initial-data.spec.ts:55` | Yes |
| AC-03 | api | `API/catalog.spec.ts:34`; `U-CAT/ids.spec.ts` | Yes |
| AC-04 | integration | `I-CAT/public-reads.spec.ts:31`; `API/catalog.spec.ts:52` | Yes |
| AC-05 | api | `API/catalog.spec.ts:71`; `I-CAT/public-reads.spec.ts:59`, `:75` | Yes |
| AC-06 | integration | `I-CAT/sync.spec.ts:69`; `API/catalog-sync.spec.ts:70` | Yes |
| AC-07 | api | `API/catalog.spec.ts:89` | Yes |
| AC-08 | integration | `I-CAT/sync.spec.ts:20`; `services/catalog-service/src/settings.spec.ts` | Yes; default values checked, their use is M-2 |
| AC-09 | integration | `I-CAT/sync.spec.ts:34`; `I-ID/catalog-names.spec.ts:8` | Yes |
| AC-10 | api | `API/catalog-sync.spec.ts:52`; `I-CAT/sync.spec.ts:49` | Yes |
| AC-11 | integration | `I-CAT/sync.spec.ts:84` | Yes |
| AC-12 | integration | `I-CAT/sync-failures.spec.ts:56`, `:73`, `:82`, `:91` and the fault table above them | Yes |
| AC-13 | integration | `I-CAT/readiness.spec.ts:21`, `:53`; `SB/request-access.stories.tsx:98` | **Partly: "within 30 s" is not proved (M-2)** |
| AC-14 | integration | `I-CAT/readiness.spec.ts:43` | Yes |
| AC-15 | integration | `I-CAT/initial-data.spec.ts:93` | Yes |
| AC-16 | integration | `I-CAT/initial-data.spec.ts:122` | Yes |
| AC-17 | integration | `I-CAT/sync-concurrency.spec.ts:13`, `:29` | Yes |
| AC-18 | integration | `I-ID/inactive-units.spec.ts:75`; `SB/home.stories.tsx:47` | Yes |
| AC-19 | integration | `I-ID/inactive-units.spec.ts:85`; `SB/staff.stories.tsx:157` | Yes |
| AC-20 | integration | `I-ID/inactive-units.spec.ts:93`; `U-PORT/unit-options.spec.ts` | Yes |
| AC-21 | integration | `I-ID/inactive-units.spec.ts:103`; `SB/request-access.stories.tsx:111` | Yes |
| AC-22 | integration | `I-ID/inactive-units.spec.ts:120`; `SB/requests.stories.tsx:133` | Yes |
| AC-23 | unit | `services/identity-service/src/domain/role-rules.spec.ts`; `I-ID/inactive-units.spec.ts:135` | Yes |
| AC-24 | integration | `I-ID/inactive-units-concurrency.spec.ts` | Yes |
| AC-25 | integration | `I-ID/inactive-units.spec.ts:149`; `SB/staff.stories.tsx:196` | Yes |
| AC-26 | integration | `I-ID/catalog-down.spec.ts:36`; `SB/staff.stories.tsx:242`, `:250` | Yes |
| AC-27 | integration | `I-ID/catalog-down.spec.ts` (down and hangs); gateway `dependency-down.spec.ts` | Yes; a slow catalog is outside it (M-1) |
| AC-28 | integration | `I-ID/inactive-units.spec.ts:158` | Yes |
| AC-29 | integration | `I-ID/geo-down.spec.ts:14`, `:47`; `I-CAT/readiness.spec.ts:43` | Yes |
| AC-30 | acceptance | `U-CAT/ids.spec.ts` (list saved before the move); `scripts/env-file.spec.mjs` | Supporting only; acceptance to run |
| AC-31 | acceptance | `I-CAT/sync.spec.ts:101` | Supporting only; acceptance to run |
| AC-32 | acceptance | `tests/api/stack/env.spec.ts` | Supporting only; acceptance to run |
| AC-33 | acceptance | Both help files cover the three required points | Read, not a test |
| AC-34 | integration | `I-CAT/database-outage.spec.ts:5`, `:46` | Yes |
| AC-NFR-01 | acceptance | `I-ID/catalog-down.spec.ts:103` (one call for each city) | Supporting only; measurement to run |
| AC-NFR-02 | api | `API/gateway-bypass.spec.ts:71`, `:87`; `I-CAT/public-reads.spec.ts:92` | Yes |
| AC-NFR-03 | api | `API/log-scan.spec.ts`; `I-CAT/sync-failures.spec.ts:101` | **Partly: password alone (m-1)** |
| AC-NFR-04 | storybook | `SB/home.stories.tsx:47`, `:59`; staff and requests stories | Yes |
| AC-NFR-05 | storybook | `SB/staff.stories.tsx:177`, `:209`; `SB/requests.stories.tsx:133` | Yes; screen reader and visible focus go to the accessibility pass |
| AC-NFR-06 | storybook | The same stories at 360 px, through the runner's overflow check | Yes, according to the plan; I did not open the runner |

No new browser journey was added, which matches the plan's budget of 0.

## Checks

| Check | Result |
|---|---|
| `guard.mjs verify stage1-catalog` | Exit 0 |
| `pnpm typecheck`, `pnpm test:unit` (whole repository) | Exit 0, but every result came from the cache |
| Unit tests run again without the cache | Exit 0: catalog 25, identity 172, gateway 99, portal 47 |
| Typecheck run again for the same four packages | Exit 0 |
| `scripts/env-file.spec.mjs`; `tests/api/stack/env.spec.ts` | 8 passed; 1 passed |
| Timing check for M-1 | 5,421 ms for the two reads |

Not run, as instructed: contract, integration, API, Storybook and browser suites. For those I read the tests; the build log's claim that they passed is not confirmed here.

## Recurring defects

First round, no class of defect repeats. No skill improvement proposed.

**Round 1: PASS. Blockers: 0.**
