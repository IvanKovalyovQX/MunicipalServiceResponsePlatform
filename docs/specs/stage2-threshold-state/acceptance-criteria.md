# Acceptance criteria: stage2-threshold-state (slice 11e-2)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test and no browser journey.

The decisions D-01 to D-14 were adopted from the recommendations before the human saw them. Approving these criteria accepts them. D-11, D-14 and O-1 are confirmed by name.

## What replaces earlier criteria

The locked files are not edited.

- `stage2-facts` AC-NFR-03 (D-14): "`analytics-service` with at most 5" becomes 7, and "the sum is 118" becomes 120. Everything else stays.
- `stage2-facts` AC-NFR-02 (O-1): the database also has the tables `threshold_state` and `outbox` of spec 5.2. Everything else stays.

## Test conditions

**Check** is the run of spec 5.3. **Event** is `threshold.exceeded.v1`. "x of y" is `overdue` x of `active` y complaints of one unit. Unless said otherwise the threshold is 20, the figures are not `PREPARING` and not late, and **unit U** is a unit of a city that has no other complaint. API tests use `ANALYTICS_THRESHOLD_SECONDS=5`, read events from a queue of their own, filter by their own city, and wait for a later check before they say that no event came. A threshold is changed by a platform admin, without moving the clock.

## Criteria

**AC-01** (P1) ← ANL-05, D-02, D-10
- Given unit U with 5 active complaints, none overdue
- When one becomes overdue (1 of 5); then one of the other complaints is closed (1 of 4); then a second one becomes overdue (2 of 4)
- Then at 1 of 5 there is no event and no row for U; at 1 of 4 there is exactly one event and `threshold_state` has U with its city, `is_exceeded` true and `changed_at`; at 2 of 4 there is no further event and the row does not change. In the rule, with threshold 20: 199 of 1000 and 200 of 1000 are not above, 201 of 1000 is.
- Observed by: API; unit.

**AC-02** (P1) ← ANL-05, D-03
- Given unit U reported at 1 of 4
- When the overdue complaint is closed (0 of 3); then another one becomes overdue (1 of 3); and, in the rule, the last active complaint of a reported unit is closed, so that no count of it is left
- Then at 0 of 3 `is_exceeded` is false, `changed_at` is new and there is no event; at 1 of 3 there is a second event with another `eventId`; with no count left the unit is normal (`is_exceeded` false, 0 of 0).
- Observed by: API; unit.

**AC-03** (P2) ← D-04, D-07, D-01
- Given unit U reported at 1 of 4, threshold 20
- When the threshold is set to 25, then to 24; and, with a stand-in for `catalog-service`, the stand-in then stops answering
- Then at 25 `is_exceeded` becomes false without an event; at 24 there is a new event with `thresholdPercent` 24. The stand-in is asked once for each city at each check, also when the answer is a few seconds old; while it does not answer, the check judges with the last threshold, and the summary shows the same threshold.
- Observed by: API; unit.

**AC-04** (P1) ← D-05, ANL-08
- Given two units, one remembered as reported and normal by its counts, one not reported and above by its counts
- When a check runs with: history `PREPARING`; no update time yet; the queue last seen empty 300,001 ms ago; no structure of the city; a structure without the unit; a structure without its district; a structure without its department; and then with 300,000 ms and with history `INCOMPLETE`
- Then in the first seven cases no state changes and no event is written; in the last two the first unit becomes normal and the second gets one event.
- Observed by: unit.

**AC-05** (P2) ← D-06, ADM-06, ADM-04
- Given units at 1 of 2 in a switched-off city, in a hidden district and of a deleted department; a unit whose complaints name two districts, 1 of 4 and 0 of 1; a complaint 1 of 1 without a department; and a reported unit in a city with no active complaint
- When a check runs
- Then the first three get one event each; the two-district unit is compared as 1 of 5 and gets none; the complaint without a department gets none; the last city is looked at and its unit becomes normal.
- Observed by: unit; API (the city with no active complaint).

**AC-06** (P2) ← D-02, D-11
- Given no stored state and two units above, from complaints that `complaint-service` holds
- When the first check runs; then `analytics-service` is restarted; then `pnpm --filter analytics-service facts:rebuild` is run with the service running
- Then the first check gives one event for each unit; after the restart and after the rebuild there is no further event for them, and their rows have the same `is_exceeded` and `changed_at`.
- Observed by: API; unit.

**AC-07** (P2) ← D-01, D-12, invariant 9
- Given `analytics-service` with a set timer
- When `ANALYTICS_THRESHOLD_SECONDS` is unset, empty, `5`, `0`, `1.5` or `86401`; and one check fails because its store throws
- Then unset and empty mean 60 s and `5` means 5 s; a check starts at the start of the service and the next one that long after the previous one ended, never two at once; with the other values the service does not start; the failed check writes one error line "the overdue thresholds could not be checked", and the next check runs.
- Observed by: unit.

**AC-08** (P2) ← D-09, D-12, D-13, ANL-07, invariant 8
- Given unit U that goes above at 1 of 4 and becomes normal at 0 of 3
- When the event, the log lines and the declarations of the relay are inspected
- Then the data of the event are exactly `cityId`, `districtId`, `departmentId`, `unitId` of U, `active` 4, `overdue` 1, `thresholdPercent` 20; the schema refuses an extra field, `active` 0, `overdue` 0 and `thresholdPercent` 0 or 100; there is one line "a unit is above its overdue threshold" and one "a unit is no longer above its overdue threshold", each with `cityId`, `unitId`, `active`, `overdue`, `thresholdPercent` and no other value of the unit or a complaint; the relay declares no queue.
- Observed by: contract; unit; API.

**AC-09** (P1) ← NFR-06
- Given (a) `analytics-service` stopped; (b) a check that fails at every run
- When (a) a resident submits a complaint and an executor takes and closes it, and the service is then started; (b) a complaint event arrives and the summary is read
- Then (a) each request answers with the same status as with the service running, and after the start the facts hold the complaint and its closing; (b) the event is applied, the summary answers 200 and the service keeps running.
- Observed by: API; unit.

**AC-10** (P2) ← D-11, NFR-07, NOT-07
- Given the backup tool
- When its rules are asked about the new event and about an `analytics` database: (a) the four earlier tables, neither new one, one applied migration; (b) a missing table with two applied migrations; (c) no `complaint_fact` with one applied migration
- Then `threshold.exceeded.v1` is treated as an email (rows of the last 24 hours are sent again, older waiting ones never); the tables of `analytics` that the tool knows include `threshold_state` and `outbox`; (a) is refused with "ANALYTICS_DATABASE_URL: the analytics database is not migrated. Do not remove it. Run pnpm --filter analytics-service db:migrate, then run the command again." and no command that removes a database; (b) and (c) are damaged and get the three repair commands, under a first line that says that every unit above its threshold is reported once more (spec 5.9).
- Observed by: unit.

## Non-functional

**AC-NFR-01** (P2) ← NFR-04, D-01
- Given in the API stack one city with 100,000 complaint facts and 80,000 closings, as for `stage2-statistics-breakdown` AC-NFR-01, and the check running every 5 s
- When a platform admin reads year `2026` in series of 100 reads, 5 at a time, without a filter and with one district and one department, and each kind of series is repeated until it has lasted at least 10 s
- Then every answer is 200 and in every series at least 95 arrive in under 500 ms. The test shows that at least one whole check ran during each kind of series.
- Observed by: API.

**AC-NFR-02** (P2) ← D-14
- Given the connection pools of all services, `analytics-service` with at most 7
- When the automated test adds their largest sizes and 8 for a backup and compares the sum with `max_connections`
- Then `max_connections` is 200, the sum is 120 and the test passes; it fails if the sum is above the limit.
- Observed by: unit (`connections.spec.mjs`).
