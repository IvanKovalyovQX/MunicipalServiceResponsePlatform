# Reconciliation: stage1-queue (2026-12-25)

Both analysts: MINOR QUESTIONS, tier **critical**. Sources: `ba-business.stage1-queue.md` (B), `ba-technical.stage1-queue.md` (T).

## Agreed by both

- Feasible without a new service or database. All six transitions exist in the domain; moderation, sending on an unrouted complaint, a return by an administrator and the whole staff API are missing.
- Too large for one delivery.
- Complaints get stuck when an executor loses a unit, the role or the city: only blocking sends an event, and nobody receives it.
- LIF-08 contradicts LIF-02: an unrouted complaint cannot be sent on unchanged.
- A file that is still processing when the moderator approves would become public without anybody having seen it.
- Closing needs every chosen evidence file to be ready.
- Moderation must never make an executor's action fail.
- Earlier evidence disappears after reopening today, against LIF-09.

## Contradictions

| ID | B | T | Proposal |
|---|---|---|---|
| X-1 | Two deliveries: work on complaints, then moderation and reopening | Three: API, screens, then moderation and reopening | Two deliveries with one approval and one acceptance each. The first is built and reviewed in two parts, service first, as step 5 was |
| X-2 | Comments up to 2000 characters | Up to 1000 | 1000: comments stay in a log that can never be changed |

## Only one analyst

| Point | Real? | Where |
|---|---|---|
| T, C-1: a late release could take the evidence away from a closed complaint, and it is deleted after 24 h | Yes, critical | Specification T-1, with fault tests |
| T, C-2: "take" on its way during a block; late block event after an unblock | Yes | Specification T-5, T-6, with race tests |
| T, C-3: after a transfer the old category name stays | Yes | B-11, T-9 |
| T, C-6: the log cannot name people | Yes | Q-8 |
| T: hidden files can be opened through an old link for 10 minutes | Yes | Q-9 |
| T: about 81 of 100 database connections are already spoken for | Yes | T-14, no new pool |
| B, C-2: the rejection email would lead subscribers to an error page | Yes | Q-5 |
| B, G-4: a unit without active executors collects complaints that nobody takes | Yes | B-4, mark it in the list if it is cheap, else a known limit |
| B, C-5: the "Help" section belongs to step 8 | Yes | Articles as files now |

## Decisions

| ID | Question | Recommended | Human answer |
|---|---|---|---|
| Q-1 | Size | Two deliveries. 6a: list, card, take, release, transfer, reject, close, "Unrouted", stuck complaints. 6b: moderation, reopening, small resident items | Agreed, 2026-12-25 |
| Q-2 | Stuck complaints | They return to the queue by themselves when the executor is blocked or loses the unit, role or city. The portal admin can also return any complaint in progress, with a comment. Changes STF-06 and the role table | Agreed, 2026-12-25 |
| Q-3 | Unrouted complaints and transfer | The portal admin can send an unrouted complaint on without changing it; the department is looked up again. No transfer into a disabled category or to a place without an active department. Changes LIF-08 | Agreed, 2026-12-25 |
| Q-4 | A colleague's complaint in progress | Only its assignee or the portal admin may transfer or reject it. A waiting one: any executor of the department. Note in the role table | Agreed, 2026-12-25 |
| Q-5 | Subscriber of a rejected complaint | Signed in, sees status, category, dates and the reason from the list, not the comment. Everybody else still sees that it does not exist. Changes HIS-07 | Agreed, 2026-12-25 |
| Q-6 | Moderation | The portal admin decides on the text and on each file, can change it later, and every decision is logged. Not while a file is processing. Goal: one working day, not enforced. Changes PRV-04 | Agreed, 2026-12-25 |
| Q-7 | Earlier evidence after reopening | Stays public with its date, unless hidden | Agreed, 2026-12-25 |
| Q-8 | Names of staff in the history of actions | Visible to all portal roles, never to residents. Needs a new internal call to identity-service, so ARCHITECTURE changes | Agreed, 2026-12-25 |
| Q-9 | Hidden file | An old link may work for up to 10 more minutes. Accepted and stated in the help | Agreed, 2026-12-25 |
| Q-10 | Smaller defaults | B-1 to B-21 of B and T-1 to T-14 of T, with 1000 characters for comments | Agreed, 2026-12-25 |

PRV-03 is also extended: controllers and administrators read the full text in their scope (B-5).
