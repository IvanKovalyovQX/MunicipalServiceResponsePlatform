# BA technical review: stage1-queue

Stage 1 step 6. 2026-12-25. Read-only; no service or suite was run. **Verdict: MINOR QUESTIONS** (section 7). **Tier: critical** (permissions, irreversible status changes, personal data, public contract).

Paths below are relative to the repository. `CS` = `services/complaint-service/src`, `IS` = `services/identity-service/src`, `MS` = `services/media-service/src`.

## 1. Inputs reviewed

- `docs/app-core/` REQUIREMENTS, ARCHITECTURE, app.md, README; TESTING by search; `docs/PROJECT-SPECIFICATION.md` (3.4, 3.5, 5.3, 5.4, 11, 12); `docs/specs/stage1-complaints/spec.md` (scope table, 4.8, 7); `reviews/human-review.stage1-complaints.md` and `reviews/ba-technical.stage1-complaints.md` by search.
- complaint-service: whole domain, stores, submission and recovery, schema, outbox, access guard, test fixture. identity-service: roles, blocking, sessions, internal API, relay. catalog-service: API, reader, schema. media-service: attach, release, links, access, schema. api-gateway: routing, session, CSRF. Contracts, event kit, portal shell, shared complaint components, `tests/api` permission matrix.
- **Guard refusal:** one search over `reviews/*.md` was blocked because it included `ba-business.*` files. It was not retried in another form. `reviews/reconcile.*` is denied to this role as well, so earlier decisions are taken from the step 5 spec.
- **Not inspected:** query plans and timings, browser behaviour, most stories, integration tests in detail, notification-service beyond its pool.

## 2. Requirement to implementation map

| Requirement | What exists | Status | What changes |
|---|---|---|---|
| LIF-03, LIF-04 take | Domain `take`; version check | PARTIAL | Store command, route, unit check under the row lock |
| LIF-03 release | Domain `release` (assignee or system) | PARTIAL | Route; system release for blocked or changed staff |
| LIF-08 transfer | Domain `transfer` | CONFLICT | C-3: unrouted complaints, stale category name, disabled category |
| LIF-07 reject | Domain `reject`; reasons in the catalog's internal rules | PARTIAL | Route; no endpoint gives the portal the list of reasons |
| LIF-05, LIF-06 close | Domain `close`; media `attachments` with `EVIDENCE` | PARTIAL | Production flow and recovery (C-1); the fixture is not one |
| LIF-09, SLA-04 reopen | Domain `reopen` | PARTIAL | Route, button, earlier evidence, resident lock |
| LIF-10 log | Append-only table, trigger, `insertLog` | IMPLEMENTED | New action names; no reading query yet |
| LIF-02 unrouted queue | `unit_id` null; `take` refuses it | PARTIAL | List scope for the portal admin |
| PRV-04, PRV-06 moderation | Columns `moderation_status`, `is_hidden`; visibility functions in `CS/domain/visibility.ts` | PARTIAL | No moderation command exists in the domain |
| PRT-01, PRT-02 list | None | NOT IMPLEMENTED | Query, cursor, indexes |
| PRT-03 card | None. Subscribers table exists | NOT IMPLEMENTED | Card read, map, staff names (C-6) |
| PRT-04 | One owner of the state | IMPLEMENTED | Nothing |
| STF-06 | `staff.blocked.v1` is published; no queue is bound | PARTIAL | Consumer, race protection (C-2) |
| ROLE-01 to ROLE-03 | Signed assertion holds role, city and units | PARTIAL | `CS/api/access.ts` has no `staff` kind |
| DOC-01 to DOC-05 | Markdown in `docs/help/{en,uk}` | PARTIAL | New articles only. No Help screen exists (step 8) |

All six transitions exist in `CS/domain/transitions.ts`. **Missing in the domain:** moderation, sending on an unrouted complaint with unchanged category and district, a return by a portal admin (if wanted).

## 3. Feasibility and boundaries

- Feasible with the present services. No new service or database. The hardest part, routing, evidence attachment and visibility rules, was prepared in steps 3 to 5.
- **Freshness of permissions is good.** The gateway calls `introspect` on every request without a cache (`services/api-gateway/src/session.ts`), and that reads `staff` and `staff_role` now. The assertion lives 60 s (`packages/service-kit/src/assertion.ts`), so only requests already on their way are at risk (C-2).
- The caller must check role, city and unit; the domain says so in a comment. The unit must be compared **after** the row is locked, because a transfer may just have moved the complaint.
- The existing `submission` table cannot serve closings: `complaint_id` is unique in it, and recovery refuses to touch anything whose complaint exists.
- `complaint_media` must not hold evidence rows before the closing is saved: `provesClosing` selects by `resolution_no`, so rows of an abandoned attempt would become public when a colleague closes with the same number.

## 4. Conflicts and gaps

**C-1. CRITICAL. A late release can take the evidence away from a closed complaint.** In step 5 each new attempt gets a new complaint ID, so an old release cannot hit it. For a closing, the attachment key is (complaint, `EVIDENCE`, `resolutionNo`), and it is equal for every attempt at the same closing (`sameAttachment` in `MS/domain/media.ts`). Sequence: attempt 1 attaches, fails and sends a release that is delayed; attempt 2 attaches the same files and closes; the release then arrives. The files become unattached and are deleted after 24 h, which breaks invariant 1 with no way back. Copying the step 5 pattern as it is would build this in.
Without any release, a crash or a changed choice leaves files attached for ever, and `DELETE` answers 409 for them.
Default: record each closing attempt before attaching. Release only when the number is spent, meaning the complaint is closed with that number or is rejected, and only files that are not in `complaint_media`. Do it twice, as recovery does now. See T-1.

**C-2. HIGH. Blocking and role changes race with "take", and one event is missing.**
- `changeRole` in `IS/application/staff-administration.ts` publishes nothing, so complaint-service never learns that a unit or role was lost.
- A `take` that is on its way during a block can commit after the block event was handled. The complaint then stays in progress with a blocked assignee for good.
- There is no unblock event. A late `staff.blocked.v1` handled after an unblock would release complaints taken since.
- Comparing times does not close the gap: a session check between the start and the commit of the change still sees the old role with a later time. A revision number on the staff record, carried by the event and the assertion, does.
- Binding `staff.*` to the existing `complaint.accounts` queue is unsafe during an upgrade: the running version throws `InvalidEventError` for it, which sends the event to the dead-letter queue. A separate queue avoids this, and also keeps account deletion from waiting.

**C-3. HIGH. Transfer does not fit the unrouted queue and leaves wrong data.**
- The domain refuses the same category and district. An unrouted complaint whose route was added later can then never be sent on (LIF-02 against LIF-08).
- `transfer` changes `categoryId` but not `categoryName`. Public and own pages would show the old name with the new ID.
- The command does not know whether the category is disabled. The rules endpoint gives `unitId: null` for no route, an inactive unit and an unknown district alike, so a wrong district would silently make a complaint unrouted.

**C-4. HIGH. Approval can publish files that nobody has seen.** `publicFiles` shows every report file that is `READY` and not hidden once the state is not `PENDING`. A file still in processing when the moderator decides becomes public by itself later (PRV-02, PRV-04).

**C-5. MEDIUM. Evidence that is still processing can stay so for ever.** The domain asks for one `READY` file and accepts others in any state. If `media.ready.v1` arrives between attaching and saving, `applyFile` finds no row, marks the event as processed, and the row saved afterwards stays `PROCESSING`.

**C-6. MEDIUM. The log and card cannot name people.** complaint-service stores staff IDs only. identity-service has no internal read of names, and `GET /staff/accounts` is for approvers only. LIF-10 asks "who". ARCHITECTURE section 1 shows no call from complaint-service to identity-service.

**C-7. MEDIUM. One `version` for everything causes false conflicts.** If moderation raises `version`, an executor who has just uploaded evidence gets `VERSION_CONFLICT`. The overdue job of step 7 has the same effect through `markOverdue`.

**C-8. MEDIUM. Reopening needs data that the resident does not have.** ARCHITECTURE requires `version` for status changes, but `OwnComplaint` has none and no end of the window. The window is a catalog setting, and reading own complaints today needs only the own database.

**C-9. MEDIUM. Contracts to add.** Four `ProblemCode` values (`EVIDENCE_REQUIRED`, `INVALID_TRANSITION`, `VERSION_CONFLICT`, `REOPEN_WINDOW_EXPIRED`); `GET /staff/complaints/{id}`, which ARCHITECTURE section 8 lacks; a read of rejection reasons; six events. All are additive. Event schemas are closed (`additionalProperties: false`), so a field forgotten now needs a new version later. No queue is bound yet, so these events reach nobody until step 7 and stage 2.

**C-10. MEDIUM. A colleague can take over work in progress.** `transfer` and `reject` check only that the actor is staff. The role table says "own unit". An executor could reject a complaint that another one is working on.

### Lower-priority notes

- **Links already given out** work for up to 10 minutes after hiding and cannot be withdrawn (`LINK_SECONDS = 600`). media-service knows nothing about hiding and does not need to: complaint-service decides who gets links.
- **Staff idle limit.** Every request renews the 30-minute limit. Timed refreshing of the queue, or the file watcher in `draft-files.ts`, would keep an unattended session alive.
- **Free text in the log.** Reopening reasons and comments go into a log that can never be changed. Personal data typed there cannot be erased.
- **Catalog dependence.** Reject, transfer, close and reopen need settings, so a catalog outage stops them with 502. NFR-06 names only analytics and email. No built-in limits may be used instead (invariant 9).
- `GET /cities/{id}/limits` and `/categories` answer 404 for a switched-off city, while its executors still finish complaints.
- The step 5 spec also assigns to step 6 whether subscribers may open a rejected complaint. Today it is a 404. It matters only with NOT-03 in step 7.

## 5. Spec and implementation drift

| Where | Drift | Correct side |
|---|---|---|
| PROJECT-SPECIFICATION header, 1, 3.4, 11 | Says complaint-service is "Domain model only: no API, database or events" and that complaints cannot be submitted. Step 5 is in the code | **Code.** The document stops at step 4. Rely on the step 5 spec and the code, and run the pending `ba-spec-update` |
| Step 5 spec, section 8 "As built" | Not filled in | Code |
| PROJECT-SPECIFICATION 3.5 | "Nothing calls" the internal media calls; media events have no queue | Code: both are used |
| ARCHITECTURE 9 | complaint-service consumes `staff.blocked.v1` | Target, not built. Section 9 also lacks an event for role changes |
| `.claude/CLAUDE.md` | Says PROJECT-SPECIFICATION does not exist yet | It exists |

## 6. Regression risks

- **Public history and page:** real closings and reopenings reach them for the first time. HIS-02 to HIS-04 were tested only with fixture data.
- **`COMPLAINT_ROUTES`** gains a `staff` kind. A staff route must never accept a resident session, or the reverse; the permission matrix and its completeness check must cover every route.
- **Account deletion:** `eraseCitizen` clears `author_id`. Reopening must take the same resident lock and check `isErased`, as `subscribe` does. The staff update writes all columns, so it must read the row under `FOR UPDATE`, or it can restore an erased author.
- **Existing installation:** complaints are only `OPEN`, `PENDING`, without assignee. The migration adds columns, tables and indexes; no data is lost or converted. At 100,000 rows ordinary index creation should be short, but this was not measured.
- **Connections:** by configuration, one instance of each service can open about 81: geo 20, identity 20, catalog 11, notification, complaint and media 10 each; the gateway has none. The default limit of 100 is not raised in Compose. This step must not add a pool. A second identity-service instance would not fit.
- **Bundle:** the portal is one chunk of 158.6 kB gzip with no lazy loading. The map is 262.5 kB gzip more plus its worker, so it must load only on the card.

### List at 100,000 complaints

Existing indexes serve residents only (object, author, similar). Needed: by unit and by city for active complaints, each with `is_priority DESC, created_at, id`; one for unmoderated complaints by city; one by assignee for `IN_PROGRESS`. The present cursor (`group`, `at`, `id`) fits the order of PRT-02 with priority as the group. Its scope must include the filters and the caller's units. `readList` accepts only UUID filters. Dates mean days of the city's time zone (`local-day.ts` exists). A rare filter over a whole city is the case to measure against NFR-04.

## 7. Decisions

### For the human

| ID | Question | Options | Recommendation and consequence |
|---|---|---|---|
| D-1 | An executor loses a unit or the role. What happens to complaints in progress? | (a) Return to the queue. (b) Stay until somebody transfers them | **(a)**, as for blocking. Needs a new event `staff.access-changed.v1` (C-2) and a wider STF-06. With (b) complaints stay with a person who cannot open them |
| D-2 | Who may transfer or reject a complaint in progress? | (a) The assignee and the portal admin. (b) Any executor of the unit | **(a)**. Open ones: any executor of the unit. Prevents taking over work; narrows the role table |
| D-3 | May a portal admin return a complaint to the queue, for example when an executor is ill? | (a) Yes, with a comment. (b) No, only by transfer or blocking | **(a)**. A small domain change and a new right in the role table |
| D-4 | Unrouted complaints and transfers without a unit | (a) The admin may send an unrouted one on unchanged once a route exists; a transfer to a place without an active unit or into a disabled category is refused. (b) Keep LIF-08 as written | **(a)**. Changes the wording of LIF-08. With (b) unrouted complaints can get stuck |
| D-5 | What does one moderation decision cover? | (a) Text and files separately, changeable later, logged; evidence can be hidden without deciding on the text; no decision while a file is processing. (b) One final decision for all | **(a)**. Closes C-4. Moderation of a complaint may wait up to 24 h for a stuck file; work on it does not |
| D-6 | Who sees earlier evidence after reopening? | (a) Everybody, marked with its closing date, unless hidden. (b) Author and staff only | **(a)**: it was public already, and LIF-09 keeps it in the history. Adds an optional field to the public contract |
| D-7 | Who is named in the log on the card? | (a) Names for all portal roles, read from identity-service. (b) Names for admins, "staff member" for others | **(a)**. Adds an internal call and a credential, so ARCHITECTURE changes. If it fails, the card opens without names |
| D-8 | A hidden file can be opened through an old link for up to 10 minutes | (a) Accept and say so in the help. (b) Move the file in storage when hiding | **(a)**. (b) needs new media functions and also breaks the author's open page |

### Technical defaults

| ID | Default |
|---|---|
| T-1 | Closing: check, record the attempt, attach, then save complaint, evidence rows, log and event in one transaction. No HTTP call inside a transaction. Release only spent numbers (C-1) |
| T-2 | Every evidence file must be `READY`; otherwise `EVIDENCE_REQUIRED` or a problem that names the file. Removes C-5 |
| T-3 | Actions lock the row, then check scope, version and transition. The loser of a race gets `VERSION_CONFLICT`, and the card is read again |
| T-4 | Moderation has its own version and does not raise `version` (C-7) |
| T-5 | A revision on the staff record, in the new event and in the assertion. complaint-service keeps the newest one per person and checks it under a lock in `take`. Block and unblock publish the new event too; `staff.blocked.v1` stays unchanged |
| T-6 | Own queue `complaint.staff`; its consumer starts with the version that allows `take` |
| T-7 | Release after a block goes through the domain as `SYSTEM`, one log entry and one event per complaint |
| T-8 | Scope: a complaint outside the caller's scope is 404; a visible one with a forbidden action is 403. Controller: city, read only. Platform admin: all cities, read only, as in the role table |
| T-9 | The transfer command carries the new category name. Catalog rules must tell an unknown district from a missing route |
| T-10 | Reopening keeps the unit; if the current rules give none, the complaint becomes unrouted. The end of the window is stored at closing and shown to the author, so own pages stay independent of the catalog. No version is asked from the resident |
| T-11 | Events hold IDs, `version`, `resolutionNo`, deadline times and the rejection code. Never comments, reasons or people. Outbox rows are kept, so stage 2 can be filled from them |
| T-12 | Rejection reasons are read like categories, from the catalog through the gateway. Comments: 1 to 1000 characters after trimming; the form says that the author sees rejection and closing comments |
| T-13 | The queue is refreshed on focus and by a button, not by a timer. Watching a file ends after a limit |
| T-14 | No new connection pool |

### Portal components

Reusable: `MediaGallery`, `FilesField`, `DraftFiles`, `StatusBadge`, `Dates`, `withoutRepeats`, dialogs, tabs, `WorkProvider` (keeps unfinished work when a session ends). Missing: filters, queue list, staff card, log, action forms, moderation form, priority mark, a map with one object. The storage upload in `apps/citizen-web/src/upload.ts` has to move to a shared package. The staff upload route refuses `cityId`, which `DraftFiles` always sends, so the portal's port must leave it out. All portal sections now depend on `canOpen`, which gives executors and controllers only the first page.

## 8. Split

Too large for one delivery. One specification and one set of decisions, three deliveries in this order:

1. **6a, work on complaints, API:** contracts, staff access, list, card, take, release, transfer, reject, close with recovery, staff event and consumer, indexes, permission matrix. It holds C-1, C-2 and C-3, so it is reviewed without screens.
2. **6b, portal for this work:** queue, "Unrouted", card with map, action forms, evidence upload, help for executors, controllers and admins.
3. **6c, moderation and reopening:** domain command, API, portal and resident screens, earlier evidence, help.

6c depends on closings from 6a. Residents get none of it before step 7, as the step 5 spec already says.

## 9. Readiness verdict

**MINOR QUESTIONS.** No architectural obstacle, and every open point has a recommendation. D-1 to D-7 must be answered before the criteria are locked, because they change permissions, requirement wording or contracts. T-1 and T-5 belong in the specification as rules with fault tests.
