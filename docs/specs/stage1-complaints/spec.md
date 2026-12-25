# Spec: stage1-complaints

Stage 1, step 5: `complaint-service` and the resident's screens. Tier: critical (personal data, account deletion, permissions, new service and database, an append-only log, public and internal contracts, events).

Sources, in order of authority: `docs/app-core/REQUIREMENTS.md`, the invariants in `docs/app-core/app.md` and `ARCHITECTURE.md`; `reviews/reconcile.stage1-complaints.md` with the human's answers of 2026-12-25; the defaults of `reviews/ba-business.stage1-complaints.md` and `reviews/ba-technical.stage1-complaints.md`; `risk.md`; `TESTING.md`, `docs/PROJECT-SPECIFICATION.md`, `docs/specs/stage1-media/spec.md` and the code.

## 1. Goal and user value

A resident can report a problem on a map object with photos or a video, sees at once that it was accepted, can follow it, and can say "I have the same problem" instead of reporting it twice. Anybody can see the history of an object without learning who complained. A complaint is never lost, doubled or left linked to a deleted account, whatever fails on the way.

## 2. Scope

### 2.1 In scope

Built and reviewed in two parts, A first.

- **Part A, service.** `complaint-service` (database, log, submission, public history and page, own complaints, subscriptions, consumers of media results and deleted accounts, `complaint.created.v1`); `catalog-service` (internal read of routing and settings, public limits); `media-service` (list of unattached files for residents and staff); `api-gateway`; queue declarations in the `identity-service` and `media-service` relays; contracts, permission matrix, environment scripts, test stack, CI.
- **Part B, resident screens** in `citizen-web` and `packages/ui`: two tabs and the button in the object window, the form with upload, "My complaints", the own complaint page, the public complaint page, the new deletion text.
- Requirements: CMP-01 to CMP-11, HIS-01 to HIS-07, PRV-01, PRV-02, PRV-03 (author), PRV-06 (read rule), PRV-07, LIF-01, LIF-02, LIF-10, SLA-01, SLA-05, AUTH-02, AUTH-05, ROLE-02, ROLE-04, NOT-06 (the page address), NFR-01 to NFR-04, NFR-06, invariants 1 to 9.

**No help article** is written: DOC-01 and DOC-02 give the portal and the admin panel a "Help" section; the resident application has none. DOC-05 is met by `docs/PROJECT-SPECIFICATION.md` (`ba-spec-update`).

**Release.** Step 5 is not released to residents before steps 6 and 7: nothing can be moderated, closed or emailed, although the CMP-07 message promises an email.

### 2.2 Deferred (recorded so that it is not lost)

| What | Step |
|---|---|
| Staff list, card, "Unrouted" queue; take, release, transfer, reject, close with evidence, moderation; their events and error codes (`EVIDENCE_REQUIRED`, `INVALID_TRANSITION`, `VERSION_CONFLICT`); staff help articles | 6 |
| Reopening (API, button, `REOPEN_WINDOW_EXPIRED`); earlier evidence after reopening (BA DF-08); reopening keeps the unit (DF-10) | 6 |
| Consumer of `staff.blocked.v1`; return of complaints when an executor loses a unit or the role, and by a portal admin (BA D-8, STF-06 wording, role table) | 6 |
| Sending an unrouted complaint on with unchanged category and district (LIF-02, LIF-08 wording); no transfer into a disabled category or a place without an active unit | 6 |
| Subscribers opening a rejected complaint (HIS-07 wording) | 6 |
| Moderation details: what a decision covers, changes, log (DF-09); controller and other-unit access (DF-13) | 6 |
| The human's acceptance of the history of closed complaints with real closing (reconciliation X-1) | 6 |
| Emails NOT-01 to NOT-03, the recipients read, the overdue job, `is_priority`, `complaint.overdue.v1`; no late confirmation for earlier complaints; which page an email links to | 7 |
| A bound on `max_photos` + `max_videos` (at most 30, the limit of the attach call); deleting a category that has complaints must ask `complaint-service` | 8 |
| Rate limits (OI-01), retention of complaint text and files, consent text, legal status and the word «звернення» | Before launch |

### 2.3 Stand-ins

| Not built | Stand-in in this step |
|---|---|
| Staff actions | A test helper `complaint-fixture` (`take`, `close` with evidence file IDs, `reject` with reason and comment, each at a given time) that runs the domain model and the service's store, attaching evidence through the media internal call. It writes the log, publishes no event, is not part of any start script and never writes a status by SQL |
| Moderator | Tests set `moderation_status` and `is_hidden` by SQL |
| Admin panel | Tests change settings, categories and routes by SQL in the `catalog` database |
| Network faults | A test helper **fault proxy** (`packages/test-kit`): an HTTP forwarder placed between `complaint-service` and a dependency that, per path, can hold a request, delay it (also after the caller has given up), forward it and drop or hold the answer |
| Time | A test entry point of `complaint-service` with a settable clock, as in `identity-service`. It moves domain time only: session assertions, recovery leases and database time are unaffected |

## 3. Decisions

### 3.1 Human decisions (2026-12-25, all as proposed)

| ID | Decision |
|---|---|
| D-01 (Q-1) | Service and resident screens. Everything staff do, moderation and reopening are step 6 |
| D-02 (Q-2) | A file uploading or failed: submission refused, form content kept. Processing: accepted. All fail later: the complaint stays valid, the author sees why, no files are added later |
| D-03 (Q-3) | No department found: accepted, waits for the portal admin. Catalog unavailable: refused with a clear message |
| D-04 (Q-4) | Deleted account: complaints stay with text and files, the link is erased, the log says "author" without an ID, subscriptions are deleted, new dialog text (BA D-5) |
| D-05 (Q-5) | "I have the same problem": shows category, status and date, text only after approval; not for own complaints; can be undone |
| D-06 (Q-6) | Public complaint page and author's page are separate |
| D-07 (Q-7) | File limits and the daily limit: a new public address in `catalog-service`; "my unattached files" also for executors |
| D-08 (Q-8) | Business DF-01 to DF-07, DF-11, DF-12, DF-14; technical D-11, D-12; the number is for the author and staff only |
| D-09 (X-1) | No staff API in step 5; closed history is built now and tested with data made through the domain model |
| D-10 (X-2) | The complaint number is not public |
| D-11 (gate 1) | New wording of CMP-02, CMP-06, CMP-10, CMP-11, PRV-07 and of ARCHITECTURE 5 and 8 (already in the documents) |

### 3.2 Defaults

**(B)** business, **(T)** technical and **(K)** risk triage come from the reports; **(W)** was added while writing this spec. Please review (W) and (K) at approval.

| ID | Default |
|---|---|
| DF-01 | A guest sees "Sign in" in the "My complaints" tab. After signing in through "Submit a complaint", the form for the same object opens (B) |
| DF-02 | The form offers only enabled categories, with examples. A category disabled meanwhile: refused, text and files kept (B) |
| DF-03 | City, district, object title and type come from `geo-service`, never from the browser (B, T) |
| DF-04 | A repeat of the same form returns the first complaint. The same key with other content is refused. A refused attempt can be corrected and sent again (B) |
| DF-05 | Daily limit: every saved complaint of that city and local day counts, also rejected ones; repeats, refusals and subscriptions do not; simultaneous submissions cannot exceed it; the message says when the next one is possible (B, D-11 of T) |
| DF-06 | Catalog, map or file service unavailable: a clear message, nothing saved, text and files stay. Broker or email down: submission works (B) |
| DF-07 | The number is short, unique on the platform, never reused (B). Ascending integer from 100001, gaps possible (W, OI-05) |
| DF-11 | All own unattached files are listed in every state, with preview, reason and expiry. The form offers those of the same city; others can only be removed (B) |
| DF-12 | Similar complaints appear when a category is chosen, newest first, and never block submission (B) |
| DF-14 | Interface texts are those of 4.11 (B) |
| DF-20 | No confirmation email is sent later for complaints of this step (D-12 of T) |
| DF-21 | Names of category, object and district, and the city's time zone, are copied into the complaint at submission (T) |
| DF-22 | Only active complaints can be joined; unsubscribing works in every status (B, K) |
| DF-23 | Two event queues, so that a failing file event never holds up an account deletion (K) |
| DF-24 | Ports 3007 (development) and 4007 (API tests); databases `complaint`, `complaint_test`, `complaint_api` (W) |
| DF-25 | A draft lives only in the page's memory: never in browser storage or the address (W, OI-04) |

### 3.3 Proposed documentation wording

Approved together with the criteria and edited after approval. `REQUIREMENTS.md` needs no change.

**`ARCHITECTURE.md` section 5, `complaint-service`**, replace the list with the tables of 5.2.

**Section 8**, add to the resident table:

> | GET | `/me/similar-complaints` | Active complaints on an object in a category, marked own or joined |
> | GET | `/complaints/{id}/subscription` | Whether the complaint is the caller's own or joined |

and to the portal table nothing (`GET /staff/media` is there).

**Section 9**, add: "`complaint.created.v1` holds `complaintId`, `cityId`, `districtId`, `categoryId` and `unitId` (or null). `complaint-service` has two queues, `complaint.accounts` and `complaint.media`, so that one cannot hold up the other." The consumers listed for `complaint.created.v1` are planned; none is bound in this step.

## 4. Functional behaviour

### 4.1 Roles and permissions

| Route | Guest | Resident | Staff session only |
|---|---|---|---|
| `GET /objects/{id}/complaints`, `GET /complaints/{id}`, `GET /cities/{id}/limits` | Yes | Same answer | Same answer |
| `POST /complaints`, `GET /me/complaints`, `GET /me/complaints/{id}`, `GET /me/similar-complaints`, `GET`, `PUT`, `DELETE /complaints/{id}/subscription` | 401 | Yes | 401 |
| `GET /media` | 401 | Own files | 401 |
| `GET /staff/media` | 401 | 401 | Executor: own files; controller and admins: 403 |

Residents have a confirmed email (AUTH-02): an unconfirmed one cannot sign in. A staff member submits only with a resident session (ROLE-04). Somebody else's complaint under `/me/` and an unknown ID answer the same 404. Public routes never read a session: the gateway forwards no cookie to them, so their answers are the same for everybody and need no `identity-service` (C-6, D-06). There is **no optional session** in the gateway.

**Own and joined** (the public answers cannot say it): the signed-in screens ask `GET /complaints/{id}/subscription` (`{own, subscribed}`) and `GET /me/similar-complaints` (items with `own`, `subscribed`).

### 4.2 Submission: input and checks

`POST /complaints`, header `Idempotency-Key` (a UUID, required), body exactly `{objectId, categoryId, description, mediaIds}`. Any other field (`authorId`, `cityId`, `districtId`, `unitId`, `status`, ...) is refused with 400, never ignored.

| Check | Answer |
|---|---|
| Missing or non-UUID key; malformed ID; `mediaIds` empty, over 30 or repeated | 400 `VALIDATION_FAILED` naming the field |
| `description`, trimmed, not 10 to 2000 characters (code points), or containing U+0000 or a lone surrogate | 400 on `description` (before any other service is called) |
| Object unknown, or its city unpublished or disabled | 404 `NOT_FOUND` |
| Object hidden | 409 `CONFLICT`, `objectId` |
| Category unknown or of another city than the object | 400 on `categoryId` |
| Category disabled | 422 `CATEGORY_DISABLED` |
| A file unknown, removed, expired, of another account or city, or attached elsewhere | 404 `NOT_FOUND`, one error per such file: `mediaIds[n]`, reason `FILE_UNAVAILABLE` |
| Otherwise, a file `UPLOADING` or `FAILED` | 409 `CONFLICT`, one error per such file: `FILE_UPLOADING`, `FILE_FAILED` |
| More photos or videos than the city allows | 422 `MEDIA_LIMIT_EXCEEDED` |
| Daily limit reached | 429 `DAILY_LIMIT_REACHED` with `Retry-After` = seconds to the next local midnight of the city |
| Geo, catalog or media unavailable or slow | 502 `UPSTREAM_UNAVAILABLE` |
| Database unavailable | 503 |

A refusal saves no complaint, log entry or event, leaves the files as they were and leaves the key free. Success is 201 `{id, number}`.

**What is saved:** status `OPEN`; `unit_id` from the route of category and district, empty when there is no route or its unit is inactive (LIF-02); `due_at` = submission time + the city's `resolution_hours` at that moment (SLA-01, SLA-05); `moderation_status` `PENDING`; `is_priority` false; the trimmed description; the snapshots of DF-21; one log entry; one `complaint.created.v1`.

**No route or no catalog.** "No route" is only a successful catalog answer. A catalog that does not answer, answers an error, does not know the city or lacks a setting refuses the submission; it never produces an unrouted complaint and never falls back to a constant (invariant 9). A district the catalog has not yet read has no route (OI-06).

**Daily limit (CMP-10).** The day is the calendar day of the complaint's city in its time zone (days of 23 and 25 hours included). Checked early, and again under a lock per resident and city in the saving transaction, which decides.

### 4.3 Order of saving and attaching

1. Validate the input. No calls.
2. Look up the submission record of (resident, key), 4.4.
3. Read object and city time zone (geo), then rules (catalog; the two reads may run together when the city is known), then file facts (media `query`). Apply the checks of 4.2. Nothing is recorded yet. On a retry of an unfinished attempt, files already attached to its complaint ID are accepted; a refusal then releases them and deletes the record.
4. **Record the attempt** and commit: new complaint ID, file IDs, request hash, a lease; one `complaint_media` row per file with status `PROCESSING`.
5. Call media `attach` (`REPORT`, with that complaint ID). A definite refusal (400, 404, 409) deletes the record and is answered by 4.2. An unknown outcome (timeout, broken connection, 5xx) keeps the record, frees the lease and answers 502.
6. **Save in one transaction:** erased-account check, lease still held, daily limit, complaint, log entry, event, file states from the attach answer, record marked saved. A refusal here (limit, account deleted) releases the files and deletes the record. A database failure or an unknown commit result keeps the record, frees the lease (if the database cannot be reached, the lease ends by itself) and releases nothing.
7. Answer 201.

**Time budget.** The gateway gives up after 5 s. Each call to geo, catalog or media is limited to 1.5 s, and saving does not start later than 4 s after the request arrived (then 502). So the service answers within 5 s.

**File states.** A state `READY` or `FAILED` is final: neither a later write of `PROCESSING` nor the attach answer replaces it. An event for a file the service has no row for is normal and is acknowledged. An event that arrives between steps 4 and 6 finds its row.

### 4.4 Repeats and the key

- The key belongs to one resident: two residents using the same key are unrelated.
- "Same content" is the same object, category, trimmed description and set of file IDs.
- **Saved** record, same content: 200 `{id, number}` of the first, decided before every other check, so also after the limit is reached, the category is disabled, the object hidden, or geo, catalog and media are down. Other content: 409 `CONFLICT`, field `Idempotency-Key`, reason `REUSED`; nothing changes.
- **Request still running** with that key: the second one waits for it up to 3 s and returns its result (200); otherwise 409 `CONFLICT` with `Retry-After: 1`. Never two complaints. The lease of a request lasts 6 s: longer than any request, shorter than the time before recovery. After a crash a repeat therefore gets 409 for at most 6 s and then continues the attempt.
- **Unfinished** record (no request running), same content: the same complaint ID is used again (attach is repeatable only for it). Other content: the old attempt is given up (its files released at once and again by recovery) and a new one starts.
- **Retention:** saved records are kept while the account exists (at most one per complaint). Unsaved ones are deleted at refusal or by recovery.

### 4.5 Recovery of unfinished attempts

A job (every 30 s, several instances safe) takes records that are not saved and whose last activity is older than **120 s**. Under the lock of the record, and only after confirming that no complaint with that ID exists, it releases the files. It marks the record released and, after another 120 s, releases once more and deletes it with its rows. A client retry and recovery cannot hold the same record; a request that lost its lease cannot save.

**A given-up attempt has no key.** Before any release call, by a request or by recovery, the key is removed from the record. A release whose caller has given up can still arrive; it must not meet a complaint that a repeat has saved under the same ID. A repeat after that starts a new attempt with a new complaint ID. Until the old files are free (at most the time recovery needs) it is answered 404 `FILE_UNAVAILABLE`.

**Why 120 s:** a request ends within 5 s; an attach that the caller has given up on can still commit inside `media-service` only as long as its connection and statement limits allow (2 s and 5 s per statement, under 30 s in all). 120 s is four times that, and the second release catches an attach that committed even later. Both intervals are configuration (5.6).

| Failure | Result |
|---|---|
| Before the attempt is recorded | Nothing exists; a retry starts afresh |
| Recorded, attach not arrived | Retry: attaches and saves. No retry: recovery deletes the record; files stay unattached |
| Attach done, complaint not saved (crash, lost answer) | Retry: same ID, saves. No retry: files released, unattached with 24 h |
| Attach arrives after the first release | Second release frees the files |
| During saving | All or nothing; then as above |
| Saved, answer lost | Retry returns the complaint; recovery never touches it |
| Release call fails or its answer is lost | The record stays without its key and is tried again |

### 4.6 Events consumed

| Queue | Event | Effect |
|---|---|---|
| `complaint.media` | `media.ready.v1`, `media.failed.v1` | State and reason of every row with that file, if still `PROCESSING` |
| `complaint.accounts` | `citizen.deleted.v1` | 4.7 |

Each handler makes no HTTP call, stores `eventId` and ignores order and repeats. A message that can never be processed goes to the queue's dead-letter queue; a temporary failure never does and is retried. Because the queues are separate, a failing file event does not delay deletions. A complaint whose files all fail stays `OPEN` with its deadline and unit (D-02).

### 4.7 Account deletion (PRV-07)

In one transaction, under a lock per resident: remember the hash of the resident ID for 10 minutes; empty `author_id` of the resident's complaints; delete the resident's subscriptions; delete saved submission records; in unsaved ones empty author, key and hash (recovery releases their files). Complaints, text, files and log stay. A submission or subscription that reaches its write afterwards is refused with 401 and its files are released; one written before is covered by the deletion. So, whatever the order, nothing stays linked. No reading or writing of the log is needed: it never held the resident's ID.

The resident's ID exists only in `complaint.author_id`, `complaint_subscriber`, `submission` and as a hash in `erased_citizen`. It is never in `complaint_log`, an event, the outbox or a service log of `complaint-service`.

### 4.8 Reading

**Public history** `GET /objects/{id}/complaints`: two groups in one list: `CLOSED` by closing time, then `OPEN` and `IN_PROGRESS` by submission time, newest first in each (HIS-02, HIS-03), ties by ID. `REJECTED` never (HIS-07). Cursor paging, `limit` 1 to 100, default 50; the cursor carries the group and position, works across the border of the groups and belongs to its object; a bad or foreign one is 400. A complaint that changes group between two pages may appear twice or be missed until reload; screens drop duplicates. Unknown object: 200, empty. Unknown or repeated query parameters on any list of `complaint-service`: 400.

**Public fields** (closed schema): `id`, `status`, `category {id, name}`, `createdAt`, `closedAt?`, `timeZone`, `cityId`, `districtId`, `objectId`, `object {type, title, detail, districtName}`, and `description` only when moderation is `APPROVED`. Never number, author, unit, assignee, deadline, priority, moderation state, version or comments. History items also carry `evidenceCount` for closed ones, and no links. The page `GET /complaints/{id}` adds `files` (public report files) and `evidence`, each `{kind, preview, file}` links.

| Moderation (step 6 sets it) | Description | Resident's files | Evidence |
|---|---|---|---|
| `PENDING` (all complaints of this step) | Hidden | Hidden | Public unless hidden |
| `APPROVED` | Public | Public unless hidden | Public unless hidden |
| `TEXT_HIDDEN` | Hidden | Public unless hidden | Public unless hidden |

Links are asked from media only for files the viewer may see. The public page answers 404, identical to an unknown ID, for a rejected complaint and for a complaint of a disabled or unpublished city, which are also left out of history and similar lists (OI-02).

**Author.** `GET /me/complaints` (newest first, `objectId` filter, same paging): `id`, `number`, `status`, `category`, `createdAt`, `closedAt?`, `object`, `cityId`, `timeZone`, `rejection?`, `failedFiles` (`NONE`, `SOME`, `ALL`). `GET /me/complaints/{id}` adds `description`, every file with `status`, `reason?` and links when ready, `evidence`, `closingComment?`, `rejection? {reason {code, name}, comment}` (OI-03). `GET /me/similar-complaints?objectId&categoryId` (both required, same paging): active complaints of that object and category, newest first, public fields plus `own` and `subscribed`.

**Outages (NFR-06).** Reads use only the complaint database, plus media for links. History, lists and pages work while geo, catalog, identity (public routes) or RabbitMQ are down; with media down they answer 200, the two complaint pages without links and with `filesUnavailable: true` (lists never have links). Which cities are published is a copy read from `geo-service` every 60 s; a failed read changes nothing.

**Snapshots.** A renamed or disabled category, a renamed or hidden object and a renamed district do not change existing complaints. A hidden object keeps its history and refuses new complaints.

### 4.9 Subscriptions

`PUT` 204, repeated 204 and one row (CMP-06). Own complaint: 409. Not active: 409. Rejected, unknown or disabled city: 404. `DELETE` 204 for any well-formed ID, joined or not, in every status. `GET` `{own, subscribed}`, 404 where the public page is 404.

### 4.10 Screens (part B)

**Object window.** A button "Submit a complaint" and two tabs, "Object history" (first) and "My complaints" (CMP-01); "Nearby" stays below them. Tabs follow the WAI-ARIA pattern: arrows, Home, End, one tab stop.

| Area | States |
|---|---|
| History tab | Loading; empty; "Resolved" then "In progress and waiting" groups with "Show more"; error with retry. Each entry: status, category, date, link to the public page; description only if public; a closed one has "Show evidence", which loads on demand |
| My tab | Guest: "Sign in" (returns to the object); loading; empty; list with number, status, category, date, link to the own page; error with retry |
| Button | Hidden object: no button, the tabs stay; guest: leads to sign-in and back to the form (AUTH-05, DF-01), also through registration with email confirmation |

**Form** (inside the window, address `?object={id}&view=report`; a guest on it is sent to sign in):

- Category as a radio group, each with its examples; only enabled ones.
- Description with the hint, a character counter and "do not include personal data".
- File limits of the city (CMP-11); file picker (several at once). Each file: name, progress, then "processing", "ready" with preview, or "failed" with its reason, plus Remove and, after an upload error, Try again. A file over the size or count limit or of another format is refused at once, naming it; the other files and the text stay (CMP-04).
- "Your earlier files": unattached files (DF-11). Those of this city can be added or removed; of another city only removed.
- After a category is chosen, similar complaints (DF-12): status, date, text if public, "I have the same problem" / "Unsubscribe", or "Your complaint". Failure to load them does not block the form.
- Send. While a file is uploading or failed it is refused on screen with the file named; processing files are accepted. During sending the button is busy and cannot send twice.
- One key per opened form; a repeat after an unknown outcome reuses it. A 409 with `Retry-After` is repeated automatically for up to 10 s. `REUSED` shows "already sent" with a link to "My complaints".
- Errors are those of 4.11, at the field or the file, with focus on the first one; nothing typed or uploaded is lost. A lost session (401) keeps the draft in memory and offers sign-in; after password sign-in in the same page the draft is back; after a reload or Google sign-in the files are under "Your earlier files" (DF-25).
- Limits or categories cannot be loaded: message and retry; sending unavailable.
- Success: the CMP-07 sentence and the number; closing it goes to the district map of the object without the window (CMP-08). Back does not return to the sent form.
- **Unsaved work.** With typed text or files added in this form, Close, Escape, Back and choosing another page ask "Discard this complaint?" (Keep editing is focused; Escape keeps). Reload or closing the tab uses the browser's own warning. An untouched form closes at once. Discarding does not delete uploaded files.

**Pages.** `/my-complaints` (header link for a signed-in resident; a guest is asked to sign in): all own complaints, rejected ones with the reason (HIS-06), and a note when files failed. `/my-complaints/{id}`: full view. `/complaints/{id}`: public view; signed-in residents get "I have the same problem" or "Unsubscribe" (active or joined), or for an own complaint a link to its own page; guests get a sign-in link that returns here. Each has loading, error with retry and not-found states. Times are shown in the city's time zone.

**Account deletion dialog:** the text of 4.11, the same for everybody.

**All screens:** `uk` and `en`, usable from 360 px without horizontal scrolling, keyboard only, statuses in words (not colour alone), errors tied to fields, changes of file state, result counts and outcomes announced, focus moved to the new view's heading and returned on close; photos have the alternative text "Photo n of m", videos have controls and no autoplay. Components shared with later applications live in `packages/ui` with stories for every state above.

### 4.11 Interface texts (for approval)

| Use | English | Українська |
|---|---|---|
| Button | Submit a complaint | Подати звернення |
| Tabs | Object history; My complaints | Історія об’єкта; Мої звернення |
| Header link, page title | My complaints | Мої звернення |
| History groups | Resolved; In progress and waiting | Вирішені; У роботі та в черзі |
| History empty | There are no complaints about this object yet. | Щодо цього об’єкта ще немає звернень. |
| Own empty (object; page) | You have no complaints about this object.; You have not submitted any complaints yet. | У вас немає звернень щодо цього об’єкта.; Ви ще не подавали звернень. |
| Guest in tab | Sign in to see your complaints. | Увійдіть, щоб побачити свої звернення. |
| Loading; more | Loading complaints…; Show more | Завантаження звернень…; Показати ще |
| Statuses | Waiting; In progress; Resolved; Rejected | Очікує; У роботі; Вирішено; Відхилено |
| Dates | Submitted {{date}}; Resolved {{date}} | Подано {{date}}; Вирішено {{date}} |
| Hidden text | The description and files are shown after moderation. | Опис і файли будуть показані після модерації. |
| Evidence | Show evidence; Evidence | Показати докази; Докази виконання |
| Media | Photo {{number}} of {{total}}; Video; Files cannot be shown right now. | Фото {{number}} з {{total}}; Відео; Зараз неможливо показати файли. |
| Page | Complaint; Complaint No. {{number}}; This complaint does not exist or is not public. | Звернення; Звернення № {{number}}; Такого звернення немає або воно не є публічним. |
| Join | I have the same problem; You follow this complaint.; Unsubscribe; Your complaint | У мене та сама проблема; Ви стежите за цим зверненням.; Не стежити; Ваше звернення |
| Join, guest; not possible | Sign in to follow this complaint.; This complaint is no longer active. | Увійдіть, щоб стежити за цим зверненням.; Це звернення вже не активне. |
| Form | New complaint; Category; Description; Photos and video; Send | Нове звернення; Категорія; Опис; Фото та відео; Надіслати |
| Description hint | 10 to 2000 characters. Do not include personal data. | Від 10 до 2000 символів. Не вказуйте персональні дані. |
| Counter | {{number}} of 2000 | {{number}} із 2000 |
| Limits | Photos: up to {{photos}}, {{photoMb}} MB each. Video: up to {{videos}}, {{videoMb}} MB, 5 minutes. | Фото: не більше {{photos}}, до {{photoMb}} МБ кожне. Відео: не більше {{videos}}, до {{videoMb}} МБ, до 5 хвилин. |
| Picker; earlier | Choose files; Your earlier files | Вибрати файли; Ваші раніше завантажені файли |
| Earlier, other city; expiry | Uploaded for another city. It can only be removed.; Will be deleted {{time}} | Завантажено для іншого міста. Можна лише видалити.; Буде видалено {{time}} |
| File actions | Add; Remove; Try again | Додати; Вилучити; Спробувати ще раз |
| File states | Uploading {{percent}}%; Processing; Ready; Upload failed | Завантаження {{percent}} %; Обробляється; Готово; Не вдалося завантажити |
| `TOO_LARGE` | The file is too large. | Файл завеликий. |
| `UNSUPPORTED_FORMAT` | This format is not accepted. Use JPEG, PNG, WebP, HEIC, MP4, MOV or WebM. | Цей формат не приймається. Використовуйте JPEG, PNG, WebP, HEIC, MP4, MOV або WebM. |
| `TOO_LONG` | The video is longer than 5 minutes. | Відео довше за 5 хвилин. |
| `DAMAGED` | The file is damaged and cannot be read. | Файл пошкоджений, його неможливо прочитати. |
| `UNSAFE` | The file did not pass the safety check. | Файл не пройшов перевірку безпеки. |
| `PROCESSING_FAILED` | The file could not be processed. | Не вдалося обробити файл. |
| Count over | No more files of this kind can be added: {{name}} | Більше файлів цього типу додати не можна: {{name}} |
| Upload places full | You have too many unused files. Remove some and try again. | У вас забагато невикористаних файлів. Вилучіть частину та спробуйте ще раз. |
| Missing category; description; file | Choose a category.; Write 10 to 2000 characters.; Add at least one photo or video. | Виберіть категорію.; Напишіть від 10 до 2000 символів.; Додайте принаймні одне фото або відео. |
| File not ready | Wait until {{name}} is uploaded, or remove it. | Дочекайтеся завантаження файлу {{name}} або вилучіть його. |
| File failed | Remove {{name}} to send the complaint. | Вилучіть файл {{name}}, щоб надіслати звернення. |
| File unavailable | The file {{name}} is no longer available. Remove it and upload it again. | Файл {{name}} більше недоступний. Вилучіть його та завантажте знову. |
| Category disabled | This category is no longer available. Choose another one. | Ця категорія більше недоступна. Виберіть іншу. |
| No categories | No categories are available for this city. | Для цього міста немає доступних категорій. |
| Object gone | A complaint about this object can no longer be submitted. | Подати звернення щодо цього об’єкта вже неможливо. |
| Daily limit | You have reached today’s limit of complaints in this city. You can submit the next one from {{time}}. | Ви досягли денного ліміту звернень у цьому місті. Наступне можна подати з {{time}}. |
| Service down | Your complaint was not sent. Your text and files are kept. Try again a little later. | Звернення не надіслано. Ваш текст і файли збережено. Спробуйте трохи пізніше. |
| Load failed (form) | Could not load the form. Try again. | Не вдалося завантажити форму. Спробуйте ще раз. |
| `REUSED` | This complaint has already been sent with its earlier content. See "My complaints". | Це звернення вже надіслано з попереднім змістом. Перегляньте «Мої звернення». |
| Sending | Sending… | Надсилання… |
| Success (CMP-07) | Your complaint has been submitted. We will email you about the outcome. | Ваше звернення подано. Ми повідомимо вас про результат електронною поштою. |
| Success number | Complaint number: {{number}} | Номер звернення: {{number}} |
| Discard | Discard this complaint?; The text will be lost.; Keep editing; Discard | Видалити чернетку?; Текст буде втрачено.; Продовжити редагування; Видалити |
| Failed files, list | Some files could not be processed.; None of the files could be processed. | Частину файлів не вдалося обробити.; Жоден файл не вдалося обробити. |
| Rejection, closing | Reason for rejection: {{reason}}; Comment | Причина відхилення: {{reason}}; Коментар |
| Deletion dialog | Your data will be erased for good and you will be signed out on every device. Complaints you have submitted will stay, with their text and files, but will no longer be linked to you. Work on them will continue, but you will not get emails about them or be able to reopen them. This cannot be undone. | Ваші дані буде видалено назавжди, а на всіх пристроях буде виконано вихід. Подані вами звернення залишаться разом із текстом і файлами, але більше не будуть пов’язані з вами. Робота над ними триватиме, проте ви не отримуватимете листів про них і не зможете відкрити їх повторно. Скасувати це неможливо. |

Existing texts for close, cancel, retry, sign-in, network and unknown errors are reused. No native reader has checked the Ukrainian texts.

## 5. Technical design

### 5.1 Boundaries

```mermaid
flowchart LR
    C[citizen-web] --> GW[api-gateway]
    GW --> CMP[complaint-service]
    CMP -. public API .-> GEO[geo-service]
    CMP -. internal .-> CAT[catalog-service]
    CMP -. internal .-> MED[media-service]
    CMP --> DB[(complaint)]
    CMP --> MQ{{RabbitMQ}}
    MQ -- complaint.media, complaint.accounts --> CMP
    GW --> CAT
    GW --> MED
```

Layout `domain / application / infrastructure / api`; `domain/` imports no framework; time through `Clock`. Only the domain model changes a status (invariant 2). No other database is read (invariant 5). No new major dependency.

**Domain changes:** `submitComplaint` returns the complaint **and its log entry** (action `submit`, no previous status); it accepts only `PROCESSING` and `READY` files; a resident actor in a log entry has no ID (the command actor keeps it for checks); the complaint gains number, moderation status and snapshots. Media `kind` and optional `ownerId` are mapped at the boundary.

### 5.2 Data model (`complaint` database)

- `complaint`: id, number (sequence from 100001), author_id?, city_id, city_timezone, district_id, object_id, object_snapshot (type, title, detail, district name), category_id, category_name, unit_id?, assignee_id?, description, status, moderation_status, is_priority, sla_started_at, due_at, created_at, closed_at?, resolution_no, closing_comment?, rejection_code?, rejection_name?, rejection_comment?, version
- `complaint_media`: complaint_id, media_id, media_type (`PHOTO`, `VIDEO`), kind (`REPORT`, `EVIDENCE`), resolution_no?, status, reason?, is_hidden; unique (complaint_id, media_id). No reference to `complaint`: rows exist from the attempt on
- `complaint_log`: id, complaint_id, actor_type, actor_id?, action, from_status?, to_status, payload, created_at. A trigger refuses update, delete and truncate; a constraint requires `actor_id` to be empty unless the actor is staff. The payload of `submit` holds IDs only
- `complaint_subscriber`: complaint_id, citizen_id, created_at; unique pair
- `submission`: id, author_id?, idempotency_key?, request_hash?, complaint_id, city_id, state, lease_token?, lease_until?, updated_at; unique (author_id, idempotency_key)
- `city`: id, published, timezone, synced_at (copy of the public city list)
- `erased_citizen`: id_hash, erased_at
- `outbox`, `processed_event`

Indexes serve history per object and group, own list per author, the daily count and similar complaints.

### 5.3 Public API (OpenAPI first)

Operations of 4.1 to 4.9, closed schemas, `Cache-Control: no-store`, unsafe methods need an allowed `Origin` and `x-msrp-csrf: 1`. New `ProblemCode`: `CATEGORY_DISABLED`, `DAILY_LIMIT_REACHED`. New `FieldReason`: `FILE_UNAVAILABLE`, `FILE_UPLOADING`, `FILE_FAILED`, `REUSED`.

- `GET /cities/{cityId}/limits` (catalog): `{maxPhotos, maxPhotoBytes, maxVideos, maxVideoBytes, complaintsPerDay}`; sizes are the effective ones (at most 268,435,456). 400 malformed ID; 404 unknown, unpublished or disabled city; 503 a setting missing.
- `GET /media`, `GET /staff/media` (media): own, not attached, not removed, not expired files, newest first, cursor paging; each a `MediaItem` plus `cityId`.
- **Gateway:** every route listed one by one. `POST /complaints` passes `Idempotency-Key`; no other client header is added. `/me/complaints...` and `/me/similar-complaints` go to complaint, `/me` stays identity; `/objects/{id}/complaints` goes to complaint, other object routes stay geo. Resident routes are introspected with audience `complaint-service`. `HttpClient` in `packages/ui` learns to send the key.

### 5.4 Internal API

- **Catalog:** `GET /internal/cities/{cityId}/submission-rules?categoryId&districtId`, new credential `CATALOG_COMPLAINT_TOKEN` which opens nothing else: `{category: {id, name, enabled} | null, unitId | null, resolutionHours, reopenWindowHours, complaintsPerDay, maxPhotos, maxVideos, rejectionReasons}`. `category` null when unknown or of another city; `unitId` null without a route or with an inactive unit. 404 unknown city; 503 never read or a setting missing.
- **Media:** `query`, `attach`, `release`, `links` as built; no change.
- **Geo:** public `GET /objects/{id}` and `GET /cities`.
- `complaint-service` accepts only the gateway's credential (`COMPLAINT_GATEWAY_TOKEN`) with a valid assertion for its account routes. `/health/live` and `/health/ready` (database only).

### 5.5 Events and queues

`complaint.created.v1` `{complaintId, cityId, districtId, categoryId, unitId: uuid | null}`, through the outbox. **No queue is bound to it**; `notification.events` and `media.events` keep their names, arguments and bindings.

`complaint.accounts` (`citizen.deleted.v1`) is declared by the identity relay and by `complaint-service`; `complaint.media` (`media.ready.v1`, `media.failed.v1`) by the media relay and by `complaint-service`; each with a `.dlq`, quorum, no delivery limit. So events sent before the first start of `complaint-service` wait.

### 5.6 Configuration, upgrade, tests

New: `COMPLAINT_DATABASE_URL`, `COMPLAINT_TEST_DATABASE_URL`, `COMPLAINT_SERVICE_PORT` (3007), `COMPLAINT_SERVICE_URL`, `COMPLAINT_GATEWAY_TOKEN`, `CATALOG_COMPLAINT_TOKEN`, `COMPLAINT_RECOVERY_SECONDS` (30), `COMPLAINT_RECOVERY_AFTER_SECONDS` (120), `COMPLAINT_CITY_SYNC_SECONDS` (60); test entry point only: `COMPLAINT_TEST_CLOCK_PORT`. Reused: `MEDIA_COMPLAINT_TOKEN`, `MEDIA_SERVICE_URL`, `CATALOG_SERVICE_URL`, `GEO_SERVICE_URL`. The catalog refuses to start if any two of its four credentials are equal.

- **Existing installation:** `pnpm env:start` adds the variables, creates the database, migrates and starts the service; no volume is deleted and no existing data changes. `pnpm dev` alone stops at a missing variable. `db:migrate`, `ensure-databases.mjs` and `.env.example` gain the service.
- **Tests:** API stack with `complaint_api`, port 4007, own tokens, short recovery and sync intervals; `log-scan.spec.ts` reads the complaint log for tokens, links and marker text; permission matrix gets all new operations with own and another resident's complaint; `gateway-bypass.spec.ts` covers the new paths and the media list. Pacts: gateway to complaint; complaint to geo, catalog, media; message pacts identity and media to complaint; `turbo.json` orders them.

### 5.7 Logs

Route patterns, correlation ID, complaint ID, media ID, status, error kind. **Never** complaint text, resident ID, idempotency key, request bodies, tokens or links.

### 5.8 Build order

1. Contracts, documentation wording, pacts. 2. Domain changes with unit tests. 3. Database, catalog reads, submission, recovery, consumers (with fault and crash tests). 4. Reads, subscriptions, media list, gateway, matrix, API suite. Part A review. 5. `packages/ui` components and stories, screens, texts. 6. Full gate and one manual upgrade.

## 6. Non-functional requirements

| Area | Target | Criteria |
|---|---|---|
| Privacy PRV-01, PRV-02, PRV-07 | No resident ID in log, events, logs; public fields exactly | AC-NFR-01, AC-NFR-02 |
| Integrity | No lost or stuck file and no duplicate at any failure point | AC-14 to AC-25 |
| Performance NFR-04 | p95 under 500 ms for reads with the assumed volume: 100,000 complaints, 500 of them on one object, 200 of one resident, 30 unattached files (OI-07) | AC-NFR-03 |
| Submission time | p95 under 2 s locally; never later than 5 s | AC-NFR-04, AC-22 |
| Reliability NFR-06 | Reads without geo, catalog, media, identity, RabbitMQ; deletions not blocked by file events | AC-44, AC-49 |
| Accessibility NFR-03 | WCAG 2.2 AA on every new screen and story | AC-NFR-05 |
| Small screens, languages | 360 px; `uk` and `en` | AC-NFR-06 |

Security, performance and accessibility passes are required (`risk.md` 3).

## 7. Open items

Not settled by the decisions or accepted defaults. The criteria are written to the recommendation.

| ID | Question | Recommendation |
|---|---|---|
| OI-01 | No requirement limits the request rate of submission attempts, subscriptions or public history. The daily limit bounds only saved complaints | Accept for this step; decide before launch with the search limit (project OI-01). No criterion |
| OI-02 | A disabled or unpublished city: the business default hides its public complaint pages, the technical one keeps history. Neither is in the reconciliation | Hide from the public (as map and categories do); authors still see their own. AC-41 |
| OI-03 | HIS-06 requires the rejection reason. Does the author also see the rejection comment and the closing comment? | Yes (BA table D-6); staff must write them knowing this, so step 6 says it in their form. AC-37 |
| OI-04 | A session ends while the form is filled | Draft in memory only; lost on reload or Google sign-in, files stay under "Your earlier files". No personal text in browser storage. AC-67 |
| OI-05 | Number format. An ascending number shows authors roughly how many complaints exist | Accept; ascending from 100001 |
| OI-06 | A district added less than 2 minutes ago is unknown to the catalog | Save unrouted (LIF-02) instead of refusing. The test stack cannot create this state from outside, so it has no criterion: an integration test covers it |
| OI-07 | No data volume is given for NFR-04 | The volume of section 6 |

## 8. As built

Accepted on 2026-12-25, commit `89b97a1`. Built as specified, with these differences:

- AC-66: the form covers the header, so no header link can be used while it is open. Back to the sign-in page skips the question only when the session has ended.
- 4.2: a file that has expired but is not cleaned up yet is only noticed when it is attached. The answer then names the first such file, not all of them.
- 4.8: evidence before moderation is "Public unless hidden". The table is corrected.
- Added after review: an attempt loses its key before its files are released, so a late release cannot meet a new attempt (`late-release.spec.ts`).
- Added after the security pass: before an early refusal the service looks the key up again, so a repeat that overlaps the first request gets the saved complaint (`concurrency.spec.ts`).
- `pnpm dev` needs `--concurrency`, because Turborepo allows ten lasting processes (`scripts/dev-start.spec.mjs`).

For later developers: the integration tests of `complaint-service` run on their own (`test:integration:complaint`), and the files in `faults/` one after the other.

Open:

- Waiting up to 2 s for a database connection is not part of the 5 s limit.
- When the first request is itself refused, a simultaneous repeat of it can get 404 instead of the real reason.
- No test of their own: naming a file after a repeat in another order, and the interval at which links are renewed.
- Two one-line fixes made after the last review were not reviewed again.

Known limits and decisions: `reviews/human-review.stage1-complaints.md`.
