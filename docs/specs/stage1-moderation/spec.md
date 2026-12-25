# Spec: stage1-moderation (delivery 6b)

Stage 1, step 6, second delivery: moderation, reopening and the remaining resident items. Tier: critical (publication of personal data, a new permission, public contracts, a data migration, a race with account deletion).

Sources, in order of authority: `docs/app-core/REQUIREMENTS.md` with the changes of section 3.3, the invariants in `docs/app-core/app.md`, `ARCHITECTURE.md`; `reviews/reconcile.stage1-moderation.md` (seven decisions agreed on 2026-12-25); the decisions D-01 to D-10 of `docs/specs/stage1-queue/spec.md`; the defaults of `reviews/ba-business.stage1-moderation.md` (DF-n), `reviews/ba-technical.stage1-moderation.md` (MT-n, C-n) and `reviews/ba-business.stage1-queue.md` (B-n); the risk review (R-n); `TESTING.md`, `docs/PROJECT-SPECIFICATION.md`, the specs and locked criteria of steps 5 and 6a, and the code.

## 1. Goal and user value

The portal admin of a city decides what of a resident's complaint everybody may see, so that reports can be published without exposing people. A resident can reopen a complaint that was closed but not solved. Residents see what they were missing: earlier evidence, what is hidden from the public, the outcome of a rejected complaint that they follow, and their own complaints in the history of an object. Nothing that nobody has decided on becomes public, and moderation never stands in the way of the work.

## 2. Scope

### 2.1 In scope

One approval and one acceptance; built and reviewed in two parts, A first.

- **Part A, service:** contracts and the event; the list "Waiting for moderation" and decisions; hiding and showing evidence; reopening; evidence of every round; the subscriber's read of a rejected complaint; gateway, migration, permission matrix, fault and load tests.
- **Part B, screens:** the portal section "Moderation", the decision form on the card, history and marks; the resident's own page (reopening, marks, earlier evidence, link to the object), public page and history (notes, earlier evidence, "Your complaint"), the subscriber view; shared components in `packages/ui` with stories; texts and help in `uk` and `en`.
- Requirements: PRV-01 to PRV-04, PRV-06, PRV-07, HIS-02, HIS-04, HIS-05, HIS-07, LIF-09, LIF-10, SLA-04, SLA-05, ADM-07, ADM-08, ROLE-01, ROLE-02, DOC-02, DOC-03, DOC-05, NFR-01 to NFR-04, NFR-06, invariants 1 to 9.

### 2.2 Out of scope

| What | Where |
|---|---|
| Emails NOT-01 to NOT-03, also about a reopening or new evidence | 7 |
| Priority calculation, the overdue job, the 14-day rule (reopening starts a new deadline as the domain already does) | 7 |
| The admin panel; the "Help" section, search and links from screens (DOC-01, DOC-04) | 8 |
| Editing a resident's text or files; a reason for hiding shown to the author or the public | Not planned |
| Telling the portal admin about new evidence; enforcing the goal of moderating within one working day | Not planned (DF-6, DF-20) |
| Consumers of `complaint.reopened.v1`, the figure "Reopened, %" | Stage 2 |

**Release.** Nothing is released to residents before step 7.

### 2.3 Stand-ins

| Not built | Stand-in |
|---|---|
| Admin panel | Tests change categories, routes and settings by SQL in `catalog` |
| Time | The test entry point of `complaint-service` with a settable clock (step 5) |
| A closing made before this delivery | A real upgrade, or SQL that empties `reopen_until` |
| Network faults | The fault proxy of `packages/test-kit` |

## 3. Decisions

### 3.1 Human decisions

D-01 to D-10 of `stage1-queue` still hold. In particular: D-05 (a signed-in subscriber of a rejected complaint sees status, category, dates and reason), D-06 (moderation by the portal admin, per text and per file), D-07 (earlier evidence stays public after reopening), D-09 (an old link to a hidden file may work for 10 more minutes), D-10 (comments at most 1000 characters).

Agreed on 2026-12-25 for this delivery:

| ID | Decision |
|---|---|
| D-11 (Q-1) | A complaint that was resolved, reopened and then rejected leaves the public pages completely, earlier evidence included (HIS-07). Author and staff keep everything |
| D-12 (Q-2) | The own page tells the author what is hidden: "Not shown to the public", without a reason |
| D-13 (Q-3) | Hiding evidence needs a short comment for staff (1 to 1000 characters), kept in the log. Hiding a resident's text or file needs none |
| D-14 (Q-4) | The general sentence of B-19 only when neither text nor files are shown; otherwise separate short notes for a hidden description, some hidden files, some hidden evidence, all evidence hidden. Never the reason. (4.6 adds a note for the case that all files but not the text are hidden) |
| D-15 (Q-5) | A reopened complaint always returns to the unit that closed it, also if that unit is inactive (B-16 wins over T-10); the admin can transfer it |
| D-16 (Q-6) | Reopening sends the version that the author saw; a repeat answers success, an old request cannot undo a later closing |
| D-17 (Q-7) | The defaults DF-1 to DF-20 of the business analysis and MT-1 to MT-9 of the technical one, as far as they agree with D-11 to D-16 |

### 3.2 Defaults

The DF and MT defaults are written into section 4.

**From the risk review, for approval with the specification:**

| ID | Default |
|---|---|
| R-1 | `media-service` accepts at most 100 IDs per links call and the number of closings is unlimited. `complaint-service` asks in batches within the existing time budget, so a complaint with more than 100 files still shows them |
| R-2 | Showing hidden evidence again needs no comment; only hiding does (D-13). Both are logged |
| R-3 | A rejected complaint is not public at all, so its own page marks no single text or file "Not shown to the public". The marks appear only while the complaint can be public |
| R-4 | The form for hiding evidence warns, like the reopening form, that the comment is kept permanently and must hold no personal data |

**Added while writing this spec (W), please review at approval:**

| ID | Default |
|---|---|
| W-01 | A decision that would change nothing, sent with the present `moderationVersion`, answers 200, logs nothing and does not raise it |
| W-02 | A comment in a decision that hides no evidence is refused (400), not ignored |
| W-03 | The decision form is unavailable while the links of the files cannot be made, so that nothing is shown unseen |
| W-04 | If one batch of links fails, the answer is as when `media-service` is down (`filesUnavailable`) |
| W-05 | Earlier rounds are listed newest first. A round whose evidence is all hidden is not listed publicly |
| W-06 | "Reopened" is shown while a reopened complaint is waiting or in progress |
| W-07 | The waiting time is shown in full hours below 48 hours, then in full days |
| W-08 | Unsent choices, comment and reopening reason are kept in the page's memory as in 6a (never in browser storage) |

### 3.3 Document changes (for approval; not applied before it)

**`REQUIREMENTS.md`.** Replace these five:

> - **HIS-04.** Resolved complaints show their evidence, except files hidden by the portal admin.
> - **HIS-07.** Rejected complaints are not visible in the public history or on the public complaint page, also when they were resolved before. A signed-in subscriber sees the status, category, dates and the reason from the list, but not the comment, text, files or evidence.
> - **PRV-04.** The portal admin decides for the text and for each of the resident's files whether the public sees it. A decision is possible once no file is being processed, can be changed later unless the complaint is rejected, and is logged each time. The text cannot be edited. The author and staff always see everything, and the author sees what is hidden from the public. The public page says what is not shown, never why.
> - **PRV-06.** The executor's evidence is published immediately. The portal admin can hide a file from the public, with a comment for staff, and show it again. The complaint stays closed, and the public page says that evidence is not shown. The author and staff can still see it.
> - **LIF-09.** The author can reopen a closed complaint by giving a reason, within 7 days (7 × 24 hours) after closing (A6). The end is fixed at closing and shown to the author; a later change of the setting does not move it. The complaint returns to the queue of the same unit without an assignee, also if that unit is inactive or its category is disabled. The number of reopenings is not limited. The reason is seen by the author and staff. Evidence of earlier closings stays public on the complaint page unless it is hidden or the complaint is rejected.

**`ARCHITECTURE.md`.**

Section 5, `complaint-service`: add `moderation_version` and `reopen_until?` to `complaint`.

Section 8, resident table, add:

> | GET | `/me/followed-complaints/{id}` | A rejected complaint that the resident follows |

Portal table: add, and change the purpose of `/moderation`:

> | GET | `/staff/moderation` | Complaints waiting for moderation |
> | POST | `/staff/complaints/{id}/moderation` | Decide what the public sees |

General rules, add: "A repeat of a saved moderation decision or reopening answers success and changes nothing. Reopening requires `version`, a decision requires `moderationVersion`."

Error table, replace the line of `REOPEN_WINDOW_EXPIRED`:

> | `REOPEN_WINDOW_EXPIRED` | 409 | The time for reopening has ended |

Section 9, add:

> `complaint.reopened.v1` holds `complaintId`, `cityId`, `districtId`, `categoryId`, `unitId`, `version`, `resolutionNo`, `closedAt` (of the closing that was undone), `slaStartedAt` and `dueAt`. Moderation publishes no event.

**`TESTING.md`.**

Section 2, boundary values, replace the line of the reopening window:

> | 7-day reopening window | 1 s before the end stored at closing, exactly the end (still allowed), 1 s after; a setting changed after closing; a closing without a stored end |

Section 4, required scenarios, add:

> | API-22 | Nothing that the portal admin has not decided on is public; hidden text and files are in no public answer | PRV-02, PRV-04, PRV-06 |
> | API-23 | A subscriber sees only status, category, dates and reason of a rejected complaint; a guest cannot tell it from an unknown one | HIS-07, PRV-01 |

Permission matrix, add: "Resident routes of a rejected complaint also have the target 'followed and rejected'."

Section 5, add:

> | Moderation | Waiting list: loading, empty, processing. Decision: nothing chosen, processing, hiding evidence, somebody was faster |

### 3.4 Earlier specification text that this delivery supersedes

The older files are not edited.

| Earlier text | New rule |
|---|---|
| Step 5 spec 4.8: public fields, and "Never ... moderation state" | Public answers may also hold `notShown` and `earlierEvidence` (4.6). Both are absent unless something is hidden by a decision or an earlier closing has visible evidence |
| Step 5 spec 4.8, table of moderation states | Extended: files and evidence of every round, notes (4.5, 4.6). The table itself stays true |
| Step 5 spec 4.8 and 4.11: one sentence for hidden text | It stays for a waiting complaint only; hidden content has the notes of D-14 (open item OI-01) |
| Step 5 spec 4.10: not-found state of the public page | A signed-in subscriber of a rejected complaint sees it (4.8); guests get one more sentence |
| Step 5 spec 2.2: reopening keeps the unit (DF-10 of step 5) | Confirmed by D-15 |
| Code and test `visibility.spec.ts:57`, "HIS-04: only a closed complaint has evidence" | D-07: evidence of earlier closings stays. The test changes because of D-07, not to get green |
| 6a spec 1 "Release": text and files stay hidden until 6b | Ends with this delivery |
| 6a spec 4.4 (repeats) | Extended to decisions and reopening, with their own keys (4.3, 4.4) |
| 6a spec 4.5 and 4.6 | Item and card gain `reopened`; the card gains `moderationVersion`, `canModerate`, file IDs and `isHidden`, `earlierEvidence`. `actions` is unchanged |
| 6a spec 4.8, sections | "Moderation" for the portal admin |
| `ba-business.stage1-queue.md` T-10: unrouted if no rule gives a unit; no version at reopening | D-15, D-16 |
| `ARCHITECTURE.md` section 8: "More than 7 days have passed" | The end stored at closing (3.3) |

### 3.5 Locked criteria checked

| Locked criterion | Why it stays true |
|---|---|
| Step 5 AC-29 (only the fields of 4.8, identical for all) | The new public fields are absent for a waiting complaint with nothing hidden and no earlier closing |
| Step 5 AC-30 (table of states) | Description, files and evidence appear as before |
| Step 5 AC-31, AC-71 (rejected: 404, same not-found text) | The public routes do not change; the subscriber view has its own route, and AC-71 names no subscriber of the rejected complaint. The guest sentence is added for unknown and rejected alike |
| Step 5 AC-58, AC-73 (hidden-text note, texts of 4.11) | The waiting sentence is unchanged (OI-01, OI-02) |
| 6a AC-11, AC-53 (`actions` and action buttons of each role) | Moderation is not an action: it is its own field and section |
| 6a AC-NFR-02 (who sees staff names and comments) | No new public or resident field holds them; a subscriber gets the reason name only |

## 4. Functional behaviour

### 4.1 Roles and permissions

| Route | Guest | Resident | Staff session: executor, controller, platform admin | Portal admin |
|---|---|---|---|---|
| `GET /staff/moderation` | 401 | 401 | 403 | Own city |
| `POST /staff/complaints/{id}/moderation` | 401 | 401 | 403 | Own city; other city or unknown 404 |
| `POST /complaints/{id}/reopen` | 401 | Author; anybody else 404 | 401 | 401 |
| `GET /me/followed-complaints/{id}` | 401 | Subscriber of a rejected complaint; anything else 404 | 401 | 401 |

As in 6a: a role that may never use a route gets 403 before any complaint is looked up; unsafe methods need an allowed `Origin` and `x-msrp-csrf: 1`; gateway and service both check; no staff answer identifies the author. All portal roles see the moderation state and the log of decisions on cards in their scope.

### 4.2 What each viewer sees

Complaint `OPEN`, `IN_PROGRESS` or `CLOSED`:

| State | Guest, resident, subscriber | Author | Staff in scope |
|---|---|---|---|
| Waiting for moderation | Category, status, dates; evidence unless hidden | Everything | Everything |
| Text shown, all files shown | Also text and ready files | Everything | Everything |
| Text or a file hidden | The rest, and a note | Everything, hidden parts marked | Everything, hidden parts marked |
| Evidence hidden | The rest, and a note; status stays "Resolved" | Everything, marked | Everything, marked |
| Reopened | Status "Waiting" or "In progress"; earlier evidence with dates on the complaint page | Also earlier closing comments and the own reasons | Also the reasons; evidence of every round |

Complaint `REJECTED` (also after a closing, D-11): guests and other residents get "does not exist or is not public"; a signed-in subscriber gets status, category, submission and rejection dates and the reason name; author and staff keep everything.

The public answers are byte-identical for every viewer. They never hold author, number, unit, assignee, deadline, priority, moderation state, version, comment, rejection or reopening reason.

### 4.3 Moderation

**Waiting list** `GET /staff/moderation`: the complaints of the admin's city with moderation `PENDING` and status `OPEN`, `IN_PROGRESS` or `CLOSED`, also unrouted ones, oldest submission first, then ID. Only `limit` (1 to 100, default 50) and `cursor`; the cursor is bound to the caller; anything else is 400. Item: `id`, `number`, `status`, `category`, `object`, `districtId`, `createdAt`, `timeZone`, `filesProcessing`.

**Decision** `POST /staff/complaints/{id}/moderation`, closed body `{moderationVersion, text?, files?, comment?}`: `text` is `SHOW` or `HIDE`; `files` is a list of `{id, hidden}` of the resident's ready files and of ready evidence of any round; at least one of `text` and `files` is given. Success 200 `{id, moderationVersion}`.

- While the complaint waits, a request that names the text or a resident's file must name the text **and every ready file of the resident** (DF-2). A failed file is not named and does not block.
- While any file of the resident is processing, a request that names the text or a resident's file is refused (DF-3). Processing ends as ready or failed within 24 hours.
- A request with evidence only is possible at any time, also while the text waits or a file is processing; the complaint keeps waiting.
- Later requests name only what changes. A decision never returns to waiting (MT-3).
- `comment` is required when some evidence goes from shown to hidden (trimmed, 1 to 1000 code points, no U+0000 or lone surrogate) and is refused otherwise (D-13, R-2, W-02).
- Allowed in `OPEN`, `IN_PROGRESS` and `CLOSED`; a rejected complaint leaves the list and cannot be moderated.
- Reopening does not restart moderation (DF-8). Switched-off cities are moderated as usual.
- Hiding never deletes or detaches a file. A closed complaint stays closed with its evidence.
- After hiding, no new public link is made; a link made before works for at most 10 more minutes (D-09).

**Order of checks** (first failure answers):

1. Staff session (401); role portal admin (403).
2. Input (400).
3. Repeat (below): 200.
4. Under the lock of the staff member and then of the complaint row: access revision (403); city (404); `moderationVersion` (409 `VERSION_CONFLICT`); status (409 `INVALID_TRANSITION`).
5. Rules:

| Rule | Answer |
|---|---|
| Text or a resident's file named while a resident's file is processing (checked first) | 409 `CONFLICT`, `files`, `FILE_PROCESSING` |
| A named file is not a ready file of this complaint (unknown, failed, another complaint), or is named twice | 400 `VALIDATION_FAILED`, `files[i]` |
| First decision on the resident's content that leaves out the text or a ready file | 400 on `text` or `files` |
| Evidence newly hidden without a comment, or a comment when none is newly hidden | 400 on `comment` |

**Independence.** A decision has its own version. It changes no status, deadline, assignee or complaint `version`, writes only the moderation state, its version, the hidden flags and one log entry, and publishes no event. So it never makes a staff action or a reopening fail, and staff actions never overwrite a decision.

**Repeats and two admins (MT-1, MT-2).** A request is a repeat when the log has a `moderate` entry of this person that produced `moderationVersion` + 1 with the same content (text choice, set of files with values, trimmed comment): 200 with that version, nothing changes. Any other request with an old `moderationVersion` is 409.

**Log (DF-5, LIF-10).** One entry `moderate` per saved decision: time, the admin, for the text and each changed file the value before and after, the comment. Never the text of the complaint. Its payload holds the produced `moderationVersion` and **no key `version`**, so that the repeat lookup of 6a cannot find it (C-5). Entries are never changed or deleted.

### 4.4 Reopening

`POST /complaints/{id}/reopen`, closed body `{version, reason}`. Success 200 `{id, status, version}`.

**End of the window (DF-9, DF-10, MT-6).** At closing, `reopen_until` = closing time + the city's `reopen_window_hours` at that moment. A later change of the setting does not move it. The last instant is included. A closing made before this delivery has no stored end: the present setting is used when reopening is asked for. No constant replaces a setting (invariant 9).

**Effect.** `OPEN`; the unit stays the one that closed it, also if inactive (D-15); no assignee; new deadline = now + the present `resolution_hours` (SLA-04); no priority; closing time, stored end and closing comment leave the complaint (they stay in the log); `version` + 1; the number of closings, moderation and subscribers stay; a disabled category or switched-off city does not matter (B-16, B-21). In the queue the complaint stands by its first submission date (DF-14). One log entry `reopen` (actor resident, no ID, the reason) and one `complaint.reopened.v1` in the same transaction. The number of reopenings is not limited; it does not count towards the daily limit (B-15). No new files (B-15).

**Reason:** trimmed, 1 to 1000 code points, no U+0000 or lone surrogate. Seen by the author and staff in scope; never by the public or subscribers; never in an event or a service log.

**Order** (first failure answers):

1. Resident session (401); input (400).
2. The caller is the author, otherwise 404 as for an unknown ID.
3. Repeat: the log has a `reopen` that produced `version` + 1 with the same trimmed reason: 200 as that action left it. Decided also after the window, after a later take or closing, and while the catalog is down; looked up again under the lock before any refusal.
4. Settings from the catalog (unavailable or missing: 502 `UPSTREAM_UNAVAILABLE`, nothing changes).
5. In one transaction, under the resident lock and then the complaint row: account erased (401); `version` (409 `VERSION_CONFLICT`); status `CLOSED` (409 `INVALID_TRANSITION`); window (409 `REOPEN_WINDOW_EXPIRED`).

Somebody else's complaint, a deleted author's and an unknown one are not found (DF-13). No call to another service is made inside a transaction.

**After reopening** the complaint is taken, transferred, rejected and closed as usual. A new closing needs new evidence: files of an earlier round stay attached to that round. Rejection after reopening removes everything from the public (D-11).

### 4.5 Evidence of every round and links

- Every closing keeps its evidence under its number. Public page, own page and card give the current closing's `evidence` as before and `earlierEvidence` with the date of each earlier closing (D-07), newest first. For an active or rejected complaint every closing is "earlier".
- Public: ready, not hidden files only; a round with none is not listed (W-05). Own page: all files, with the closing comment, the reopening date and reason of each round. Card: all files with IDs and hidden flags, and the closing comment of each round.
- The history list counts and shows evidence only for resolved complaints and only of the current closing (DF-19); earlier rounds are on the complaint page.
- More than 100 files in one answer are linked in batches of at most 100 within the existing time budget (R-1); if a batch fails, the answer has no links and `filesUnavailable` (W-04).

### 4.6 Public notes (D-14)

`notShown?: {content?, evidence?}` in the public page, history items and similar complaints. Absent when no decision has hidden anything.

| Value | When | Note |
|---|---|---|
| `content: ALL` | Decided; the text is hidden and no resident file is public | The sentence of B-19, alone |
| `content: DESCRIPTION` | Text hidden, resident files public, none hidden | The description is not shown. |
| `content: FILES` | Text shown, some resident files hidden, some public | Some files are not shown. |
| `content: ALL_FILES` | Text shown, no resident file public because of a decision | The files are not shown. |
| `content: DESCRIPTION_AND_FILES` | Text hidden, some files hidden, some public | Both short notes |
| `evidence: SOME` | Some ready evidence of any round hidden, some public | Some evidence is not shown. |
| `evidence: ALL` | Ready evidence exists and all of it is hidden | The evidence is not shown. |

A waiting complaint has no `content` value and keeps the sentence of step 5 (OI-01). No note gives a reason. Similar complaints show only the content note.

### 4.7 Author's reads

`GET /me/complaints/{id}` gains: `version`; `objectId` and `districtId` (absent while the city is switched off, DF-18); `reopenUntil?` (closed with a stored end); `canReopen` (closed, and no stored end or the end not passed, judged by the server's clock); `earlierEvidence`; `descriptionHidden?` and `isHidden?` on files and evidence. The last two appear only where a decision hid something, never while merely waiting and never on a rejected complaint (D-12, R-3).

### 4.8 Subscriber view (D-05, DF-15, MT-8)

`GET /me/followed-complaints/{id}` with its own closed schema, exactly `{id, status, category, createdAt, rejectedAt, timeZone, reason: {name}}`; `rejectedAt` comes from the log. Never the comment, text, files, evidence, number or object data beyond these. 404, identical to an unknown ID, unless the caller follows the complaint, it is rejected and its city is published. Unsubscribing uses the existing route; afterwards the answer is 404. The public page and `GET .../subscription` stay 404 for everybody.

### 4.9 Screens (part B)

**Portal.** Section "Moderation" at `/moderation`, portal admin only; the sign-in return path accepts it. Others are told the section is not available.

| Screen | Behaviour |
|---|---|
| Waiting list | Loading, empty, error with retry, "Show more", "Refresh"; each entry: number (link), category, object, status, submitted, how long it has waited (W-07), and a mark while files are processing |
| Card, section "What the public sees" | Only for the portal admin of a complaint that is not rejected. For the text and each ready file of the resident and each evidence file of every round: "Show" or "Hide". Nothing is preselected for content still waiting; decided content shows its present value. "Show everything" sets all available choices to "Show" without saving. "Save decision" |
| While a file is processing | The choices for text and resident files are unavailable with the reason; evidence stays available |
| Hiding evidence | A comment field appears when an evidence file changes from shown to hidden, with the hint that only staff see it, it cannot be deleted later and must hold no personal data (R-4) |
| Hint at hidden files | An already opened link may work for 10 more minutes (DF-7) |
| Card for every role | Hidden text and files are marked "Hidden"; history lists decisions and reopenings with the reason; earlier evidence per closing; "Reopened" on card and list |

A missing choice or comment is an error at its field and nothing is sent. After success the card is read again and the result is announced. `VERSION_CONFLICT`: a message, the card is read again, the admin's choices and comment stay. Unknown outcome: message, input stays, sending again is safe. Files without links: the form is unavailable (W-03). Unsent input is kept as in 6a (W-08). Focus, announcements and 360 px follow 6a spec 4.8.

**Resident.**

| Screen | Behaviour |
|---|---|
| Own page, closed | "You can reopen this until {date, time}", city time zone, rounded down to the minute; button "Reopen". A closing without a stored end has the button and no date |
| Own page, after the end | No button; "The time for reopening ended on {date}." |
| Reopening form | Opens in the page: reason with hint (staff read it, kept permanently, no personal data) and counter, "Send", "Cancel". While sending the button is busy. Refusal or unknown outcome keeps the typed text; after an expired window a clear message |
| Own page | Marks "Not shown to the public"; earlier evidence with date, closing comment and own reason; link to the object on the map (a hidden object says it is no longer on the map; switched-off city: no link) |
| Public page, history, similar | Notes of 4.6; earlier evidence with dates on the page only |
| History of an object | The resident's own complaints are marked "Your complaint" and lead to the own page; the browser marks them from `/me/complaints?objectId=` (all pages), the public answer does not change |
| Public address of a rejected complaint | Signed-in subscriber: the view of 4.8 with "Unsubscribe" and the warning that the page will then not open. Guest: the not-found text plus "If you follow this complaint, sign in." linking to sign-in and back, also for unknown addresses. Other residents: the not-found text |

### 4.10 Interface texts (for approval)

New texts live in the namespaces `moderation`, `reopening` and `visibility` of `packages/i18n`, with a new row in `complaint-texts.spec.ts` for this table. Reused and not repeated here: statuses, "Resolved {{date}}", "Submitted {{date}}", "Comment", "Evidence", "Photos and video", "Description", "Photo {{number}} of {{total}}", "Video", "Moderation", "Waiting for moderation", "Your complaint", "Reason for rejection: {{reason}}", "Unsubscribe", "Cancel", "Retry", "Refresh", "Show more", "Sending…", the staff comment hint and the too-long comment error, "This complaint has changed…", not-found, sign-in and network errors, and the sentence for a waiting complaint. No native reader has checked the Ukrainian texts.

| Use | English | Українська |
|---|---|---|
| Public, nothing shown (B-19) | The description and files are not shown, or are waiting for moderation. | Опис і файли не показуються або очікують на модерацію. |
| Public notes | The description is not shown.; Some files are not shown.; The files are not shown.; Some evidence is not shown.; The evidence is not shown. | Опис не показується.; Частина файлів не показується.; Файли не показуються.; Частина доказів виконання не показується.; Докази виконання не показуються. |
| Author's mark | Not shown to the public | Не показується публічно |
| Earlier rounds | Earlier evidence | Попередні докази виконання |
| Subscriber | Rejected {{date}}; After you unsubscribe you will not be able to open this page. | Відхилено {{date}}; Якщо ви припините стежити, то більше не зможете відкрити цю сторінку. |
| Guest on a missing page | If you follow this complaint, sign in. | Якщо ви стежите за цим зверненням, увійдіть. |
| Reopen: button, window | Reopen; You can reopen this until {{date}}; The time for reopening ended on {{date}}. | Відкрити повторно; Ви можете повторно відкрити звернення до {{date}}; Строк для повторного відкриття минув {{date}}. |
| Reopen: form | Reason for reopening; Staff will read this. It cannot be deleted later, so do not include personal data. At most 1000 characters. | Причина повторного відкриття; Це прочитають працівники. Видалити текст згодом неможливо, тому не вказуйте персональних даних. Щонайбільше 1000 символів. |
| Reopen: field errors | Write why you are reopening the complaint.; The reason is longer than 1000 characters. | Напишіть, чому ви повторно відкриваєте звернення.; Причина довша за 1000 символів. |
| Reopen: results | Your complaint has been reopened.; The time for reopening this complaint has ended. | Ваше звернення відкрито повторно.; Строк для повторного відкриття цього звернення минув. |
| Reopen: failures | We could not confirm that this was saved. Your text is kept. Try again.; The complaint was not reopened. Your text is kept. Try again a little later. | Не вдалося підтвердити, що зміни збережено. Ваш текст збережено у формі. Спробуйте ще раз.; Звернення не відкрито повторно. Ваш текст збережено. Спробуйте трохи пізніше. |
| Reopened marks | Reopened; Reopened {{date}}; Reopened by the resident | Відкрито повторно; Повторно відкрито {{date}}; Повторно відкрито мешканцем |
| Waiting list | The description and files of these complaints are hidden until you decide.; No complaints are waiting for moderation.; Files are still being processed | Опис і файли цих звернень приховані, доки ви не ухвалите рішення.; Немає звернень, які очікують на модерацію.; Файли ще обробляються |
| Waiting time | Waiting: {{number}} h; Waiting: {{number}} d | Очікує: {{number}} год; Очікує: {{number}} дн. |
| Decision form | What the public sees; Show; Hide; Show everything; Save decision | Що бачать усі; Показувати; Приховати; Показувати все; Зберегти рішення |
| States | Shown; Hidden; Not decided | Показано; Приховано; Без рішення |
| Processing | A decision about the description and files is possible when every file has been processed. | Рішення щодо опису та файлів можливе, коли всі файли оброблено. |
| Hiding evidence | Comment on hiding evidence; Write why you are hiding the evidence. | Коментар щодо приховування доказів; Напишіть, чому ви приховуєте докази. |
| Old links | An already opened link to a hidden file may work for 10 more minutes. | Уже відкрите посилання на прихований файл може працювати ще 10 хвилин. |
| Choice missing | Choose “Show” or “Hide” for the description and every file. | Виберіть «Показувати» або «Приховати» для опису та кожного файлу. |
| Decision results | Decision saved.; Somebody else has changed the decision. Check it and save again if needed. | Рішення збережено.; Хтось інший змінив рішення. Перевірте його та за потреби збережіть ще раз. |
| History of decisions | Moderation decision; {{name}}: {{from}} → {{to}} | Рішення модератора; {{name}}: {{from}} → {{to}} |

## 5. Technical design

### 5.1 Boundaries

No new service, database, dependency, call direction, credential or connection pool; no module boundary or data ownership changes. `complaint-service` owns moderation, reopening and the new reads. The domain gets the moderation command, the rounds in `visibility.ts` and the stored end in `reopen`; `domain/` stays free of frameworks and uses `Clock`. Only `transitions.ts` changes a status.

### 5.2 Data model and migration

- `complaint`: add `moderation_version integer NOT NULL DEFAULT 0` and `reopen_until timestamptz(3) NULL`.
- Index `(city_id, created_at, id) WHERE moderation_status = 'PENDING' AND status <> 'REJECTED'`.
- `complaint_media.is_hidden` and `moderation_status` exist and are now set by the application.
- `complaint_log`: no schema change. New payloads: `moderate` (produced `moderationVersion`, changes, comment); `reopen` (reason, produced `version`). Dates and comments of earlier closings come from the `close` entries; no table of rounds.
- Moderation has its own update statement. The update of staff actions writes `reopen_until` and never the moderation columns.
- **Upgrade from 6a:** only columns and an index are added; nothing is converted, deleted or rewritten. Every complaint is `PENDING`, so all that are not rejected are in the waiting list, also resolved ones. Closings of 6a keep `reopen_until` empty.

### 5.3 Contracts (OpenAPI and events first; additive only)

| Change | Compatibility |
|---|---|
| Routes of 4.1 | New; the gateway lists each with its access; `Cache-Control: no-store` |
| `PublicComplaint`, history item, `SimilarComplaint`: optional `notShown`; `PublicComplaint`: optional `earlierEvidence [{closedAt, files}]` | Optional fields, closed schemas. The forbidden-name test of public answers stays unchanged and passes |
| `OwnComplaint`: fields of 4.7; its evidence gets its own file schema with `isHidden?`; `OwnComplaintFile` gains `isHidden?` | Additive; the public file schema is not widened |
| `StaffComplaint`: `moderationVersion`, `canModerate`, `reopened?`, `earlierEvidence`; files and evidence as `StaffComplaintFile` (adds `id`, `isHidden`). Item: `reopened?` | Additive; `actions` unchanged |
| Log entry: action `moderate`, `changes [{target, fileId?, from, to}]`, `reopenReason?` | New enum value and fields; clients are generated and released together |
| `ProblemCode` `REOPEN_WINDOW_EXPIRED` 409 | New enum value |
| Event `complaint.reopened.v1`, closed schema (3.3) | New type; no queue is bound, outbox rows are kept |

No change to internal contracts: `reopenWindowHours` is already in `submission-rules`.

### 5.4 Configuration, upgrade, logs

No new variable. `pnpm env:start` migrates and starts; no volume is deleted. Service logs hold route, correlation ID, complaint, staff and media IDs, status and error kind; never reasons, comments, descriptions, tokens or links.

### 5.5 Tests

Permission matrix with each new route and the target "followed and rejected"; gateway route and bypass lists; `log-scan`; event snapshot; pacts; the upgrade test. Race and fault tests: decision against a file event, decision against staff actions, two decisions, reopening against account deletion, take and second closing, lost answer of both, failing log or outbox insert, catalog outage, links in batches.

### 5.6 Build order

**Part A.** 1. Contracts, event, pacts. 2. Domain: moderation, rounds, reopening. 3. Migration and stores. 4. Routes, gateway, links in batches, permission matrix. 5. Race and fault tests. 6. Load check of the waiting list. Part A review.

**Part B.** 7. Shared components with stories. 8. Portal section, form, history. 9. Resident: reopening, earlier evidence, notes, subscriber view, mark, link. 10. Texts and help. 11. Full gate and one upgrade from 6a.

### 5.7 Help articles

`docs/help/{en,uk}`, simple language (DF-20):

- `complaints-portal-admin`: the waiting list; deciding and changing a decision; hide what identifies a person (names, contacts, faces, documents, number plates); no decision while files are processing; hiding evidence needs a comment that cannot be deleted; old links work for up to 10 minutes; aim to decide within one working day (not enforced); a reopened complaint of an inactive unit is transferred to another district.
- `complaints-executor`: reopened complaints and where to read the reason; earlier evidence; a new closing needs new files; the portal admin can hide evidence.
- `complaints-view`: moderation state, hidden marks, decisions and reopenings in the history.

## 6. Non-functional requirements and criteria overview

| Area | Target | Criteria |
|---|---|---|
| Performance NFR-04 | Waiting list p95 under 500 ms with 100,000 complaints all waiting | AC-NFR-01 |
| Privacy, invariants 3 and 8 | Nothing undecided or hidden in public answers; no text, reason or comment in events or logs | AC-NFR-02 |
| Accessibility NFR-03 | WCAG 2.2 AA | AC-NFR-03, AC-NFR-04 |
| Small screens, languages | 360 px; `uk` and `en` | AC-NFR-05, AC-NFR-06 |

| Criteria | Subject |
|---|---|
| AC-01 to AC-16 | Moderation (A) |
| AC-17 to AC-29 | Reopening (A) |
| AC-30 to AC-42 | Rounds, reads, subscriber, card, matrix, upgrade (A) |
| AC-43 to AC-56 | Screens, stories, help (B) |

Security, performance and accessibility passes are required.

**Known limits.** An old link to a hidden file works for up to 10 minutes; nobody is told about new evidence; a closing from before this delivery shows no end date, and its button stays until the server refuses; a reopened complaint of an inactive unit can only be moved to another category or district (6a transfer rule), and nothing points the admin to it.

## 7. Open items

For the human, before approval. The criteria are written to the recommendation.

| ID | Question | Recommendation |
|---|---|---|
| OI-01 | B-19 says its sentence replaces the note "for hidden or waiting text". But locked step 5 AC-73 requires the texts of step 5 spec 4.11 on its screens, which give waiting complaints "The description and files are shown after moderation." (AC-58 also names that note). Using B-19 for waiting complaints would make AC-73 false | Keep the step 5 sentence while a complaint is waiting; use the B-19 sentence only after a decision that leaves nothing shown. The public can then tell "waiting" from "hidden" |
| OI-02 | Locked step 5 AC-73 and 6a AC-NFR-06 say the texts of their screens "are those of" their own tables. 6b adds texts to some of those screens (marks, notes, history entries, moderation section) | Confirm that each of these criteria covers the texts of its delivery, and the table 4.10 here covers the new ones. No existing text is changed |

## 8. As built

Filled in at Stage 9 (spec sync).
