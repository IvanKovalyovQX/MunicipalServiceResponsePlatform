# Acceptance criteria: stage1-deadline (slice 7b)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion.

## Test conditions

- A local or disposable test environment. City A, `Europe/Kyiv`, object O1, category "Road surfacing". EX1 executor of the unit, CTRL-A controller, PA-A portal admin, PL platform admin. Residents R1 (author) and R2 (follows where stated).
- **Test clock** of `complaint-service` as in the criteria of step 5. It moves the time of the whole service, so it is used only in an environment of one tester.
- **Overdue at once, by hand:** in the catalog database run `UPDATE setting SET value = 0 WHERE city_id = '<city A>' AND key = 'resolution_hours'`, then submit: the deadline equals the submission time. Set it back to 336 afterwards; the value is read at each submission and reopening. This follows from reading the code and has not been run.
- With the default interval a mark appears within about 5 minutes. To shorten waits, testers may set `COMPLAINT_OVERDUE_SECONDS=10`, except for AC-02 and AC-NFR-01. To keep complaints unmarked while preparing, set `COMPLAINT_OVERDUE_SECONDS=600`: a run happens at each start of the service, so restart it when the run is wanted.
- "Marked once" means: the card shows "Priority" / "Пріоритет", the history has exactly one new "Became a priority" by "System", and the outbox has exactly one new `complaint.overdue.v1`.
- Testers may also, in a disposable environment: set `resolution_hours` to any value and restore it; switch city A off and on in the geo database; hold a complaint row with `SELECT ... FOR UPDATE`; create complaints in bulk with a script. Otherwise database tables are only read, except where a criterion makes a fault.

## Criteria

**AC-01** (P1) ← SLA-01, SLA-02, D-01, D-02, D-09, D-10
- Given an `OPEN` complaint W1 and an `IN_PROGRESS` complaint W2 of EX1, both submitted when the test clock shows `2026-12-26T12:20:00Z`, with `resolution_hours` 336
- When the job runs at `2027-01-09T12:19:59Z`, and again at `2027-01-09T12:20:00Z`
- Then after the first run neither has changed. After the second each is marked once, the history time is that of the run, and status, unit, assignee, deadline (`2027-01-09T12:20:00Z`) and `version` are as before. In the same second run, among complaints past their deadline and without a mark, an unrouted one, one awaiting moderation, one in city A after it is switched off and synchronised and one whose author deleted the account are each marked once, and a `CLOSED` and a `REJECTED` one are not changed and get no history entry or event. The exact second is proved by automated tests; by hand, the card has no mark a few minutes before the deadline and has it within one interval after it.

**AC-02** (P1) ← SLA-02, SLA-03, D-05, D-07
- Given a database as slice 7a left it, with active complaints W1 (deadline passed 3 days ago; by hand, submitted on the previous version with its test clock 17 days back) and W2 (deadline in the future), `COMPLAINT_OVERDUE_SECONDS` absent or 300, as `ensure-env` writes it, and `complaint-service` stopped
- When the database is migrated, the new version is started, and then a new complaint W3 is submitted with `resolution_hours` 0, with no further action by anybody
- Then within 15 minutes of the start W1 is marked once, its history time being the time of the run, not the deadline; within 15 minutes of the submission W3 is marked once; W2 is not marked; EX1's list after "Refresh" shows W1 and W3 first.

**AC-03** (P2) ← SLA-02, LIF-10, D-08, invariant 6, invariant 8
- Given an overdue complaint of R1 with the description `Яма, MARKER-4471`, unit U, last version 1, and two instances of `complaint-service` on one database
- When both run the job at the same time, and then each runs it twice more
- Then the complaint is marked once. The event's `data` holds exactly `complaintId`, `cityId`, `districtId`, `categoryId`, `unitId` = U, `version` = 1, `slaStartedAt` and `dueAt` as stored; `occurredAt` is the time of marking; it is published once; neither the event nor any log line of the service holds `MARKER-4471` or the ID of R1. Proved by automated tests; by hand, a queue bound to the event before the run holds one message.

**AC-04** (P1) ← D-01, LIF-05, LIF-08, LIF-10
- Given overdue, unmarked complaints whose cards EX1 and PA-A have open in the portal: T (`OPEN`), C (`IN_PROGRESS` of EX1), R (`IN_PROGRESS` of EX1), M (`IN_PROGRESS` of EX1), J (`OPEN`)
- When the job has marked them, and without refreshing EX1 takes T, resolves C with one ready photo and returns M to the queue, EX1 transfers J, and PA-A rejects R
- Then every action succeeds the first time, with no "This complaint has changed" message, and each complaint keeps the mark. Sending the take request of T again with the same version answers 200 with the same result and adds nothing. And when the job marks another complaint while its closing is between its check and its save (automated test), the closing answers 200 and the complaint is `CLOSED` with the mark.

**AC-05** (P2) ← LIF-08, STF-06, D-02, D-09, D-10
- Given overdue complaints: A whose row is held by a running staff action, B not held; and C, marked, `IN_PROGRESS` of EX1
- When the job runs while A is held; A is released and the job runs again; then C is transferred to another unit, and a second marked complaint of EX1 is returned by PA-A and a third is returned because EX1 is blocked
- Then the first run marks B without waiting for A; the second marks A once. The transferred and returned complaints keep the mark and the deadline and get no second "Became a priority". And an account deletion of R1 processed while the job runs over R1's overdue complaints succeeds, with each of them marked once after the next run.

**AC-06** (P2) ← D-06, D-13
- Given 250 overdue complaints, and a database fault that refuses the log entry of the one with the earliest deadline
- When the job runs once, the fault is removed, and the job runs again
- Then the first run marks the other 249, in transactions of at most 100 complaints each, leaves the faulty one wholly unchanged (no flag, entry or event), and logs one error "complaint not marked as overdue" with its `complaintId` and one "complaints became a priority" with `count` 249. The second run marks it once with `count` 1. A third run logs neither line.

**AC-07** (P2) ← PRT-02, SLA-03, D-11, D-12
- Given in city A, submitted in this order with EX1's unit: N (`resolution_hours` 336), X (48), Y (24), then three unrouted ones N2, X2, Y2 with the same values in the same order, and the test clock moved 3 days forward
- When after the run EX1, CTRL-A, PA-A and PL (with city A chosen) open "Complaints", PA-A opens "Unrouted", and PA-A chooses "Priority only"
- Then each sees, within their own access, the priority ones first by submission date (X before Y, although Y's deadline passed earlier; X2 before Y2), then N and N2 by submission date; EX1 sees no unrouted one; "Unrouted" shows X2, Y2, N2; "Priority only" shows only X, Y, X2, Y2.

**AC-08** (P2) ← SLA-03, D-02, D-04
- Given a complaint submitted when the test clock shows `2026-12-26T12:20:00Z` with `resolution_hours` 336, marked after `2027-01-09T12:20:00Z`
- When EX1 views it in the list and on the card in `uk` and in `en`, then resolves it and views it again
- Then each view shows an icon with the word "Пріоритет" / "Priority" and exactly "Термін до 9 січня 2027 р. о 14:20" / "Deadline 9 January 2027 at 14:20"; the history holds "Набуло пріоритету" / "Became a priority" by "Система" / "System"; the resolved complaint keeps the mark.

**AC-09** (P1) ← PRV-01, D-03, D-14
- Given a complaint W of R1, followed by R2, that the job has marked
- When a guest reads the public complaint and object history, R1 reads their own pages and API answers, R2 reads the followed list and page, and the mail server is inspected
- Then no answer of the public or resident API holds a deadline or a priority, the pages show neither, and nobody has got an email about the deadline.

**AC-10** (P2) ← SLA-04, PRT-02, D-02, D-10
- Given a marked complaint P (submitted first), a newer complaint Q without the mark, both of EX1's unit, and P resolved by EX1
- When R1 reopens P with the test clock at `2027-01-20T10:00:00Z` (`resolution_hours` 336), and later the job runs after `2027-02-03T10:00:00Z`
- Then after the reopening P has no mark, the deadline is `2027-02-03T10:00:00Z` ("Deadline 3 February 2027 at 12:00"), and P stands before Q in the non-priority group by its first submission. After the last run P is marked again, with a second "Became a priority" and a second event with the new `dueAt`.

## Non-functional

**AC-NFR-01** (P2) ← SLA-02, D-05
- Given `complaint-service` with `COMPLAINT_OVERDUE_SECONDS` unset, `600`, `601` and `0`
- When it is started with each
- Then unset it uses 300 seconds, with `600` it starts, with `601` it does not start and names `COMPLAINT_OVERDUE_SECONDS must be at most 600`, and with `0` it does not start and names the setting.

**AC-NFR-02** (P2) ← SLA-02, D-06, D-07, D-09
- Given 10,000 overdue unmarked complaints (a test size), at least 20 of them `OPEN` in the unit of EX1, and `complaint-service` stopped
- When it is started, a script lets EX1 take 20 of them one after another while the first run goes, the process gets `SIGTERM` after the 20th answer with that run still going, and it is started again
- Then all 20 actions answer 200; the process ends by itself; at that moment each complaint is either marked with its one history entry and one event or wholly unmarked; within 15 minutes of the second start all 10,000 are marked, each once.
