# Code review: stage1-emails (slice 7a), round 1

**Verdict: PASS.** Open: 0 blockers, 0 majors, 5 minors (these go to `reviews/backlog.stage1-emails.md`).

Target: the uncommitted working tree on top of `475f306`, tracked diff and untracked files. Not reviewed: `docs/app-core/SLICES.md`, the other `reviews/` files of this slug. `tests/perf/complaint-emails.mjs` was only read (still being tried out). The generated types were covered by the type check only.

## Checks

| Check | Result |
|---|---|
| `guard.mjs verify stage1-emails` | exit 0, criteria intact |
| `pnpm typecheck` | exit 0, but all 19 tasks came from the turbo cache |
| `pnpm lint` (ESLint and Prettier) | exit 0 |
| `test:unit` of notification-service, complaint-service, contracts, test-kit | exit 0: 115, 292, 45, 11 tests |
| `help.spec.mjs`, `env-file.spec.mjs` | 14 passed, 0 failed |
| Integration, contract, API, e2e, build, the deliberate breaks of plan 6 | **Not run** (instruction, or outside this review). Those tests were read only |

## Findings

No blockers or majors.

### Minor

**M-1. The index on `resident_id` cannot serve the deletion.** `services/notification-service/drizzle/0001_complaint_emails.sql:35`, `src/infrastructure/postgres-complaint-delivery-store.ts:120-125`. Confidence: high (PostgreSQL rule; no query plan was run).
- Scenario: the index is partial (`WHERE status = 'PENDING'`), but `forget` filters only by `resident_id`. PostgreSQL uses a partial index only when the query itself implies its condition; the CHECK does not count. Each `citizen.deleted.v1` therefore scans all of `complaint_delivery`, which is never cleaned. The result is right. On a very large table the scan could pass the 10 s `query_timeout`, and the event would be retried.
- Fix: add `eq(complaintDelivery.status, 'PENDING')` to the `where` of `forget`. The CHECK makes this equivalent. Or make the index `WHERE resident_id IS NOT NULL`.

**M-2. Giving up after the limit is logged without attempts or a code.** `services/notification-service/src/application/complaint-sender.ts:171-174`. Confidence: high.
- Scenario: an email has failed once, then `notification-service` is stopped past the 24 hours. After the start the row becomes `FAILED`, and the error line has neither `attempts` nor a code, which spec 4.3 lists. The cause is only in `last_error_code`. (The account sender has the same gap, which is older.)
- Fix: log `attempts`, and carry `last_error_code` into the log if it is read with the row.

**M-3. No test of the complaint sender with a mail server that repeats the address.** `services/notification-service/test/integration/complaint-erasure.spec.ts:53,85`. Confidence: high.
- The code is right: `describeError` drops messages. But these tests stop the mail server, and a connection error holds no address.
- Change that would be missed: adding `message: error.message` to `details` in `ComplaintSender.#failed` (`complaint-sender.ts:162`). A `550 refused <address>` answer would then put the address in the log, with every current test of this slice green.
- Fix: one case with the refusing server of `dead-letter.spec.ts`, then `expectNoTrace`.

**M-4. No test deletes an account while its email is in hand.** `services/notification-service/test/integration/complaint-erasure.spec.ts:67`. Confidence: high.
- The code is right: `forget` waits for the row lock, PostgreSQL checks the row again, and a row that went back to `PENDING` is cancelled. The test deletes only when all rows are idle.
- Change that would be missed: making `forget` skip locked rows. The ID would then stay until the next attempt.
- Fix: hold the contact answer, publish the deletion, answer 503, expect `CANCELLED` with no ID.

**M-5. `createPool` has a `max` parameter that nobody passes.** `services/notification-service/src/infrastructure/postgres-delivery-store.ts:12`. Confidence: high. Both pools use the default of 10, so the service may now open 20 connections. Fix: remove the parameter, or pass a deliberate value for the complaint pool (6 workers and 2 consumers need 8).

## What was examined closely

| Area | Conclusion |
|---|---|
| Locks over HTTP and SMTP | Each worker holds one row in one transaction on a pool of its own. HTTP calls end after 5 s; SMTP has timeouts per phase. Other instances skip locked rows. No lock cycle found: a sender holds one delivery row |
| Expansion | Recipient rows and `EXPANDED` are saved in one transaction. Recipients are deduplicated, inserts are split into 1,000 rows |
| Lost database, crash | `inHand` and `unsavedSentAt` prevent a second copy inside one process. A crash, or a second instance taking the row after a lost lock, can send a second copy, which spec 3 accepts |
| Erasure | The ID is cleared in the same update as `SENT`, `CANCELLED` and `FAILED`, enforced by the CHECK. A row written during a deletion is cancelled by the 410 of `identity-service` |
| Access | The complaint routes take only the notification credential, which opens nothing else there; equal tokens stop the start. The contact read uses the existing `notification` access |
| Personal data | Logs hold route patterns and error types, no messages or URLs. `parseComplaintEmail` drops number and object again for a reader who may not see them |
| Isolation | Own queues, consumers, workers, pool and mail transport. The consumer only saves the event |
| Rollout (5.5) | Both relays declare their new queue before publishing. The migration only adds. `notification.events` gets no new type. 404 from an older service is retried |
| AC-48 and documents | Both tests are changed as spec 5.6 says. Help, ARCHITECTURE and TESTING match spec 5.7 |

## AC to test traceability

"Can fail" is judged by reading; the integration and API tests were not run here. NS, CS, IS: `test/integration` of notification-, complaint- and identity-service. API: `tests/api/src`.

| AC | Planned layer | Tests found | Can fail? |
|---|---|---|---|
| AC-01 | api, unit | API `complaint-emails.spec.ts:35`; `complaint-templates.spec.ts` (full texts, Kyiv date); CS `notification-recipients.spec.ts:68` | Yes |
| AC-02 | integration, api | NS `complaint-emails.spec.ts:10,61`; CS `notification-recipients.spec.ts:78`; API `complaint-emails.spec.ts:35` | Yes |
| AC-03 | integration, unit, api | CS `notification-recipients.spec.ts:98`; NS `complaint-emails.spec.ts:40`; `complaint-templates.spec.ts`; `complaint-notice.spec.ts`; API `complaint-emails.spec.ts:82` | Yes |
| AC-04 | integration | NS `complaint-emails.spec.ts:83`; IS `contact.spec.ts:27` | Yes |
| AC-05 | integration | NS `complaint-state.spec.ts:26`; CS `notification-recipients.spec.ts:113,135`; IS `contact.spec.ts:36` | Yes |
| AC-06 | integration | CS `notification-recipients.spec.ts:159`; NS `complaint-state.spec.ts:55,77` | Yes |
| AC-07 | integration | NS `complaint-retry.spec.ts:35`; CS `broker-outage.spec.ts` (submission only, as planned) | Yes; the 6 minutes only at acceptance |
| AC-08 | integration | NS `complaint-retry.spec.ts:64,92,113,128,144` | Yes |
| AC-09 | integration | NS `complaint-isolation.spec.ts:14,44` | Yes |
| AC-10 | acceptance-only | Parts a, b: NS `migration.spec.ts:33`; CS `broker-outage.spec.ts`; IS `complaint-queue.spec.ts` | Yes; two versions side by side only at acceptance |
| AC-NFR-01 | integration, api | NS `complaint-erasure.spec.ts:53,85,115`; API `log-scan.spec.ts:63,129,152` | Yes; gaps M-3, M-4 |
| AC-NFR-02 | api, integration | API `gateway-bypass.spec.ts:330`; CS `notification-recipients.spec.ts:181,210`; IS `contact.spec.ts:47,55`; `settings.spec.ts` | Yes |

No new UI test, as the E2E budget says. No skip, retry or weakened assertion found; the changed expectations are those of spec 5.6.

## Before acceptance

The full regression of plan section 5 and the nine deliberate breaks of section 6 still need evidence, and the security pass is mandatory. This PASS does not cover them.

**Verdict: PASS.** Blockers 0, majors 0, minors 5.
