# Acceptance criteria: stage1-queue (delivery 6a)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. Part **A** is the service, part **B** the screens. "D-", "DF-" and section numbers refer to `spec.md`; the tables, texts and rules they name are part of the criterion.

## Test conditions

- A local test environment with default settings. Each service and container can be started, stopped, killed and suspended on its own. The API is under `/api/v1` through the gateway, with the application's `Origin` and `x-msrp-csrf: 1`.
- City A "Test City" and city B "Second Test City", both `Europe/Kyiv`, initial settings. A1 and A2 are districts of A with active objects; O1 is in A1. K "Road surfacing" and KE "Electrical problems" are enabled categories of A. U1 is the road unit of A1, U2 the electrical unit of A1, U3 the road unit of A2.
- Staff with 2FA: EX1 and EX2 (executors of U1), EX3 (executor of U2), CO-A, PA-A, PA-B, PL (platform admin), EXB (executor in B). Residents R1, R2.
- **W** is a new complaint of R1 on O1, category K, description `Яма біля під'їзду, MARKER-4471`, one photo: `OPEN` in U1. **P** is W after EX1 took it. **N** is such a complaint made while the route of (K, A1) was removed: unrouted. A **ready photo of EX1** is uploaded by EX1 through `/staff/media` until `READY`.
- An action request carries the `version` just read, unless stated. **Unchanged** means: same status, version, category, unit, assignee, no new log entry and no new event.
- **SQL** may read any database, and change `catalog`, `geo`, `media` and, in `complaint`, `is_priority` only. A status is never written by SQL, except the bulk volume of AC-NFR-01.
- **Fault proxy**: an HTTP forwarder between two services that can hold or delay a request, or forward it and drop the answer. **Kill** is `kill -9` of `complaint-service`, then start. Timing criteria use `COMPLAINT_RECOVERY_SECONDS=1`, `COMPLAINT_RECOVERY_AFTER_SECONDS=10`.
- Events are read from a temporary queue bound to `msrp.events`; messages can be published to a named queue.

## Part A: service

### Access

**AC-01** (P1, A) ← ROLE-02, D-02
- Given W
- When a guest and R1 (resident session) call each `/staff/complaints` route of spec 4.1
- Then every call answers 401 and W is unchanged.

**AC-02** (P1, A) ← ROLE-01, ROLE-02, B-5
- Given W, P, N
- When CO-A, PA-A and PL call `take` and `close`, and CO-A and PL also call `release`, `transfer` and `reject`, on complaints of city A and on an unknown ID
- Then every call answers 403 `FORBIDDEN` and everything is unchanged.

**AC-03** (P1, A) ← ROLE-02, ROLE-03, T-8
- Given W and N
- When EX3 and EXB read W and send each of the five actions on it, PA-B reads it and sends `release`, `transfer` and `reject`, EX1 reads and takes N, and each also uses an unknown ID
- Then all answer 404 `NOT_FOUND` with the same body as the unknown ID; nothing changes.

**AC-04** (P1, A) ← D-04, ROLE-05
- Given P
- When EX2 sends `release`, `transfer`, `reject` and `close` with valid bodies
- Then each answers 403; P is unchanged.

**AC-05** (P2, A) ← ROLE-02
- Given W
- When EX1 sends `take` without `version`, with an extra field `assigneeId`, without `x-msrp-csrf`, and with a foreign `Origin`
- Then 400, 400, 403 `CSRF_REJECTED`, 403 `CSRF_REJECTED`; W is unchanged.

### List and card

**AC-06** (P1, A) ← PRT-01, B-5
- Given complaints in U1, U2, U3, one unrouted in A and one in B
- When EX1, CO-A, PA-A and PL read the list without filters
- Then EX1 gets only U1; CO-A and PA-A all of city A including the unrouted one and none of B; PL all of both cities.

**AC-07** (P1, A) ← PRT-02, B-2
- Given five active complaints of U1 submitted at different times, the second and fourth with `is_priority` set
- When EX1 reads with `limit=2` to the end
- Then the order is the two priority ones, oldest first, then the other three, oldest first; each appears once.

**AC-08** (P1, A) ← PRT-01, B-1
- Given complaints that differ in status, category, district, priority, assignee and unit, two submitted at 23:30 and 00:30 Kyiv time of neighbouring days
- When PA-A reads with each of `status` (each value), `categoryId`, `districtId`, `unitId`, `priority`, `from`=`to`=the first day, two filters together, and EX1 with `mine=true`
- Then each answer holds exactly the matching complaints, days being Kyiv days; the default holds only `OPEN` and `IN_PROGRESS`.

**AC-09** (P2, A) ← PRT-01
- Given PA-A, EX1 and PL
- When they send: an unknown parameter, `status=DONE`, `from` after `to`, `limit=101`, a cursor taken with other filters, PA-A `cityId`; PL each of `districtId`, `categoryId`, `unitId`, `from` and `to` without `cityId`; EX1 `unrouted=true`, PA-A `mine=true`; EX1 `unitId`=U2
- Then 400 for everything up to and including the requests of PL, 403 for `unrouted=true` and `mine=true`, and an empty list for the last.

**AC-10** (P1, A) ← LIF-02, B-3
- Given N and W
- When PA-A, CO-A and PL read with `unrouted=true`
- Then each gets N and not W.

**AC-11** (P1, A) ← PRT-03, PRV-03, B-6
- Given W, not moderated, with 2 subscribers
- When EX1, CO-A, PA-A and PL read its card
- Then each sees number, status, category, object, unit U1 by name, the full description, the photo with working links, `PENDING`, submission time, deadline 336 hours later, subscriber count 2 and the history entry of the submission; `actions` is `take`, `transfer`, `reject` for EX1, `transfer`, `reject` for PA-A and empty for CO-A and PL; no field holds R1's ID, name or email or a subscriber.

**AC-12** (P1, A) ← LIF-10, D-08
- Given a complaint that EX1 took and released with a comment, EX2 took, and PA-A returned with a comment
- When CO-A reads the card
- Then the history lists submission, take, release, take, return in order with times, statuses before and after, the names of EX1, EX2 and PA-A, both comments, and no name for the resident.

**AC-13** (P2, A) ← NFR-06, D-08
- Given P, and in turn `identity-service` made unreachable for `complaint-service` by fault proxy, `media-service` stopped, `catalog-service` stopped
- When EX1 reads the card and the list
- Then both answer 200 within 5 s: without names with `namesUnavailable`, without links with `filesUnavailable`, without unit names with `unitsUnavailable`, the rest complete.

### Take and release

**AC-14** (P1, A) ← LIF-03, LIF-10
- Given W
- When EX1 takes it
- Then 200 `{id, status: IN_PROGRESS, version}`; assignee EX1; one history entry; one `complaint.taken.v1` with exactly the fields of spec 3.3.

**AC-15** (P1, A) ← LIF-04
- Given 20 complaints like W
- When EX1 and EX2 take each at the same moment with the same version
- Then for each exactly one gets 200 and the other 409 `VERSION_CONFLICT`; one assignee, one history entry, one event.

**AC-16** (P1, A) ← CMP-09 (staff actions), DF-01
- Given a complaint per action: take, release, return, transfer (EX1 transfers his own unit's complaint to U2), reject
- When each request is sent twice at the same moment, and sent once more after it succeeded
- Then every answer is 200 with the same `{id, status, version}`, also for EX1 after the transfer; one history entry and one event each.

**AC-17** (P1, A) ← LIF-04, DF-01
- Given EX1 released P with comment "a"
- When the same request is sent with comment "b", and EX2 takes with the version from before the release
- Then both answer 409 `VERSION_CONFLICT`; nothing changes.

**AC-18** (P1, A) ← LIF-03, D-02
- Given two complaints in progress of EX1
- When EX1 releases one without a comment, and PA-A returns the other first without and then with a comment
- Then the release and the return with a comment answer 200, the return without one 400; both are `OPEN` with no assignee, logged as release and return, each with one `complaint.released.v1`.

**AC-19** (P1, A) ← LIF-03, LIF-07
- Given a resolved complaint, a rejected one, W and N
- When EX1 takes, rejects and closes the first two with their current version, and releases W; and PA-A returns W and N with a comment
- Then each answers 409 `INVALID_TRANSITION`; unchanged.

### Transfer

**AC-20** (P1, A) ← LIF-08, B-10, B-11
- Given P
- When EX1 transfers it to KE, A1 with comment "електрика"
- Then `OPEN`, unit U2, no assignee, category KE with its name on the card, public page and R1's own page; the deadline unchanged; EX1 then gets 404 and EX3 sees it; the history shows category and unit before and after and the comment; one `complaint.transferred.v1` without the comment.

**AC-21** (P2, A) ← LIF-08, B-11
- Given W
- When PA-A transfers it to K, A2
- Then unit U3; the address and object stay those of O1; the `districtId` filter finds it under A2 only.

**AC-22** (P1, A) ← LIF-08, D-03
- Given W and, in turn: KE disabled; the route of (KE, A1) deleted; that route pointed by SQL at a unit of A2 while A2 is switched off in `geo` (2 minutes waited)
- When EX1 transfers to KE, A1, and also sends the same category and district, an unknown district, a district of B, a category of B, an empty comment and 1001 characters
- Then in order: 422 `CATEGORY_DISABLED`; 409 `NO_DEPARTMENT` on `districtId` for both; then 400 for each of the rest; W is unchanged every time.

**AC-23** (P2, A) ← B-10
- Given W whose category K was then disabled
- When PA-A transfers it to K, A2
- Then 200, unit U3, category K.

**AC-24** (P1, A) ← LIF-02, D-03
- Given N and no route yet
- When PA-A sends N with its own category and district; then the route of (K, A1) to U1 is restored and PA-A sends the same again
- Then first 409 `NO_DEPARTMENT` and unchanged; then 200, unit U1, category and district unchanged, logged and published as a transfer.

### Reject

**AC-25** (P1, A) ← LIF-07, B-7, HIS-06, HIS-07
- Given P and a waiting complaint of U1
- When EX1 rejects P as "duplicate" with a comment, and EX2 rejects the other
- Then both `REJECTED` with no assignee; R1's own page shows reason and comment; the public page answers 404 and the object history omits them; one `complaint.rejected.v1` each with the reason code and no comment.

**AC-26** (P1, A) ← LIF-07, invariant 9
- Given W
- When EX1 rejects with no reason, an unknown code, a reason disabled by SQL, no comment, a comment of spaces, and with `catalog-service` stopped
- Then 400 for the first five and 502 for the last; W unchanged. `GET /cities/{id}/rejection-reasons` lists only enabled reasons.

**AC-27** (P2, A) ← D-04
- Given two complaints in progress of EX1
- When PA-A transfers one and rejects the other
- Then both succeed.

### Close

**AC-28** (P1, A) ← LIF-05, LIF-06, PRV-06, HIS-02, HIS-04
- Given P and two ready photos of EX1
- When EX1 closes with both and the comment "Полагоджено"
- Then `CLOSED`; R1's own page shows the comment and both photos; the public page shows both photos and no comment; the object history lists it under resolved; one `complaint.closed.v1` with the fields of spec 3.3; the files cannot be removed (409).

**AC-29** (P1, A) ← LIF-06, invariant 1, B-13
- Given P; a ready photo, a `PROCESSING` one (scanner stopped), an `UPLOADING` one and a `FAILED` one
- When EX1, PA-A and PL try to close with: no list entry, the processing one alone, ready with processing, ready with uploading, ready with failed
- Then EX1 gets 422 `EVIDENCE_REQUIRED`, naming each file that is not ready; the others 403; P stays `IN_PROGRESS` and the ready photo stays unattached.

**AC-30** (P1, A) ← ROLE-02, CMP-03
- Given P; a photo of EX2, a photo of R1, a removed one, one attached to another complaint, an unknown ID; and 6 ready photos of EX1
- When EX1 closes with each of the first five together with a good photo, and with the 6 photos
- Then 404 with `FILE_UNAVAILABLE` at the bad position, then 422 `MEDIA_LIMIT_EXCEEDED`; P unchanged.

**AC-31** (P1, A) ← CMP-09, DF-01
- Given P and a ready photo
- When EX1 sends the same close twice at the same moment; repeats it afterwards; and repeats it with `media-service` and `catalog-service` stopped; and once through a fault proxy that drops the first answer
- Then every delivered answer is 200 with the same version; one history entry, one event; the photo stays attached and public after waiting 30 s.

**AC-32** (P1, A) ← LIF-06
- Given P, and in turn: kill after the attempt is recorded and before attach arrives; kill after attach and before saving (answer held); the attach answer dropped; the database refusing the save
- When EX1 then reads the card and sends the same close again
- Then before the repeat P is `IN_PROGRESS`, no evidence appears on any page and nothing was published; the repeat answers 200 and the evidence is shown.

**AC-33** (P1, A) ← invariant 1
- Given EX1's close of P failed after attaching photo x; EX1 releases P, EX2 takes it
- When EX2 closes with photo y
- Then only y is evidence on every page; within 30 s x is unattached again for EX1 with 24 hours to live; y stays.

**AC-34** (P1, A) ← invariant 1
- Given a fault proxy that holds every release call from `complaint-service`; EX1's close with photos x and z failed after attaching; EX1 then closes with x only; the release call for z is held
- When the held calls are delivered 60 s later, twice
- Then x is still evidence with working links and z is unattached.

**AC-35** (P1, A) ← invariant 1
- Given EX1's close of P failed after attaching photo x, and P is still active (also after a transfer)
- When `COMPLAINT_RECOVERY_AFTER_SECONDS` has passed several times
- Then x stays attached and invisible: not in `GET /staff/media`, `DELETE` answers 409, no page shows it.

**AC-36** (P1, A) ← LIF-04
- Given P and a ready photo, and a fault proxy holding EX1's attach call
- When PA-A returns P (in a second run: rejects it) and the attach is delivered 5 s later
- Then EX1 gets no 200; no evidence is shown; P is `OPEN` (second run: `REJECTED`, and x is unattached within 30 s).

**AC-37** (P2, A) ← NFR-06, invariant 9
- Given P, a ready photo, and in turn `catalog-service` stopped, `media-service` stopped, `media-service` answering after 10 s
- When EX1 closes
- Then 502 within 5 s, P unchanged in status and version; after restoring, the same request answers 200. With RabbitMQ stopped, closing answers 200 and the event arrives after RabbitMQ is back.

### Blocked and changed staff

**AC-38** (P1, A) ← STF-06, D-02
- Given EX1 has two complaints in progress and one resolved, EX2 has one in progress
- When PA-A blocks EX1
- Then within 30 s EX1's two are `OPEN` without assignee, each with a system entry "blocked" and one `complaint.released.v1`; the resolved one and EX2's are unchanged.

**AC-39** (P1, A) ← STF-06, D-02
- Given an executor of U1 and U2 with one complaint in progress in each
- When PA-A removes U2; in further runs changes the role to controller, and PL moves the person to city B
- Then only the U2 complaint returns in the first run; in the others both return; entries say the access changed.

**AC-40** (P2, A) ← D-02
- Given EX1 with a complaint in progress
- When PA-A adds a unit to EX1, or resets EX1's 2FA
- Then the complaint stays with EX1.

**AC-41** (P1, A) ← STF-06
- Given 20 complaints like W and EX1 signed in
- When EX1's take requests run while PA-A blocks EX1
- Then 30 s later no complaint has EX1 as assignee.

**AC-42** (P1, A) ← STF-06
- Given `complaint-service` stopped; EX1 had a complaint in progress; PA-A blocks and then unblocks EX1; the two access messages in `complaint.staff` are taken out and published back in reverse order
- When `complaint-service` starts
- Then the complaint returns to the queue.

**AC-43** (P1, A) ← STF-06
- Given EX1 was blocked and unblocked, and has since taken a complaint
- When the earlier block message is published again to `complaint.staff`, twice
- Then the complaint stays with EX1 and nothing is logged.

**AC-44** (P1, A) ← ROLE-02, STF-06
- Given `complaint-service` has already handled a role change of EX1, and a staff action of EX1 signed before the change is held by fault proxy between gateway and service
- When it is delivered within 30 s of being signed
- Then 403; unchanged.

**AC-45** (P1, A) ← B-21
- Given P in city A, then A switched off and 2 minutes waited
- When EX1 reads, closes with evidence, and takes, releases and rejects other complaints of A, and PA-A transfers one
- Then all work except transfer, which answers 409 `NO_DEPARTMENT`.

### Account deletion

**AC-64** (P1, A) ← PRV-07, spec 5.2
- Given 20 complaints like W, each of a resident of its own
- When each resident deletes the account at the same moment as EX1 takes, transfers or rejects the complaint, and EX1 later closes a taken one with evidence
- Then every staff action answers 200; 30 s later no complaint, log entry or event holds an ID of a deleted resident; texts, files and history remain.

### Rules for every action

**AC-65** (P1, A) ← D-08, ROLE-02
- Given the internal names call of `identity-service`
- When it is called with the complaint credential, with each other credential and with none, with 101 IDs, and through the gateway; and the complaint credential is used on the other internal routes of `identity-service`
- Then only the first answers 200, with `id` and `name` and nothing else; 101 IDs answer 400; every other credential 401; the gateway 404; the other routes 401.

**AC-66** (P1, A) ← ROLE-02, LIF-04
- Given complaints like W and P
- When a transfer to U2 is saved while EX1's take, reject or close of the same complaint waits; and when EX1 loses U1 and, before the access event is handled, sends a newly signed release and close
- Then the waiting action answers 404 or 409 and changes nothing; the release and the close answer 404 and change nothing.

**AC-67** (P1, A) ← LIF-10, STF-06, invariant 6
- Given the database refusing to save the log entry, or the event, of an action; and three complaints of EX1 of which the second cannot be saved while the block event is handled
- When each action is sent; and the block event is delivered again after the database works
- Then no action changes anything; all three complaints are returned, with one log entry and one event each.

**AC-68** (P1, A) ← B-8, D-10
- Given each action that takes a comment
- When it is sent with 1000 characters including emoji, with 1001, with U+0000 and with a lone surrogate
- Then the first is accepted; the others answer 400, change nothing, and for closing no file is attached.

### Upgrade

**AC-46** (P1, A) ← DOC-05, spec 5.4
- Given an installation of the previous version with waiting complaints, one of them unrouted, staff accounts and its own `.env`
- When `pnpm env:start` is run with the new version
- Then it starts without manual edits or volume deletion; the old complaints are listed, the unrouted one under `unrouted=true`; EX1 can take and close one; public and own pages are as before.

**AC-47** (P1, A) ← STF-06, T-6
- Given the new `identity-service` and the previous `complaint-service` running
- When PA-A blocks a staff member; then the new `complaint-service` starts
- Then before the start nothing is in a dead-letter queue and the access message waits; after it the message is consumed.

## Part B: screens

**AC-48** (P1, B) ← ROLE-01, ROLE-02
- Given EX1, CO-A, PA-A, PL
- When each signs in to the portal
- Then all have "Complaints"; all but EX1 have "Unrouted"; `/complaints/unrouted` for EX1 says the section is not available.

**AC-49** (P1, B) ← PRT-01, PRT-02, SLA-03
- Given EX1 with 60 active complaints, one a priority
- When the list opens and "Show more" is used
- Then the priority one is first with an icon and the word "Priority"; entries show the fields of spec 4.8; 60 distinct entries are reached.

**AC-50** (P2, B) ← PRT-01
- Given PA-A on the list
- When filters are set, the page is reloaded, a complaint opened and Back pressed
- Then the filters and results are the same each time; "Clear filters" returns to the default.

**AC-51** (P2, B) ← NFR-06
- Given the list and "Unrouted" empty, filtered to nothing, with `complaint-service` stopped, and with `?status=DONE` in the address
- When viewed
- Then each shows its own message of spec 4.10, with "Clear filters" or "Retry" where named, never an empty page.

**AC-52** (P1, B) ← PRT-03
- Given EX1 opens W; then O1 is hidden and the card reopened
- When viewed
- Then the card shows everything of AC-11 and O1 highlighted on the map; then the address with "The object is no longer on the map.".

**AC-53** (P1, B) ← ROLE-01, D-04
- Given cards of W and P
- When EX1, EX2, CO-A, PA-A and PL view them
- Then on W: EX1 and EX2 have Take, Transfer, Reject; PA-A Transfer, Reject. On P: EX1 has Return to the queue, Transfer, Reject, Mark as resolved; PA-A Return to the queue, Transfer, Reject; EX2 none. CO-A and PL never have any.

**AC-54** (P1, B) ← LIF-04, B-12
- Given EX1 and EX2 have W open
- When EX1 takes it and then EX2 presses Take
- Then EX2 is told a colleague has taken it and the card shows the present state without actions.

**AC-55** (P1, B) ← B-12
- Given EX1 has typed a comment in the release form of P
- When PA-A returns P and EX1 then sends
- Then the changed-complaint message appears, the card shows the present state, the text is still in the form, sending is unavailable and "Cancel" closes the form. If PA-A instead transferred it to U2, EX1 sees the not-available state with the unsent text and the link to the list.

**AC-56** (P1, B) ← LIF-07, B-7, B-9
- Given EX1 on W
- When he opens Reject, sends empty, then chooses a reason and writes a comment, sends, presses "Cancel" in the window, sends again and presses "Reject"
- Then errors stand at both fields; the hint says the resident will read the comment; the window says it cannot be undone; after "Cancel" nothing is sent and input stays; after "Reject" the card shows rejected with reason and comment.

**AC-57** (P1, B) ← LIF-08, D-03
- Given PA-A on N and EX1 on P
- When PA-A uses "Send to a unit" without changes, first with no route, then with it; and EX1 transfers P to electrical
- Then the first says no active unit handles it and keeps the form; the second moves N; EX1 sees "Complaint transferred." and a link to the list.

**AC-58** (P1, B) ← LIF-05, B-13
- Given EX1 on P at 360 px on a phone-size touch screen
- When he opens "Mark as resolved", adds a photo and a video, watches them until ready, and confirms
- Then progress and processing are shown; the button is unavailable with the reason until every file is ready; the confirmation says the evidence becomes public; afterwards the card shows resolved with the evidence.

**AC-59** (P2, B) ← CMP-04, CMP-11
- Given the closing form with a typed comment
- When a too large file, a wrong format, a damaged file and a failed upload are added, "Try again" and "Remove" used, and earlier own files opened
- Then each problem names its file, the comment and other files stay, and earlier files can be added or removed.

**AC-60** (P1, B) ← CMP-09, DF-01
- Given each action form
- When the send button is double-clicked; in another run the request is saved but its answer is lost, and the person sends the same form again
- Then one change results; the form can still be sent after the lost answer, also when the card no longer offers the action or is no longer available; no error other than the unknown-outcome message is shown, and the success result follows. After a lost answer to Take the card says "Yours" and the success result is shown.

**AC-61** (P1, B) ← B-12, DF-03
- Given EX1 has a typed comment and a ready file on P
- When he opens the list and returns; in another run his session ends and he signs in again; in a third EX2 signs in on that tab after him
- Then in the first two the form is as it was left; EX2 sees nothing of EX1's comment or file on any page, and a form that EX2 opens on W is empty; browser storage holds no comment text.

**AC-62** (P2, B) ← T-13, DF-04
- Given EX1 has the list open and a file that stays in processing (scanner stopped)
- When EX2 takes a listed complaint, EX1 returns to the window or presses "Refresh"; and 10 minutes pass with the closing form open
- Then the entry updates only then; the file shows "Still processing." with "Check again" and no further state requests are made.

**AC-63** (P2, B) ← DOC-02, DOC-03, DOC-05
- Given `docs/help`
- When read
- Then the articles of spec 4.9 exist in `uk` and `en`, `staff-management` states that complaints return to the queue, and the described steps match the screens.

## Non-functional

**AC-NFR-01** (P1, A) ← NFR-04
- Given 100,000 complaints in city A on one named machine: 40,000 `OPEN`, 10,000 `IN_PROGRESS`, 40,000 `CLOSED`, 10,000 `REJECTED`, 10,000 of the active ones in U1, 500 unrouted, 500 priority; one complaint with 6 files, 100 subscribers and 50 history entries
- When each of these is read 200 times, 10 at a time: the default list of EX1, PA-A and PL (first and tenth page), each filter of spec 4.5 alone, a filter combination that matches 5 complaints, "Unrouted", and that card
- Then all answer 200, each group's 95th percentile is under 500 ms, and no service reports a refused database connection.

**AC-NFR-02** (P1, A) ← PRV-01, invariants 3 and 8
- Given the actions of AC-12, AC-20, AC-25 and AC-28 with marker texts in every comment
- When all public and resident answers, all events and the logs of gateway, complaint, identity, catalog and media are searched
- Then neither public answers nor those of any resident, R1 included, hold a staff name or ID, a unit, or a transfer, release or return comment; only R1 sees the rejection and closing comments; events hold no comment or person; logs hold no comment, description, staff name, token or signed link.

**AC-NFR-03** (P1, B) ← NFR-03
- Given the screens of AC-48 to AC-61
- When used by keyboard only, in `uk`
- Then every control is reachable and named, focus is visible, goes to the heading of each loaded page, returns after "Cancel" of a form to the button that opened it and after "Cancel" or Escape in a window to the button that opened the window, goes to the result message after an action, stays in the file list after "Try again" and "Remove", and is never left on the page body.

**AC-NFR-04** (P1, B) ← NFR-03
- Given the same screens with a screen reader (VoiceOver or NVDA), and an automated WCAG 2.2 AA check of every screen and story
- When results load, filters change, actions succeed or fail, and files change state or are removed
- Then each is announced once; errors are tied to their fields; priority and status are words; similar buttons differ by complaint number; the automated check reports no violation.

**AC-NFR-05** (P2, B) ← NFR-02
- Given a 360 px wide screen, and a 1280 px window at 200% zoom
- When every screen and state of spec 4.8 is viewed in `uk`, with a 1000-character comment without spaces and long names
- Then nothing needs horizontal scrolling, nothing overlaps and every control can be used.

**AC-NFR-06** (P2, B) ← NFR-01
- Given `uk` and `en`
- When every screen, state, history entry and error is viewed
- Then the texts are those of spec 4.10, with no key or other-language interface text; times are in the city's time zone.
