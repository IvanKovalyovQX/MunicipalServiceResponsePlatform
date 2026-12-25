# Business analysis: stage1-moderation (delivery 6b)

**Verdict: MINOR CLARIFICATIONS** (pipeline value: MINOR QUESTIONS). Four questions, section 7. No conflict blocks the work; the rest is covered by D-01 to D-10 and the defaults in section 8.
**Tier: critical.** It decides which personal data becomes public, adds a permission, changes public contracts and migrates data.

## 1. Inputs reviewed

- `docs/app-core/` REQUIREMENTS, README, ARCHITECTURE; TESTING by search only.
- `docs/PROJECT-SPECIFICATION.md` sections 3.4 to 3.6 and 11 (state before 6a); `docs/specs/stage1-queue/spec.md` (trusted for 6a); selected locked criteria of steps 5 and 6a.
- `reviews/human-review.stage1-queue.md`, `human-review.stage1-complaints.md`, `ba-business.stage1-queue.md` (full text of B-1 to B-21); the three portal help articles.
- Code: `complaint-service` (domain, reads, store, migrations), catalog submission rules, `citizen` table, `api.yaml`, resident complaint screens and texts.

**Not inspected:** `reviews/reconcile.stage1-queue.md`. The guard hook refuses it to this role, so D-01 to D-10 are taken from spec 3.1. Whoever may read it should check that D-05, D-06, D-07 and D-09 say nothing more there. Also not inspected: `media-service` code, the gateway, most of the portal screens, Ukrainian texts. Nothing was run.

In the tables, `CS` = `services/complaint-service/src`, `REQ` = `docs/app-core/REQUIREMENTS.md`.

## 2. Requirement quality

| Requirement | Quality | In the code | Remark |
|---|---|---|---|
| PRV-02 public before moderation | Clear | Built (`CS/domain/visibility.ts:14,27`) | Every complaint is `PENDING`; nothing changes that |
| PRV-04 decisions | Incomplete | States exist, no action | No word on changing later, files in processing, rejected complaints |
| PRV-06 hiding evidence | Incomplete | Flag exists, no action | Silent on staff, on earlier rounds and on "all hidden" |
| HIS-07 rejected | Contradicts D-05 | Built without D-05 | New wording in section 9 |
| LIF-09, A6 reopening | Incomplete | Domain rule only (`CS/domain/transitions.ts:253`) | Fixed end, unit, repeats, visibility of the reason are missing |
| SLA-04 deadline | Clear | Domain rule built and tested | Uses the setting at the moment of reopening (SLA-05) |
| LIF-10 log | Clear | No log action for moderation | Extend |
| HIS-04 evidence of resolved ones | Contradicts PRV-06 when evidence is hidden | Built | Section 9 |
| DOC-02, DOC-05 help | Clear | Articles exist | Update three |

## 3. What each viewer sees (proposed reading, to become criteria)

Complaint `OPEN`, `IN_PROGRESS` or `CLOSED`:

| State | Guest, resident, subscriber | Author | Executor of the unit, controller, portal admin, platform admin |
|---|---|---|---|
| Waiting for moderation | Category, status, dates; evidence unless hidden | Everything | Everything |
| Text shown, all files shown | Also text and ready files | Everything | Everything |
| Text hidden | Files that are shown, and a note | Everything (H-2: marked as hidden) | Everything, marked as hidden |
| Single file hidden | The rest, and a note | Same | Same |
| Evidence hidden | The rest, and a note; status stays "Resolved" | Everything | Everything, marked as hidden |
| Reopened | Status "Waiting", earlier evidence with its date on the complaint page | Also earlier closing comments and the own reason | Also the reason, and evidence of every round |

Complaint `REJECTED`: guest and other residents "does not exist or is not public"; a signed-in subscriber status, category, dates, reason (D-05), no text, files, evidence or comment; author and staff everything.

Only the portal admin of the city decides. Other roles get 403 and have no list "Waiting for moderation"; they see the state on the card.

## 4. Gaps and conflicts (main list)

| ID | Severity | Finding | Evidence | Proposal |
|---|---|---|---|---|
| G-1 | High | **D-07 collides with HIS-07.** Close, reopen, reject: D-07 keeps the earlier evidence public, HIS-07 removes the whole complaint. An executor could make a disputed closing vanish from the history | spec 3.1 D-07; `REQ:86`; `transitions.ts:71,79` | H-1 |
| G-2 | High | **The end of the window is not fixed.** B-15 fixes it at closing; the code uses the setting at the time of reopening. Shortening the setting would break a date already shown | `transitions.ts:254-259`; B-15 | Store it at closing; DF-9, and DF-10 for old complaints |
| G-3 | High | **Moderation could make work fail.** B-12 forbids this, but all actions compare one `version`. If a decision raises it, a "close" or a reopening being typed is refused. If it does not, two moderators overwrite each other | `transitions.ts:160`; B-12 | Decisions need their own check for "somebody was faster" (DF-4) |
| G-4 | High | **Earlier evidence is unreachable.** Evidence is shown only while the complaint is closed and only for the last round, also to the author and staff. D-07 is not met, and the moderator could not hide a bad file of an earlier round | `visibility.ts:20-24`; `CS/application/staff-reads.ts:80` | Show every round with its date; the moderator can hide files of any round |
| G-5 | High | **A file nobody has seen could become public.** A file still processing at the decision becomes `READY` later and would be public by default | `is_hidden DEFAULT false` in `drizzle/0000_complaint.sql`; `CS/infrastructure/postgres-complaint-store.ts:119` | B-17: no decision while a file is processing (DF-3) |
| G-6 | Medium | **The public note would be untrue.** B-19 has one sentence for text and files, but text can be hidden while files are shown. For a hidden file or hidden evidence there is no note at all | `packages/ui/src/complaints/complaint-view.tsx:50`; `complaint-lists.tsx:76-81`; B-17, B-19 | H-4 |
| G-7 | Medium | **The author is not told that something was hidden**, and may report it as a fault | `OwnComplaint` in `api.yaml` has no such field | H-2 |
| G-8 | Medium | **The reason for reopening reaches nobody.** B-15 says staff and author see it. The card drops it, the own page has no place for it, and its length and characters are not checked | `CS/application/staff-view.ts:55`; `transitions.ts:255` | DF-11 |
| G-9 | Medium | **"Dates" of D-05 cannot be met as is.** The rejection time is only in the log. The public page is "the same for everybody", and the screen asks for the subscription only after that page has loaded | `ARCHITECTURE.md` section 8; `apps/citizen-web/src/complaint-pages.tsx:65` | DF-15, DF-16 |
| G-10 | Medium | **"Your complaint" must not enter the public answer.** The history is one answer for everybody (PRV-01, invariant 3) | `CS/application/complaint-reads.ts:36,52` | The mark comes from a signed-in read; guests and other residents get an unchanged answer |

**Smaller collisions between decisions:** B-8 allows 2000 characters for reasons, D-10 allows 1000 for comments: use 1000. REQ HIS-04 against PRV-06: section 9.

## 5. The special cases asked for

| Case | Result |
|---|---|
| Complaints and files from before | All are `PENDING` and enter the list, also resolved ones. Rejected ones do not |
| File failed | Nothing to decide or show; it does not block. Processing ends as failed after 24 h at the latest |
| Text changed after a decision | Cannot happen: no action edits a text or adds resident files. Only the category can change (transfer), and it is always public. No new moderation |
| Evidence hidden while closed | Status stays `CLOSED`. The file still exists and is `READY`, so invariant 1 holds. Hiding never deletes or detaches |
| Rejected, then reopen | Refused: a rejection is final. The author submits a new complaint |
| Transferred, then closed | Returns to the unit that closed it, not to the first one |
| Disabled category, switched-off city | Reopening works (B-16, B-21) |
| Deleted account | Nobody can reopen; the deletion text already says so. The complaint is still moderated |
| Blocked resident | Does not exist: `citizen` has no such state. Nothing to build |
| Repeat send | Success if this reason was already saved for this version, also after the window has ended or somebody took the complaint |
| Exact end | The last instant is included (built, tested). The window is 168 hours, not calendar days, so after a clock change the local time differs by an hour |
| Catalog down | Reopening is refused with "try again"; no built-in deadline (invariant 9) |
| Subscribers | They stay subscribed and cannot reopen. New ones can join again. No email about a reopening exists (section 6 of REQ) |
| Several reopenings | No limit; each needs a new closing. Each round keeps its evidence and closing comment |
| Two moderators | The second sees the present state and keeps the own choices |
| No active unit | The complaint stays with the inactive unit (B-16, ADM-04). A unit is inactive only if its district or city is, so the admin must transfer it to **another** district. Nothing points the admin to it: known limit, like DF-06 of 6a |

## 6. Task against specification and code

- **New to the product:** moderation, reopening, subscriber view, mark and link. Nothing is duplicated. Reuse the transition rules, the repeat rule, the card, the lists and the staff access check.
- **Drift:** `PROJECT-SPECIFICATION.md` still says that no staff action exists. The code is right; the update is under way. For reopening the document matches the code, and B-15 changes both.
- **Tests that must change with D-07:** "HIS-04: only a closed complaint has evidence" (`visibility.spec.ts:57`) expects the opposite of D-07.
- **Locked criteria that limit the design:**
  - 6a AC-11 and AC-53 list the exact `actions` and buttons of the portal admin. Moderation needs its own field and section, or a human decision on these criteria.
  - Step 5 AC-71 says that a rejected complaint shows the not-found text to a guest, R2 and the author. It stays true for R2 without a subscription. The 6b criteria should say that D-05 is the exception.

## 7. Questions for the human

**H-1. What happens to public evidence when a reopened complaint is rejected?**
- A (recommended): the whole complaint leaves the public pages, as HIS-07 says. Author and staff keep everything, and the log shows the earlier closing. Simple; but a disputed repair can disappear from the history, and the share of rejections is watched only from stage 2.
- B: a complaint that was once closed cannot be rejected any more. No loss of evidence; but an unfounded reopening needs a new closing with a new photo, and the status diagram changes.
- C: it stays public as rejected, with its evidence. An exception to HIS-07.

**H-2. Does the author learn that the text or a file was hidden?**
- A (recommended): yes, the own page marks it "Not shown to the public", without a reason.
- B: also with a reason written by the moderator. More work for every decision.
- C: no. The author finds out only by opening the public page.

**H-3. Must the portal admin give a reason for hiding evidence?**
Evidence proves the work, so hiding it can also cover up poor work.
- A (recommended): yes, a short comment for staff, kept in the log. Hiding a resident's text or file needs none.
- B: a comment for every hiding.
- C: never; the log holds only who, when and what.

**H-4. Which public notes replace the single sentence of B-19?**
- A (recommended): B-19 only when neither text nor files are shown; otherwise "The description is not shown.", "Some files are not shown.", "Some evidence is not shown." or "The evidence is not shown." The public then learns that something is hidden, never why.
- B: the sentence of B-19 everywhere. It would stand next to visible photos and be wrong.
- C: only for missing text and for evidence that is all hidden. A single hidden file stays unmentioned.

## 8. Defaults proposed without a question

**Moderation**

| ID | Default |
|---|---|
| DF-1 | List "Waiting for moderation" for the portal admin: own city, oldest first, all statuses but rejected, also unrouted. It shows how long each has waited |
| DF-2 | One decision covers the text and each ready file (B-17). Nothing is preselected; "Show everything" sets all. It can be changed later on the card, in every status but rejected |
| DF-3 | While a file is processing the decision is unavailable, with the reason shown; the list marks such complaints. The server checks it too |
| DF-4 | A decision never changes status, deadline, assignee or the version that others work with. A second moderator with an old state is refused and sees the present one. A repeat by the same person succeeds |
| DF-5 | Each decision is one log entry: who, when, which text or file, before and after. The hidden text is not copied. All portal roles see it. No event is published |
| DF-6 | Evidence stays public at once and is not in the waiting list; the admin finds it on the card. Files of every round can be hidden and shown. Known limit: nobody is told about new evidence |
| DF-7 | After hiding, the application gives out no new link. An old one may work for 10 more minutes (D-09); the form and the help say so |
| DF-8 | A reopened complaint is not moderated again (B-16). Works in a switched-off city (B-21) |

**Reopening**

| ID | Default |
|---|---|
| DF-9 | The end is fixed at closing: closing time plus the setting. The own page shows "You can reopen this until {date, time}" in the city's time zone, rounded down to the minute, so it never promises too much |
| DF-10 | Complaints closed before this delivery have no stored end. They use the setting at the time of reopening. No constant is written into the migration |
| DF-11 | Reason required, 1 to 1000 characters, same character rules as comments. Read by staff and author, never by the public or subscribers. The form says so and asks for no personal data |
| DF-12 | After the end the button is gone and the page says when it ended. An old page gets `REOPEN_WINDOW_EXPIRED` with a clear message; the typed text stays |
| DF-13 | Somebody else's complaint, a deleted author's or an unknown one: not found. Order of checks: repeat, version, status, window |
| DF-14 | New full deadline, no priority, no assignee. In the queue it stands by its first submission date, marked "Reopened" in list and card |

**Subscriber, history, help**

| ID | Default |
|---|---|
| DF-15 | The subscriber opens the same address. "Dates" are submission and rejection. Leaving works; afterwards the page is not found, and the button says so before |
| DF-16 | Guests see one text for unknown and rejected complaints, plus "If you follow this complaint, sign in." It is shown for every unknown address, so it reveals nothing. Needed for the emails of step 7 |
| DF-17 | "Your complaint" in the history leads to the own page. It disappears with the account |
| DF-18 | The own page links to the object. For a hidden object the window says "no longer on the map"; for a switched-off city there is no link |
| DF-19 | Object history shows evidence only for resolved complaints; earlier rounds are on the complaint page (B-14) |
| DF-20 | Help in `uk` and `en`: `complaints-portal-admin` (moderation, what to hide, goal of one working day, not enforced), `complaints-executor` (reopened complaints, evidence can be hidden), `complaints-view` (new states). The in-app Help section stays in step 8 |

## 9. Proposed wording for `REQUIREMENTS.md`

Written for the recommended answers; to be applied after approval.

> - **HIS-04.** Resolved complaints show their evidence, except files hidden by the portal admin.
> - **HIS-07.** Rejected complaints are not visible in the public history or on the public complaint page, also when they were resolved before. A signed-in subscriber sees the status, category, dates and the reason from the list, but not the comment, text, files or evidence.
> - **PRV-04.** The portal admin decides for the text and for each of the resident's files whether the public sees it. A decision is possible once no file is being processed, can be changed later unless the complaint is rejected, and is logged each time. The text cannot be edited. The author and staff always see everything, and the author sees what is hidden from the public.
> - **PRV-06.** The executor's evidence is published immediately. The portal admin can hide a file from the public, with a comment for staff, and show it again. The complaint stays closed, and the public page says that evidence is not shown. The author and staff can still see it.
> - **LIF-09.** The author can reopen a closed complaint by giving a reason, within 7 days (7 × 24 hours) after closing (A6). The end is fixed at closing and shown to the author; a later change of the setting does not move it. The complaint returns to the queue of the same unit without an assignee, also if its category is disabled. The number of reopenings is not limited. The reason is seen by the author and staff. Evidence of earlier closings stays public on the complaint page unless it is hidden or the complaint is rejected.

`ARCHITECTURE.md` needs the moderation list, the signed-in subscriber read, the stored end of the window and the fields of `complaint.reopened.v1`. That is for the technical side.

## 10. Split

One delivery, one approval and one acceptance, built and reviewed in two parts as in 6a:

- **Part A, service:** contracts, migration, moderation, reopening, evidence of all rounds, subscriber read, "own" mark.
- **Part B, screens:** portal list and decisions, own page, public page, history, notes, texts, help.

If it has to be cut, separate moderation (scope 1) from reopening and resident items (scope 2 to 4). Evidence of earlier rounds (G-4) then belongs to the first, because hiding needs it.

## 11. Test first

1. Unseen or hidden text, file or link reaching the public: every state, every viewer, file ready after the decision.
2. A decision at the same time as close, transfer, reject, reopen or another decision.
3. The end of the window: last instant, one second later, setting changed after closing, clock change, complaint closed before the upgrade.
4. Reopening at the same time as account deletion, and sent twice.
5. A subscriber's answer for a rejected complaint holding more than D-05 allows; a guest able to tell rejected from unknown.
6. Close, reopen, close again, reopen, reject: evidence, comments and log of every round.

## 12. Lower-priority notes

- A new closing needs new files: evidence of an earlier round is attached to that round. The executor's help should say so.
- "Approved" on the card is misleading when all files are hidden. Show "Text shown" or "Text hidden" and the number of hidden files.
- A hidden file's preview must disappear together with the file.
- README, "To clarify before launch": the city must still name who moderates. Without this person every text stays hidden.
