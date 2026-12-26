# Human review: stage1-deadline (slice 7b)

**ACCEPTED by the human on 2026-12-26**, after both testers and the performance pass had finished and before this page was written. Not committed.

## What was built
A complaint that passes its deadline becomes a priority by itself, normally within 5 minutes, and moves to the top of the staff lists. The history says "Became a priority" by "System". Staff see the deadline with its time. Reopening removes the mark and starts a new deadline. The mark never refuses the next action of a person. Residents see no change and get no email.

## Verdicts
| Check | Result |
|---|---|
| Code review, round 1 | PASS, 4 minors, 3 of them fixed |
| Tester A, tester B, performance, round 1 | all ACCEPTED |
| Lint, types, unit, contract, build, API 979, E2E 17, stories 389 | pass |
| Integration, 840 | pass, some suites only when repeated; see below |
| Upgrade from `ea70fff`, rollback | pass |
| Nine deliberate breaks | all caught |

## Known issues (none blocks; all in `backlog.stage1-deadline.md`)
- M-1: a test of this slice will break with the next migration of `complaint-service`.
- B-1 to B-3: integration tests of `geo-service`, `identity-service` and `media-service` fail now and then when much runs at once.
- NP-1 to NP-3: gaps in the measuring script.
- A stopped job is visible only in the log until slice 9.

## Not verified
Two instances under load, a slow database, emails behind a large backlog of events after a broker outage, production hardware.

## Try it yourself
`pnpm infra:up`, `pnpm db:migrate`, `pnpm dev`.
1. In a test environment set `resolution_hours` to 0, submit a complaint, set it back to 336: within 5 minutes the complaint is at the top of the staff list.
2. Open its card before the mark appears, then take it without refreshing: it must work the first time.
3. Resolve it and reopen it as the resident: the mark is gone and there is a new deadline.
