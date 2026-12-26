# Tester B: stage1-deadline (slice 7b), round 1

**Verdict: ACCEPTED.** Blockers: 0. Majors: 0. Minors from this slice: 0.

AC-07: PASS. AC-09: PASS. The slice solves the user's problem: overdue complaints moved to the top of every staff queue by themselves, carried the mark, and did not get in the way of the staff actions tried.

## 1. Environment

Disposable copy "j": control page `localhost:4590`, residents `:4573`, staff `:4574`, mail `:4526`. New version (7b) and previous version (7a) switched on one database. 2026-12-26, about 01:28 to 01:45 (Europe/Kyiv). Driven through the UI in separate browser contexts (EX1, CTRL-A, PA-A, PL, r1, r2, r4, r6, guest). Data was prepared and database state read through the control page. UI language `uk`.

## 2. Validation by role

| Role | Journey | Result |
|---|---|---|
| EX1 | Open queue, see overdue first; take, resolve with photo, return, transfer cards opened before the mark | Completed; each action succeeded the first time, no "complaint has changed" |
| PA-A | Queue, Unrouted, "Priority only"; reject a card opened before the mark; moderate a marked unmoderated complaint | Completed; mark kept |
| CTRL-A | Queue, Unrouted, filters, "Show more" to the end of about 5,000 rows | Completed |
| PL | Queue with city A chosen, Unrouted, filters | Completed |
| r1 | Submit with a photo (on 7a); own list and card | Completed; "add at least one photo" shown and the description was kept |
| r2 | Follow r4's complaint, read it after it was marked and resolved | Completed; no deadline or priority |
| r4 | Own list and card, reopen a resolved complaint | Completed; no deadline or priority |
| r6 | Delete the account with an overdue complaint | Completed; the complaint was marked afterwards |
| Guest | Public complaint page, object history | No deadline or priority |

## 3. Charters and impact regression

**Charter 3 (restart, upgrade, rollback).**
- Upgrade with 5,000+ overdue complaints (open, in progress, unrouted, unmoderated, deleted author): all 5,010 marked, one log line `count: 5010`. Named complaints of every kind each had 1 history entry and 1 event.
- During that run (about 1,100 marked at the snapshot): EX1 took a complaint and CTRL-A pressed "Show more" (100 rows, 100 unique). Both worked. The other staff actions were done after the run had finished.
- Restart during a second run of 5,000: log `count: 200`, then `count: 4800` after the next start. Nothing was left unmarked.
- City A switched off: 30 overdue complaints were all marked.
- Rollback to 7a, first with 4 marked and later with about 10,000 marked: the staff list loaded with priority first, and take worked on a marked complaint. After upgrading again, return worked on it and the mark stayed.
- All queues ending in `.dlq` and the `notification.*` queues held 0 messages.

**Charter 5 (paging and "Priority only").**
- "All", "Priority only" and "Without priority" agreed for all four staff roles.
- After "Refresh", CTRL-A walked 99 "Show more" steps: 5,016 rows, 5,016 unique, matching the expected active set. 5,012 were priority, none below a non-priority row. The resolved and rejected ones were absent.
- EX1 saw neither unrouted complaints nor the one transferred away.

**Regression.**

| Workflow | Result |
|---|---|
| Take, return | PASS |
| Transfer (to the other district) | PASS: "Звернення передано", then the card is not available to EX1 |
| Reject | PASS: mark kept, author sees the reason |
| Resolve with photo | PASS (C, P, W) |
| Reopen | PASS: mark removed, deadline restarted (9 January 2027 at 01:41), "Відкрито повторно" shown; marked again after the new deadline with a second history entry and event; `version` unchanged by the mark |
| Moderation | PASS on a marked complaint ("Показувати все", "Зберегти рішення") |
| Resident own and followed pages | PASS |
| Emails | PASS for submission, resolution (author and follower) and rejection. 33 messages in total; none about a deadline or priority |

## 4. AC cross-check

| AC | Result | Evidence |
|---|---|---|
| AC-07 | **PASS** | Numbers 100003 to 100008 are N, X, Y, N2, X2, Y2 (100001 and 100002 were already in the copy). Clock moved 3 days forward. PL, CTRL-A, PA-A order: X, Y, X2, Y2, then 100001, 100002, N, N2. EX1: X, Y, 100002, N. "Unrouted" (PA-A, CTRL-A, PL): X2, Y2, 100001, N2. "Priority only": X, Y, X2, Y2 (EX1: X, Y) |
| AC-09 | **PASS** | Guest, r2 and r4 pages showed neither; the API responses those pages received had no `dueAt`, `due_at`, deadline, priority, overdue or `slaStarted` field or text; r1's own card showed neither; the mail server had no message about a deadline |
| AC-02 | Partly observed, PASS | Old overdue complaints marked at upgrade, history time = run time; future deadlines not marked. The 15-minute timing with the default interval was not measured |
| AC-04 | Partly observed, PASS | T take, C resolve, M return, J transfer, RJ reject all succeeded without refreshing. Repeated take request NOT RUN |
| AC-10 | Partly observed, PASS | Reopen and second mark as in section 3. Order of P against Q and the exact February date NOT RUN |
| AC-08 | Partly observed | `uk` mark, deadline with time and history text correct; `en` NOT RUN |

## 5. Defects

None found.

## 6. SPEC-ISSUEs and usability notes

No SPEC-ISSUE that affects a criterion I ran. Notes, not defects:
- A resident who follows a complaint does not see it in "Мої звернення" (r2's list held only r2's own six). I read the followed complaint by its public page. The diff does not touch the resident portal. AC-09 names a "followed list"; if a separate list exists, I did not find or check it.
- On an EX1 card left open while the resident reopened the complaint, the old message "Звернення вирішено." stayed after "Оновити" although the status was again "Очікує". This looks unrelated to the slice.

## 7. NOT RUN

| Item | Reason |
|---|---|
| AC-01, AC-03, AC-05, AC-06, AC-NFR-01, AC-NFR-02 | Not assigned (Tester A or automated tests) |
| Rows held by another action while the job runs | Not in charters 3 or 5 |
| Closing a complaint in the middle of the first run | The run was too short to fit a photo upload into it |
| Automatic return of a blocked executor, `en` UI, 360 px, other time zones | Outside my charters or budget |
| SIGTERM sent at a known moment | Only the control page's restart and rollback were available |

## 8. State the copy was left in

New version running, interval 600 s, `resolution_hours` 336, city A on, route in place. It holds about 10,000 bulk complaints, r6 is deleted, and the clock was reset by the last restart. Screenshots are in `/private/tmp/claude-501/s/779546237886/scratchpad/tb/`.
