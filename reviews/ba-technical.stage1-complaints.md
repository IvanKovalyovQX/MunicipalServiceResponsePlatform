# BA review, technical lens: stage1-complaints

Stage 1, step 5. Baseline: commit `a08b0da`. Pipeline mode: analysis only.

**Tier: critical.** New service and database, a migration, public and internal contracts, personal data, account deletion, permissions, an irreversible append-only log, a change to the identity and media event relays.

**Verdict: MINOR QUESTIONS.** Feasible within the architecture; nothing has to be redesigned. Section 7 must be answered before the criteria are locked, because D-1, D-4, D-6, D-7 and D-8 change contracts, stored data or scope.

## 1. Inputs reviewed

- `CLAUDE.md`, `.claude/CLAUDE.md`, `docs/app-core/{app,REQUIREMENTS,ARCHITECTURE,TESTING,README}.md`, `docs/PROJECT-SPECIFICATION.md` (state before the step 4 update), `docs/specs/stage1-media/spec.md`; complaint-related passages of the other stage 1 specs; `reviews/human-review.stage1-media.md` (Q-4 and Q-5 are the two decisions already taken).
- Code: `services/complaint-service` (all but the test bodies); the internal API, store, jobs, outbox and start of `media-service`; schema, reads and access of `catalog-service`; public API of `geo-service`; relay, deletion and introspection of `identity-service`; `api-gateway`; `packages/service-kit`, `packages/contracts`; the API test stack, permission matrix, bypass and log tests; start scripts, `turbo.json`, CI; object window and API client of `citizen-web`.
- **Not inspected:** `service-portal`, map import, media conversion and scanner internals, most existing test bodies, Storybook set-up. Nothing was run. The other analyst's report and all `reconcile.*` files were not read.

## 2. Requirement to implementation map

| Requirement | What exists | Status | What step 5 changes |
|---|---|---|---|
| CMP-01, HIS-05 | `packages/ui/src/objects/object-window.tsx`: details and nearby list; no tabs, no button | NOT IMPLEMENTED | Tabs and button |
| CMP-02 | `domain/submit.ts` checks description, category, at least one file | PARTIAL | Database, API, form |
| CMP-03 | Counts in `domain/media-rules.ts`; size and format in media-service | PARTIAL | Read counts from the catalog; publish limits |
| CMP-04 | One upload per file in media-service | PARTIAL | Form; name the refused file (C-5) |
| CMP-05, CMP-06 | Nothing | NOT IMPLEMENTED | Read filter, `complaint_subscriber`; D-7 |
| CMP-07, CMP-08, AUTH-05 | Return path to the same object works | PARTIAL | Form and message |
| CMP-09 | Nothing; the gateway drops client headers | NOT IMPLEMENTED | Section 3.2 |
| CMP-10 | Domain takes `submittedToday`; setting stored in the catalog | PARTIAL | Count per city and local day under a lock (C-8) |
| HIS-01 to HIS-04, HIS-07 | Nothing | NOT IMPLEMENTED | `GET /objects/{id}/complaints`; own cursor for the two groups |
| HIS-06 | Nothing | NOT IMPLEMENTED | `GET /me/complaints` and page |
| PRV-01, PRV-02 | Nothing | NOT IMPLEMENTED | Separate public DTO; `moderation_status` stored from the start |
| PRV-03 (author) | Nothing | NOT IMPLEMENTED | Author's view; staff view in step 6 |
| PRV-07 | Identity publishes `citizen.deleted.v1`; media applies it; no complaint queue | PARTIAL | Queue, consumer; C-1 |
| LIF-01, LIF-02 | Domain accepts `unitId: null`; routes in the `routing_rule` table without any reader | PARTIAL | Internal catalog read (C-3) |
| LIF-10 | `transition` returns a log entry, `submitComplaint` does not | PARTIAL | First log entry; append-only table |
| SLA-01, SLA-05 | Domain sets `dueAt` | PARTIAL | Store `due_at` now; the job is step 7 |
| ROLE-02, ROLE-04 | Signed assertion with audience; pattern in `media-service/src/api/access.ts` | REUSE | Same guard, audience `complaint-service` |
| LIF-03 to LIF-08, PRV-04, PRV-06, PRT-* | Domain only | PARTIAL | Step 6 |
| LIF-09, SLA-04 | Domain `reopen` | PARTIAL | Step 6: nothing can be `CLOSED` before it |
| NOT-01 to NOT-03, SLA-02, SLA-03 | `markOverdue` only | PARTIAL | Step 7 |
| Decided: "my unattached files" | No list in media-service | NOT IMPLEMENTED | `GET /media` |
| Decided: size limits public | Only `/internal/cities/{id}/file-limits` | NOT IMPLEMENTED | C-4 |

### Proposed boundary

| Step 5 | Step 6 | Step 7 |
|---|---|---|
| Database with the full complaint columns, log, subscribers, submission records, outbox, processed events | Staff list, card, "Unrouted" queue | Email consumer, templates, internal recipient read |
| Submit, public history, own list and page, subscribe | Take, release, transfer, reject, close with evidence, moderation | Overdue job, `is_priority`, `complaint.overdue.v1` |
| `citizen.deleted.v1`, `media.ready.v1`, `media.failed.v1` consumed | `staff.blocked.v1` consumed; reopen API and button | NOT-01 to NOT-03 |
| `complaint.created.v1` published | The other complaint events | |
| Resident screens: form with upload, two tabs, "My complaints", complaint page | Portal screens and their help | |
| `due_at`, `moderation_status = PENDING`, `is_priority = false` stored | | |

- **The resident's screens belong here.** Steps 6 to 8 are the portal, emails and the admin panel, so no other step would build them, and stage 1 is done only when a complaint travels "from the map to the email". The media spec (2.2) and the human's Q-4 and Q-5 also place the upload form in step 5.
- The step is then the largest so far. Recommendation: one specification, built and reviewed in two parts, backend first.
- `staff.blocked.v1` can wait: before step 6 nobody can be an assignee, so no event is missed. A binding can be added to an existing queue later; queue arguments cannot be changed.

## 3. Feasibility and boundaries

### 3.1 Do the internal media calls fit?

Yes for attach, release and links. Attach is all-or-nothing, repeatable by complaint ID and returns the state read under the same lock.

| Point | Evidence | Consequence |
|---|---|---|
| A refusal is 404 or 409 with only a position in the text of `detail`; `UPLOADING`, `FAILED`, wrong city and "attached elsewhere" look the same | `application/complaint-files.ts` `attach`, `domain/media.ts` `decideAttach` | Call `query` first to name the file and reason; attach stays the final decision |
| `links` takes one complaint per call | `internal.yaml` `MediaLinksRequest` | A page of 50 complaints would need 50 calls. Lists carry no links; the complaint page and an opened history entry do |
| `query` takes at most 100 IDs; a page of 50 complaints can have 300 files | `internal.yaml` `MediaQuery` | Keep file states in complaint-service, fed by events; needs a status column (section 5) |
| Attach takes at most 30 files; the catalog setting has no upper bound | `0000_catalog.sql` `setting` | A city value above 30 would break submission. Step 8 must bound it |

### 3.2 Consistency without distributed transactions

Media spec 4.6 obliges complaint-service to record the attempt before attaching and to release when the complaint is not saved. Constraints that follow from the code:

1. **The complaint ID must be fixed before the first attach and reused by every retry.** Attach is repeatable only for the same `complaintId`. A retry with a new ID after a crash gets 409 on its own files.
2. **The attempt must hold the file IDs, committed before the call.** Otherwise a `media.ready.v1` or `media.failed.v1` that arrives between attach and save finds no row, is acknowledged and lost, and the file stays "processing" for ever.
3. **A final state must win over a later write of `PROCESSING`.** The event can overtake the answer of attach.
4. **An event for an unknown file is normal** (every unattached and evidence file produces one) and must be acknowledged, not retried or dead-lettered.
5. **Release can overtake a slow attach.** After a client timeout media-service may still commit the attach. A release sent at once finds nothing (`LEAVE`), and the file is then attached for ever. The recovery must wait longer than any request can live, or check with `query` afterwards.
6. **Recovery and a client retry must not run together.** Both need the lock of the attempt; otherwise recovery releases files of a complaint that is being saved.
7. **Complaint, files, log entry, event and the end of the attempt are saved in one transaction**, together with the daily limit check.

### 3.3 Idempotent submission

- `packages`: `services/api-gateway/src/pass-on.ts` sends only headers chosen by the gateway, and `HttpClient` in `packages/ui/src/http.ts` cannot send extra headers. Both need `Idempotency-Key`.
- The key must be scoped to the resident. The same key with other content must be refused, not answered with the first complaint.
- A repeat must return the first result **before** the daily limit, category and file checks run; otherwise the repeat of the 10th complaint is refused.
- **Time budget.** The gateway gives up after 5 s (`upstream.ts`), while each dependency has 3 s in existing clients. Geo and catalog in parallel, then query and attach in turn, can exceed it: the resident sees 502 although the complaint is saved. The budget must be shared, and the form must repeat with the same key.

### 3.4 Routing and outages

- **Catalog unavailable:** no submission, 502, text and files kept in the form (catalog DF-09, no built-in limits). It must never be treated as "no route": an outage would fill the unrouted queue.
- **No route, or a route to an inactive unit:** saved with `unit_id` empty (LIF-02).
- **Geo unavailable:** no submission; city, district, type and title must come from geo-service, never from the client.
- **Media unavailable:** no submission. **RabbitMQ unavailable:** submission works, events follow.
- **Reads** use only the complaint database, plus media for links. Public history must work while identity, geo, catalog and media are down; without media it shows no pictures.

### 3.5 Shared event code

`EventConsumer` and `OutboxRelay` can be used as they are. Notes:

- One queue is read one message at a time and a failing event is retried without end. An error in handling media events would also hold up account deletions. Handlers must be small and tested for every event type.
- Events may arrive out of order; handlers must not depend on order.
- The outbox SQL exists twice (identity, media) and complaint-service would be the third copy. Sharing it is reasonable but touches two services; not required.
- `processed_event` is each service's own work.

### 3.6 Architecture fit

Layout, guard, separate credentials, closed schemas, pools with time limits and the append-only trigger (`identity-service/drizzle/0000_identity.sql`, `refuse_change`) all have precedents. No new major dependency is needed. The domain stays free of NestJS and the database.

## 4. Conflicts and gaps

| ID | Severity | Conflict | Evidence |
|---|---|---|---|
| C-1 | CRITICAL | **LIF-10 against PRV-07.** The log is never changed, but the domain puts the resident's ID into each entry. After account deletion the log would still link the complaint to the person. The same holds for submission records, subscribers and event payloads kept in the outbox. Must be solved before the first row is written, because it cannot be repaired later | `transitions.ts` `LogEntry.actor`, `complaint.ts` `Actor`; app.md invariant 7 |
| C-2 | HIGH | **A deletion can overtake a submission.** An assertion is valid for 60 s, so a complaint can be saved after `citizen.deleted.v1` was applied, and would keep a dead author ID for ever. media-service solved this with `erased_owner` and a lock; complaint-service needs an equivalent | `service-kit/assertion.ts`; `postgres-media-store.ts` `add`, `deleteOwner` |
| C-3 | HIGH | **Nothing exposes routes, categories, deadline or daily limit to a service.** The catalog has internal reads for identity and media only. Needed: one internal read with its own credential that returns the category, unit and settings together | `catalog.controller.ts`, `api/access.ts`, `settings.ts` `readTokens` |
| C-4 | HIGH | **"In the public city data" cannot mean `GET /cities`.** geo-service serves it and does not own settings; the catalog already calls geo, so geo calling the catalog would create a cycle | `geo.controller.ts`, `cities.controller.ts`; ARCHITECTURE 3 |
| C-5 | HIGH | **The domain accepts files that media refuses.** `submitComplaint` ignores the file status, so `UPLOADING` and `FAILED` pass the domain and fail later with an unclear 409 | `submit.ts`; media DF-11 |
| C-6 | HIGH | **`GET /complaints/{id}` "contents depend on permissions" does not fit the gateway.** A route is public, resident or staff; there is no optional session. An expired cookie would give 401 on a public page, and the public page would depend on identity-service. It also works against invariant 3 (separate public DTOs) | `media.controller.ts` `MEDIA_ROUTES`, `session.ts`; ARCHITECTURE 8 |
| C-7 | HIGH | **CMP-05 against PRV-02.** The form shows similar active complaints, but before moderation their text is hidden, so the resident sees only category, status and date and can hardly judge whether it is the same problem | REQUIREMENTS 3.3, 3.5 |
| C-8 | MEDIUM | **The city's time zone is only in the paged city list** of geo-service; the catalog does not copy it. The daily limit needs it, with days of 23 and 25 hours, and a lock per resident and city, since the domain only compares a number | `api.yaml` `City`; `published.ts`; `submit.ts` |
| C-9 | MEDIUM | **An unrouted complaint cannot be repaired.** `transfer` requires another category or district, so when the missing route is added later, the complaint cannot be sent to it unchanged | `transitions.ts` `transfer`; LIF-08 |
| C-10 | MEDIUM | **Transfer does not know whether the category is enabled**, so a transfer into a disabled one would pass | `transitions.ts` `Command`; ADM-07 |

**Lower priority**

- `ProblemCode` in `api.yaml` lacks `CATEGORY_DISABLED` and `DAILY_LIMIT_REACHED` (now) and `EVIDENCE_REQUIRED`, `INVALID_TRANSITION`, `VERSION_CONFLICT`, `REOPEN_WINDOW_EXPIRED` (step 6).
- Objects and categories of a disabled city answer 404, so an old complaint loses its names unless they are copied (catalog OI-01 leaves this to step 5). `GeoObject` has no address field; the snapshot takes `title`, `detail` and type.
- `complaint.number` has no rule in the requirements. Recommendation: one ascending number, shown to the author and staff, never used in an address.
- A failed file record keeps only a reason, so the author's message can be specific.
- Categories that have complaints cannot be deleted (ADM-07): step 8 must ask complaint-service.
- Free text of a complaint can hold personal data and stays after account deletion; retention is already an open item before launch.

## 5. Drift between documents and code

| Point | Correct side | Rely on |
|---|---|---|
| PROJECT-SPECIFICATION 3.4: "each change returns a log entry". Submission returns none | Code; LIF-10 requires one | Add it in this step |
| ARCHITECTURE 5 `complaint`: no `resolution_no`; the domain has `resolutionNo` and media requires it for evidence | Code | Add the column |
| Domain `Complaint` has no number, object snapshot or moderation status; ARCHITECTURE has them | ARCHITECTURE | Extend the domain |
| ARCHITECTURE 5 `complaint_media` has no processing state, yet section 9 makes complaint-service a consumer of the media events | Section 9 | Add state and reason |
| ARCHITECTURE has no table for submission attempts, though media spec 4.6 requires a record before attaching | Media spec | Add the table |
| Domain `MediaFile` uses `type` and a mandatory `ownerId`; the contract has `kind` and an optional `ownerId` | Contract | Map at the boundary |
| ARCHITECTURE 9: complaint consumes `staff.blocked.v1`; PROJECT-SPECIFICATION 11 wants the queue before complaints are accepted | Needed for deletions; blocked staff only from step 6 | Section 2 boundary |
| PROJECT-SPECIFICATION lists media as not built and two catalog credentials (now three) | Code | Known: the step 4 update is under way |

## 6. Regression risks

| Area | Risk |
|---|---|
| `identity-service` and `media-service` relays | Both must declare the new complaint queue, or events sent before its first start are lost (`media-service/src/start.ts` has `queues: []`). `notification.events` and `media.events` must keep their exact names and arguments, or emails and file deletion stop |
| `notification.events` | Must **not** be bound to `complaint.created.v1` before step 7: its consumer rejects unknown types into the dead-letter queue |
| `gateway-bypass.spec.ts` | Every protected path that is not excluded is sent to identity-service, so complaint paths need their own list. `MEDIA_PATHS` expects exactly 8, and its pattern does not match `GET /media` |
| `log-scan.spec.ts` | Fixed list of log files; must gain complaint-service and search for complaint text |
| Permission matrix | A missing row breaks the build. New targets are needed: own and another resident's complaint |
| `catalog-service` | A fourth credential; the start refuses equal ones. Existing integration set-ups pass three |
| Start command | `db:migrate` filter in `package.json`, list in `ensure-databases.mjs`, `.env.example`, `prepare.ts`, `services.ts`, `env.ts` (port 4007). complaint-service has no `dev`, `start` or `db:migrate` script. Development port 3007 is free |
| Contract tests | `turbo.json` must run complaint-service before the verification of geo, catalog, media and identity; otherwise old pacts are verified |
| Citizen app | Tabs and a form change the object window: focus return, Back and Escape (`object-dialog.tsx`), and closing with unsaved text |
| CI | The integration job is limited to 15 minutes and gains a suite; never measured, because CI has not run |

## 7. Decisions needed

| ID | Question | Recommendation | Consequence |
|---|---|---|---|
| D-1 | Scope: do the resident's screens belong here, and where are the borders to steps 6 and 7? | Yes, with the table in section 2; built and reviewed in two parts | Without the screens no step delivers them. Reopening moves to step 6 |
| D-2 | No department or unit found | Save the complaint without a unit; tell the resident only that it was submitted. Portal admin routes it in step 6, also with unchanged category and district (small change to LIF-08). An unavailable catalog refuses the submission instead | Unrouted complaints wait unseen until step 6 |
| D-3 | Transfer into a disabled category | Refuse with `CATEGORY_DISABLED`. A complaint that already has a disabled category may keep it when only the district changes. Domain rule now, endpoint in step 6 | Old complaints stay workable |
| D-4 | Files that are `UPLOADING`, `PROCESSING` or `FAILED` at submission | `PROCESSING` and `READY` are accepted. `UPLOADING` and `FAILED` refuse the whole submission, naming each file and reason; nothing is saved, text and other files stay | Matches what media enforces. The form offers "remove" for a failed file |
| D-5 | All files fail after submission | The complaint stays valid and with its unit; author and staff see that no file could be processed and why. No files can be added in stage 1; the author may submit a new complaint, which counts towards the limit | An unusable file can get around CMP-02; the unit can reject for insufficient information |
| D-6 | Deleted account | Complaints stay with status, text and moderation; the author link is erased, subscriptions deleted, reopening impossible. The log records "the author" without an ID, and events never carry a resident's ID | Solves C-1. Step 7 asks complaint-service for the recipients |
| D-7 | What does "similar complaints" show, and who can subscribe? | Category, status and date, plus the text once approved. Only active complaints; the author of a complaint cannot subscribe to it; repeating changes nothing | Little help before moderation, but PRV-02 stays intact |
| D-8 | One complaint address for everybody, or separate ones? | Separate: `GET /complaints/{id}` always public, `GET /me/complaints/{id}` for the author, a staff one in step 6 | Changes ARCHITECTURE 8; public pages keep working without identity |
| D-9 | Where are the limits published? | New public `GET /cities/{cityId}/limits` from catalog-service: file counts, file sizes, complaints per day | Fulfils the decision without a cycle between services |
| D-10 | Does "my unattached files" cover executors too? | Yes, `GET /media` and `GET /staff/media` together; at most 30 entries, no paging | Executors would meet the same trap in step 6 |
| D-11 | What counts towards the daily limit? | Every saved complaint of that city and local day, also rejected ones; failed attempts and subscriptions do not | Simple, and rejection gives no extra tries |
| D-12 | Complaints submitted before step 7: a confirmation email later? | No. `complaint.created.v1` is published but has no consumer yet | The message of CMP-07 promises an email that only step 7 delivers; do not release step 5 to residents alone |

Technical defaults that need no human decision: names of category and object are copied at submission; the server derives city and district from the object; a hidden object or unpublished city refuses new complaints but keeps its history; history of an unknown object is an empty list; links only on opened complaints; the log is protected by a database trigger.

## 8. Readiness verdict

**MINOR QUESTIONS.** D-1 to D-12 each have a recommended answer. If the human accepts them, the specification can be written. C-1, C-2 and the rules of 3.2 must become acceptance criteria with tests for a crash at each point, because their failures are silent and cannot be repaired afterwards.
