# Code review: stage1-deadline (slice 7b), round 1

**Verdict: PASS.** Open: 0 blockers, 0 majors, 4 minors (these go to `reviews/backlog.stage1-deadline.md`).

Target: the uncommitted working tree on top of `ea70fff`, tracked diff and untracked files, and their direct callers.

## Checks

| Check | Result |
|---|---|
| `guard.mjs verify stage1-deadline` | exit 0, criteria intact |
| Lint, type check, unit, contract, integration, API, Storybook, e2e, build | **Not run** by this review (instruction: a regression runs in the same folder). All tests were read only |
| `tests/perf/complaint-overdue.mjs` | Read only. It has never run, so the 10,000 complaints and the 15 minutes of AC-NFR-02 are **not proved yet** |
| Deliberate breaks 1 to 9 | Not repeated; the pipeline report says that each is caught |

## What was judged

| Area | Result |
|---|---|
| Rule and version (D-01) | `markOverdue` keeps `version`, the payload is empty and there is no actor ID, so `readDone` cannot take the entry for a repeat. The save has its own statement, guarded by `version` and `NOT is_priority` |
| Stale writers | `updateComplaint` writes `is_priority`. Its callers build the change from a row read under `FOR UPDATE` (`locked-complaint.ts`, `applyAccess`), so none can put `false` over a mark. Moderation writes only its own columns |
| Locking | `FOR UPDATE SKIP LOCKED`, no advisory lock, no call to another service: the job never waits for a complaint row, so it cannot close a deadlock cycle |
| Transactions | Flag, entry and event are in one savepoint; a lost connection fails the whole batch. `due_at` is `timestamptz(3)`, so the cursor loses nothing when it becomes a JS `Date` |
| End of a run | The cursor passes failed rows; a short batch or a stop ends the run; the count is logged also after a failed batch |
| Stop | `background.stop()` aborts before `app.close()`; the pool ends after the loops. The three older loops now also stop earlier, which is harmless |
| Event | Closed schema, no person or text; contract, snapshot, code and ARCHITECTURE agree. No queue takes it |
| Migration | Addition only; `when` is later than 0002; the condition is repeated literally in the query |
| Setting | Default 300, maximum 600, minimum 1; `.env.example`, API stack and child process have it |
| Scope | Nothing unrequested. The changed old tests follow spec 5.5; no assertion was weakened and no skip added |

## Findings

No blockers or majors.

### Minor

**M-1. The new upgrade test breaks with the next migration.** `services/complaint-service/test/integration/service/overdue/upgrade-rows.spec.ts:18-19`. Confidence: high.
- It removes the newest migration record and expects it to be 0003. With a 0004 it removes that one instead: 0004 runs again, and `complaint_overdue` stays missing, so the test fails. This slice had to repair the same thing in `moderation/upgrade-rows.spec.ts`.
- Suggestion: `WHERE created_at >= 1798210800000`, as in the repaired test.

**M-2. The performance script can record a wrong time for the closing email.** `tests/perf/complaint-overdue.mjs:75-76, 179`. Confidence: medium (from reading).
- `mailsBefore` is counted without waiting for the "received" email of `closing`, and `complaint-service` is stopped right after. If that email is late, it arrives after the restart and is taken for the email of the closing. The value for R-4 is then too small, and nothing shows it.
- Suggestion: wait for 2 emails (registration and submission) before the stop, then wait for the third, or look for the subject of the closing.

**M-3. The performance script does not measure or limit everything it is meant to.** `tests/perf/complaint-overdue.mjs`. Confidence: high for a to c, medium for d.
- a. Lines 164 and 203 take the complaints with the **latest** deadlines, which the job reaches last. The actions therefore rarely wait for a row that the job holds, which is what R-3 asks about. Take some of the earliest as well.
- b. Line 219 checks the 4.8 s limit for the first run only; the longest action before the stop is only recorded.
- c. An error between lines 142 and 172 leaves the interval running, so the script never ends. `stop()` (line 56) also waits without a limit, so a service that does not stop shows as a hang, not a failure. Clear the interval in `finally` and limit the wait.
- d. "Longest transaction" covers every other connection to the database, also the relay, which publishes 50 events in one transaction. The number may not be that of the job; name it so or filter by query.
- Also, step 6 reuses the filled database instead of a fresh one (plan 7.4). That is acceptable, but should be said in the result.

**M-4. One sentence in ARCHITECTURE is too wide.** `docs/app-core/ARCHITECTURE.md:192`. Confidence: high.
- "Every action raises it, except that becoming a priority does not." A moderation decision does not raise `version` either; it raises `moderation_version` (`postgres-moderation.ts:72`).
- Suggestion: "Every staff action and every reopening raises it. A moderation decision raises `moderation_version` instead, and becoming a priority raises neither."

### Note, not a finding

`tests/api/src/complaint-overdue.spec.ts:97-98` says that a later email has arrived, so one about the deadline would be there too. The later one is a registration email from `notification.events`, while complaint emails come through `notification.complaints`, so the order is not guaranteed. The missing email is still proved: `packages/contracts/src/events.spec.ts:156` fixes the types that each queue takes, and `complaint.overdue.v1` is in none.

## Criteria and tests

`CS` is `services/complaint-service`, `IT` is `CS/test/integration`. "Can fail" is judged by reading.

| AC | Planned layer | Test | Can it fail if the behaviour breaks? |
|---|---|---|---|
| AC-01 P1 | integration, unit | `IT/service/overdue/job.spec.ts:32`; `CS/src/domain/transitions.spec.ts:426` | Yes: one second before and the exact second; whole trace compared; all six kinds of complaint |
| AC-02 P1 | integration | `IT/service/overdue/upgrade-rows.spec.ts:12` | Yes: needs the registered job, and W3 needs a repeated run. Old and new side by side is left to acceptance, as planned |
| AC-03 P2 | integration, unit, contract | `IT/service/overdue/races.spec.ts:57, 97, 119`; `CS/src/application/change-event.spec.ts:32`; `packages/contracts/src/events.spec.ts:35, 63, 151` | Yes: exact `data`, one publication, no marker or resident ID in event and log |
| AC-04 P1 | integration, unit | `IT/service/overdue/races.spec.ts:148, 166, 197`; `CS/src/domain/transitions.spec.ts:426` | Yes: a raised version gives 409; the repeat compares the whole trace; the closing is held between check and save |
| AC-05 P2 | integration | `IT/service/overdue/races.spec.ts:180, 212, 244, 262` | Yes: without `SKIP LOCKED` the run waits; flag, deadline and number of entries checked |
| AC-06 P2 | integration, unit | `IT/service/overdue/failures.spec.ts:23`; `CS/src/application/mark-overdue.spec.ts` | Yes: sizes 99, 100, 50 by transaction; exact log lines; third run silent |
| AC-07 P2 | integration, api | `IT/service/overdue/order.spec.ts:24`; `tests/api/src/complaint-overdue.spec.ts:27` | Yes: X before Y tells submission order from deadline order |
| AC-08 P2 | integration (Storybook), unit | `complaints.stories.tsx` `SixtyEntries`; `complaint-card.stories.tsx` `Everything`; `packages/ui/src/complaints/dates.spec.ts:23`; `IT/service/overdue/races.spec.ts:212` | Yes: exact dates in both languages; `formatDay` fails the stories; the closed one keeps the flag |
| AC-09 P1 | api | `tests/api/src/complaint-overdue.spec.ts:27`; for emails also `packages/contracts/src/events.spec.ts:156` | Yes: text and schema of the answers to guest, R1 and R2, and the object history; see the note about emails |
| AC-10 P2 | integration, unit | `IT/service/overdue/reopen.spec.ts:13`; `CS/src/domain/transitions.spec.ts:405` | Yes: no mark before the new deadline, second entry and event with the new `dueAt` |
| AC-NFR-01 P2 | unit | `CS/src/settings.spec.ts:6, 20` | Yes: unset, empty, 600, 601, 0 and other wrong values |
| AC-NFR-02 P2 | integration; performance pass for the size | `IT/faults/overdue-stop.spec.ts:39, 66`; `tests/perf/complaint-overdue.mjs` | Yes for stop and kill with 250 and 150. The size, the 20 actions in one run and the 15 minutes wait for the script |

No E2E test was added (budget 0). No duplicated coverage worth removing.

## Summary

**PASS**: 0 blockers, 0 majors, 4 minors. This verdict comes from reading; it needs a green regression beside it. Fix M-2 and M-3 before the performance pass, because they affect its numbers; the rest can wait in the backlog.
