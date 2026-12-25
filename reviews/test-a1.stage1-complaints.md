# Acceptance, tester A, part 1: stage1-complaints

Date: 2026-12-25. Black-box run against the isolated copy `a`. Scope: AC-01 to AC-55, AC-NFR-01, AC-NFR-02.

## Verdict: ACCEPTED

One SPEC-ISSUE (AC-30, one cell of the visibility table) needs a human decision. No product defects found.

PASS 56, SPEC-ISSUE 1, FAIL 0, PARTLY 0, NOT RUN 0.

## How it was tested

- Real HTTP calls through the gateway; database, outbox, broker, media rows and logs read directly.
- Staff actions: `k.staff` (the complaint fixture). Moderation and `is_hidden`: SQL.
- Faults (AC-17 to AC-19, AC-21 to AC-24, AC-45): own HTTP fault proxy between services, and own TCP proxy to PostgreSQL for the lost commit answer (AC-21, run 2). Recovery interval 1 s, age 10 s.
- "RabbitMQ stopped" (AC-13, AC-44, AC-53 run 2) was **simulated** by restarting the affected service with an unreachable broker address. The shared broker was never stopped.
- AC-47 "never run on this broker" was **simulated** by deleting the four `complaint.*` queues in this copy's virtual host, restarting identity and media, then starting `complaint-service`.
- "Catalog database refusing connections": only the copy's own database.

## Results

| AC | Result | Evidence (observed) |
|---|---|---|
| AC-01 | PASS | 201 `{id, number}`; OPEN, unit equals the route, PENDING, not priority, due = created + 336 h; one `submit` log entry, RESIDENT, no actor or previous status; photo attached as REPORT; one event with exactly the five fields |
| AC-02 | PASS | 10, 2000, padded and emoji cases 201, stored trimmed; 9, 2001, spaces, U+0000, lone surrogate, missing/empty/31/duplicate `mediaIds`, no category: 400 naming the field, unchanged |
| AC-03 | PASS | Six extra fields, no key, `abc`, two key headers: 400, unchanged |
| AC-04 | PASS | Scanner stopped: 201, file PROCESSING; READY about 21 s after the scanner start |
| AC-05 | PASS | 409 with `mediaIds[1]` FILE_FAILED, `mediaIds[2]` FILE_UPLOADING; P alone, same key: 201 |
| AC-06 | PASS | All six cases 404 `FILE_UNAVAILABLE` at position 1 only, identical bodies; other resident's file unchanged |
| AC-07 | PASS | 6 photos 422, 2 videos 422, 5+1 201 |
| AC-08 | PASS | Disabled 422 `CATEGORY_DISABLED`; city B and unknown 400 on `categoryId` |
| AC-09 | PASS | Unknown 404; hidden 409 on `objectId`; city off (125 s) 404; unchanged |
| AC-10 | PASS | Route deleted, and unit of a switched-off district: 201, no unit, event `unitId` null |
| AC-11 | PASS | New complaint 48 h, earlier one 336 h |
| AC-12 | PASS | Catalog stopped, its database refusing, setting deleted, geo stopped, media stopped: 502 `UPSTREAM_UNAVAILABLE` in under 0.1 s, unchanged; same key afterwards 201 |
| AC-13 | PASS | Simulated broker outage: 201 in 0.07 s, no event during it, exactly one 4 s after restore |
| AC-14 | PASS | Six kinds of repeat: 200, same id and number; one complaint, log entry, event |
| AC-15 | PASS | Description, category, object, files: 409 `REUSED`; nothing changed |
| AC-16 | PASS | 20 pairs: always 201 + 200 with one id; two residents with one key: two complaints |
| AC-17 | PASS | Repeat 201, file attached to it; without repeat, rows gone and file free after 18.8 s |
| AC-18 | PASS | Run 1: repeat 201 with the id the media row named; no repeat: freed after 18.7 s. Run 2: 502, no complaint; repeat 201 same id; no repeat: freed after 21 s. Expiry about 24 h |
| AC-19 | PASS | 502 after 1.6 s; late attach answered 200; after 60 s unattached, no complaint, no submission row |
| AC-20 | PASS | Trigger on outbox and on log: 503, nothing saved, file still attached; repeat 201, one complaint, entry, event |
| AC-21 | PASS | Gateway lost the 201: client 502, after 60 s 200; lost commit answer: 503, then 200; file attached, no expiry, one complaint |
| AC-22 | PASS | 0.6 s each: 201 in 1.9 s; 3 s on geo, catalog or media: 502 in about 1.5 s, no complaint |
| AC-23 | PASS | New content with same key: 201 with F2 only; F1 freed |
| AC-24 | PASS | Record kept for 30 s with media down; freed 11.5 s after the check began following the start |
| AC-25 | PASS | 20 races: one 201, one 404 `FILE_UNAVAILABLE`; all 20 photos still attached without expiry 32 minutes later |
| AC-26 | PASS | 10th 201, 11th 429 with `Retry-After` 40298 (expected 40298); B and R2 201; repeat, refusal, subscription not counted |
| AC-27 | PASS | Five at once: one 201, four 429, their files unattached; 12 accepts, 0 refuses |
| AC-28 | PASS | 201, 201, 429, 201, 201, 429, 201 |
| AC-29 | PASS | History and page byte-identical for guest, R2, R1, PL, junk cookie; no marker, number, IDs of author or unit, deadline or link |
| AC-30 | SPEC-ISSUE | 10 of 12 combinations match the table and the clause; author sees everything in all 12. See below |
| AC-31 | PASS | Rejected complaint absent from history and similar; page and subscription 404 like an unknown ID; R1 sees it under `/me/` |
| AC-32 | PASS | `limit` 1, 4, none: closed by closing time, then newest first, each once, rejected absent, `evidenceCount`, no links |
| AC-33 | PASS | Eight bad requests 400; unknown object 200 empty |
| AC-34 | PASS | Category renamed and disabled, object re-addressed and hidden, 65 s: history, page, own page unchanged |
| AC-35 | PASS | Own only, newest first, with number; filter and cursor correct |
| AC-36 | PASS | Table matched for guest, resident, executor, controller, portal admin, platform admin; other's page 404 like unknown; missing CSRF header or foreign Origin 403, nothing changed |
| AC-37 | PASS | Reason code, both names and comment on list and page; closing comment, evidence link downloads (200) |
| AC-38 | PASS | `ALL` and `SOME` after 6 s; files FAILED `UNSAFE` / READY; both OPEN, unit and deadline unchanged |
| AC-39 | PASS | Exactly the two open ones, newest first, `own` correct, no number or text; missing parameter 400 |
| AC-40 | PASS | 204s, one row, `subscribed` true; own 409, closed 409, unknown 404; deletes 204, no row; no event (rerun after the queue of earlier events had drained) |
| AC-41 | PASS | City off: omitted from history, page and subscription 404, `/me/` shows it; all answer again after return |
| AC-42 | PASS | Exact shape (with the raised daily limit of the run); 1000; 268435456; unknown 404, disabled 404, missing setting 503 |
| AC-43 | PASS | Exactly the six own unattached files; city, state, expiry, preview, reason; cursor `limit=1`; EX-A own only; CO-A and PL 403; guest 401 |
| AC-44 | PASS | Geo, catalog, media, identity stopped and broker simulated: 200; media down: no links, `filesUnavailable` true, list unchanged |
| AC-45 | PASS | Ready event during the held attach answer: READY at once and after 62 s |
| AC-46 | PASS | Unknown id processed; file stays FAILED; each malformed message adds one to its `.dlq`; later event applied |
| AC-47 | PASS | Simulated: one message waiting in each queue, both consumed after start, author unlinked |
| AC-48 | PASS | No `complaint.*` binding to `notification.events` or `media.events`; no message or dead letter from complaints; only the registration email. The one message in `media.events.dlq` is the tester's malformed `citizen.deleted.v1` from AC-46 |
| AC-49 | PASS | Unlinked 1.2 s after deletion while the file event failed; applied after the trigger was removed |
| AC-50 | PASS | Unlinked in 1 s; other's subscription kept; complaints, files, log rows and public answers unchanged |
| AC-51 | PASS | Session still works; submit and subscribe 401; nothing created; file unattached |
| AC-52 | PASS | 20 residents: nothing holds their IDs after 120 s; all 20 photos on saved complaints. In every case the submission won the race (201/204/204), so the delete-first order was not observed here |
| AC-53 | PASS | Deletion 204 at once with service stopped and with broker simulated away; unlinked about 1 s after start; repeated events changed nothing |
| AC-54 | PASS | Update, delete, truncate refused by the append-only rule; RESIDENT with actor id refused by constraint; rows unchanged |
| AC-55 | PASS | Submission rules 401 with no, gateway, identity, media credential (200 with its own); complaint credential elsewhere 401/404; direct calls without credential or assertion, and with a `media-service` assertion, 401 (control with a valid one 200); gateway internal and `%2e%2e` paths 400/404 |
| AC-NFR-01 | PASS | 83 resident IDs, marker: none in log rows or outbox; no resident ID, marker, key, link, password, cookie, token or service secret in the complaint log; no marker, token or link in gateway, catalog, media logs |
| AC-NFR-02 | PASS | 40 public answers valid against `api.yaml`; schemas closed, no banned property; control with an extra `number` rejected |

## SPEC-ISSUE: AC-30, hidden evidence while moderation is PENDING

- Setup: closed complaint, `moderation_status` `PENDING`, evidence file `is_hidden = true` by SQL.
- Table of spec 4.8, row `PENDING`: evidence is "Public" (only the other two rows say "unless hidden").
- AC-30 also says: "no link to a hidden file is returned".
- Observed: the public page returns no evidence (`evidence: []`), both with and without a hidden report file. The author still sees it.
- The two statements conflict for this cell only. The observed behaviour follows the second and reveals less. Suggested: change the table cell to "Public unless hidden".

## Defects

None found.

## Observations (not defects)

- During parallel load on the shared PostgreSQL the test scripts twice got "too many clients", and one `GET /media/{id}` answered 503. Each passed on rerun.
- Other failures in the first runs were errors in the tester's scripts and were fixed and rerun.

## State of copy a afterwards

Settings, categories, routes, districts, cities and the clock were restored, triggers removed, services and own scanner running. Test data (residents, complaints, one dead letter in `media.events.dlq` and one in each `complaint.*.dlq`) remains.

## Not run

Nothing in this scope. AC-56 to AC-74 and AC-NFR-03 to AC-NFR-06 belong to other testers.
