# Reconcile: stage1-moderation (delivery 6b)

Inputs: `ba-business.stage1-moderation.md` (B), `ba-technical.stage1-moderation.md` (T). Both say MINOR CLARIFICATIONS and tier **critical**, which is confirmed: publication of personal data, a new permission, public contract, migration.

Both analysts could not open `reconcile.stage1-queue.md` (guard). Compared by the orchestrator: Q-5, Q-6, Q-7 and Q-9 say what spec 3.1 says, and in addition Q-6 says "Not while a file is processing" and Q-5 "not the comment".

## Agreed by both

- A file that finishes processing after a decision would become public unseen (B G-5, T C-1).
- Evidence of earlier closings disappears after reopening, against D-07; the rule and its unit test change because of D-07 (B G-4, T C-2).
- The end of the window has to be stored at closing. Complaints closed by 6a have none and use the present setting (B G-2, T MT-6).
- Moderation needs its own version, so that it never makes other work fail (B G-3, T MT-1).
- Moderation stays out of `actions` of the card (locked 6a AC-11, AC-53).
- "Your complaint" is marked in the browser; the public answer stays the same for everybody (B G-10, T 4.4).
- The subscriber view is a separate signed-in read with its own DTO.
- New public notes; the present one would be untrue (B G-6, T C-8).
- The reopening reason: 1 to 1000 characters (D-10 wins over B-8), for author and staff only.
- One specification, approval and acceptance; part A service, part B screens.

## Only one found it

| Finding | Real? | Handling |
|---|---|---|
| B G-1: D-07 collides with HIS-07 when a reopened complaint is rejected | Yes | Q-1 |
| B G-7: the author is not told that something is hidden | Yes | Q-2 |
| T C-4: the repeat lookup of 6a needs a staff ID; a late repeat could reopen a second closing | Yes | Q-6, rule and test in the specification |
| T C-5: a `moderate` log entry must not use `payload.version` | Yes | Specification |
| T C-9: approved-texts test | Yes | Own namespace and table |
| T Q-3: decision while a file is processing | Already decided by Q-6 of 6a: not possible | Rule C-1 |

## Contradictions

- **Unit after reopening.** B-16 (agreed): the same unit, also if inactive. T-10 (agreed): unrouted if the rules give none, which would also happen to every reopening in a switched-off city. B keeps B-16, T proposes a middle way. Q-5.
- **Version at reopening.** T-10 (agreed): none. T now shows that this is unsafe. Q-6.

## Decisions

| ID | Question | Recommended | Human answer |
|---|---|---|---|
| Q-1 | A complaint is resolved, reopened and then rejected: what about its public evidence? | The whole complaint leaves the public pages (HIS-07). Author and staff keep everything. Alternatives: no rejection after a closing; or public as rejected | Agreed, 2026-12-25 |
| Q-2 | Does the author learn that text or files are hidden? | Yes, "Not shown to the public" on the own page, without a reason. Alternatives: with a reason; not at all | Agreed, 2026-12-25 |
| Q-3 | Must the portal admin explain hiding evidence? | Yes, a short comment for staff, in the log. None for a resident's text or files. Alternatives: always; never | Agreed, 2026-12-25 |
| Q-4 | Public notes instead of the one sentence of B-19 | B-19 only when nothing is shown; else short notes for the description, some files, some or all evidence. Alternative: B-19 everywhere | Agreed, 2026-12-25 |
| Q-5 | Unit after reopening (B-16 against T-10) | Always the unit that closed it, as B-16. An inactive unit's staff can still work on it, and admin and controller see it. Alternative: "Unrouted" when no active unit is responsible | Agreed, 2026-12-25 |
| Q-6 | Version at reopening (corrects T-10) | The page sends which state the author saw, invisible to them, so an old request cannot undo a later closing | Agreed, 2026-12-25 |
| Q-7 | Smaller defaults | DF-1 to DF-20 of B and MT-1 to MT-9 of T, with Q-5 for the unit | Agreed, 2026-12-25 |
