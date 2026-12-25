# Acceptance criteria: stage1-complaints

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. Part **A** is the service, part **B** the screens. "DF", "D-", "OI-" and section numbers refer to `spec.md`; the tables, schemas, texts and rules they name are part of the criterion.

## Test conditions

- A local test environment with default settings. Each service and container can be started, stopped, killed and suspended on its own. The API is under `/api/v1` through the gateway. Requests outside the applications send the application's `Origin` and `x-msrp-csrf: 1`.
- City A "Test City" and city B "Second Test City" (`SEED_SECOND_CITY=true`), both in `Europe/Kyiv`, with initial settings: 10 complaints a day, 336 hours, 5 photos of 10,485,760 bytes, 1 video of 104,857,600 bytes. A1 and A2 are districts of A; O1 and O2 are active objects of A1; OB is an object of B. K is the enabled category "Road surfacing" of A, KE "Electrical problems".
- Accounts: residents R1, R2, R3 (confirmed email, password `Quiet-Meadow-2026`); staff with 2FA: PL, PA-A, CO-A, EX-A (executor of A).
- **A ready photo** is a small valid JPEG uploaded through media until `READY`. **To submit** means `POST /complaints` as R1 on O1, category K, description `Яма біля під'їзду, MARKER-4471`, one new ready photo and a new random key, unless stated.
- **SQL** reads and, where stated, changes the `complaint`, `catalog`, `geo` and `media` databases. A complaint's status is never written by SQL. Only the volume of AC-NFR-03 is inserted in bulk, into a test database, from complaints that the domain model produced.
- **Fixture** means the test helper `complaint-fixture` (spec 2.3): `take`, `close`, `reject`, each at a given time.
- **Fault proxy** (spec 2.3): `complaint-service` is started with the address of geo, catalog or media pointing to it, or the gateway with the address of `complaint-service`. It can hold or delay a request, or forward it and hold or drop the answer. To **kill** is `kill -9` of `complaint-service`, followed by a start.
- **Test clock**: `complaint-service` started with its test entry point. Recovery criteria use `COMPLAINT_RECOVERY_SECONDS=1` and `COMPLAINT_RECOVERY_AFTER_SECONDS=10`.
- Events are read from a temporary queue bound to `msrp.events`; messages can be published to that exchange or to one named queue.
- **To repeat** a request means the same body and key; an answer 409 with `Retry-After` is followed by another repeat after that time, for at most 10 s.
- **Unchanged** after a refusal means: no new row in `complaint`, `complaint_log`, `outbox` or `submission`, and the files are unattached with the same expiry.
- A criterion starts with no complaint of today for the residents used. Where it needs more than 10 accepted submissions of one resident and does not test the limit, `complaints_per_day` is first set to 1000 by SQL.

## Submission

**AC-01** (P1, A) ← CMP-02, LIF-01, SLA-01, LIF-10
- Given R1 signed in and a route from K in A1 to unit U
- When R1 submits
- Then 201 `{id, number}`, `number` an integer of at least 100001; the complaint is `OPEN`, unit U, `moderation_status` `PENDING`, `is_priority` false, `due_at` exactly 336 hours after `created_at`; `complaint_log` has one entry `submit` with actor type `RESIDENT`, no actor ID, no previous status; the photo is attached to `id` as `REPORT`; one `complaint.created.v1` arrives with data exactly `{complaintId, cityId, districtId, categoryId, unitId}`.

**AC-02** (P1, A) ← CMP-02, CMP-03
- Given R1
- When submissions are sent with descriptions of 9, 10, 2000 and 2001 characters (each also padded with spaces), 10 emoji, 2000 emoji, only spaces, one containing U+0000, one containing the lone surrogate `\ud800`; with no `mediaIds`, an empty list, 31 IDs, one ID twice; and with no category
- Then 10, 2000 and the emoji ones answer 201 and are stored trimmed; the others 400 `VALIDATION_FAILED` naming the field, never 5xx, unchanged.

**AC-03** (P1, A) ← CMP-09, ROLE-02
- Given R1
- When submissions carry an extra body field (`authorId` of R2, `cityId`, `districtId`, `unitId`, `status`, `number`, one at a time), no `Idempotency-Key`, the key `abc`, or two key headers
- Then each answers 400 and is unchanged; none is accepted with the field ignored.

**AC-04** (P1, A) ← CMP-02, D-02, DF-03
- Given a `PROCESSING` photo (scanner stopped)
- When R1 submits with it; then the scanner is started
- Then 201; the file shows `PROCESSING` on `GET /me/complaints/{id}`, then `READY` within 2 minutes.

**AC-05** (P1, A) ← CMP-02, CMP-04, D-02
- Given a ready photo P, a `FAILED` file F (a text file) and an `UPLOADING` file U
- When R1 submits with P, F and U
- Then 409 `CONFLICT` with errors `mediaIds[1]` `FILE_FAILED` and `mediaIds[2]` `FILE_UPLOADING`; unchanged; sending P alone with the same key answers 201.

**AC-06** (P1, A) ← ROLE-02, PRV-01
- Given ready files: one of R2, one of R1 for city B, one removed, one expired by SQL, one attached to another complaint; and an unknown ID
- When R1 submits each together with a good file
- Then each answers 404 `NOT_FOUND` with `FILE_UNAVAILABLE` at the bad position only, the same for all six; unchanged; R2's file is as before.

**AC-07** (P1, A) ← CMP-03
- Given 6 ready photos; and 2 videos
- When R1 submits 6 photos, 2 videos, 5 photos with 1 video
- Then 422 `MEDIA_LIMIT_EXCEEDED`, 422, 201.

**AC-08** (P1, A) ← ADM-07, DF-02, DF-03
- Given `category` rows: K disabled by SQL for one attempt; a category of city B; an unknown ID
- When R1 submits on O1 with each
- Then 422 `CATEGORY_DISABLED`; 400 on `categoryId`; 400 on `categoryId`; all unchanged.

**AC-09** (P1, A) ← CMP-02, DF-03, D-03
- Given an unknown object ID; O2 marked hidden in `geo`; city B switched off in `geo` for 2 minutes
- When R1 submits on each
- Then 404, 409 on `objectId`, 404; unchanged.

**AC-10** (P1, A) ← LIF-02, D-03
- Given, in turn: the route of (K, A1) deleted by SQL; district A2 switched off in `geo`, 2 minutes waited, and the route of (K, A1) pointed by SQL at a unit of A2
- When R1 submits
- Then 201 and the same answer shape as AC-01; the complaint has no unit; `complaint.created.v1` has `unitId` null.

**AC-11** (P2, A) ← SLA-05, invariant 9
- Given one saved complaint, then `resolution_hours` of A set to 48 by SQL
- When R1 submits
- Then the new `due_at` is exactly 48 hours after its `created_at`; the earlier complaint keeps its 336 hours.

**AC-12** (P1, A) ← CMP-09, DF-06, D-03
- Given, in turn, `catalog-service` stopped, the `catalog` database refusing connections, the setting `resolution_hours` deleted by SQL, `geo-service` stopped, `media-service` stopped
- When R1 submits
- Then 502 `UPSTREAM_UNAVAILABLE` within 5 s each; unchanged; no unrouted complaint appears; after restoring, the same request with the same key answers 201.

**AC-13** (P2, A) ← NFR-06
- Given RabbitMQ stopped
- When R1 submits; then RabbitMQ is started
- Then 201 at once; within 1 minute one `complaint.created.v1` arrives.

## Repeats and failures

**AC-14** (P1, A) ← CMP-09, DF-04
- Given a submission that answered 201 with key k
- When it is repeated; repeated after `complaints_per_day` of A is set to 1 by SQL; after K is disabled; after O1 is hidden; with geo, catalog and media stopped; and with the file IDs in another order
- Then each answers 200 with the same `id` and `number`; there is one complaint, one log entry and one event.

**AC-15** (P1, A) ← CMP-09, DF-04
- Given a saved submission with key k
- When k is sent with another description, category, object or file set
- Then each answers 409 `CONFLICT`, field `Idempotency-Key`, reason `REUSED`; the first complaint and the new files are unchanged.

**AC-16** (P1, A) ← CMP-09
- Given one request body and key
- When it is sent twice at the same moment, 20 times with new bodies and keys; and R1 and R2 each submit with one identical key
- Then each pair yields exactly one complaint, the answers being 201 and 200 with that ID, or 409 with `Retry-After: 1` whose repeat answers 200; the two residents get two different complaints.

**AC-17** (P1, A) ← CMP-09, spec 4.3
- Given the fault proxy holding the attach request
- When R1 submits and `complaint-service` is killed while it is held (the held request is discarded); in one run R1 repeats with the same key, in another nobody repeats
- Then the repeat answers 201 and the file is attached to that complaint; without a repeat, within 40 s the `submission` and `complaint_media` rows of the attempt are gone and the file is unattached, listed by `GET /media`.

**AC-18** (P1, A) ← CMP-09, spec 4.3
- Given the fault proxy forwarding attach and holding the answer (run 1) or dropping it (run 2)
- When R1 submits and in run 1 the service is killed; then in one variant R1 repeats the request with the same key, in another nobody does
- Then in run 2 the first answer is 502 and no complaint exists; a repeat answers 201 with the `complaint_id` the media row already names; without a repeat the file is unattached within 40 s with `expiresAt` about 24 hours ahead.

**AC-19** (P1, A) ← CMP-09, spec 4.5
- Given the fault proxy delaying the attach request by 15 s, forwarding it even after the caller has given up
- When R1 submits and nothing more is done
- Then the answer is 502; 60 s after the submission the file is unattached, no complaint exists and no `submission` row is left.

**AC-20** (P1, A) ← CMP-09, invariant 6
- Given, in turn, an SQL trigger that raises on insert into `outbox`, and one on insert into `complaint_log`
- When R1 submits; then the trigger is removed and R1 repeats
- Then the first answers 5xx and leaves no `complaint`, log entry or event, and the file is not released at once; the repeat answers 201 with exactly one complaint, one log entry and one event.

**AC-21** (P1, A) ← CMP-09, spec 4.5
- Given a complaint saved, with the gateway's connection to `complaint-service` passing through the fault proxy, which drops the answer
- When R1 gets 502, 60 s pass, and R1 repeats with the same key; in a second run the service itself loses the database's answer to the commit instead
- Then 200 with the saved complaint; its file is still attached with no expiry; there is one complaint.

**AC-22** (P2, A) ← CMP-09, spec 4.3
- Given the fault proxy delaying each call to geo, catalog and media by 0.6 s, then by 3 s for one dependency at a time
- When R1 submits
- Then with 0.6 s the answer is 201 within 5 s; with 3 s it is 502 within 5 s and no complaint exists afterwards.

**AC-23** (P2, A) ← CMP-09, DF-04
- Given an unfinished attempt (as in AC-18, run 2) with key k and file F1
- When R1 sends k with a new description and file F2
- Then 201; one complaint holds F2; F1 is unattached within 40 s.

**AC-24** (P2, A) ← CMP-09, spec 4.5
- Given an unfinished attempt and `media-service` stopped
- When recovery has run several times, then media is started
- Then the record is kept while media is down; within 40 s of the start the file is unattached and the record gone.

**AC-25** (P1, A) ← CMP-09, D-02
- Given one ready photo
- When R1 sends two submissions with different keys using it, at the same moment, 20 times with new photos
- Then each time exactly one complaint is saved and holds the photo; the other answers 404 `FILE_UNAVAILABLE`; the photo stays attached after 60 s.

## Daily limit

**AC-26** (P1, A) ← CMP-10, DF-05
- Given R1 with 9 complaints in A today, one of them rejected with the fixture
- When R1 submits twice, then submits in B, and R2 submits in A
- Then the 10th is 201; the 11th 429 `DAILY_LIMIT_REACHED` with `Retry-After` equal to the seconds to the next Kyiv midnight (±5); unchanged; B and R2 answer 201. Repeats, refused attempts and subscriptions do not count.

**AC-27** (P1, A) ← CMP-10, ADM-08, invariant 9
- Given R1 with 9 complaints today, and `complaints_per_day` 10
- When 5 submissions are sent at the same moment; then the value is set to 12 and 0 by SQL and R1 submits after each change
- Then exactly one of the five is 201 and the others 429 with their files unattached; with 12 a submission is accepted; with 0 it is 429.

**AC-28** (P1, A) ← CMP-10
- Given the test clock and `complaints_per_day` 1
- When R1 submits in this order with the clock set to 2027-03-27T21:59:50Z, 2027-03-27T22:00:00Z, 2027-03-28T20:59:50Z, 2027-03-28T21:00:00Z, 2027-10-30T21:00:00Z, 2027-10-31T21:59:50Z and 2027-10-31T22:00:00Z
- Then the answers are 201, 201, 429, 201, 201, 429, 201: the Kyiv day ends at its local midnight, also on the days of 23 and 25 hours.

## Public history and page

**AC-29** (P1, A) ← PRV-01, PRV-02, HIS-01
- Given R1's complaint on O1, moderation `PENDING`
- When a guest, R2, R1 and PL read `GET /objects/{O1}/complaints` and `GET /complaints/{id}`, also with an invalid session cookie
- Then all answers are 200 and byte-identical, hold only the fields of 4.8, and contain neither `MARKER-4471`, the number, an account ID, a unit, a deadline, nor any file or link.

**AC-30** (P1, A) ← PRV-02, PRV-06
- Given a complaint with two report photos and, closed with the fixture, one evidence photo
- When `moderation_status` and `is_hidden` are set by SQL to each row of the table of 4.8, including one hidden report file and hidden evidence, and the public page is read
- Then description, report files and evidence appear exactly as the table says; every returned link downloads; no link to a hidden file is returned; the author sees everything in every case.

**AC-31** (P1, A) ← HIS-07
- Given a complaint rejected with the fixture
- When history and page are called by a guest, R2 and R1, and the similar list and subscription `GET` and `PUT` by R2
- Then it is in no history or similar list; page and subscription answer 404 identical to an unknown ID; R1 sees it only under `/me/`.

**AC-32** (P1, A) ← HIS-02, HIS-03, HIS-04
- Given on O1, made with the test clock and the fixture: three closed complaints whose closing order differs from their submission order, two `OPEN` and one `IN_PROGRESS`, one rejected
- When history is read with `limit=1`, `limit=4` and no limit, following cursors
- Then every read gives closed ones first by closing time, then the rest by submission time, newest first, each once, the rejected one never; closed ones have `evidenceCount`; no item has links.

**AC-33** (P2, A) ← HIS-01
- Given history of O1 and O2
- When it is read with `limit` 0, 101, `abc`, a garbled cursor, a cursor of O2 for O1, an unknown parameter, a repeated `limit`; with a malformed object ID; and with an unknown object ID
- Then all but the last answer 400; the unknown object answers 200 with no items.

**AC-34** (P2, A) ← DF-21, ADM-05, ADM-07
- Given a complaint on O2
- When K is renamed and disabled by SQL, O2's address changed and then hidden in `geo`
- Then history, page and own page keep the names of the time of submission and stay readable.

## Own complaints

**AC-35** (P1, A) ← HIS-05, HIS-06, ROLE-02
- Given complaints of R1 on O1 and O2 and of R2 on O1
- When R1 reads `/me/complaints`, with `objectId=O1`, with a cursor and `limit=1`
- Then only R1's, newest first, with `number`; the filter gives only O1.

**AC-36** (P1, A) ← ROLE-02, ROLE-04, PRV-01
- Given each caller of the table of 4.1
- When each calls every route there, and R2 calls R1's `/me/complaints/{id}`; unsafe methods also without `x-msrp-csrf` and with a foreign `Origin`
- Then answers follow the table; R2 gets 404 identical to an unknown ID; the CSRF cases 403; refused calls change nothing.

**AC-37** (P2, A) ← HIS-06, LIF-07, OI-03
- Given R1's complaints: one closed with comment "Fixed", one rejected with reason `DUPLICATE` and comment "Same as another"
- When R1 reads list and pages
- Then the rejected one carries reason code, both names and comment; the closed one its comment and evidence links.

**AC-38** (P1, A) ← CMP-02, D-02
- Given the scanner stopped and two complaints of R1: one with two photos carrying the test signature of the media spec, one with one such and one good photo
- When the scanner is started
- Then within 2 minutes the list shows `failedFiles` `ALL` and `SOME`; the pages show each file's status and `UNSAFE`; both complaints are still `OPEN` with the same unit and `due_at`.

## Similar complaints and subscriptions

**AC-39** (P1, A) ← CMP-05, D-05, DF-12
- Given on O1: R1's and R2's `OPEN` complaints in K, one in KE, one closed and one rejected in K; R1 subscribed to nothing
- When R1 reads `/me/similar-complaints` for (O1, K)
- Then exactly the two open ones, newest first, `own` true for R1's only, public fields only (no number, no text while `PENDING`); with a missing parameter 400.

**AC-40** (P1, A) ← CMP-06, D-05, DF-22
- Given R2's active complaint C, R1's own complaint, a complaint D of R2 that R1 joined before it was closed with the fixture, a closed complaint E never joined, and an unknown ID
- When R1 puts a subscription on C, on C again, twice at once, on the own one, on E and on the unknown ID; reads C's; deletes C's twice, D's and E's
- Then C: 204 each time, one row and `subscribed` true; own: 409; E: 409; unknown: 404; every delete 204 and no row of R1 is left; no complaint or `complaint.*` event is created.

**AC-41** (P2, A) ← HIS-01, OI-02
- Given a complaint of R1 in city B
- When B is switched off in `geo` and 2 minutes pass
- Then history omits it, page and subscription answer 404, `/me/` still shows it; after B returns, all answer again.

**AC-42** (P2, A) ← CMP-11, D-07
- Given settings of A, then `max_photo_bytes` 1000 and, in another run, 1,000,000,000 by SQL
- When a guest reads `GET /cities/{A}/limits`; for an unknown and a disabled city; with a setting deleted
- Then `{maxPhotos:5, maxPhotoBytes:10485760, maxVideos:1, maxVideoBytes:104857600, complaintsPerDay:10}`; then 1000 and 268435456; 404, 404, 503.

**AC-43** (P1, A) ← CMP-11, ROLE-02
- Given R1 with unattached files in all four states (one of city B), one attached, one removed, one expired; R2 and EX-A with files
- When R1 reads `/media`, EX-A `/staff/media`, CO-A and PL `/staff/media`, a guest both; R1 follows the cursor with `limit=1`
- Then R1 gets exactly the own unattached, not expired ones, each with `cityId`, status, `expiresAt`, preview when ready, reason when failed; EX-A only own; CO-A and PL 403; guest 401.

## Outages and events

**AC-44** (P1, A) ← NFR-06
- Given complaints with files; then, in turn, `geo`, `catalog`, `media`, `identity` and RabbitMQ stopped
- When history and a public page are read, and, in every run except the one without `identity`, the own list and page
- Then they answer 200; with media down the two pages have no links and `filesUnavailable` true, and the lists are as before.

**AC-45** (P1, A) ← CMP-02, spec 4.3
- Given a `PROCESSING` photo (scanner stopped) and the fault proxy forwarding attach and holding the answer for 1 s
- When R1 submits and, during the hold, the tester publishes `media.ready.v1` for the photo to `complaint.media`
- Then 201 and the file shows `READY`, not `PROCESSING`, also 1 minute later.

**AC-46** (P2, A) ← spec 4.6
- Given a saved complaint with a `PROCESSING` file
- When published to the exchange: `media.ready.v1` for an unknown ID; `media.failed.v1` with reason `UNSAFE` for this file; then `media.ready.v1` for it; the same message again; a malformed `media.ready.v1` and `citizen.deleted.v1`
- Then the unknown one is acknowledged; the file is `FAILED` and stays so; each malformed one is in its own `.dlq`; later events are processed.

**AC-47** (P1, A) ← PRV-07, STF-06, spec 5.5
- Given a broker on which `complaint-service` has never run, with identity and media started
- When a resident deletes an account and a media file becomes `READY`; then `complaint-service` is started
- Then before the start the messages wait in `complaint.accounts` and `complaint.media`, and are consumed after it.

**AC-48** (P1, A) ← spec 5.5, D-12
- Given 3 submissions and the whole stack running
- When `notification.events`, its dead-letter queue, the inbox and the queue bindings are inspected
- Then no `complaint.*` event is bound to or present in `notification.events` or `media.events`, no dead letter appears and no email is sent.

**AC-49** (P1, A) ← PRV-07, NFR-06, DF-23
- Given an SQL trigger that raises on every update of `complaint_media`, and a `media.failed.v1` published for a saved complaint's `PROCESSING` file
- When R2, who has a complaint and a subscription, deletes the account
- Then within 1 minute R2 is unlinked although the file event is still being retried; after the trigger is removed the event is applied.

## Account deletion

**AC-50** (P1, A) ← PRV-07, D-04, LIF-10
- Given R1 with complaints in two cities (one closed, one rejected), a subscription to R2's complaint and a subscriber R2 on R1's
- When R1 deletes the account
- Then within 1 minute: `author_id` of R1's complaints is empty; R1's subscriptions and submission rows are gone; R2's subscription remains; complaints, text, files and log rows are unchanged; public pages answer as before.

**AC-51** (P1, A) ← PRV-07, DF-04
- Given R1 signed in, and `citizen.deleted.v1` for R1 published by the tester to the queue `complaint.accounts` only, and consumed (the account and session still work)
- When R1 submits and puts a subscription
- Then both answer 401; no complaint or subscription exists; within 40 s the file is attached to no complaint.

**AC-52** (P1, A) ← PRV-07
- Given 20 residents, each with a ready photo
- When for each a submission, a `PUT` subscription and the deletion of the account are sent at the same moment
- Then 2 minutes later no `complaint`, `complaint_subscriber` or `submission` row holds any of their IDs, and every photo is attached to a saved complaint, unattached or removed, never attached to a complaint that does not exist.

**AC-53** (P1, A) ← PRV-07, invariant 6
- Given R1 with a complaint, `complaint-service` stopped (in a second run RabbitMQ stopped)
- When R1 deletes the account and the service (RabbitMQ) is started
- Then deletion succeeds at once and R1 is unlinked within 2 minutes of the start; a repeated event changes nothing.

**AC-54** (P1, A) ← invariant 7, LIF-10
- Given log entries
- When `UPDATE`, `DELETE` and `TRUNCATE` are run on `complaint_log` over the service's database connection, and an entry with actor type `RESIDENT` and an actor ID is inserted
- Then each fails and the entries are unchanged.

## Security and installation

**AC-55** (P1, A) ← ROLE-02, D-07
- Given the services running
- When the catalog's `submission-rules` is called with no credential and the gateway's, identity's and media's; the complaint credential calls the catalog's other routes; `complaint-service` is called directly on port 3007 without the gateway credential or assertion, or with an assertion for audience `media-service`; `/api/v1/internal/...` and `%2e%2e` variants of complaint, catalog and media internal routes go through the gateway
- Then each is refused with 401 (through the gateway 4xx) and reveals nothing.

**AC-56** (P1, A) ← spec 5.6
- Given an installation of the previous release with a resident, a signed-in session, uploaded files and published cities
- When the new release is installed and `pnpm env:start` run without deleting a volume, and run again
- Then all applications start with no queue declaration error; accounts, files, catalog data and the session are unchanged; a complaint can be submitted; sign-in emails still arrive; `notification.events` and `media.events` still exist with their messages.

**AC-57** (P2, A) ← spec 5.6
- Given `pnpm dev` stopped and recorded development rows of `complaint` and `media`
- When `pnpm test:api` and `pnpm test:integration` run
- Then they pass and the development rows are unchanged; `pnpm test:api` stops before touching data when its complaint database is set equal to the development one.

## Screens

**AC-58** (P1, B) ← CMP-01, HIS-01, HIS-02, HIS-04
- Given O1 with a closed, an open and a rejected complaint
- When a guest opens O1's window
- Then there are "Submit a complaint" and the tabs "Object history" (selected) and "My complaints"; history shows "Resolved" then "In progress and waiting" with status, category, date, the hidden-text note and no number or description; "Show evidence" shows the evidence; the rejected one is absent.

**AC-59** (P2, B) ← CMP-01, HIS-05, DF-01
- Given O1 with no complaints; then R1 with one on O1 and one on O2
- When the tabs are opened as a guest and as R1; with `complaint-service` stopped and restarted, retry is pressed; O2 is then marked hidden in `geo` and its window opened; with 60 complaints "Show more" is pressed
- Then guest "My complaints" shows the sign-in text; empty texts of 4.11; R1 sees only the O1 one; error with working retry; the hidden object has both tabs and no "Submit a complaint"; 50 then 60 without duplicates.

**AC-60** (P1, B) ← AUTH-05, CMP-07, CMP-08, DF-01
- Given a guest on O1
- When "Submit a complaint" is pressed and the person signs in (run 2: registers and confirms the email, then signs in), chooses K, types 30 characters, adds a photo and sends; then closes the message
- Then the form of O1 opens after sign-in; the CMP-07 sentence and the number appear; closing shows the map of O1's district without a window; Back does not reopen the form; the complaint is under "My complaints".

**AC-61** (P1, B) ← CMP-02, DF-02
- Given the form, with KE disabled by SQL
- When Send is pressed with nothing filled, then with 9 characters
- Then only enabled categories are offered, each with examples; errors of 4.11 at the fields, focus on the first; no `POST /complaints` for the empty form.

**AC-62** (P1, B) ← CMP-03, CMP-04, CMP-11
- Given the form with text and one ready photo
- When a photo of 10,485,761 bytes, a PDF, a sixth photo, a second video and a damaged JPEG are added
- Then the limits of A are shown; the first four are refused at once naming the file; the damaged one ends as failed with its reason; text and the good photo stay; Send with the failed one shows "Remove {{name}}…"; after removing it the complaint is sent.

**AC-63** (P1, B) ← CMP-02, CMP-04, D-02
- Given the form
- When Send is pressed during an upload; then with the file processing (scanner stopped); and after an upload is broken by the network, "Try again" is pressed
- Then the first is refused on screen naming the file; the second is accepted; the retry completes the upload.

**AC-64** (P1, B) ← CMP-09, DF-04
- Given a filled form
- When Send is double-clicked; and, in another run, the answer of `POST /complaints` is lost and Send is pressed again
- Then one complaint exists each time and the success message with its number is shown. If the text was changed between the two sends of the second run, the `REUSED` message is shown with a link to "My complaints".

**AC-65** (P1, B) ← DF-05, DF-06, CMP-10, DF-02
- Given a filled form, and in turn: the limit reached; `catalog`, `geo`, `media` or `complaint-service` stopped at Send; K disabled after the form opened; O1 hidden; a file removed from another tab
- When Send is pressed
- Then the text of 4.11 for each case (the limit with the next Kyiv midnight; the file named); text and files stay; after the cause is removed Send succeeds.

**AC-66** (P1, B) ← CMP-04, spec 4.10
- Given a form with typed text
- When Close, Escape, Back and a header link are used in turn, each time choosing "Keep editing", then "Discard"; also reload; and the same with an untouched form
- Then the dialog appears with "Keep editing" focused, Escape in it keeps editing, the text is intact; "Discard" leaves; reload shows the browser warning; the untouched form closes at once.

**AC-67** (P2, B) ← DF-25, OI-04
- Given a filled form and the session ended (signed out in another tab)
- When Send is pressed and R1 signs in with the password through the offered link
- Then the draft is back and can be sent; browser local and session storage and the address never held the text, a signed link or an upload field.

**AC-68** (P2, B) ← CMP-11, DF-11
- Given R1 with unattached files of A and of B, one failed
- When the form on O1 opens
- Then A's can be added or removed, B's only removed, the failed one shows its reason and cannot be added; removal frees it from the list.

**AC-69** (P1, B) ← CMP-05, CMP-06, DF-12
- Given R2's and R1's active complaints in K on O1
- When R1 chooses K in the form, presses "I have the same problem" on R2's, then "Unsubscribe"
- Then both are listed, R1's marked "Your complaint" without a button, no text while unmoderated; the button states change and are kept after reload; the form can still be sent; choosing a category without complaints shows no block.

**AC-70** (P1, B) ← HIS-06, CMP-02
- Given R1 with complaints on two objects, one rejected, one with all files failed, one closed
- When R1 opens "My complaints" from the header and each complaint; a guest opens `/my-complaints`; R2 opens R1's own-page address
- Then all are listed with number, status, category, date; the reason and the failed-files note show; pages show text, files and evidence; the guest is asked to sign in and returns; R2 sees the not-found text.

**AC-71** (P1, B) ← PRV-01, PRV-02, NOT-06, D-06
- Given a public complaint address
- When a guest, R2 and its author open it; then for a rejected and an unknown ID
- Then all see the public view; R2 can join or leave; the author gets a link to the own page and no join button; the guest gets the sign-in link; rejected and unknown show the same not-found text.

**AC-72** (P2, B) ← PRV-07, D-04
- Given R1 and R3 (without complaints)
- When each opens the deletion dialog in `uk` and `en`
- Then it shows exactly the text of 4.11.

**AC-73** (P2, B) ← NFR-01
- Given every screen and state of 4.10, in `uk` and `en`
- When viewed
- Then the texts are those of 4.11, no key or other language appears, and dates are in the city's time zone (checked with the browser set to `America/New_York`).

**AC-74** (P2, B) ← TESTING 5
- Given Storybook
- When `pnpm test:storybook` runs
- Then there are passing stories for: window (loading, empty history, both groups, error, guest, hidden object, my complaints) and form (empty, field errors, uploading, one failed file, similar complaints, submitting, success, discard dialog), own list, own page and public page in their states; axe reports no A or AA violation.

## Non-functional

**AC-NFR-01** (P1, A) ← PRV-07, invariant 8
- Given the actions of AC-01, AC-18, AC-40, AC-50 and AC-52 with description `MARKER-4471`
- When `complaint_log`, `outbox`, the events received and the logs of `complaint-service`, gateway, catalog and media are searched
- Then `complaint_log`, `outbox` and events contain no resident ID and no marker; the logs of `complaint-service` contain no resident ID, marker, idempotency key, token, signed link or password; the other logs no marker, token or link.

**AC-NFR-02** (P1, A) ← PRV-01, PRV-02, invariant 3
- Given every public answer of AC-29 to AC-33
- When validated against the OpenAPI schemas, which are closed
- Then all pass and no schema of a public route can hold author, number, unit, assignee or deadline.

**AC-NFR-03** (P2, A) ← NFR-04, OI-07
- Given the volume of spec section 6 generated for the test, on one named machine
- When history (first and tenth page), similar, public page, own list, own page, limits and `GET /media` are each read 200 times, 10 at a time
- Then all succeed and each group's 95th percentile is under 500 ms.

**AC-NFR-04** (P2, A) ← CMP-09
- Given the same volume, idle stack
- When 100 submissions with 6 ready files are made, 10 at a time, by different residents
- Then all answer 201, the 95th percentile under 2 s and none over 5 s.

**AC-NFR-05** (P1, B) ← NFR-03
- Given the screens of AC-58 to AC-71
- When used by keyboard only, then with a screen reader (VoiceOver or NVDA) in `uk`
- Then tabs work with arrows, Home and End; category, files, remove, send and dialogs are reachable and named; field errors, file state changes, result counts and success are announced; focus is visible, moves to each new view's heading and returns on close; statuses are in words; photos have alternative text and videos controls without autoplay.

**AC-NFR-06** (P2, B) ← NFR-02
- Given a 360 px wide screen, and separately a 1280 px wide window at 200% zoom
- When every screen and state of 4.10 is viewed in `uk`, with a 2000-character description without spaces and a long file name
- Then nothing needs horizontal scrolling, nothing overlaps and every control can be reached.
