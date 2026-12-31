# Risk triage: stage2-threshold-state (11e-2)

2026-12-31. Base `3b973ee`. **Tier: Standard, confirmed.** One service gets two tables, a check on a timer, one new event and an outbox, and the backup tool learns about them. The migration only adds, no route or permission changes, no new service, database, dependency or credential.

**Raise to Critical** if the build changes or removes existing data in a migration, changes who may call or read anything, changes a published event, or sends anything.

The decisions D-1 to D-14 were adopted before the human saw them. D-14 (changes two numbers of a locked criterion) and D-11 (a repeat after a restore that the exception in NOT-07 does not name) need a yes by name at GATE 2.

No test was run. Findings come from reading code and the reports.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | no | No route or rule. `catalog-service` is read with the existing token (`http-catalog.ts`); broker and database users are shared already |
| `pii` | no | Event and log hold IDs, counts and a percentage (D-9, D-12) |
| `money` | no | Nothing of the kind |
| `data-integrity` | yes | Migration, stored state that cannot be built from complaints, state and outbox in one transaction, restore (D-8, D-10, D-11) |
| `external-input` | no | The internal answer of catalog is already checked, thresholds 1 to 99 included |
| `perf` | yes | A new count over `complaint_fact` every 60 s; the table has only its primary key; pool 5 to 7 (D-1, D-10, D-14) |
| `ui` | no | Nothing on the page (D-12) |
| `public-contract` | yes | New `threshold.exceeded.v1` (strict schema, so a later field is incompatible), one optional setting, backup behaviour |

## 2. Specialist passes

No pass runs integration tests, browser journeys or browser testers.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | no | none | Code review checks: the payload and log lines hold only the fields of D-9 and D-12; error logs go through `describeError`; no new credential |
| performance | yes, narrow | perf, data-integrity at scale | The check beside the statistics, see below |
| accessibility | no | none | No screen, text or component |

**Performance focus** (disposable local database only)

- Plan and duration of the check's statement at 100,000 facts and 80,000 closings, with few and with many active complaints, and whether the new index is used. It must be one statement for all cities, not one for each city or unit.
- The existing API speed case (`analytics-statistics.spec.ts`, 95 of 100 under 500 ms) with the check running beside it. At a 60 s interval the 100 reads can all fall between two checks, so a green run alone proves nothing: use a short interval (not 1 s) or show that runs overlapped.
- The plan of the summary statement before and after the index, so that it does not get worse.
- No count inside the writer lock or once for each consumed event (D-1). The check takes its own lock without waiting, uses one connection, and asks catalog before the transaction.
- Pool: history reading (2), consumer, relay, check, health and page reads within 7; `connections.spec.mjs` says 7 and 120 of 200.

## 3. Main risks and the cheap test that catches each

L = likelihood, E = effect (low, mid, high), judged for a build without the care named here. "Review" means the code review: no allowed test reaches it.

| ID | Risk | L / E | Cheap proof | Stays unproven |
|---|---|---|---|---|
| R-1 | **Wrong "normal again", then a second event.** "Not in `unitsAbove`" read as normal: no structure, unit or its district or department not in it. The reverse too: a unit whose last active complaint closed has no count row and must become normal (0 of 0) | high / high | Unit: above, normal, not judged, each against a remembered "above"; no counts; two pairs of one unit; remembered city without active complaints. API: close the last complaint, then cross again | - |
| R-2 | **Judged on empty facts.** `facts:rebuild` runs beside the service: if `history_state` and the counts are read by two statements, `clear()` can fall between them and every unit turns normal, then all are reported again. The same if `clear()` also empties the state | mid / high | Unit: `PREPARING` changes nothing. API: `facts:rebuild`, then no new event and the same rows. Review: one statement reads both | The exact interleaving |
| R-3 | **Judged on old facts** after an outage. "Queue seen empty within 5 minutes" (`isDrained`) does not show that `complaint-service` has published its own backlog, or that a burst has been applied. An event cannot be taken back | mid / mid | Unit: not judged while unknown or late. Accept the rest and write it down | A check in the middle of a catch-up |
| R-4 | **`INCOMPLETE` is judged** (D-5) with events missing: a refused closing keeps a false "above", a refused overdue gives a false "normal", and the repair then gives a second event | low / mid | Unit: it is judged. Accepted by D-5; the specification says what follows | - |
| R-5 | **Repeated events.** Each swing around the threshold (D-3); two instances with different thresholds; a mistake in a threshold corrected after one check | mid / mid | Unit: staying above gives nothing. API: two checks above give one event. Accepted by D-3 and D-8 | Two instances at the same moment |
| R-6 | **Lost events.** State saved and outbox row not; a row marked without a confirm; no queue until 11e-3 (D-13), so the event is confirmed and dropped while the state says "above" | low in code, sure on an installation with 11e-2 alone / high | Unit: with a double, a failed outbox write leaves no state change. API: restart and broker outage, the event arrives once. Review: one transaction. `SLICES.md`: 11e-2 is not installed alone, and how to clear the state for development | A crash between state and outbox |
| R-7 | **Old threshold in the shared memory.** `structureOf` asks again only after 5 minutes and `readAgain` once a minute, so neither fits D-7. A forced read must keep the last value on failure and the pause after it | mid / mid | Unit: every check asks; failure keeps the last one; an older answer never replaces a newer one. API: change the threshold without moving the clock; `analytics-alerts.spec.ts` still passes | - |
| R-8 | **Restore.** `analytics` outbox not marked or `requireKnownEvents` not called for it, so a lost notice stays lost or one older than 24 hours is sent; tables missing from `OWN_TABLES`, so a damaged database cannot be repaired | mid / high | Unit: `event-window.spec.ts` with the new type as `EMAIL`; `OWN_TABLES`. Review: `restore.ts` cleanup order | A real restore |
| R-9 | **The repair advice loses the state.** Dropping the database reports every unit above once more (D-11). With the new tables in `OWN_TABLES`, `backup:create` run after an update but before `db:migrate` also calls the database damaged and prints that repair | mid / low | Review of `BACKUP.md`: repair consequence, and migrate before the next backup | On an installation |
| R-10 | **The check hurts the rest.** A rejected promise stops the process; a waiting lock or a second connection inside the transaction starves the page; `stop()` closes the pool under the check or relay | low / high | Unit: a failing check goes on. API: complaints are submitted and closed with `analytics-service` or the broker down (NFR-06). Review: stop order | Pool exhaustion under load |
| R-11 | **Other API tests disturbed.** Specs move the service clock and load facts for many cities; the check runs over all of them, and the speed fixture makes state rows and events too | mid / low | New tests filter by their own `cityId`, poll, use their own queue and never assume an empty state table | - |

## 4. NFR criteria needed

- **N-1. No judgement without facts.** While the figures are preparing, late, or the structure or unit is unknown, the stored state does not change and no event is written, also across `facts:rebuild` and a restart.
- **N-2. One event for one crossing.** State and event are saved together or not at all; while a unit stays above, through further checks, a restart or a broker outage, there is no second `eventId`.
- **N-3. The speed target holds beside the check.** The summary of 100,000 complaints keeps 95 of 100 answers under 500 ms with the check running.

**Record as "not in this slice"**

- No email, queue, consumer or pact (11e-3, with API-21).
- No history of alerts, mark on the page, event for "normal again", margin or daily limit, clean-up of the outbox.

**Not proven anywhere in this slice:** a real restore, two instances at once, a crash between state and outbox, the migration on a database with data, the tables of the backup tool against a real database, what 11e-3 will need from the event, the time to notice on a real installation. Integration tests are not run.

## 5. Exploratory charters

For the human, by hand on the local stack, reading the log, `threshold_state` and `outbox`.

1. Explore `facts:rebuild` and a restart of `analytics-service` with several units above to discover units that turn normal and are reported again.
2. Explore an outage of `analytics-service`, then of the broker, while complaints are closed and become overdue, to discover events about a situation that had already passed when they were written.
3. Explore a lowered and raised threshold with `catalog-service` running, stopped and restarted to discover a transition from an old value, or silence without a log line that explains it.
4. Explore the first start on the seeded city, then a unit at its threshold moved by closing, forwarding and reopening complaints, to discover how many events one day of work gives and whether 11e-3 can turn them into bearable email.
5. Explore the update as an operator by following `README.md` and `BACKUP.md` with a backup before `db:migrate` to discover advice that drops a database without need or does not warn that every unit will be reported again.
