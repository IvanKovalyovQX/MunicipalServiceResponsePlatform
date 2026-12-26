# Backlog: stage1-deadline (slice 7b)

Minor remarks. None delays the slice.

| ID | From | Remark | State |
|---|---|---|---|
| M-1 | Code review, round 1 | `overdue/upgrade-rows.spec.ts` deletes the newest migration record; the next migration of `complaint-service` will break it. Use `created_at >= 1798210800000` | open |
| M-2, M-3 | Code review, round 1 | Gaps in what `tests/perf/complaint-overdue.mjs` measures | fixed before the performance pass, because they affect its numbers |
| M-4 | Code review, round 1 | `ARCHITECTURE.md` said that every action raises `version`; a moderation decision does not | fixed, text only |
| B-1 | Regression | `geo-service` `search-outage` and `identity-service` AC-75 time out when the integration suites run beside lint and type check. Not touched by this slice; known from 7a | open |
| B-2 | Regression | `identity-service` `registration.spec.ts` (parallel registrations of one address) got two 500s once: PostgreSQL error 53300, no free connections, because several suites share one server with 100. Passed 12 of 12 alone and in the full repeat. Limit the suites that run at once, or their pools | open |
| B-3 | Regression | `media-service` `account-events.spec.ts` AC-59: the worker took another file first. Passed in the repeat; the cause was not looked into further | open |
| T-1 | Code review, side note | The comment at `complaint-overdue.spec.ts:97` gives a wrong reason for the email check | open |
| NP-1 | Performance | `complaint-overdue.mjs` starts to look for the email only after everything is marked, so its email figure is really the marking time. Measured separately: 0.7 to 1.2 s | open |
| NP-2 | Performance | The script does not check the exit code of the stop. Checked separately: code 0 | open |
| NP-3 | Performance | The script runs the job every second and has no active complaints that are not yet due | open |
| O-1 | Tester A | The status message of the card after "Refresh" joins two parts without a space, for a screen reader ("...2026 р.Термін до..."). Not checked whether it is older than this slice | open |
| O-2 | Tester B | "Звернення вирішено." stays on an open staff card after "Оновити" although the resident has reopened the complaint. Seems older than this slice | open |
| O-3 | Acceptance | `.playwright-mcp/`, where the testers' browser writes, is not in `.gitignore` | open |
