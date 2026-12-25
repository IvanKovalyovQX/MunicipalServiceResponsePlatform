# Business analysis: stage1-queue

Stage 1, step 6: staff work with complaints, moderation, reopening. Lens: business and requirements. Date: 2026-12-25.

**Verdict: MINOR QUESTIONS (MINOR CLARIFICATIONS).** Six decisions, the rest are defaults. **Tier: critical** (permissions, personal data, public contract, final status changes).

## 1. Inputs reviewed

- The task; `REQUIREMENTS.md` (all); `app.md`; stages and assumptions in `docs/app-core/README.md`; `ARCHITECTURE.md` 1 to 13; `TESTING.md` 2 to 5.
- `docs/PROJECT-SPECIFICATION.md`; `docs/specs/stage1-complaints/spec.md`; the lines of its locked criteria about rejection, evidence and moderation.
- Older reviews: `human-review`, `pipeline` and `ba-business` of stage1-complaints.
- Help articles `staff-access`, `staff-management` (en).
- Code: domain, reads and schema of `complaint-service`; staff administration of `identity-service`; attach rules of `media-service`; the rules read of `catalog-service`; event contracts; portal menu and home; resident complaint screens.

**Not inspected:** the Ukrainian help articles, stories, API test code, performance and security reports. No application or test was run. `reviews/reconcile.stage1-complaints.md` was refused by the guard hook; I did not work around it and used the decisions repeated in the step 5 spec.

## 2. What staff can do today

Sign in with 2FA, see their own name, role and units, and (administrators) decide access requests and manage staff. An executor can upload files by API only. **No screen, route or event lets staff see or change a complaint.** The rules for take, release, transfer, reject, close and reopen exist and are tested in `complaint-service/src/domain/transitions.ts`; nothing in the product calls them.

## 3. Requirement quality and match

| Requirement | Quality | Today | Note |
|---|---|---|---|
| Role table, ROLE-01 to ROLE-03 | Ambiguous | Rules missing for complaints | No row for "release"; "transfer and reject: own unit" does not say whether a colleague's complaint is included (D-2, D-6) |
| LIF-02 unrouted queue | Incomplete | Stored, no queue | What the administrator does with it is not said (D-3) |
| LIF-03, LIF-04 take | Clear | Rule only | |
| LIF-05, LIF-06 close | Mostly clear | Rule only | Mix of ready and unfinished files (G-5) |
| LIF-07 reject | Incomplete | Rule only | Who reads the comment is not said (B-7) |
| LIF-08 transfer | Contradicts LIF-02 in one case | Rule only | C-1 |
| LIF-09 reopen | Incomplete | Rule only | "Earlier evidence stays in the history" is not met (C-3) |
| LIF-10 log | Clear | Submission only | Moderation has no log entry |
| LIF-11 share of rejected | Clear | Not built | Stage 2, so nothing watches rejections in the MVP (D-6) |
| STF-06 | Incomplete | Event sent, nobody receives it | Only blocking is covered (G-1) |
| PRT-01, PRT-02 | Mostly clear | Not built | "Date" is not defined; priority is never set before step 7 (B-1, B-2) |
| PRT-03 card | Mostly clear | Not built | Does not say whether staff see the author (B-6) |
| PRT-04 | Clear | Follows from one data owner | |
| PRV-02 to PRV-04, PRV-06 | Incomplete | Read rules built, no action | What a decision covers, changes, unfinished files (G-2, G-3) |
| HIS-07 with NOT-03 | Contradictory for subscribers | 404 for everyone but the author | C-2 |
| DOC-01 to DOC-05 | Partly out of reach | Articles are files; the portal has no "Help" section | C-5 |

## 4. Gaps

| ID | Severity | Gap | Evidence |
|---|---|---|---|
| G-1 | High | **Stuck complaints.** Only the assignee may release or close. If the person loses the unit, the role or the city, or is ill for weeks, nobody can return the complaint. Only blocking sends an event | `requireAssignee` in `transitions.ts`; `changeRole` in `staff-administration.ts` publishes nothing; `staff.blocked.v1` has no queue |
| G-2 | High | **A file could become public without anybody having seen it.** A complaint is accepted while files are processed. If the moderator approves at that moment, a file that becomes ready later is shown to everybody | CMP-02; `publicFiles` in `visibility.ts` shows every ready, not hidden file once the complaint is not `PENDING` |
| G-3 | High | **Moderation is undefined:** what one decision covers, whether it can be changed, what remains to do after rejection or reopening, who does it and how fast | PRV-04, A7; README "To clarify": who is responsible for moderation |
| G-4 | Medium | **A unit without people.** An active unit with no executor, or an inactive one whose staff have gone, collects complaints that nobody takes. They are not "unrouted", so no queue shows it | LIF-02, ADM-04; the portal administrator cannot take (role table) |
| G-5 | Medium | The rule allows closing with one ready and one unfinished file. The test plan expects an unprocessed file to be refused. The unfinished one may fail afterwards | `case 'close'`; TESTING API-02 |
| G-6 | Medium | The public note "The description and files are shown after moderation" also appears when the moderator has hidden the text for good, so it promises something that will not happen | `complaint-view.tsx:51`; step 5 spec 4.11 |

## 5. Conflicts

| ID | Severity | Conflict | Recommended side |
|---|---|---|---|
| C-1 | High | LIF-02 sends unrouted complaints to the administrator, but LIF-08 and the code refuse a transfer without a **new** category or district. A correct complaint whose route appeared later cannot be sent on | Change LIF-08 (D-3) |
| C-2 | Medium | NOT-03 emails subscribers about a rejection and NOT-06 links to the complaint page. HIS-07, as built, makes that page "does not exist or is not public" | Clarify HIS-07 (D-5) |
| C-3 | Medium | LIF-09 and TESTING API-10 keep earlier evidence. The code shows evidence only while the complaint is closed, and only of the last closing, also to the author. Reopening also clears the closing comment | Requirements are right; extend the code (B-14) |
| C-4 | Medium | PRV-03 names only the author and the unit's staff as seeing the full text at once. The role table lets controllers and administrators view complaints, and the moderator must read the text | Role table; extend PRV-03 (B-5) |
| C-5 | Medium | DOC-01, DOC-03 and DOC-04 require a searchable "Help" section and links from screens. The section and `help_article` belong to step 8 | Articles as files now, section and links in step 8 (B-18) |

## 6. Task against project specification and code

- **`PROJECT-SPECIFICATION.md` is out of date.** It says that `complaint-service` is a "domain model only" and lists submission and history as not built. Step 5 is built and committed (`89b97a1`). **The code is right.** Use the step 5 spec as baseline, and refresh the document before this step's own update.
- **New to the document:** everything staff do with complaints, moderation, reopening, return of complaints.
- **No duplication.** Reuse the transition rules, evidence upload, the list of own unattached files, and the portal's keeping of unfinished work after a session ends.
- **ARCHITECTURE 8 and 9 miss:** reading one complaint for staff, the read for a subscriber (D-5), and an event for a changed role or unit (D-2).
- **Locked criteria of step 5** say that a rejected complaint looks unknown on the public page. The recommendations keep that; D-5 adds a separate signed-in view.
- **Priority:** order, mark and filter can be built now, but no complaint becomes a priority before step 7.

## 7. Decisions needed

**D-1. One delivery or two?**
The step holds about as much as step 5 (80 criteria) plus a second application.
- A (recommended): two deliveries, each with its own approval and acceptance.
  - **6a, working with complaints:** list, card, filters, "Unrouted"; take, release, transfer, reject, close with evidence; return of complaints of blocked or changed staff; help articles for it.
  - **6b, moderation and reopening:** moderation list and decisions, hiding evidence, reopening, earlier evidence, subscriber's view of a rejected complaint, the small resident items, help article for moderation.
- B: everything at once. One approval, but a very large review.
- Consequence of A: after 6a texts are still hidden from the public. That is harmless, because nothing is released to residents before step 7.

**D-2. Who frees a complaint that got stuck?**
- A (recommended): it returns to the queue by itself when the executor is blocked **or loses that unit, the role or the city**. In addition the portal administrator can return any complaint in progress in the city, with a reason (illness, holiday). This adds a row to the role table: "Return to the queue: executor, own; portal admin, city", and extends STF-06.
- B: automatic return only. An illness still blocks the complaint, unless the administrator transfers it somewhere wrong.
- C: blocking only, as STF-06 says today. Complaints stay stuck.

**D-3. How does an unrouted complaint move on?**
- A (recommended): the administrator chooses "Send to a department". Category and district may stay the same; the system looks up the department again. If there is still none, it says so and nothing changes. LIF-08 gets this exception.
- B: complaints move by themselves as soon as a route is set up. Convenient, but routes are edited only from step 8. It can be added then.

**D-4. Who moderates, and how fast?**
Until then residents see only category, status and date, also in "similar complaints".
- A (recommended): the portal administrator, as A7 says. A list "Waiting for moderation", oldest first, shows how long each has waited. The working goal is **one working day**, written in the help article; the system does not enforce it. The city must name a person before launch.
- B: executors also approve when they take a complaint. Faster, but it gives a new right to many people and changes A7 and the role table.
- C: show the text of similar complaints before moderation. Helps comparison, but shows unchecked personal data and breaks PRV-02. Not advised.

**D-5. What does a subscriber see when the complaint was rejected?**
- A (recommended): signed in, they see the status, category, dates and the **reason** from the list, not the comment, which is written to the author. Everyone else still sees "does not exist or is not public".
- B: nothing, as now. The email of step 7 would then lead to an error page.

**D-6. May an executor reject or transfer a complaint that a colleague is working on?**
The role table says "own unit", so read literally, yes. The code allows it.
- A (recommended): a waiting complaint, any executor of the unit; one in progress, only the person who took it or the portal administrator. The role table gets this note.
- B: any executor of the unit at any time. Flexible when somebody is away, but work can be taken away unnoticed.
- Either way a rejection is final, and nobody watches the share of rejections before stage 2 (LIF-11).

## 8. Defaults (used unless you object)

**List and card**

| ID | Default |
|---|---|
| B-1 | The list opens with waiting and in-progress complaints. Filters: status, category, district, submission date from and to (the city's days), priority; also "mine" for executors and unit for the others. Filters stay in the page address |
| B-2 | Order: priority, then the oldest submission. The priority mark and filter are built now and work from step 7 |
| B-3 | "Unrouted" is a separate list for the portal administrator. Controllers and the platform administrator can read it, executors cannot |
| B-4 | The administrator can filter by unit, and a unit without active executors is marked if this is cheap to show; otherwise it is a known limit (G-4) |
| B-5 | Controllers (own city) and the platform administrator (all cities) read everything, also before moderation, and change nothing: no buttons, and the server refuses. Another unit's or city's complaint looks unknown. After a transfer the old unit no longer sees it. The platform administrator does not moderate, as the role table says |
| B-6 | Staff never see who the author is, only the complaint. The card shows what PRT-03 lists, plus number, status, unit, assignee and moderation state. Names of staff are for staff only |

**Actions**

| ID | Default |
|---|---|
| B-7 | The author reads the rejection reason and comment and the closing comment. The form says so above the field, and that personal data and names do not belong there. The transfer and return comments are for staff only. The public sees none of them |
| B-8 | Comments and reasons have at most 2000 characters. Required: rejection, transfer, return by an administrator, reopening. Optional: closing, own release |
| B-9 | Rejection and closing ask for confirmation. Rejection says that it cannot be undone |
| B-10 | Transfer only within the city, never **into** a disabled category or to a place without an active unit: refused with a clear message. A complaint already in a disabled category may keep it when only the district changes. The deadline stays |
| B-11 | After a transfer the new category name is shown everywhere. The address keeps its original district, because the object did not move; staff see the new district in the unit name. Old values stay in the log |
| B-12 | If somebody else was faster, the message says what happened and shows the current state; typed text is kept. Moderation never makes an executor's action fail (PRV-03) |
| B-13 | Closing needs all chosen files ready, at least one (G-5). The button is unavailable while a file is processed, with the reason shown. Uploading works from a phone |

**Reopening**

| ID | Default |
|---|---|
| B-14 | Evidence of every closing stays visible with its date, also after reopening; the author also sees each closing comment. The history list shows evidence only for closed complaints |
| B-15 | The own page shows until when reopening is possible. That moment is fixed at closing, so a later change of the setting does not break the promise. Text only, no new files, no limit on the number of times; it does not count towards the daily limit. Only the author, so not after deleting the account. The reason is seen by staff and the author |
| B-16 | It returns to the same unit's queue without an assignee, with a new deadline, also if the category is disabled. If the unit is inactive, its staff finish it or the administrator transfers it. Moderation is not repeated |

**Moderation, help, resident items**

| ID | Default |
|---|---|
| B-17 | One decision covers the text (show or hide) and each of the resident's files (show or hide). It is possible only when no file is being processed (G-2). It can be changed later, and each time is logged. Rejected complaints leave the moderation list. The text cannot be edited. Evidence is public at once; the administrator can hide or show each file, and if all are hidden the public page says so. The author always sees everything |
| B-18 | Help articles in `uk` and `en`: working with complaints (executor), viewing (controller), unrouted and returned complaints and moderation (portal administrator), reading (platform administrator). `staff-management` is updated: blocking or changing units returns complaints |
| B-19 | The public note for hidden or waiting text becomes "The description and files are not shown, or are waiting for moderation." It does not reveal which (G-6) |
| B-20 | In the history of an object the resident's own complaints are marked "Your complaint". The own page links to the object. For this the own answer needs the district (`OwnComplaintItem` has none) |
| B-21 | In a switched-off city staff finish existing complaints and authors can still reopen |

## 9. Documentation changes to approve

- Role table: return to the queue (D-2); note on complaints in progress (D-6).
- STF-06 (D-2), LIF-08 (D-3), HIS-07 (D-5), PRV-03 (controllers and administrators, B-5), PRV-04 (B-17), LIF-09 (B-15).
- ARCHITECTURE 8 and 9: missing reads and the event for a changed role or unit.

## 10. Risks to test first

1. Unmoderated text, a hidden file or an unseen file reaching the public (G-2, PRV-02, PRV-04).
2. An executor, controller or administrator acting outside role, unit or city, also just after a role change.
3. Closing without ready evidence, or evidence lost when the closing fails (LIF-06).
4. A complaint taken at the same moment as its executor is blocked: it must not stay with a blocked person.
5. Staff comments or names in public answers, events or service logs.

## 11. Lower-priority notes

- A "duplicate" rejection does not tell the author which complaint is the original. Staff can only write it in the comment.
- "Insufficient information" is the only way to ask the author something, and it is final: the resident must submit again, which counts towards the daily limit.
- Time spent unrouted counts towards the 14 days, because a transfer keeps the deadline.
- A portal session ends after 30 minutes without activity. A long video upload from the street must not lose the closing form.
- The success message promises an email that comes only with step 7: no release to residents before it.

## 12. Readiness

**MINOR QUESTIONS.** The goal is clear, most rules exist and are tested, and nothing requested duplicates existing functions. D-1 to D-6 must be answered before the specification: D-2, D-3, D-5 and D-6 change the wording of requirements or permissions, which only the product owner may do.
