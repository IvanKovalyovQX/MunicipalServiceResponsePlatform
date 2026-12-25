# Business analysis: stage1-complaints

**Verdict: MINOR QUESTIONS** (9 decisions, all with a recommendation; answers are needed before the criteria are written). **Tier: critical**: personal data in text and files, account deletion, permissions, a new service and database, public contracts and events.

## 1. Inputs reviewed

- `REQUIREMENTS.md`, `ARCHITECTURE.md`, `TESTING.md`, `README.md`, `app.md` in full.
- `docs/PROJECT-SPECIFICATION.md` sections 3.4 to 3.5 and 5 to 9, and the open points by search. It was updated for step 4 while I worked.
- `docs/specs/stage1-media/spec.md` in full; the catalog, sign-in and map specs by search; the human reviews of media and catalog.
- Code: all of `services/complaint-service/src/domain`; attach and release rules of `media-service`; catalog controller, schema and initial data; role change, block and account deletion in `identity-service`; event schemas and queues; notification event intake; session assertion; object window, return path and account texts.

**Not inspected:** the technical analyst's report; the `reviews/reconcile.*` files (blocked for this role, so decisions recorded only there may be missing here); portal screens in detail; CI. Nothing was run.

**State now.** `complaint-service` is a tested rule set only: submit, take, release, transfer, reject, close, reopen, overdue. It has no database, API or events. No screen mentions complaints.

## 2. Proposed boundary (decision D-1)

| Step 5 | Step 6 | Step 7 |
|---|---|---|
| **Part A, service.** Database, log, routing, settings, events out, consumers of `media.ready`, `media.failed`, `staff.blocked`, `citizen.deleted` | | |
| Resident API: submit, similar complaints, subscribe, own list, public history, complaint page, reopen | | |
| Staff **API** for one complaint: read, take, release, transfer, reject, close, moderate | Queue list with filters and order, "Unrouted" list, every portal screen, staff help articles | |
| Deadline calculated and stored (SLA-01, SLA-04, SLA-05) | Marking of priority complaints in the queue (SLA-03) | The 15-minute job that sets the priority (SLA-02) |
| Events published | | Emails NOT-01 to NOT-03, connecting the notification queue |
| **Part B, resident screens.** Form with upload, tabs of the object window, "My complaints", complaint page, reopening, deletion text | | |

Why the staff actions come now, without screens:

- A complaint may be closed only with evidence, and no script may bypass that (invariants 1 and 2). Without the real closing action nobody can produce a closed complaint, so HIS-02 to HIS-04 and reopening could not be accepted in this step.
- The rules are already written and tested; what is missing is the permission check and storage.
- Public visibility (PRV-02) depends on the moderator's decision.

Why the resident screens belong here: earlier specs assign the form, the tabs, AUTH-05 and CMP-08 to "the complaint submission step", and no later step names them. Parts A and B share one set of criteria but are built and reviewed one after the other, because together they are the largest step so far.

**Consequences to accept.** Until step 6, every new complaint stays "awaiting moderation" for the public unless a tester uses the API. Until step 7, the CMP-07 message promises an email that is not sent. Complaints submitted before step 7 get no emails afterwards. Do not release to residents between these steps.

## 3. Requirement quality

| Requirement | Assessment |
|---|---|
| CMP-01, CMP-07, CMP-08 | Clear, testable. What a guest sees in "My complaints" is not stated (DF-01) |
| CMP-02 | Ambiguous: does a file that fails later count as "at least one"? (G-1) |
| CMP-03, CMP-04 | Clear |
| CMP-05, CMP-06 | Ambiguous: what a similar complaint shows (C-2); no way to unsubscribe (G-6) |
| CMP-09 | Clear for a double click and a network retry. Not stated for changed content (DF-04) |
| CMP-10 | Clear on day and city. Which complaints count is not stated (DF-05) |
| HIS-01 | Conflicts with hidden objects and disabled cities (G-5) |
| HIS-02, HIS-03 | Clear, testable |
| HIS-04, LIF-09 | Ambiguous: is old evidence public while a complaint is reopened? (DF-08) |
| HIS-05, HIS-06, HIS-07 | Clear; HIS-07 conflicts with emails to subscribers (C-3) |
| PRV-01, PRV-03, PRV-05 | Clear |
| PRV-02, PRV-04, PRV-06 | Clear for description and files. Silent on comments and reasons (C-2) |
| PRV-07 | Conflicts with the unchangeable log (C-1) |
| LIF-01, LIF-03 to LIF-07 | Clear, in the domain |
| LIF-02 | Ambiguous: the way out of "Unrouted" is not described (G-2) |
| LIF-08 | Silent on disabled categories and on targets without a unit (G-3) |
| LIF-10 | Clear, but not fully in the domain (section 6) |
| SLA-01, SLA-04, SLA-05 | Clear, in the domain |
| STF-06 | Clear for blocking; silent on losing a unit or role (G-4) |
| ADM-07 | Clear for new complaints; silent on transfer (G-3) |
| AUTH-02, AUTH-05, ROLE-01 to ROLE-04 | Clear, testable now for the first time |
| NFR-01 to NFR-04, NFR-06 | Clear, testable |

## 4. Conflicts

| ID | Severity | Conflict | Evidence | Proposal |
|---|---|---|---|---|
| C-1 | **High** | After deletion, complaints "are no longer linked" to the person, but the log records "who" and may never be changed. If the log holds the resident's ID, it keeps linking all complaints of one person for ever | PRV-07; LIF-10; invariant 7; `LogEntry.actor` in `transitions.ts` holds `{type: RESIDENT, id}` | Never write the resident's ID into the log: it says "author". Staff IDs stay. D-5 |
| C-2 | **High** | The form shows similar complaints so that a resident can say "the same problem", but before moderation only category, status and date are public. The resident cannot tell whether it is the same problem. Requirements also do not say who sees rejection, closing, transfer and reopening texts | CMP-05; PRV-02; LIF-05, LIF-07 to LIF-09 | D-6 |
| C-3 | Medium | Subscribers are emailed about a rejection with a link to the complaint page, but rejected complaints are not public | NOT-03, NOT-06; HIS-07 | D-7 |

## 5. Gaps

| ID | Severity | Gap | Evidence | Proposal |
|---|---|---|---|---|
| G-1 | High | File states at submission and "all files fail" have no rule. The domain accepts any state, also `FAILED`; media refuses `UPLOADING` and `FAILED` | `submit.ts`; `decideAttach` in `media.ts`; ARCHITECTURE 7 leaves the second to this step | D-2 |
| G-2 | High | An unrouted complaint can get stuck. It leaves the queue only by transfer, and a transfer needs a **different** category or district. If both were right and only the route was missing, it cannot be sent on even after the route is added | LIF-02, LIF-08; `transfer` in `transitions.ts` | D-3 |
| G-3 | High | Transfer into a disabled category, or to a place without an active unit, is not forbidden. The domain checks neither | ADM-07; `transfer` accepts `unitId: null` | D-4 |
| G-4 | High | A complaint in progress is stuck when its executor loses the unit or role: only the assignee may release or close it. Only blocking publishes an event. The same happens when an executor is ill for weeks | STF-06; `requireAssignee`; `changeRole` in `staff-administration.ts` publishes nothing | D-8 |
| G-5 | Medium | What remains visible for an object that left the map, a disabled city or a renamed category? Today a hidden object shows only "no longer on the map", and categories of a disabled city answer 404 | HIS-01, ADM-05, ADM-07; `object-window.tsx`; catalog spec OI-01 leaves the category name to step 5 | D-9 |
| G-6 | Medium | A resident can subscribe to somebody's complaint but never unsubscribe. Deletion of a subscriber's account is not mentioned | CMP-06; ARCHITECTURE 8 has only `PUT` | Unsubscribing: D-7. Deletion: D-5 |
| G-7 | Medium | A session check stays valid for up to 60 seconds. A complaint sent in the moment of account deletion could be saved after the deletion was handled and stay linked for ever; a blocked executor could take a complaint in the same way | `assertion.ts` (60 s); media already remembers erased owners for 10 minutes | Fixed result, needs a criterion: whatever the order, no complaint stays linked to a deleted account or assigned to a blocked person |

## 6. Task against project specification and code

**Drift.** Project specification section 3.4 matches the domain code. The code is behind the requirements, which are right:

| Requirement | Domain code today |
|---|---|
| LIF-10: every action is logged | `submitComplaint` returns no log entry; there is no entry for moderation |
| PRV-04, PRV-06: moderation, hidden files | No such state or action |
| ARCHITECTURE 5: number, object snapshot, moderation status | Missing in `Complaint` |
| ADM-07 for transfers, file states at submission | Not checked (G-1, G-3) |

**Contract drift.** `ProblemCode` lacks six codes that ARCHITECTURE 8 lists: `EVIDENCE_REQUIRED`, `INVALID_TRANSITION`, `VERSION_CONFLICT`, `REOPEN_WINDOW_EXPIRED`, `DAILY_LIMIT_REACHED`, `CATEGORY_DISABLED`. For somebody else's file the domain says `FORBIDDEN`, media 404; recommendation: 404, so that existence is not revealed.

**New, not in the requirements.** "My unattached files" and the public size limits are decided but have no requirement ID. Proposed wording is in section 8.

**Overlap.** Nothing is built twice. To reuse: domain rules, media attach, release and links, object window, return path, Dialog, shared event relay.

**Ownership of the limits.** "Public city data" comes from `geo-service`, but the limits belong to `catalog-service`, which itself reads cities from `geo-service`. The decision stands; the technical side chooses the address. The business meaning: anyone can read the photo and video counts, the sizes and the daily complaint limit of a published city.

## 7. Decisions needed

**D-1. What belongs to this step?**
Recommended: the boundary of section 2: the service, the resident screens, and staff actions as an API without screens. Built in two parts.
Alternative: all staff actions in step 6. Step 5 is smaller, but closed complaints, evidence and reopening cannot be accepted until then.

**D-2. Files that are not ready.**
Recommended:
- Still uploading or failed: the complaint is not accepted. The form names the file and keeps everything else.
- Still being processed: accepted.
- Some or all files fail afterwards: the complaint stays valid and keeps its deadline. The author sees which file failed and why; staff see "file could not be processed". No files can be added later. Staff may reject for insufficient information, and the author may submit a new complaint.
Alternative: let the author add files later. Kinder, but a new action with its own limits, moderation and log.

**D-3. No department or unit can be found.**
Recommended: the complaint is accepted. The resident sees nothing unusual, and the deadline runs. It waits in "Unrouted" for the portal admin of the city. An inactive unit counts as "not found". The admin can transfer it, **also with the same category and district** once a route exists, or reject it.
If the same pair stays forbidden: such complaints can only be misfiled or rejected.

**D-4. Transfers.**
Recommended: a transfer into a disabled category is refused. A complaint already in a disabled category may keep it when only the district changes. A transfer to a place without an active unit is refused, so nobody can push work into "Unrouted". The target district must be active and in the same city.

**D-5. Account deletion.**
Recommended:
- Complaints stay with their text and files, and work continues. The link to the person is erased, and the log says "author" without an ID from the start.
- No more emails, and nobody can reopen these complaints.
- The person's subscriptions and unattached files are deleted.
- New dialog text:
  - EN: "Your data will be erased for good and you will be signed out on every device. Complaints you have submitted will stay, with their text and files, but will no longer be linked to you. Work on them will continue, but you will not get emails about them or be able to reopen them. This cannot be undone."
  - UK: «Ваші дані буде видалено назавжди, а на всіх пристроях буде виконано вихід. Подані вами звернення залишаться разом із текстом і файлами, але більше не будуть пов’язані з вами. Робота над ними триватиме, проте ви не отримуватимете листів про них і не зможете відкрити їх повторно. Скасувати це неможливо.»
- The text is the same for everybody, also without complaints.
Consequence: personal details that someone wrote into the description stay, unless the moderator hides them from the public. Staff still see them.

**D-6. Who sees what.**
Recommended:

| Item | Public | Author | Staff with access |
|---|---|---|---|
| Number, category, status, dates, object | Yes | Yes | Yes |
| Description and resident's files | After moderation, unless hidden | Always | Always |
| Evidence | At once, unless hidden | Always | Always |
| Closing comment, rejection reason and comment | No | Yes | Yes |
| Reopening reason | No | Yes | Yes |
| Transfer comment, names of staff | No | No | Yes |

Similar complaints show exactly the public column, so an unmoderated one shows its number, status and date. The resident may always submit an own complaint instead.
Alternative: show the text of similar complaints before moderation. More useful, but it breaks PRV-02.

**D-7. Subscribers.**
Recommended: they can unsubscribe on the complaint page. A signed-in subscriber can open a rejected complaint and sees the public column plus the reason, not the comment. For everyone else except the author and staff with access it does not exist. "My complaints" lists only own complaints. The button is not offered on an own complaint, and only active complaints can be joined.
Alternative: no unsubscribing. Unwanted emails could then be stopped only by deleting the account.

**D-8. Complaints of an executor who can no longer work on them.**
Recommended: they return to the queue not only on blocking, but also when the person loses that unit or the executor role. In addition, a portal admin can return any complaint in progress in their city to the queue. This adds one right to the role table.
Alternative: blocking only. The admin would have to reject the complaint or transfer it somewhere wrong.

**D-9. Old complaints when the city changes.**
Recommended:
- The complaint keeps the address and category name it had at submission; a transfer updates the category name.
- An object no longer on the map: its history and complaints stay readable, new complaints are refused.
- A disabled city: public pages disappear, as today. Authors still see their complaints, staff finish them, and no new ones are accepted.

## 8. Defaults (used unless you object)

| ID | Default |
|---|---|
| DF-01 | A guest sees "Sign in" in the "My complaints" tab. After signing in through "Submit a complaint", the form for the same object opens |
| DF-02 | The form offers only enabled categories, with examples. If one is disabled meanwhile, submission is refused and the text and files are kept |
| DF-03 | City and district come from the object, never from the browser |
| DF-04 | A repeat of the same open form returns the first complaint. The same key with different content is refused. A refused attempt can be corrected and sent again |
| DF-05 | Daily limit: every accepted complaint counts, also one rejected later; repeats, refusals and subscriptions do not. Simultaneous submissions cannot exceed it. The message says when the next one is possible |
| DF-06 | Catalog, map or file service unavailable: submission fails with a clear message, nothing is saved, text and files stay in the form. Broker or email down: submission works (NFR-06) |
| DF-07 | The number is short, readable, unique on the whole platform and never reused |
| DF-08 | Evidence of every closure stays visible on the complaint page, also after reopening. The history list shows evidence only for closed complaints, from the last closure |
| DF-09 | Moderation: waiting or decided. A decision covers the text and each file, can be changed later and is logged each time. Reopening does not reset it |
| DF-10 | Reopening keeps the unit, also in a disabled category. If that unit is inactive, its staff finish the complaint |
| DF-11 | "My unattached files" lists all own files in every state with preview, reason and expiry. The form offers those of the same city; others can only be removed. Executors have the same through the API |
| DF-12 | Similar complaints appear when a category is chosen, newest first. They never block submission |
| DF-13 | A controller reads everything in the city and changes nothing. An executor of another unit gets 404 |
| DF-14 | Texts for statuses, errors and empty states are proposed in `uk` and `en` in the specification for approval |

**Proposed requirement wording**

- **CMP-02**, add: "A file still being processed is accepted; one still uploading or failed is not. If files fail later, the complaint stays valid and its author sees this."
- **CMP-06**, add: "The resident can unsubscribe."
- **CMP-11**, new: "The form shows the city's file limits. A resident can see and remove own files that are not attached to a complaint."
- **LIF-02**, add: "The admin transfers it, also with an unchanged category and district once a route exists, or rejects it."
- **LIF-08**, add: "The target must have an active unit, and a newly chosen category must be enabled."
- **STF-06**, add: "The same happens to complaints of a unit that the staff member loses. A portal admin can return any complaint in progress in the city to the queue."
- **HIS-07**, add: "Subscribers can open the page of a rejected complaint and see the reason."
- **PRV-07**, add: "Subscriptions are deleted. The log never contains the author's identity."
- Role table: "Return to the queue": executor (own complaint), portal admin (city).

## 9. Lower-priority notes

- **Queues first.** The queues for blocked staff, deleted accounts and file results must exist before the first complaint is accepted; events without a queue are lost (project specification 7).
- **Do not connect emails early.** `notification-service` treats an unknown event as broken and moves it to the dead-letter queue. Complaint events must not reach it before step 7.
- **Stage 2 statistics** are planned from events, but nothing stores the events of stage 1. The complaint log must be complete enough to rebuild them.
- An executor may reject or transfer a colleague's complaint in progress in the same unit. The role table allows it ("own unit"); it is logged.
- The role table has no row for "I have the same problem". Read as: residents only.
- A resident's complaint and files are kept without a time limit, also when rejected as spam. Retention and consent text are open before launch (README).
- The interface calls a complaint «звернення», which is also the legal term for a citizen appeal. README already asks for a lawyer's answer; changing the word later touches many texts.
- A hint by the description, "Do not include personal data", would be cheap and useful. Not in the requirements.

## 10. Top risks to test

1. Author data or unmoderated text leaking through history, similar complaints, the page, errors, events or logs (PRV-01, PRV-02).
2. Closing without ready evidence, or with reused evidence, by any route (LIF-05, LIF-06).
3. A complaint linked to a deleted account or stuck with a blocked executor, whatever the order of events (G-7).
4. Files lost or kept for ever when submission fails halfway; duplicates on retry (CMP-09, media release rule).
5. Access across units and cities (ROLE-02, API-06, API-07).

## 11. Readiness

**MINOR QUESTIONS.** The goal is clear, the rules mostly exist, and nothing contradicts what is built. D-1 to D-9 must be answered first: D-1 sets the scope, D-5 to D-7 concern personal data, and D-8 changes the role table.
