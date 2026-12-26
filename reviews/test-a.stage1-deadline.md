# Tester A report: stage1-deadline (slice 7b), round 1

## Environment

- Disposable acceptance copy. Control page `http://localhost:4290`, residents `:4273`, staff `:4274`.
- Build: the control page reported "PREVIOUS version (7a)" before the upgrade and "NEW version (7b)" after it. No commit ID is shown.
- Roles used: EX1, PA-A (own browser context), R1, R2, R4, R5, R6 (R2 and R4 only as authors of complaints made on the control page). City A.
- Screenshots: `.playwright-mcp/ta-stage1-deadline/`. This is inside the repository folder, not in the scratchpad: the browser tool refused to write outside the repository and I did not work around that.

## Results

| AC | Priority | Result |
|---|---|---|
| AC-01 | P1 | PASS (exact second left to automated tests) |
| AC-02 | P1 | PASS |
| AC-04 | P1 | PASS (closing race left to automated test) |
| AC-08 | P2 | PASS |
| AC-10 | P2 | PASS (event `dueAt` NOT UI-CHECKABLE) |

Times in the portal are Europe/Kyiv. Control page times are UTC.

### AC-01: PASS

- D1 (`OPEN`) and D2 (`IN_PROGRESS` of EX1) submitted with the clock set to `2026-12-26T12:20:00Z` and 336 hours. Deadlines `2027-01-09T12:20:05Z` and `12:20:06Z`. Interval 10 s.
- Also: D5 unrouted (route removed for its submission), D6 (author R6 then deleted the account in the resident portal), D7 (submitted by R5 in the resident portal, awaiting moderation, deadline shown as 14:22), D3 resolved and D4 rejected before the deadline. City A switched off (the card showed the unit as inactive).
- Clock `12:15:00Z`, waited 25 s: D1, D2, D5, D6 unmarked, no entries or events. D1 card had no mark.
- Clock `12:23:00Z`: D1, D2, D5, D6, D7 marked, and the log line had `count` 5. D1, D2, D5, D6: one entry and one event each on the control page. D5, D6, D7 cards: one "Набуло пріоритету" by "Система" (D7 is not in the control table, so its event count was not seen).
- History time 9 January 2027 14:23 (time of the run). Status, assignee, deadline and `version` unchanged; unit unchanged on the cards.
- D3 (`CLOSED`) and D4 (`REJECTED`): `is_priority` false, 0 entries, 0 events.
- Evidence: `06-ac01-D1-after.png`, `07-ac01-control-after.png`, `10-ac01-D7-unmoderated.png`.

### AC-02: PASS

- On 7a: W1 submitted with the clock 17 days back (deadline `2026-12-22T23:30Z`), W2 with real time (`2027-01-08T23:28Z`).
- UPGRADE at 23:28:46Z. W1 marked by the first run: 1 entry, 1 event, history time 26 December 01:28, not the deadline.
- W3 submitted at 23:29:12Z with 0 hours. No restart and no other action. Marked once, history time 01:35 (about 6 minutes later, inside 15).
- W2 not marked. EX1's list after "Оновити": W1, W3, then W2.
- Interval shown by the control page: 300 s.
- Evidence: `01-ac02-list-before-w3.png`, `02-ac02-card-w1.png`, `03-ac02-list-after.png`.

### AC-04: PASS

- Interval 600. T, C, R, M, J overdue and unmarked. Cards opened (EX1: T, C, M, J; PA-A: R), then one restart marked all five (`count` 5).
- Before each action the open card still showed no mark. No refresh before the action.
- Take T, resolve C with one photo, return M, transfer J, reject R: each succeeded the first time with no "This complaint has changed" message.
- Control page afterwards: all five `is_priority` true, 1 entry and 1 event each (T `IN_PROGRESS`, C `CLOSED`, R `REJECTED`, M and J `OPEN`).
- The take request of T sent again with `{"version":1}` in EX1's session: 200, `{"status":"IN_PROGRESS","version":2}`, history unchanged (one "Взято в роботу").
- Evidence: `04-ac04-C-closed.png`, `05-ac04-R-rejected.png`.

### AC-08: PASS

- D2 (submitted at `2026-12-26T12:20Z`), marked at `2027-01-09T12:23Z`.
- List and card, before and after resolving (19 January), in both languages: flag icon with "Пріоритет" / "Priority", and exactly "Термін до 9 січня 2027 р. о 14:20" / "Deadline 9 January 2027 at 14:20".
- History: "Набуло пріоритету" by "Система" / "Became a priority" by "System". The resolved complaint keeps the mark.
- Evidence: `08-ac08-list-uk.png`, `09-ac08-card-uk.png`, `11-ac08-resolved-uk.png`.

### AC-10: PASS

- P = D2 (marked, resolved by EX1). Q = Q1, newer, unmarked, same unit.
- R1 reopened P in the resident portal with the clock at `2027-01-20T10:00Z`. P: no mark, `due_at` `2027-02-03T10:00:18Z` (the clock runs on), "Термін до 3 лютого 2027 р. о 12:00".
- EX1's list: all priority complaints, then P (100010), then Q (100016).
- Clock `2027-02-03T10:05Z`: P marked again, 2 entries and 2 events on the control page; second "Набуло пріоритету" 3 February 12:05.
- The `dueAt` inside the second event cannot be seen in the UI or control page: NOT UI-CHECKABLE.
- Evidence: `12-ac10-list-after-reopen.png`, `13-ac10-control.png`, `14-ac10-card-remarked.png`.

## Defects

None (0 blockers, 0 majors, 0 minors).

## Observations (not counted as defects)

1. AC-02: with a 300 s interval W3 was marked about 7 minutes after the first run (history 01:28 and 01:35), where about 5 were expected. It is inside the criterion and the 10-minute limit. My own browser waits also stalled in that window, so a host timer pause is a possible cause; this is not confirmed and I did not repeat it.
2. The card's status announcement element (read after "Оновити") joins two parts without a space: "Подано 26 грудня 2026 р.Термін до ...". I did not see it on screen in the viewport screenshots; it may be heard by screen reader users only. I do not know whether this slice introduced it.

## SPEC-ISSUEs

None.

## NOT RUN

- AC-01 exact-second boundary and AC-04 closing race: assigned to automated tests.
- AC-10 event `dueAt`: NOT UI-CHECKABLE.

## Verdict

**ACCEPTED**. Blockers: 0. Majors: 0.
