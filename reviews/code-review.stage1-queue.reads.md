# Code review: stage1-queue, delivery 6a, part A, reading side and other services (round 1)

- **Target:** uncommitted working tree on top of `04e75ba`. Scope as given by the orchestrator: staff list, card and units in `complaint-service`; `identity-service`, `catalog-service`, `api-gateway`, `service-kit`, `contracts`, `.env.example`, `scripts/`; contract tests, `tests/api`, the performance script; document changes against spec 3.3.
- **Not in scope:** staff actions, closing, evidence release, access events inside `complaint-service` (other reviewer); portal screens (part B).
- **Locked criteria:** `guard.mjs verify stage1-queue`: intact, exit 0.

## Verdict: PASS

0 blockers, 0 majors, 4 minors.

## Findings

### R-01, minor: the card is read from two different moments
- **Where:** `services/complaint-service/src/application/staff-reads.ts:76` and `:79`; `src/infrastructure/postgres-staff-reads.ts` (`find`, `details`).
- **Defect:** the complaint row is read first, then files, log and subscribers in three more statements on other connections. No snapshot joins them.
- **Scenario:** PA-A opens P while EX1's close commits between the two reads. The answer has `status: IN_PROGRESS`, the old `version` and `actions: [release, transfer, reject]`, while `log` ends with `close` and `evidence` is empty. With a rejection, the log shows `reject` without its reason, because the reason comes from the older row. With a transfer to another unit, EX1 gets, once, the entry and comment of a complaint that is no longer in his scope.
- **Limits:** the window is milliseconds, a refresh corrects it, and an action with the old version is refused with 409.
- **Confidence:** high that it can happen (by reading, not reproduced), low impact.
- **Suggestion:** read all four in one `REPEATABLE READ READ ONLY` transaction, or drop log entries whose `payload.version` is above the version of the row.

### R-02, minor: no test proves that the days follow the chosen city
- **Where:** `services/complaint-service/test/integration/service/staff/list-filters.spec.ts` (DF-05 case); `test/integration/stand-ins.ts:70` gives every city `Europe/Kyiv`.
- **Defect:** test plan 2.4, risk I9, promises "platform admin over two time zones". It does not exist. If `daysOf` used a fixed `Europe/Kyiv` instead of the zone of the city, every integration test would still pass. The unit test covers `localDayOf` only, not which zone is given to it.
- **Scenario:** a later change breaks the lookup; the platform admin filters a city in another zone and misses complaints near midnight.
- **Confidence:** high.
- **Suggestion:** give city B another zone in one test, and filter by one day as the platform admin with `cityId` of A and of B.

### R-03, minor: AC-03 and AC-02 are not fully tested for an unrouted complaint
- **Where:** `tests/api/src/staff-unrouted.spec.ts:49`; `tests/api/src/permissions/matrix.ts` (`WorkTarget` has no unrouted complaint).
- **Defect:** AC-03 (P1) says that EX1 "reads and takes N" and gets the same body as for an unknown ID. Only the read is tested, and only its status. No test sends `take` on N. AC-02 also names N, and no refused role is tried on it.
- **Why not a blocker:** the rule is proved in `staff-access.spec.ts` (an executor never sees an unrouted complaint), actions use the same `canSee` (`staff-actions.ts:226`), 404 equality is proved for other units and cities, and the role check runs before any lookup.
- **Confidence:** high.
- **Suggestion:** in `staff-unrouted.spec.ts`, while the route is missing, let EX1 read and take N and an unknown ID and compare the bodies; add one refused `take` by the controller.

### R-04, minor: the version of the public contract was not raised
- **Where:** `packages/contracts/openapi/api.yaml:4`, still `0.6.0`.
- **Defect:** the file gains nine operations and new enum values. Each earlier feature raised the version (0.3.0, 0.4.0, 0.5.0, 0.6.0), and `internal.yaml` was raised to 0.5.0 in this change.
- **Scenario:** two different contracts carry the same version, so a reader or a diff tool cannot tell them apart.
- **Confidence:** high.
- **Suggestion:** `0.7.0`, then generate again.

## What was checked and found correct

- **Scope of list, card and units:** city and unit conditions are always added from the assertion, before any filter. A unit or city filter can only narrow. `unrouted` and `mine` are refused by role, `cityId` for all but the platform admin. An executor with no units, or with a unit of another city, gets nothing.
- **Cursor:** bound to person, role, city, units and filters. It is not signed, but a forged one changes only the starting place, never the conditions.
- **Resident identity:** staff answers are built from named fields; no author or subscriber ID. The log view does not pass on `assigneeId` from payloads. Schemas are closed and checked in tests.
- **Staff data outside:** public and resident views are unchanged; events have closed schemas without comment or person; names and comments are searched for in logs, events and the outbox.
- **Revision and event:** block, unblock and role change raise the revision and store the event in the transaction of the change, under the lock of the person. Role, units and revision are read in one statement. No other code changes the status or role of an existing person.
- **Upgrade:** an assertion without a revision becomes 0 and is refused for actions; the identity relay declares `complaint.staff`; both migrations only add, and their journal times grow.
- **Credentials:** the new one opens the names call only; missing or equal ones stop `identity-service`; an existing `.env` gets it. The catalog units call opens for identity and complaint only.
- **Indexes:** conditions on status are written out, so the partial indexes can be used; the row comparison matches the index order.
- **Documents:** `REQUIREMENTS.md` and `ARCHITECTURE.md` match spec 3.3. The sentence on three queues is an addition that agrees with 4.7.
- **Test integrity:** no skips, retries or weakened assertions found in the reviewed diffs. The removed 404 for `rejection-reasons` and the opened units call follow the spec and test plan 2.6.

## Criteria and tests

| AC | Planned layer | Test | Can it fail? |
|---|---|---|---|
| AC-01 | api | `permissions.spec.ts` + `matrix.ts`; `staff-complaints-access.spec.ts`; `gateway-bypass.spec.ts` | Yes |
| AC-02 | api | `permissions.spec.ts` + `matrix.ts` | Yes; not for N (R-03) |
| AC-03 | api | `staff-complaints-access.spec.ts`; `staff/card.spec.ts`; `staff-unrouted.spec.ts` | Yes; take of N missing (R-03) |
| AC-04 | api | matrix target "work of a colleague" | Yes |
| AC-05 | api | `staff-complaints-access.spec.ts`; gateway `app.spec.ts` | Yes |
| AC-06 | integration | `staff/list-scope.spec.ts` | Yes, exact sets |
| AC-07 | integration | `staff/list-order.spec.ts` | Yes, also equal times |
| AC-08 | integration | `staff/list-filters.spec.ts`; `local-day.spec.ts` | Yes; city zone not proved (R-02) |
| AC-09 | integration | `staff/list-input.spec.ts`; `staff/list-order.spec.ts`; `staff-cursor.spec.ts` | Yes |
| AC-10 | integration | `staff/list-scope.spec.ts` (planned in `list-filters`) | Yes |
| AC-11 | integration | `staff/card.spec.ts`; `staff-access.spec.ts` | Yes |
| AC-12 | api | `staff-history.spec.ts`; `staff/card.spec.ts` | Yes |
| AC-13 | integration | `staff/card-degraded.spec.ts` | Yes |
| AC-26 (public route) | integration | catalog `rejection-reasons.spec.ts` | Yes |
| AC-44 (assertion) | integration | identity `staff-access-event.spec.ts` | Yes, reads during changes |
| AC-46 (automated part) | unit, integration | `env-file.spec.mjs`; `staff/upgrade-rows.spec.ts` | Yes; the real upgrade is for acceptance |
| AC-47 (publisher) | integration | identity `staff-queue.spec.ts` | Yes |
| AC-64 | api | `complaint-deletion.spec.ts` | Yes |
| AC-65 | api | `gateway-bypass.spec.ts`; identity `staff-names.spec.ts` | Yes |
| AC-NFR-01 | acceptance | `tests/perf/complaint-staff-reads.mjs` | Yes; refused connections are searched by hand |
| AC-NFR-02 | api | `staff-disclosure.spec.ts`; `log-scan.spec.ts` | Yes |

## Checks run

| Check | Result |
|---|---|
| `guard.mjs verify stage1-queue` | exit 0 |
| `test:unit` of contracts, complaint, identity, gateway | exit 0; 41, 215, 173 and 150 tests passed |
| `node --test scripts/env-file.spec.mjs` | 11 passed |
| `complaint-service` integration, `list-scope.spec.ts` only | 3 passed |
| `check:generated` of contracts | exit 0 |

One first attempt at the integration file failed because I named a configuration file that does not exist; the second used the command of the package.

## Not checked

- Not run: API, E2E, contract tests, the other integration files, lint, type check, the performance script. The results in the pipeline log (916 API tests, worst p95 45 ms) are the developer's and were not repeated.
- Query plans were judged by reading. The performance script does not measure an executor with several units, or `status=CLOSED` for the platform admin without a city, which has no index of its own.
- A real upgrade with two versions running was not tried.
- Generated types were checked by the tool, not read.
- `staff-actions.spec.ts` and `staff-close.spec.ts` in `tests/api` were not read; they test the actions, which the other reviewer covers. If that review does not include them, they are still open.
