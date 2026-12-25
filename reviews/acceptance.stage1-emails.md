# Acceptance: stage1-emails (slice 7a)

**Result: ACCEPTED by the agents after 1 round (2026-12-26). Accepted by the human on 2026-12-26.**

| Pass | Result | Report |
|---|---|---|
| Tester A, AC-01 to AC-09 | ACCEPTED, 9 of 9 | `test-a.stage1-emails.md` |
| Tester B, workflows and regression | ACCEPTED, no defects | `test-b.stage1-emails.md` |
| Security | ACCEPTED, 2 minors | `nfr-security.stage1-emails.md` |
| Performance, narrow | ACCEPTED, 4 minors | `nfr-performance.stage1-emails.md` |

No SPEC-ISSUE. No product code changed after the full regression, so it was not repeated. Security did not send two credentials of the real `.env`; `gateway-bypass.spec.ts` sends the gateway one to the contact read (401).

## Automated criteria

| AC | Tests | Last run |
|---|---|---|
| AC-NFR-01 | `notification-service` `complaint-erasure.spec.ts`; API `log-scan.spec.ts` | full regression, 2026-12-25: PASS |
| AC-NFR-02 | API `gateway-bypass.spec.ts`; `complaint-service` `notification-recipients.spec.ts`; `identity-service` `contact.spec.ts` | full regression, 2026-12-25: PASS |

## Checked by the orchestrator

- **AC-10, upgrade (2026-12-25): PASS.** `475f306` and the present tree side by side on the API test databases, the mail server behind a stoppable proxy. With the new `identity-service` and `complaint-service` and the old `notification-service`, New waited in `notification.complaints`. After the upgrade the author got one "received" email for New, one closing email for Old and none "received" for Old. Reset, approval and rejection arrived once with their links, and the reset link worked. Finished `delivery` rows unchanged, all 7 dead-letter queues empty. The first run of the script stopped on a wrong expectation of its own (it expected an email on requesting access, which does not exist); the product was not changed.
- **Rollback (spec 5.5): PASS.** The old `notification-service` on the migrated database sent an account email and left the complaint event waiting; after the second upgrade that email arrived.

## Performance, script `tests/perf/complaint-emails.mjs` (one laptop, 4 email workers, 200 followers)

| Run | Closing, ms | Reset email, ms | First / last complaint email, ms |
|---|---|---|---|
| Reset at once | 34 | 1219 | 541 / 1781 |
| Reset midway | 77 | 1226 | 723 / 1268 |
| `complaint-service` not answering | 30 | 753 | 1798 / 2377 |
| `complaint-service` 1 s slower per call | 50 | 1045 | 2736 / 54324 |

Limit for the reset: 30 s. 201 emails and no duplicate in each run; at most 10 database connections. Closing without followers: 55 ms. One run, not a capacity claim. This was run by the orchestrator; the independent performance pass is separate.
