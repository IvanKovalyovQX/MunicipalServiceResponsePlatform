# Acceptance: stage1-deadline (slice 7b)

**Result: ACCEPTED by the agents after 1 round (2026-12-26). Accepted by the human on 2026-12-26.**

| Pass | Result | Report |
|---|---|---|
| Tester A: AC-01, AC-02, AC-04, AC-08, AC-10 | ACCEPTED, 5 of 5, no defects | `test-a.stage1-deadline.md` |
| Tester B: AC-07, AC-09, charters 3 and 5, regression | ACCEPTED, 2 of 2, no defects | `test-b.stage1-deadline.md` |
| Performance, narrow | ACCEPTED, 3 minors, all in the measuring script | `nfr-performance.stage1-deadline.md` |

No SPEC-ISSUE. No product code changed after the full regression, so it was not repeated.

## Automated criteria

| AC | Tests | Last run |
|---|---|---|
| AC-03 | `complaint-service` `change-event.spec.ts`, `overdue/races.spec.ts`; `packages/contracts` `events.spec.ts` | full regression, 2026-12-26: PASS |
| AC-05 | `complaint-service` `overdue/races.spec.ts` | the same: PASS |
| AC-06 | `complaint-service` `mark-overdue.spec.ts`, `overdue/failures.spec.ts` | the same: PASS |
| AC-NFR-01 | `complaint-service` `settings.spec.ts` | the same: PASS |
| AC-NFR-02 | `complaint-service` `faults/overdue-stop.spec.ts`; 10,000 complaints by the performance pass | the same: PASS |

## Checked by the orchestrator

- **AC-02, about 6 minutes instead of 5:** tester A saw W3 marked at 01:35:21 local time; it was submitted at 01:29:11. The power log of the computer shows that it went to sleep at 01:32 and again at 01:32:19 for 182 s, and the copy of tester B has a gap in the same minutes. The timer of the service stood still with the computer. Within the 15 minutes of SLA-02; not a defect.
- **Upgrade and rollback:** tester A upgraded from the version of 7a. Tester B upgraded with more than 5,000 overdue complaints, went back to 7a and upgraded again.

## Performance, script `tests/perf/complaint-overdue.mjs` (one laptop, 10,000 overdue among 100,000)

| | Run 1 | Run 2 | Limit |
|---|---|---|---|
| All marked after the start, s | 11.2 | 11.2 | 900 |
| Slowest of 20 staff actions during the run, ms | 82 | 76 | 4,800 |
| Stop, ms | 35 | 46 | |
| The rest after the second start, s | 10.3 | 10.9 | 900 |

A stop left 300 marked, 9,700 not, none half done. Staff lists: 95th percentile at most 36 ms (limit 500). Do not quote the script's own email figure: see NP-1 in the backlog.
