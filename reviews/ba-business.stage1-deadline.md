# BA business review: stage1-deadline (slice 7b)

**Verdict: MINOR QUESTIONS.** The rule is clear and most of what people see is already built. What is missing is the step that actually turns an overdue complaint into a priority. Four questions for the human are in section 6; Q1 matters most.

## 1. Inputs reviewed

- Task: slice 7b, SLA-01 to SLA-04, and PRT-02 where the order depends on the priority.
- `docs/app-core/`: `REQUIREMENTS.md` (terms, roles, sections 3.4, 3.5, 4, 5, 7), `ARCHITECTURE.md` (sections 9 and 10), `TESTING.md` (deadline boundary, API-08 to API-10), `README.md` (A6, legal status), `SLICES.md`.
- `docs/PROJECT-SPECIFICATION.md`, the specs and locked criteria of `stage1-queue`, `stage1-moderation`, `stage1-complaints`, the spec of `stage1-emails` (passages on deadline, priority, conflicts); help articles for executors and viewers.
- Code: `complaint-service` (domain, staff reads, views, events, saving of changes, background loops), the staff list and card in `service-portal`, texts in `packages/i18n`, `packages/contracts`, the catalog settings table.
- Nothing was run. All statements come from reading.

**Not inspected:** performance of the job on a large table, monitoring, `analytics-service`, the Ukrainian help articles, the portal admin's help article, and `reviews/reconcile.*` (closed to this agent).

## 2. What exists and requirement quality

| ID | Clarity | State | Evidence |
|---|---|---|---|
| SLA-01: 14 × 24 hours after submission | Clear, testable | IMPLEMENTED | `domain/submit.ts:87`; step 5 AC-01 and AC-11 |
| SLA-02: a priority within 15 minutes | Clear. "Past" includes the exact deadline (`TESTING.md:38`) | PARTIAL: the rule exists, nothing runs it | `markOverdue` in `domain/transitions.ts:313` is called only by its unit test |
| SLA-03: top of the queue; text and icon | Clear for active complaints, silent for resolved ones (Q2) | IMPLEMENTED for display, never seen with real data | `facts.tsx:21-28`; 6a AC-49, with the priority set by SQL |
| SLA-04: reopening restarts the deadline, removes the priority | Clear, testable | IMPLEMENTED | `domain/transitions.ts:255-275`; 6b AC-17 |
| PRT-02: priority, then the oldest | Clear: "oldest" is by first submission, also for reopened ones (6b, DF-14) | IMPLEMENTED | `postgres-staff-reads.ts:66` |

So the new behaviour is SLA-02. SLA-01, SLA-03, SLA-04 and PRT-02 need proof of the whole path, not a rebuild.

### What people will see

| Who | Where | What |
|---|---|---|
| Executor (own units), controller and portal admin (city), platform admin (all cities) | "Complaints" | Overdue complaints on top, with a flag icon and the word "Priority" / "Пріоритет"; the filter "Priority only" starts to return results |
| Portal admin, controller, platform admin | "Unrouted" | The same for complaints without a unit |
| The same staff | Complaint card | The mark, the deadline, and in the history "Became a priority", by "System" |
| The author, on their own pages | - | Nothing new (Q3) |
| Guests, other residents, subscribers | Public pages | Nothing, ever: deadline and priority are not public (step 5 spec, 4.8) |

Nobody is emailed or alerted. The list changes on "Refresh", on returning to the window or on opening it, not by itself (accepted in 6a).

## 3. Gaps

1. **G-1 (high). The mark can interrupt someone who is working.** `markOverdue` raises the complaint's version (`transitions.ts:317`), and every staff action is refused if the version differs from the one on the person's screen (`requireAllowed`, `transitions.ts:159`). An executor who opened "Mark as resolved" before the deadline and sends it after would read "This complaint has changed…", although nobody touched it. The form and files are kept, so nothing is lost. It hits exactly the complaints finished at the last moment. Moderation was deliberately built not to do this (6b spec, "Independence"). No requirement covers it. → **Q1**
2. **G-2 (medium). Resolved or rejected after becoming a priority.** The code keeps the mark, so such complaints stand first in the "Resolved" and "Rejected" lists. By the terms, only an active complaint is overdue; SLA-03 speaks only of the queue. → **Q2**
3. **G-3 (medium). The deadline is shown as a day, but works to the minute.** `facts.tsx:15` shows "Deadline 9 January 2027"; the complaint becomes a priority that day at the time it was submitted. Staff may think they have the whole day. This was harmless while the deadline had no effect. → **Q4**
4. **G-4 (medium). Does the author learn the deadline?** SLA-01 to SLA-04 do not say. The author's answer has no deadline (`toOwnItem`, `complaint-view.ts`). → **Q3**
5. **G-5 (low). After downtime.** The 15 minutes cannot hold while the service is off. Default D-1.
6. **G-6 (low). Moving between pages.** A complaint that becomes a priority while someone pages through the list can be missed until reload. 6a accepted this; it becomes real now. Keep.

## 4. Conflicts

- **C-1.** G-1 against the accepted 6b principle that background decisions do not make staff actions fail. The unit test at `transitions.spec.ts:432-437` expects the raised version, so option A of Q1 changes that expectation.
- **C-2.** `ARCHITECTURE.md:404` requires the event `complaint.overdue.v1`, but it is not in `packages/contracts/src/events.ts`, and `change-event.ts` throws for the action `overdue`. Its only reader, analytics, is stage 2. Default D-2.
- No requirement of this slice contradicts another. The 5-minute job in `ARCHITECTURE.md` fits within the 15 minutes of SLA-02.

## 5. Task against the project specification and the code

- **In line:** the specification (lines 26, 120, 184) says the job is not built. The code agrees.
- **To update after acceptance:** line 201 "nothing sets it yet", line 379 "cannot occur before step 7", and the release note in line 5.
- **Drift, code is right:** lines 5, 26, 96 and 184 still call moderation and reopening unbuilt. Known, from 6b; not work for this slice.
- **Release:** 7b is the last part of step 7, which has blocked release of complaints to residents. Accepting it lifts that condition only. The open checks of earlier slices and the legal question in `README.md` ("which response deadlines would then be mandatory") remain.

## 6. Questions for the human

**Q1. An executor has a complaint open when it becomes overdue. What happens when they press "Take" or "Mark as resolved"?**
- **A (recommended).** It works as usual. The mark is not a change that a person must check first.
- B. They see "This complaint has changed", check the card and send again. No extra change to the existing rule, but it annoys people at the worst moment.

**Q2. An overdue complaint is resolved or rejected. Does it keep the "Priority" mark?**
- **A (recommended).** Yes. Staff can see that it was late, and "Priority only" finds such complaints among resolved ones. It already works this way. The mark means "was marked as overdue": a complaint resolved in the few minutes between the deadline and the marking does not have it.
- B. No, the mark is only for active complaints. Matches the term "overdue" more strictly, but changes the list order and filter accepted in 6a.

**Q3. Does the resident see the deadline, or that their complaint is overdue?**
- **A (recommended).** No, in this slice. No requirement asks for it, and a shown date is a public promise while the legal question is open.
- B. The author sees the deadline on their own page. More openness, but new texts, a contract change and a new requirement.

**Q4. How is the deadline shown to staff?**
- **A (recommended).** With the time: "Deadline 9 January 2027 at 14:20". It then agrees with the moment the mark appears. A small change to a text accepted in 6a, in the list and on the card.
- B. Only the day, as now. No change, but the mark can appear in the middle of the "last day".

### Defaults, applied unless the human objects

- **D-1.** Complaints whose deadline passed while the service was off, or before this slice is installed, are marked within 15 minutes after it starts. The history shows when the mark was set, not the deadline.
- **D-2.** The event is published as `ARCHITECTURE.md` says, with IDs and times only, although nobody reads it yet.
- **D-3.** Every active complaint counts: waiting or in progress, unrouted, in an inactive unit, in a disabled category, in a switched-off city, not yet moderated, or with a deleted author.
- **D-4.** Transfer, return to the queue and automatic return keep the deadline and the mark (LIF-08). The new unit may receive a complaint that is already a priority.
- **D-5.** Among priority complaints the order is by first submission, not by how late they are (PRT-02).
- **D-6.** Nobody can set or remove the mark by hand. Only reopening removes it.
- **D-7.** A reopened complaint that passes its new deadline becomes a priority again, with a second history entry.
- **D-8.** The help articles do not explain why a complaint is a priority. One sentence for slice 8c, through the backlog.

## 7. Draft acceptance criteria (11)

They assume the recommended answers.

1. **SLA-01, SLA-02.** Given an `OPEN` and an `IN_PROGRESS` complaint, when the check runs 1 second before the deadline, nothing changes; when it runs exactly at the deadline or 1 second after, both are a priority; status, unit, assignee and deadline are unchanged.
2. **SLA-02.** Given the running system, when a deadline passes, then without anyone's action the staff list shows the complaint as a priority within 15 minutes.
3. **SLA-02, D-1.** Given several complaints whose deadlines passed while the service was off, when it starts, all are marked within 15 minutes.
4. **SLA-02, LIF-10.** Given an overdue complaint, when the check runs many times, also in two copies of the service at once, the history has one "Became a priority" by "System", and one event was published without text or personal data.
5. **SLA-02.** Given `CLOSED` and `REJECTED` complaints past their deadline without the mark, when the check runs, they do not change.
6. **SLA-03, PRT-02.** Given newer overdue and older not overdue complaints, when an executor, controller, portal admin and platform admin open the list, each sees, within their own access, overdue ones first, oldest first, then the rest, oldest first; "Unrouted" and "Priority only" follow the same rule.
7. **SLA-03.** The list and the card show the mark as an icon and a word, and the deadline with date and time of the city, in `uk` and `en`; the history shows "Became a priority".
8. **SLA-02 (Q1).** Given an executor who opened a complaint before it was marked, when they take it, or resolve it with ready evidence, after the mark, the action succeeds the first time.
9. **SLA-04.** Given a priority complaint that was resolved, when the author reopens it, the mark is gone, the deadline is 14 × 24 hours after the reopening, and it stands among the non-priority ones by its first submission; when the new deadline passes, it is a priority again with a second history entry.
10. **LIF-08, SLA-03 (Q2).** Given a priority complaint, when it is transferred or returned to the queue, the deadline and mark stay; when it is resolved, the mark stays.
11. **PRV-01 (Q3).** Given an overdue complaint, the public page, object history, author's pages and subscriber's view hold neither deadline nor priority and look as before.

**How testers can check without waiting 14 days:** automated tests can move the service's test clock. For manual checks, the settings table accepts `resolution_hours = 0` (`value >= 0`), so a new complaint should be overdue at once; set it back to 336 before testing a reopening. I did not try this. The test plan should confirm it, because criteria 2 and 9 depend on it.

## 8. Lower-priority notes

- The moderation list does not show priority. It is ordered by oldest submission and no requirement asks for more.
- When clocks change, 14 × 24 hours ends an hour earlier or later by the wall clock. This follows SLA-01.
- If the job stops, nobody in the portal notices. `ARCHITECTURE.md:424` lists an alert for that; whether it belongs here or in slice 9 is a technical decision.

## 9. Readiness

**MINOR QUESTIONS.** No blocking conflict. After Q1 to Q4 are answered the specification can be written; the slice fits into 12 criteria and one journey.
