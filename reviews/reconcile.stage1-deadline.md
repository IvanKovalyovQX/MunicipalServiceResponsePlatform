# Reconcile: stage1-deadline (slice 7b)

Date: 2026-12-26. Inputs: `ba-business.stage1-deadline.md`, `ba-technical.stage1-deadline.md`, both MINOR QUESTIONS.

## Agreed by both
- SLA-01, SLA-03, SLA-04 and PRT-02 are built and tested: deadline, order, mark with icon and text, filter, restart on reopening.
- The gap is SLA-02: the rule `markOverdue` exists and nothing calls it. Missing: the job, its save path, the event `complaint.overdue.v1`, an index, an interval setting.
- One service and `packages/contracts`; the slice fits in 12 criteria.

## Only one of them
- Business: whether residents see the deadline (Q-3); the time beside the date for staff (Q-4). The technical review expects no change in the portal, which holds only if Q-4 is B.
- Technical: small batches and isolated failures; the interval limit; existing tests and scripts that a new index or the job affects; a stopped job is only visible in the log.

## Contradictions
None. Both recommend the same for Q-1 and Q-2.

## Decisions for the human

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | An executor has a complaint open when it becomes a priority. Does the next action still work? | A yes; B they see "This complaint has changed" and send again | A. Changes a documented rule and one unit test; same principle as moderation in 6b | A (2026-12-26) |
| Q-2 | Does a resolved or rejected complaint keep the mark? | A yes, as now; B no | A. B changes the order and filter accepted in 6a | A (2026-12-26) |
| Q-3 | Do residents see the deadline or that it has passed? | A no; B the author does | A. No requirement asks for it, and the legal question about deadlines is open | A (2026-12-26) |
| Q-4 | Do staff see the deadline with its time? | A date and time; B the date only, as now | A. The mark can appear in the middle of the last day. Changes a text accepted in 6a | A (2026-12-26) |

## Defaults, all accepted by the human on 2026-12-26

| ID | Default |
|---|---|
| DF-01 | The job runs every 5 minutes (ARCHITECTURE 10). The interval is a setting; the service refuses to start with more than 10 minutes |
| DF-02 | At most 100 complaints in one transaction, repeated while more wait. One that fails does not stop the others |
| DF-03 | Complaints that are already overdue when the slice is installed or the service starts are marked by the first run. The history shows when the mark was set |
| DF-04 | `complaint.overdue.v1` is published now with IDs, version and the two times, no text or person. Nothing reads it until stage 2 |
| DF-05 | Every active complaint counts, also unrouted, unmoderated, in a switched-off city or with a deleted author |
| DF-06 | Transfer and return keep deadline and mark. Nobody sets or removes the mark by hand; only reopening removes it, and a new passed deadline sets it again |
| DF-07 | Among priority complaints the oldest submission comes first (PRT-02), not the latest one |
| DF-08 | A complaint marked while somebody pages through a list can be missed until a refresh, as accepted in 6a |
| DF-09 | A failed run is logged as an error, a run that marked something with its count. An alert belongs to slice 9 |
| DF-10 | No email about an overdue complaint. The help sentence goes to slice 8c |
| DF-11 | Tier Standard |
