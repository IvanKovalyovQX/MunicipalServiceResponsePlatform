# Spec: stage1-queue (delivery 6a)

Stage 1, step 6, first delivery: everyday staff work on complaints. Tier: critical (permissions, personal data, irreversible status changes, public and internal contracts, events, a data migration).

Sources, in order of authority: `docs/app-core/REQUIREMENTS.md` with the changes of section 3.3, the invariants in `docs/app-core/app.md`, `ARCHITECTURE.md`; `reviews/reconcile.stage1-queue.md` (ten decisions agreed on 2026-12-25); the defaults of `reviews/ba-business.stage1-queue.md` (B-n) and `reviews/ba-technical.stage1-queue.md` (T-n, C-n); `TESTING.md`, `docs/PROJECT-SPECIFICATION.md`, `docs/specs/stage1-complaints/spec.md`, `reviews/nfr-accessibility.stage1-complaints.md` and the code.

## 1. Goal and user value

Municipal staff can see the complaints of their unit or city, take one, pass it on, reject it with a reason or resolve it with proof, so that residents' reports are acted on. A complaint is never closed without processed evidence, never stays with a person who can no longer work on it, and nobody acts outside their role, unit or city.

## 2. Scope

### 2.1 In scope

Built and reviewed in two parts, A first, with one approval and one acceptance.

- **Part A, service:** staff access in `complaint-service`; list, "Unrouted" list, card; take, release, return by the portal admin, transfer, send an unrouted complaint on, reject, close with evidence and its recovery; the staff access event and its consumer; the log with staff names; contracts, gateway, `identity-service`, `catalog-service`, migrations, environment, permission matrix, test stack.
- **Part B, portal screens** in `service-portal` and `packages/ui`, and help articles in `uk` and `en`.
- Requirements: role table, ROLE-01 to ROLE-03, ROLE-05 (new), LIF-02 to LIF-08, LIF-10, STF-06, PRT-01 to PRT-04, PRV-01, PRV-03, PRV-06 (read rule), HIS-02 to HIS-04, HIS-06, HIS-07 (as built), CMP-03, CMP-11 (executor), DOC-02, DOC-03 (languages), DOC-05, NFR-01 to NFR-04, NFR-06, invariants 1 to 9.

### 2.2 Out of scope

| What | Where |
|---|---|
| Moderation: list, decisions, hiding text or files (PRV-04, PRV-06 action), its log and help; the statement in the help that an old link to a hidden file may work for 10 more minutes (Q-9); the new public note for hidden text (B-19) | 6b |
| Reopening: API, button, `REOPEN_WINDOW_EXPIRED`, end of the window, earlier evidence (LIF-09, Q-7) | 6b |
| What a subscriber sees of a rejected complaint (Q-5, HIS-07) | 6b |
| "Your complaint" in the object history, link from the own page to the object (B-20) | 6b |
| Emails NOT-01 to NOT-03, priority calculation, the overdue job (`is_priority` is read, filtered and shown now, but nothing sets it) | 7 |
| The "Help" section, search and links from screens (DOC-01, DOC-04), admin panel, editing routes, reasons and settings | 8 |
| Share of rejected complaints (LIF-11) | Stage 2 |

**Release.** Nothing is released to residents before step 7. Until 6b the text and the resident's files of every complaint stay hidden from the public.

### 2.3 Stand-ins

| Not built | Stand-in |
|---|---|
| Admin panel | Tests change categories, routes, reasons and settings by SQL in `catalog` |
| Priority job | Tests set `is_priority` by SQL |
| Network faults | The existing fault proxy of `packages/test-kit`, also in front of `identity-service` |

## 3. Decisions

### 3.1 Human decisions (2026-12-25, all as recommended)

| ID | Decision |
|---|---|
| D-01 (Q-1) | Two deliveries. 6a: list, card, take, release, transfer, reject, close, "Unrouted", stuck complaints. 6b: moderation, reopening, small resident items |
| D-02 (Q-2) | A complaint in progress returns to the queue by itself when its executor is blocked or loses the unit, role or city. The portal admin can also return any complaint in progress, with a comment |
| D-03 (Q-3) | The portal admin can send an unrouted complaint on without changing it. No transfer into a disabled category or to a place without an active department |
| D-04 (Q-4) | A complaint in progress is transferred or rejected only by its assignee or the portal admin; a waiting one by any executor of the department |
| D-05 (Q-5) | A signed-in subscriber of a rejected complaint sees status, category, dates and reason (6b) |
| D-06 (Q-6) | Moderation by the portal admin, per text and per file (6b) |
| D-07 (Q-7) | Earlier evidence stays public after reopening (6b) |
| D-08 (Q-8) | Staff names in the history of actions are visible to all portal roles, never to residents; a new internal call to `identity-service` |
| D-09 (Q-9) | An old link to a hidden file may work for up to 10 more minutes (6b) |
| D-10 (Q-10) | Defaults B-1 to B-21 and T-1 to T-14; comments are at most 1000 characters |

### 3.2 Defaults

The B and T defaults that apply here are written into section 4. Added while writing this spec **(W)** or from risk triage **(K)**; please review them at approval.

| ID | Default |
|---|---|
| DF-01 (K) | A repeat of an action that was already saved, by the same person with the same content, answers success and changes nothing (4.4) |
| DF-02 (W) | A late or out-of-order access event is judged by the revision at which each complaint was taken (4.7) |
| DF-03 (W) | Action forms stand in the card page, not in a window. Only the confirmations of rejection and closing are windows. Unsent input is kept per complaint while the tab stays open |
| DF-04 (W) | The portal stops asking for the state of a processing file after 10 minutes and offers "Check again" |
| DF-05 (W) | The platform admin must choose a city before filtering by date, district, category or unit |
| DF-06 (W) | A unit without active executors is **not** marked in the list (B-4 allows this): it needs another read across services. Known limit |

### 3.3 Document changes

Edited after approval, not before.

**`REQUIREMENTS.md`, section 2.** Add to the role table, after "Transfer and reject" (which stays):

> | Return a complaint in progress to the queue | | | Own complaint | | City | |

Add after ROLE-04:

> - **ROLE-05.** A complaint in progress is transferred or rejected only by its assignee or a portal admin of its city. A waiting one can be transferred or rejected by any executor of its unit.

Replace **STF-06**:

> - **STF-06.** When a staff member is blocked, all their sessions end. Their complaints in progress return to the queue when they are blocked, or lose the executor role, the city or the unit of the complaint. A portal admin of the city can also return any complaint in progress, with a comment.

Replace **LIF-08**:

> - **LIF-08.** A transfer requires a new category or district and a comment. A portal admin can also send an unrouted complaint on without changing either; the department is looked up again. A complaint cannot be moved into a disabled category, or to a place that has no active department. The resolution deadline is not reset.

Replace **PRV-03**:

> - **PRV-03.** The author and the unit's staff see the full complaint immediately. Controllers and portal admins of its city, and platform admins, can read it in full too. Moderation does not delay the work.

**`ARCHITECTURE.md` section 1,** add to the diagram: `CMP -. HTTP .-> ID`.

**Section 5:** add `staff_access` and `closing_attempt` and `complaint.assignee_revision` (5.2) to `complaint-service`, and `revision` to `staff`.

**Section 7,** replace "If the complaint or the closure is then not saved, `complaint-service` releases the files." with:

> If a complaint is then not saved, `complaint-service` releases the files. Evidence of a closing that was not saved stays attached, because another attempt at the same closing uses the same attachment; it is released only after the complaint has been closed or rejected.

**Section 8.** Resident table, after `/cities/{id}/categories`:

> | GET | `/cities/{id}/rejection-reasons` | Enabled rejection reasons; served by `catalog-service`; public |

Portal table: change the purpose of `/staff/complaints` to "Queue; unrouted with `unrouted=true`", of `/release` to "Return to the queue: by the assignee, or by the portal admin with a comment", of `/transfer` to "Transfer; send an unrouted complaint on", and add:

> | GET | `/staff/complaints/{id}` | Card with the history of actions |
> | GET | `/staff/complaints/units` | Units by which the caller can filter |

General rules, add: "A repeat of a saved staff action by the same person with the same content answers success and changes nothing."

**Section 9.** In the table, `staff.blocked.v1` gets the consumer "none", and a row `staff.access-changed.v1` | complaint is added. Add:

> `staff.access-changed.v1` holds `staffId`, `revision`, `active`, `role`, `cityId` (or null) and `unitIds`. `complaint-service` reads it from its own queue `complaint.staff`. `complaint.taken.v1` and `complaint.released.v1` hold `complaintId`, `cityId`, `districtId`, `categoryId`, `unitId` (or null) and `version`; `complaint.transferred.v1` the same; `complaint.rejected.v1` also `reasonCode`; `complaint.closed.v1` also `resolutionNo`, `slaStartedAt`, `dueAt` and `closedAt`.

**Belongs to 6b** (wording comes with that specification): HIS-07 (D-05), PRV-04 (D-06), LIF-09 (D-07, B-15).

## 4. Functional behaviour

### 4.1 Roles and permissions

| Route | Guest or resident session | Executor | Controller | Portal admin | Platform admin |
|---|---|---|---|---|---|
| `GET /staff/complaints` | 401 | Own units | City | City | All cities |
| `GET /staff/complaints?unrouted=true` | 401 | 403 | City | City | All cities |
| `GET /staff/complaints/units` | 401 | Own units | City | City | The city given |
| `GET /staff/complaints/{id}` | 401 | Own units | City | City | All cities |
| `POST .../take` | 401 | Own units | 403 | 403 | 403 |
| `POST .../release` | 401 | Own units: assignee | 403 | City (return) | 403 |
| `POST .../transfer` | 401 | Own units; in progress: assignee | 403 | City | 403 |
| `POST .../reject` | 401 | Own units; in progress: assignee | 403 | City | 403 |
| `POST .../close` | 401 | Own units: assignee | 403 | 403 | 403 |
| `/staff/media...` (as built) | 401 | Own files | 403 | 403 | 403 |
| `GET /cities/{id}/rejection-reasons` | Public | Public | Public | Public | Public |

- A role that may never use a route gets 403 before any complaint is looked up.
- A complaint outside the caller's city or units answers 404, identical to an unknown ID (T-8). An unrouted complaint is outside every executor's scope. After a transfer the old unit gets 404.
- A visible complaint on which this person may not do this answers 403.
- A staff route never accepts a resident session, and the reverse. Gateway and service both check (ROLE-02). Unsafe methods need an allowed `Origin` and `x-msrp-csrf: 1`.
- Staff never see who the author is. No staff answer holds an author ID, name, email or subscriber identity; only the number of subscribers.
- In a switched-off city staff keep working (B-21). Units that became inactive stay in their executors' scope.

### 4.2 Actions

Bodies are closed: an unknown field is 400. `version` (the one the person saw) is required in all of them.

| Action | From | To | Body besides `version` | Effect | Log action | Event |
|---|---|---|---|---|---|---|
| Take | `OPEN` with a unit | `IN_PROGRESS` | none | Caller becomes assignee | `take` | `complaint.taken.v1` |
| Release (assignee) | `IN_PROGRESS` | `OPEN` | `comment?` | No assignee | `release` | `complaint.released.v1` |
| Return (portal admin, same route) | `IN_PROGRESS` | `OPEN` | `comment` | No assignee | `return` | `complaint.released.v1` |
| Return (system, 4.7) | `IN_PROGRESS` | `OPEN` | none | No assignee | `release`, actor `SYSTEM` | `complaint.released.v1` |
| Transfer or send on | `OPEN`, `IN_PROGRESS` | `OPEN` | `categoryId`, `districtId`, `comment` | New category and its name, district and unit; no assignee; deadline, priority and object snapshot unchanged | `transfer` | `complaint.transferred.v1` |
| Reject | `OPEN`, `IN_PROGRESS` | `REJECTED` | `reason` (code), `comment` | Reason code and name, comment; no assignee. Final | `reject` | `complaint.rejected.v1` |
| Close | `IN_PROGRESS` | `CLOSED` | `evidenceMediaIds`, `comment?` | 4.3; the assignee stays recorded | `close` | `complaint.closed.v1` |

Success is 200 `{id, status, version}` as this action left them. Complaint, log entry and event are saved in one transaction. Events hold the fields of 3.3 and never a comment, a reason text or a person.

**Comments** (B-7, B-8, D-10): trimmed, 1 to 1000 characters (code points), no U+0000 or lone surrogate. Required for return, transfer and reject; optional for release and close (empty after trimming means none). The author reads the rejection reason and comment and the closing comment (on the own page, as built); transfer, release and return comments are for staff only; the public sees none.

**Order of checks** (first failure answers):

1. Valid staff session (401); role allowed on the route (403).
2. Input (400).
3. Repeat of a saved action (4.4): answer 200.
4. Under the lock of the staff member and then of the complaint row, never before it: access revision not older than the one known (403); scope (404); `version` (409 `VERSION_CONFLICT`); status (409 `INVALID_TRANSITION`); this person on this complaint (403). The same applies to the assignee.
5. Rules of the action, below.

| Rule | Answer |
|---|---|
| Transfer of a routed complaint with the same category and district | 400 `VALIDATION_FAILED`, `categoryId` |
| Unknown category or district, or of another city; district no longer active in its city (a switched-off city alone does not count) | 400 on that field |
| New category (different from the present one) is disabled | 422 `CATEGORY_DISABLED` |
| No route for the pair, or its unit is inactive, or the city is switched off | 409 `CONFLICT`, `districtId` `NO_DEPARTMENT`; nothing changes |
| Unknown or disabled rejection reason | 400 on `reason` |
| Catalog unavailable or a setting missing (transfer, reject, close) | 502 `UPSTREAM_UNAVAILABLE`; no built-in value is used (invariant 9) |

A complaint that already has a disabled category may keep it when only the district changes, or when an unrouted one is sent on. Sending on unchanged is allowed only for an unrouted complaint. Rules that need catalog data are read before the transaction and applied inside it; no HTTP call is made inside a transaction.

**Domain changes** (`transitions.ts` stays the only place that changes a status): a `return` command for the portal admin with a required comment (release stays for the assignee and the system); transfer and reject from `IN_PROGRESS` only by the assignee or a portal admin; transfer accepts an unchanged pair only for an unrouted complaint that now has a unit, refuses no unit, and carries the new category name; close requires at least one evidence file and **every** file `READY` (T-2); comments of release and return are logged.

### 4.3 Closing and its recovery (LIF-05, LIF-06, C-1, T-1)

The evidence of the n-th closing is attached in `media-service` under (complaint, `EVIDENCE`, n). Every attempt at that closing has the same key, so a release could free the files of another attempt, also of the one that won. Therefore **a request never releases evidence**.

Order:

1. Checks 1 to 4 of 4.2 without keeping the lock.
2. Read, at the same time, the limits (catalog) and the file facts (media `query`). Each `evidenceMediaIds` entry must be a file of this executor, of the complaint's city, unattached or already attached to this very closing: otherwise 404 `NOT_FOUND`, `evidenceMediaIds[i]` `FILE_UNAVAILABLE`. Every file must be `READY`: otherwise 422 `EVIDENCE_REQUIRED` with `FILE_UPLOADING`, `FILE_PROCESSING` or `FILE_FAILED` per file. An empty list is 422 `EVIDENCE_REQUIRED`. More photos or videos than the city allows is 422 `MEDIA_LIMIT_EXCEEDED`. A repeated ID or over 30 is 400.
3. **Record the attempt** (complaint, n, staff, file IDs) in a transaction that locks the complaint and checks again (4.2 step 4). No row of `complaint_media` is written.
4. **Attach** (`EVIDENCE`, n). A definite refusal (400, 404, 409) removes this record (nothing was attached) and is answered as in step 2. An unknown outcome (timeout, broken connection, 5xx) keeps it and answers 502.
5. **Save** in one transaction: locks, checks of 4.2 step 4 again, domain `close` with the file states of the attach answer, evidence rows in `complaint_media`, complaint, log, event. A refusal or failure saves nothing and releases nothing. An unknown commit result answers 503.

**Release job** (every `COMPLAINT_RECOVERY_SECONDS`, safe in several instances). A number is **spent** when the complaint has been closed with that number or a later one, or is rejected. Only then, for each recorded attempt: release those of its files that are not saved evidence of the complaint; release them once more after `COMPLAINT_RECOVERY_AFTER_SECONDS` (an attach that arrives late is caught); delete the record. Released files are the executor's own unattached files again for 24 hours. A late release of a spent number cannot touch saved evidence, because saved files are never on the list and no new closing uses that number.

| Situation | Result |
|---|---|
| Failure before the record | Nothing exists; the files stay unattached |
| Recorded, attach not arrived or refused | Complaint unchanged; a new attempt works |
| Attached, not saved (crash, lost answer, database down, version changed) | Complaint unchanged and no evidence visible anywhere; the same person closes again with the same files (attach is repeatable), or with other files |
| Saved, answer lost | The repeat answers 200 (4.4); the card shows it closed |
| A colleague closes with the same number (after a release or return) | Only the colleague's files are saved and shown; the others are released by the job |
| Release call fails | The record stays and is tried again |

**Files of an attempt whose complaint is never closed or rejected** stay attached and invisible: they are not in "Your earlier files", cannot be removed (409) and do not expire. This lasts as long as the complaint is active, with no upper limit, also after a transfer. The same person can still use them to close the same complaint while the form is open; after a reload they upload again. Known limit, accepted by T-1.

**Time.** The gateway gives up after 5 s. Catalog and media `query` run together, each limited to 1.5 s; attach is limited to 1.5 s; saving does not start later than 4 s after the request arrived (then 502, record kept).

### 4.4 Double clicks, retries and lost answers

Each log entry of a staff action records the version it produced. A request is a **repeat** when the log of that complaint already has an entry by this person, of this action, that produced `version` + 1, with the same content. It answers 200 `{id, status, version}` of that entry and changes, logs, publishes, attaches and releases nothing, whatever happened to the complaint since (also if it is now outside the caller's scope) and also when catalog or media are down. It is looked up again under the lock before any refusal, so two requests running at once both answer 200.

| Action | Same content |
|---|---|
| Take | Nothing to compare |
| Release, return | Trimmed comment |
| Transfer | Category, district, trimmed comment |
| Reject | Reason code, trimmed comment |
| Close | Set of file IDs, trimmed comment |

Anything else with an old `version` is 409 `VERSION_CONFLICT`: another person, other content, or an action of this person that is no longer at that version. So of two executors taking one complaint, one gets 200 and the other 409 (LIF-04).

### 4.5 List and "Unrouted" (PRT-01, PRT-02)

`GET /staff/complaints`, all parameters optional; unknown, repeated or invalid ones are 400.

| Parameter | Meaning |
|---|---|
| `status` | `active` (default: `OPEN` and `IN_PROGRESS`), `OPEN`, `IN_PROGRESS`, `CLOSED`, `REJECTED` |
| `categoryId`, `districtId` | The complaint's present category and district |
| `from`, `to` | Submission date `YYYY-MM-DD` in the city's time zone, both days included; `from` after `to` is 400 |
| `priority` | `true` or `false` |
| `mine` | `true`: assigned to the caller. Executors only (others 403) |
| `unitId` | Controller and admins; an executor may give one of their own units. A unit outside the scope gives an empty list |
| `unrouted` | `true`: complaints without a unit. Not for executors (403). Not together with `unitId` |
| `cityId` | Platform admin only (others 400) |
| `limit`, `cursor` | 1 to 100, default 50 |

- Order for every filter: priority first, then oldest submission, then ID.
- The cursor is bound to the caller's role, city and units and to all filters; a foreign or changed one is 400. A complaint that changes between two pages may appear twice or be missed until reload; screens drop duplicates.
- Item: `id`, `number`, `version`, `status`, `isPriority`, `category`, `object`, `districtId`, `unit` (`{id, name?, active?}` or null), `assigned` (`NONE`, `ME`, `OTHER`), `createdAt`, `dueAt`, `closedAt?`, `timeZone`, `cityId`. No description, author or names of people. The answer also holds `unitsUnavailable`: without the catalog the units have no names.
- The platform admin must give `cityId` together with `districtId`, `categoryId`, `unitId`, `from` or `to`; without it 400 (DF-05).
- `GET /staff/complaints/units` (`cityId` required for the platform admin): the units the caller may filter by, also inactive ones.

### 4.6 Card (PRT-03, B-5, B-6)

`GET /staff/complaints/{id}` returns the item fields and:

- `objectId`, `moderationStatus`, `description`, `subscriberCount`;
- `files`: every file of the resident with `status`, `reason?` and links when ready, whatever its moderation or hidden state;
- `evidence` and `closingComment?` of a closed complaint; `rejection?` (reason and comment);
- `assignee?`: `{name?, isMe}`;
- `log`: every entry, oldest first: time, action, actor kind (resident, staff, system), staff name, status before and after, and, where they apply, comment, rejection reason, category, district and unit before and after, number of evidence files, and the cause of a system return (`BLOCKED` or `ACCESS_CHANGED`). Never a resident's ID or name;
- `actions`: what this caller may do now, from 4.1 and 4.2;
- `filesUnavailable`, `namesUnavailable`, `unitsUnavailable`.

**Names (D-08).** `complaint-service` asks `identity-service` for the names of the staff IDs in the card. Only names are returned, also of blocked people. If the call fails the card opens without them (`namesUnavailable`). Unit names come from the catalog read of all units. Names, units and links are read at the same time, each limited to 1.5 s, and each may fail alone (NFR-06).

**Map.** The portal reads the object through the public `GET /objects/{id}` and shows it highlighted on the map of the object's own district. After a transfer to another district the object, its address and its map stay; the unit name and the district filter show the new district (B-11). A hidden or unavailable object: the address text and a note.

**Public effects.** As built: closing makes the evidence public at once and moves the complaint to "Resolved"; rejection removes it from public pages and lets the author see reason and comment; transfer shows the new category name everywhere.

### 4.7 Blocked or changed staff (STF-06, D-02, C-2, T-5, T-6, T-7)

**Identity.** `staff` gets `revision` (starts at 1). Block, unblock and every saved role change raise it and publish `staff.access-changed.v1` with the new state **in the same transaction**. `staff.blocked.v1` stays as it is. The assertion carries the revision, read in the same statement snapshot as role, city and units. The identity outbox relay declares `complaint.staff` (with its dead-letter queue, quorum, no delivery limit) together with its other queues, so it exists before the first event is sent; `complaint-service` declares it too.

**Complaint service.** `staff_access` keeps the newest revision and state per person. `take` stores the caller's revision as `assignee_revision`. Every staff action is refused with 403 when the known revision is newer than the assertion's, or the assertion has none.

**Rule for each event, in any order, also repeated or older than the known one:**

1. In one transaction, under the lock of that person: store the state if its revision is newer.
2. Return to the queue every complaint `IN_PROGRESS` whose assignee is this person, whose `assignee_revision` is lower than the event's revision, **and** that the event's state does not cover: not active, or role not `EXECUTOR`, or another city, or the complaint's unit not in `unitIds`.
3. Each goes through the domain as `SYSTEM`, with one log entry and one `complaint.released.v1`. The cause is `BLOCKED` when the event's state is not active, otherwise `ACCESS_CHANGED`.

So a complaint still covered is never returned (a lost unit does not free those of other units); a block delivered after the unblock still returns what was held at the block; and complaints taken after the unblock stay. A take that is on its way during a block either commits first and is then returned by the event, or finds the newer revision and is refused. The consumer makes no HTTP call and stores `eventId`.

### 4.8 Portal screens

**Sections.** "Complaints" (all four roles) at `/complaints`; "Unrouted" (controller, portal admin, platform admin) at `/complaints/unrouted`; the card at `/complaints/{id}`. Filters stay in the page address. The sign-in return path also accepts these addresses with their filters.

| Screen | States |
|---|---|
| List, "Unrouted" | Loading; empty; nothing matches the filters (with "Clear filters"); list with "Show more"; error with retry; bad filter in the address (message and "Clear filters") |
| Each entry | Number (link), category, object, district, status in words, priority as icon and word, submitted, deadline; "Yours" or "Taken by a colleague"; unit for those who see several |
| Card | Loading; not available (404); error with retry; data with number, status, priority, category, object and map, unit, assignee, moderation state, description, media, submitted, deadline, evidence, rejection, subscribers, history; partial: files, names, map or units unavailable |
| Actions | Only those in `actions`. A controller and a platform admin see none |

- **Forms** (release, return, transfer, send to a unit, reject, mark as resolved) open in the card page under their button, one at a time, with "Cancel". Rejection and closing then ask for confirmation in a window; rejection says it cannot be undone (B-9). Take needs no form.
- The rejection and closing forms say above the comment that the resident reads it and that names and personal data do not belong there. The others say that only staff see it, that it cannot be deleted later and that personal data do not belong there.
- While sending, the button is busy and cannot send twice. After success: the form closes, the card is read again and the result is shown and announced. A card that is now 404 after a transfer shows "Complaint transferred." with a link to the list.
- **Somebody was faster (B-12):** `VERSION_CONFLICT`, `INVALID_TRANSITION` or 403: message, the card is read again, the typed text stays in the form. After "Take", if the card is now a colleague's, the message is "Already taken". If the action is no longer possible the form stays, its send button is unavailable and "Cancel" closes it. If the card is now 404, the unsent text is shown read-only.
- **Unknown outcome** (network, 502, 503): message; typed text and chosen files stay; the card is read again. The form keeps the `version` it first sent and can be sent again, even when the action is no longer offered or the card is 404: if the first request was saved, the answer is success (4.4) and the result is shown; otherwise the rules of "Somebody was faster" apply. "Take" has no form: if the card read again is "Yours", the success result is shown.
- **Unfinished input** (comment, chosen reason, category, district, files) is kept per complaint in memory while the tab is open, also across pages and after the session ends: after sign-in the same person returns to the card with the form as it was. Another person starts with nothing. Nothing is stored in the browser. Reload or closing the tab uses the browser's own warning.
- **Evidence upload (B-13):** the same file field as the resident's form, moved to `packages/ui`: choose from the phone (camera or gallery), limits of the city, progress, processing, ready, failed with reason, "Try again", "Remove", "Your earlier files". The staff upload sends no `cityId`. "Mark as resolved" is unavailable, with the reason shown, while there is no file or any chosen file is uploading, processing or failed. Without the limits (switched-off city) the limit line is left out and the server decides.
- Transfer lists the city's categories (disabled ones are not offered as a new one) and districts. In a switched-off city it says that transfer is not possible.
- The list and card are refreshed by "Refresh" and when the window gets focus, not by a timer (T-13). File state is asked for at most 10 minutes.
- The map code is loaded only on the card.

**Focus and announcements** (lessons of step 5):

- After a page change the focus goes to the heading of the loaded page, not of the loading state.
- Closing a form or window returns the focus to the button that opened it; when that button is gone, to the result message. It never ends on the page body (the helper of `citizen-web` moves to `packages/ui`).
- "Try again" and "Remove" keep the focus in the file list.
- Status regions exist before their text is put in. Result counts, action results, errors, file state changes, removal and "Sending…" are announced.
- "Show more" moves focus to the first new entry. Controls that look alike have different accessible names (the complaint number).
- 360 px: filters collapse behind "Filters", entries are stacked, no horizontal scrolling.

### 4.9 Help articles (B-18, DOC-02, DOC-05)

`docs/help/{en,uk}`, simple language: `complaints-executor` (EXECUTOR: list, take, release, transfer, reject, resolve with evidence, files of an unfinished closing); `complaints-view` (CONTROLLER, PLATFORM_ADMIN: list, filters, card, history, no changes); `complaints-portal-admin` (PORTAL_ADMIN: unrouted, sending on, return to the queue, transfer and reject). `staff-management` is updated: blocking, and removing a role, city or unit, returns the person's complaints to the queue.

### 4.10 Interface texts (for approval)

Statuses, "Show more", "Submitted {{date}}", "Resolved {{date}}", media texts, upload states and failures, "Remove", "Try again", "Choose files", "Your earlier files", "Cancel", "Retry", sign-in and network errors are reused. Category, district, unit and rejection reason names come from data. No native reader has checked the Ukrainian texts.

| Use | English | Українська |
|---|---|---|
| Sections | Complaints; Unrouted | Звернення; Нерозподілені |
| Intro of "Unrouted", portal admin | No unit is set for these complaints. Send each one to a unit. | Для цих звернень не визначено підрозділ. Надішліть кожне в підрозділ. |
| Intro of "Unrouted", controller and platform admin (corrected on 2026-12-27) | No unit is set for these complaints. A portal administrator sends them to a unit. | Для цих звернень не визначено підрозділ. Їх надсилає в підрозділ адміністратор порталу. |
| Filters | Filters; Status; Waiting and in progress; Category; District; Unit; Submitted from; Submitted to; Priority; All; Priority only; Without priority; Only mine; City; Clear filters | Фільтри; Стан; Очікують і в роботі; Категорія; Район; Підрозділ; Подано з; Подано по; Пріоритет; Усі; Лише пріоритетні; Без пріоритету; Лише мої; Місто; Скинути фільтри |
| Filter hint, error | Choose a city to use these filters.; The first date must not be after the second. | Щоб скористатися цими фільтрами, виберіть місто.; Перша дата не може бути пізнішою за другу. |
| List | Refresh; Shown: {{number}}; No complaints are waiting or in progress.; No complaints match the filters.; The filters in the address are not valid. | Оновити; Показано: {{number}}; Немає звернень, які очікують або в роботі.; За цими фільтрами звернень немає.; Фільтри в адресі неправильні. |
| Entry and card labels | Priority; Object; Unit; Assignee; Deadline {{date}}; Description; Photos and video; Evidence; Subscribers; History of actions; Moderation | Пріоритет; Об’єкт; Підрозділ; Виконавець; Термін до {{date}}; Опис; Фото та відео; Докази виконання; Підписники; Історія дій; Модерація |
| Assignee | Yours; Taken by a colleague; Nobody yet; Name not available | Ваше; Взяв колега; Ще ніхто; Ім’я недоступне |
| Moderation state | Waiting for moderation; Approved; Text hidden | Очікує модерації; Схвалено; Текст приховано |
| Card states | This complaint does not exist or is not available to you.; Back to the list; Names cannot be shown right now.; The map cannot be shown right now.; The object is no longer on the map. | Такого звернення немає або воно вам недоступне.; До списку; Зараз неможливо показати імена.; Зараз неможливо показати карту.; Об’єкта вже немає на карті. |
| Actions | Take; Return to the queue; Transfer; Send to a unit; Reject; Mark as resolved | Взяти в роботу; Повернути в чергу; Передати; Надіслати в підрозділ; Відхилити; Позначити вирішеним |
| Form labels | Comment; Comment (optional); Reason; Choose a reason; New category; New district; Evidence | Коментар; Коментар (необов’язково); Причина; Виберіть причину; Нова категорія; Новий район; Докази виконання |
| Comment hints | Only staff see this comment. It cannot be deleted later, so do not include personal data. At most 1000 characters.; The resident will read this comment. Do not include names or personal data. At most 1000 characters. | Цей коментар бачать лише працівники. Видалити його згодом неможливо, тому не вказуйте персональних даних. Щонайбільше 1000 символів.; Цей коментар прочитає мешканець. Не вказуйте імен і персональних даних. Щонайбільше 1000 символів. |
| Field errors | Write a comment.; The comment is longer than 1000 characters.; Choose a reason.; Choose a new category or district. | Напишіть коментар.; Коментар довший за 1000 символів.; Виберіть причину.; Виберіть нову категорію або район. |
| Confirm rejection | Reject complaint No. {{number}}?; This cannot be undone. The resident will see the reason and your comment.; Reject | Відхилити звернення № {{number}}?; Скасувати це неможливо. Мешканець побачить причину та ваш коментар.; Відхилити |
| Confirm closing | Mark complaint No. {{number}} as resolved?; The evidence will be public. The resident will see your comment.; Mark as resolved | Позначити звернення № {{number}} вирішеним?; Докази стануть видимими для всіх. Мешканець побачить ваш коментар.; Позначити вирішеним |
| Results | You took the complaint.; The complaint is back in the queue.; Complaint transferred.; Complaint rejected.; Complaint resolved.; Sending…; File removed. | Ви взяли звернення в роботу.; Звернення повернуто в чергу.; Звернення передано.; Звернення відхилено.; Звернення вирішено.; Надсилання…; Файл вилучено. |
| Changed meanwhile | This complaint has changed. Check its current state and try again if needed. | Це звернення змінилося. Перевірте його стан і за потреби спробуйте ще раз. |
| Already taken | A colleague has already taken this complaint. | Це звернення вже взяв колега. |
| Not allowed | You can no longer do this with this complaint. | Ви більше не можете зробити це з цим зверненням. |
| Unsent text | Your unsent text | Ваш ненадісланий текст |
| Unknown outcome | We could not confirm that this was saved. Your text and files are kept. Check the complaint and try again. | Не вдалося підтвердити, що зміни збережено. Ваш текст і файли збережено у формі. Перевірте звернення та спробуйте ще раз. |
| Transfer refused | No active unit handles this category in this district. Nothing was changed.; This category is no longer available. Choose another one.; Transfer is not possible while the city is switched off. | Жоден активний підрозділ не відповідає за цю категорію в цьому районі. Нічого не змінено.; Ця категорія більше недоступна. Виберіть іншу.; Поки місто вимкнене, передати звернення неможливо. |
| Reason gone | This reason is no longer available. Choose another one. | Ця причина більше недоступна. Виберіть іншу. |
| Evidence needed | Add at least one photo or video.; Wait until every file is ready.; Remove the files that failed.; The file {{name}} is no longer available. Remove it and upload it again. | Додайте принаймні одне фото або відео.; Дочекайтеся готовності всіх файлів.; Вилучіть файли, які не вдалося обробити.; Файл {{name}} більше недоступний. Вилучіть його та завантажте знову. |
| File still processing | Still processing.; Check again | Файл ще обробляється.; Перевірити ще раз |
| History entries | Submitted by the resident; Taken; Returned to the queue; Returned to the queue by an administrator; Returned automatically: the person was blocked; Returned automatically: the person’s access changed; Transferred; Rejected; Resolved; Became a priority | Подано мешканцем; Взято в роботу; Повернуто в чергу; Повернуто в чергу адміністратором; Повернуто автоматично: працівника заблоковано; Повернуто автоматично: доступ працівника змінено; Передано; Відхилено; Вирішено; Набуло пріоритету |
| History details | System; Staff member; Category: {{from}} → {{to}}; District: {{from}} → {{to}}; Unit: {{from}} → {{to}}; No unit; Files: {{number}} | Система; Працівник; Категорія: {{from}} → {{to}}; Район: {{from}} → {{to}}; Підрозділ: {{from}} → {{to}}; Без підрозділу; Файлів: {{number}} |

## 5. Technical design

### 5.1 Boundaries

```mermaid
flowchart LR
    SP[service-portal] --> GW[api-gateway]
    GW --> CMP[complaint-service]
    CMP -. names, internal .-> ID[identity-service]
    CMP -. rules, units .-> CAT[catalog-service]
    CMP -. query, attach, release, links .-> MED[media-service]
    ID -- staff.access-changed.v1 --> MQ{{RabbitMQ}}
    MQ -- complaint.staff --> CMP
```

No new service, database, major dependency or connection pool (T-14). The one new call direction is complaint to identity (D-08).

### 5.2 Data model and migration

- `complaint`: add `assignee_revision?`.
- `closing_attempt`: id, complaint_id, resolution_no, staff_id, media_ids, created_at, released_at?.
- `staff_access`: staff_id, revision, active, role, city_id?, unit_ids.
- `complaint_log`: no schema change; payloads gain the produced version, comments, and names of category and district before and after a transfer.
- `identity.staff`: add `revision integer NOT NULL DEFAULT 1`.
- Indexes, each ordered by `is_priority DESC, created_at, id`: by city and by unit for active complaints; by city for unrouted active ones; by assignee for `IN_PROGRESS`; by city and by unit with status for closed and rejected; active ones over all cities. The developer may adjust them; AC-NFR-01 decides, and a rare filter over a whole city is the case to measure.
- **Existing installation:** complaints are only `OPEN` with no assignee. Only columns, tables and indexes are added; nothing is converted or deleted. Stored unrouted complaints appear under "Unrouted". Updates of a complaint read the row `FOR UPDATE` and must not write back an erased `author_id` (account deletion may run at the same time).

### 5.3 Contracts (OpenAPI and events first)

| Change | Compatibility |
|---|---|
| Public: routes of 4.1; `GET /cities/{id}/rejection-reasons` (`[{code, name}]`, enabled only, also for a switched-off city) | Additive |
| `ProblemCode` `EVIDENCE_REQUIRED` 422, `INVALID_TRANSITION` 409, `VERSION_CONFLICT` 409; `FieldReason` `FILE_PROCESSING`, `NO_DEPARTMENT` | New enum values: clients are generated and released together |
| Internal catalog `submission-rules`: add `district {id, name} \| null` (null when unknown, of another city or no longer shown), so that it differs from a missing route (T-9) | Additive field |
| Internal catalog `GET /internal/cities/{id}/units`: the complaint credential opens it too | Additive |
| Internal identity `POST /internal/staff/names` `{ids}` (at most 100) → `[{id, name}]`, credential `IDENTITY_COMPLAINT_TOKEN`, which opens nothing else | New; the gateway does not route it |
| Session assertion: staff actor gains `revision` | Additive; services that do not read it are unaffected |
| Events of 3.3 (closed schemas); `staff.blocked.v1` unchanged | New types; no queue is bound to complaint events yet, their outbox rows are kept |

The gateway lists each new route with access `staff` or `public`; `/staff/complaints/units` is matched before `/{id}`. Lists and cards send `Cache-Control: no-store`.

### 5.4 Configuration and upgrade

New: `IDENTITY_COMPLAINT_TOKEN`, `IDENTITY_SERVICE_URL` for `complaint-service`. `pnpm env:start` adds them to an existing `.env`, migrates and starts; no volume is deleted. `identity-service` refuses to start if its credentials are equal. The release job reuses `COMPLAINT_RECOVERY_SECONDS` and `COMPLAINT_RECOVERY_AFTER_SECONDS`.

**Order:** `identity-service` is stopped and replaced first (never an old relay next to the new one), then `complaint-service` and the gateway. While the old `complaint-service` runs, the new events wait in `complaint.staff`, which it does not read, so nothing is dead-lettered. An assertion without a revision is refused for staff actions, so no complaint can be taken while identity is old. Its consumer starts with the version that allows `take` (T-6).

### 5.5 Logs and tests

Service logs hold route, correlation ID, complaint, staff and media IDs, status and error kind; never comments, names, descriptions, tokens or links. Tests: permission matrix with every new route and role; `gateway-bypass` for the new and internal paths; `log-scan`; pacts complaint to identity, catalog and media, message pact identity to complaint; domain tests for the changes of 4.2 (those that allow closing with an unfinished file change, by T-2); fault tests for each row of 4.3 and race tests for 4.4 and 4.7.

### 5.6 Build order

1. Contracts, pacts. 2. Domain. 3. Identity revision, event, names; consumer. 4. Reads and indexes. 5. Actions, closing, release job; matrix and fault tests. Part A review. 6. `packages/ui` moves (file field, upload, focus helper) with stories; screens, texts, help. 7. Full gate and one manual upgrade.

## 6. Non-functional requirements

| Area | Target | Criteria |
|---|---|---|
| Performance NFR-04 | p95 under 500 ms for list and card with 100,000 complaints | AC-NFR-01 |
| Privacy, invariants 3 and 8 | No author data in staff answers; no staff name, comment or unit of work in public answers; none in events or service logs | AC-NFR-02 |
| Accessibility NFR-03 | WCAG 2.2 AA | AC-NFR-03, AC-NFR-04 |
| Small screens, languages | 360 px; `uk` and `en` | AC-NFR-05, AC-NFR-06 |

Security, performance and accessibility passes are required.

## 7. Open items

None. Known limits: files of an unfinished closing stay attached while the complaint is active (4.3); a unit without active executors is not marked (DF-06); a catalog outage stops transfer, rejection and closing; a changed list can repeat or miss an entry between pages.

## 8. As built

Accepted on 2026-12-25, commit `8c279c4`. Built as specified, with these differences:

- 4.8: when the button that opened a form is gone, "Cancel" moves the focus to the page heading, not to a message, because the message closes together with the form.
- Session warning: every request of staff extends the session, so "Refresh" and a re-read at focus move the warning. The note in the test plan is corrected.
- The sign-in page says "Your unfinished work is kept while this tab stays open.", because staff now also leave comments and files behind.
- Added after review: the place chosen in a form belongs to that form, so a lost answer or a changed complaint can never send it to another unit (`action-form.spec.ts`).
- Added after the accessibility pass: a complaint that disappears and a wrong date range are announced; "Refresh" announces the present status, and that hidden text is emptied when it is outdated.

For later developers: `ReturnedMeanwhile`, `TransferWithoutAnswer` and the other stories of `complaint-actions.stories.tsx` hold the rules for messages and focus. API tests that count complaints of a building use the reserved objects of `tests/api/src/fixtures/complaints.ts`.

Open:

- `CLOSED` lists of a platform admin without a city, and filters that match almost nothing, read the whole history; "Only mine" does not use its index (`reviews/nfr-performance.stage1-queue.md`, P-1, P-2).
- Unit names are not cached, so every list waits 1.5 s while `catalog-service` hangs.
- No automated test proves that no timer refreshes a list.
- `reopen` in the history of actions has no text before delivery 6b.

Known limits and decisions: `reviews/human-review.stage1-queue.md`.
