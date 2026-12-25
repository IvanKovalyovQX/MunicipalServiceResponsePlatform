# Acceptance criteria: stage1-moderation (delivery 6b)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. Part **A** is the service, part **B** the screens. "D-", "DF-", "MT-", "R-", "W-" and section numbers refer to `spec.md`; the tables, texts and rules they name are part of the criterion.

## Test conditions

- A local test environment with default settings. Each service and container can be started, stopped, killed and suspended on its own. The API is under `/api/v1` through the gateway, with the application's `Origin` and `x-msrp-csrf: 1`.
- City A "Test City" and city B "Second Test City", both `Europe/Kyiv`, initial settings (reopening window 168 hours, resolution 336 hours). A1 and A2 are districts of A; O1 is an active object of A1. K "Road surfacing" and KE "Electrical problems" are enabled categories of A. U1 is the road unit of A1, U2 the electrical unit of A1.
- Staff with 2FA: EX1 and EX2 (executors of U1), EX3 (executor of U2), CO-A, PA-A and PA-A2 (portal admins of A), PA-B, PL (platform admin). Residents R1 (author), R2 (follows the complaint where stated), R3.
- **W** is a new complaint of R1 on O1, category K, description `Яма біля під'їзду, MARKER-4471`, two ready photos f1 and f2: `OPEN` in U1, waiting for moderation. **C** is W after EX1 took it and closed it with one evidence photo e1 and the comment `Полагоджено`.
- **To decide** is `POST /staff/complaints/{id}/moderation` by PA-A with the present `moderationVersion`. **Show all** names `text: SHOW` and f1, f2 with `hidden: false`.
- **To reopen** is `POST /complaints/{id}/reopen` by R1 with the present `version` and the reason `Яма знову з'явилася, MARKER-9001`.
- **Public answers** are the object history, the public page and the similar list, read as a guest (similar list: as R3).
- **Unchanged** means: same status, version, moderation state and version, hidden flags, unit, assignee, no new log entry and no new event.
- **SQL** may read any database and change `catalog`, `geo`, `media`, and in `complaint` only to empty `reopen_until` (a closing from before this delivery). A status is never written by SQL, except the bulk volume of AC-NFR-01.
- **Test clock**, **fault proxy** and **kill** as in the criteria of step 5. Events are read from a temporary queue bound to `msrp.events`.

## Part A: service

### Moderation

**AC-01** (P1, A) ← ROLE-02, D-06, DF-1
- Given W
- When the waiting list and a decision are called by a guest, R1, EX1, CO-A, PL, PA-B and PA-A, and a decision is also sent without `x-msrp-csrf` and with a foreign `Origin`
- Then guest and R1 get 401; EX1, CO-A and PL 403; PA-B gets a list without W and 404 for the decision, identical to an unknown ID; the CSRF cases 403; PA-A gets both. Refused calls leave W unchanged.

**AC-02** (P1, A) ← PRV-04, DF-1
- Given in city A, submitted in this order: an `OPEN`, a `CLOSED`, an unrouted, an `IN_PROGRESS` and a rejected waiting complaint, one already decided one; one waiting in city B; the `IN_PROGRESS` one has a file still processing
- When PA-A reads `GET /staff/moderation`
- Then exactly the first four, oldest first, each with the fields of spec 4.3 and no description, author or person; `filesProcessing` is true only for the fourth.

**AC-03** (P2, A) ← DF-1
- Given 3 waiting complaints
- When PA-A reads with `limit=1` following cursors; with `limit=0`, `limit=101`, `status=OPEN`, a garbled cursor; and PA-B uses PA-A's cursor
- Then three pages, each complaint once; every other request 400.

**AC-04** (P1, A) ← PRV-02, PRV-04, D-06
- Given W
- When PA-A sends Show all
- Then 200 `{id, moderationVersion: 1}`; public answers hold the description, the page links f1 and f2 that download, no `notShown`; W left the waiting list; status, `version`, deadline and assignee are as before.

**AC-05** (P1, A) ← PRV-04, D-14
- Given five complaints like W
- When PA-A decides them as: (1) text hidden, both files shown; (2) text shown, f1 hidden; (3) text hidden, f1 hidden; (4) text hidden, both hidden; (5) text shown, both hidden
- Then public answers hold description and links exactly as decided, never a link to a hidden file; `notShown.content` of the page is `DESCRIPTION`, `FILES`, `DESCRIPTION_AND_FILES`, `ALL`, `ALL_FILES`; no answer holds a reason, `moderation` state or comment; R1 and EX1 still see text and both files.

**AC-06** (P1, A) ← DF-2
- Given W
- When PA-A sends: text only; f1 only; text and f1 without f2; neither text nor files; an unknown file ID; a file of another complaint; f1 twice; `text: PENDING`; an extra field `status`
- Then each answers 400 `VALIDATION_FAILED` naming the field; W is unchanged and nothing of it is public but category, status and dates.

**AC-07** (P1, A) ← DF-3, PRV-02, MT-3
- Given a complaint like C with one more resident photo f3 still processing (scanner stopped)
- When PA-A sends Show all for text, f1, f2; then also with f3; then hides e1 with a comment; then the scanner is started, f3 becomes ready, and PA-A sends text, f1, f2 without f3, then with f3
- Then the first two answer 409 `CONFLICT` `files` `FILE_PROCESSING` and change nothing; hiding e1 answers 200 and the complaint keeps waiting; after f3 is ready the request without f3 answers 400 and f3 is in no public answer; the last answers 200.

**AC-08** (P1, A) ← DF-2, DF-3, CMP-02
- Given a waiting complaint with f1 ready and x failed, and one whose only file is failed
- When PA-A names x; then decides each on text and the ready files only
- Then naming x answers 400; the others 200; x appears on no public page.

**AC-09** (P1, A) ← PRV-02, DF-3
- Given 20 complaints like W, each with a third photo held in processing
- When for each a decision naming text, f1 and f2 is sent at the same moment as the third photo becomes ready
- Then every decision is refused (409 or 400) and nothing of the resident's content is public; no third photo is ever public without a decision that names it.

**AC-10** (P1, A) ← PRV-04, MT-3, DF-2, DF-8
- Given W decided as Show all, then taken, then closed, then reopened; and a rejected complaint
- When PA-A after each step changes one choice and changes it back (only the changed item named), and decides the rejected one
- Then every change answers 200, raises `moderationVersion` by 1 and is visible in the public answers at once; the complaint never returns to the waiting list; the rejected one answers 409 `INVALID_TRANSITION` and is unchanged.

**AC-11** (P1, A) ← PRV-06, D-13, R-2, invariant 1
- Given C decided as Show all
- When PA-A hides e1 without a comment, with spaces only, with 1001 characters, with U+0000 and with a lone surrogate; then with `На фото видно людину`; then shows e1 again without a comment; and sends a comment with a request that only hides f1 or only shows e1
- Then the first five answer 400 on `comment` and change nothing; hiding answers 200: C stays `CLOSED`, e1 is in no public answer (`notShown.evidence: ALL`), R1 and staff still get it; showing answers 200 and e1 is public again; both are in the log; the comment in the last requests is refused with 400.

**AC-12** (P1, A) ← DF-4, MT-1, D-16
- Given two complaints like W and one like C, whose `version` EX1 and R1 have read
- When PA-A decides each, and after that EX1 takes the first (and closes it with the version that the take answered), EX1 rejects the second, and R1 reopens the third
- Then every action with the version read before the decision answers 200; no decision changed `version`; later public answers still follow the decision.

**AC-13** (P1, A) ← MT-1, MT-2, W-01
- Given W
- When PA-A sends Show all twice at the same moment and once more later; PA-A2 sends another choice and then the same choice as PA-A, both with `moderationVersion` 0; 20 times on new complaints PA-A and PA-A2 send different decisions at the same moment; and PA-A sends the present values with the present version
- Then repeats answer 200 with version 1 and add nothing; PA-A2 gets 409 `VERSION_CONFLICT`; of each simultaneous pair exactly one is 200, the other 409; the last answers 200, logs nothing and keeps the version.

**AC-14** (P1, A) ← LIF-10, DF-5, MT-4, invariant 6
- Given W that PA-A transferred to KE and back to K, then decided
- When the card is read by EX1, CO-A, PA-A and PL, PA-A repeats the two transfers exactly, and the events are read
- Then each sees one history entry per decision with time, PA-A's name, each changed item with value before and after, and the comment if any, never the description; no event was published for a decision; both transfer repeats still answer 200 with their first answer.

**AC-15** (P1, A) ← LIF-10, invariant 6
- Given W, and an SQL trigger that raises on insert into `complaint_log`
- When PA-A sends Show all; the trigger is removed and the same request is sent
- Then first 5xx, unchanged and nothing public; then 200 with version 1 and one log entry.

**AC-16** (P1, A) ← D-09, DF-7
- Given W decided as Show all, and links of f1 read by a guest
- When PA-A hides f1
- Then no later public answer holds a link to f1; 10 minutes after it was made the old link no longer downloads; R1 and EX1 get new working links.

### Reopening

**AC-17** (P1, A) ← LIF-09, SLA-04, SLA-05, D-15, DF-14
- Given C followed by R2, decided as Show all, and `resolution_hours` then set to 48 by SQL
- When R1 reopens
- Then 200 `{id, status: OPEN, version}`; unit U1, no assignee, not a priority, deadline exactly 48 hours after the reopening, number and submission date unchanged; decision and subscription remain; one log entry `reopen` without a resident ID; one `complaint.reopened.v1` with exactly the fields of spec 3.3 and no reason; the queue of EX1 lists it by its submission date.

**AC-18** (P1, A) ← ROLE-02, DF-13
- Given C
- When a guest, EX1, PA-A (staff sessions), R2, R3 and R1 without `x-msrp-csrf` send a reopening, and R1 sends one for an unknown ID
- Then 401, 401, 401, 404, 404, 403, 404, the 404 answers identical; C unchanged.

**AC-19** (P1, A) ← LIF-09, DF-11, D-10
- Given C
- When R1 reopens without a reason, with spaces only, with 1001 characters, with U+0000, with a lone surrogate, without `version`, with an extra field `mediaIds`; then with 1000 characters including emoji
- Then 400 for all but the last, unchanged; the last 200.

**AC-20** (P1, A) ← LIF-09
- Given an `OPEN`, an `IN_PROGRESS` and a rejected complaint of R1, and C
- When R1 reopens the first three with their present version, and C with an older version
- Then 409 `INVALID_TRANSITION` three times; 409 `VERSION_CONFLICT`; unchanged.

**AC-21** (P1, A) ← LIF-09, DF-9, MT-6, D-17
- Given three complaints closed at test-clock time 2027-03-26T10:00:00Z, then `reopen_window_hours` set to 1 by SQL
- When R1 reopens with the clock at 2027-04-02T09:59:59Z, at 2027-04-02T10:00:00Z and at 2027-04-02T10:00:01Z (the clock change in Kyiv lies between)
- Then 200, 200, 409 `REOPEN_WINDOW_EXPIRED`; a complaint closed after the change of the setting can be reopened for 1 hour only.

**AC-22** (P1, A) ← DF-10, invariant 9
- Given two complaints closed 2 hours ago by test clock whose `reopen_until` was emptied by SQL
- When R1 reopens the first with `reopen_window_hours` 1, then sets 168 by SQL and reopens the second
- Then 409 `REOPEN_WINDOW_EXPIRED`; then 200.

**AC-23** (P1, A) ← D-15, B-16, B-21, LIF-09
- Given complaints like C: one whose unit U1 became inactive (its district switched off), one whose category K was disabled, one whose city A was switched off (2 minutes waited, in separate runs); and one transferred to U2 before being closed by EX3
- When R1 reopens each
- Then all 200; each is in the unit that closed it (U1, U1, U1, U2), never unrouted; EX1 can take the one of the inactive unit, PA-A and CO-A see it, and PA-A can transfer it to a district with an active unit.

**AC-24** (P1, A) ← D-16, CMP-09
- Given C
- When R1 sends the same reopening twice at the same moment; again after EX1 took the complaint; again 8 days later by test clock; again with `catalog-service` stopped; and with another reason and the old version
- Then the first pair and the next three answer 200 with the same `{id, status, version}` and change nothing; there is one log entry and one event; the last answers 409 `VERSION_CONFLICT`.

**AC-25** (P1, A) ← D-16
- Given R1 reopened C with reason r, EX1 took and closed it again with new evidence e2
- When the first reopening request is sent again, and a new one with the old version and another reason
- Then 200 as the first time, and 409 `VERSION_CONFLICT`; the complaint stays `CLOSED` with e2.

**AC-26** (P1, A) ← CMP-09, invariant 6
- Given C, and in turn: the answer of the reopening dropped by fault proxy; `complaint-service` losing the database's answer to the commit; an SQL trigger raising on insert into `outbox`
- When R1 reopens and then repeats
- Then in the first two the repeat answers 200 with one log entry and one event; with the trigger the first answers 5xx and C is unchanged, and after removing it the repeat answers 200.

**AC-27** (P1, A) ← PRV-07
- Given 20 complaints like C, each of a resident of its own
- When each resident sends the reopening and the account deletion at the same moment
- Then each reopening answers 200, 401 or 404 (the link to the author is already gone); a 401 or 404 leaves the complaint `CLOSED`; within 1 minute no complaint, log entry or event holds a deleted resident's ID; nobody can reopen afterwards.

**AC-28** (P2, A) ← NFR-06, invariant 9
- Given C, and in turn `catalog-service` stopped, the setting `reopen_window_hours` deleted, and RabbitMQ stopped
- When R1 reopens
- Then 502 within 5 s and unchanged for the first two; with RabbitMQ stopped 200, and the event arrives after RabbitMQ is back.

**AC-29** (P1, A) ← LIF-05, LIF-09, invariant 1
- Given C reopened and taken by EX1
- When EX1 closes with e1, then with a new photo e2
- Then 404 `FILE_UNAVAILABLE` and unchanged; then `CLOSED` with e2 as evidence, e1 as earlier evidence, and a new end of the window.

### Earlier evidence and public answers

**AC-30** (P1, A) ← D-07, HIS-04, LIF-09
- Given a complaint closed with e1 (comment c1), reopened, closed with e2 (comment c2), reopened; then closed with e3
- When public page, own page and card are read after each step, and e1 is hidden by PA-A
- Then every ready, not hidden file of earlier closings is listed with that closing's date, newest first, also while the complaint is waiting or in progress; after the last closing e3 is `evidence` and e2, e1 earlier; the history counts only e3 and only while resolved; hidden e1 is public nowhere (its round not listed) while R1 and staff see it; R1 and staff see c1 and c2, the public no comment. All this is still so after the evidence release job and the 24-hour cleanup of unattached files have run.

**AC-31** (P1, A) ← R-1, D-07
- Given a complaint of R1 with 2 resident photos, closed and reopened 17 times with 5 photos and 1 video each, then closed once more, so that more than 100 files are public
- When public page, own page and staff card are read; and again while one of the links calls to `media-service` fails
- Then all answer 200 within 5 s, every file has working links and `filesUnavailable` is false; with the failed call 200, `filesUnavailable` is true and no file has a link.

**AC-32** (P1, A) ← PRV-01, invariant 3, D-14
- Given a waiting complaint, C, a complaint with hidden content and hidden evidence, and a reopened one
- When each public answer is read by a guest, R2, R3, R1, EX1, PA-A and PL, also with an invalid session cookie, and checked against the closed schemas
- Then answers are byte-identical for every viewer (links aside); none holds author, number, unit, assignee, deadline, priority, moderation state, version, comment or reason; the waiting one with no earlier closing has neither `notShown` nor `earlierEvidence`.

**AC-33** (P1, A) ← LIF-09, DF-11, MT-5
- Given C reopened with `MARKER-9001`
- When R1 reads the own page, EX1, CO-A, PA-A and PL the card, and guest, R2 and R3 every public and resident route about it
- Then R1 and staff see the reason and the date of the reopening; nobody else does; events and service logs do not hold the marker.

**AC-34** (P1, A) ← D-12, R-3
- Given W waiting; then decided with text hidden and f1 hidden; then closed with e1, e1 hidden; then reopened; then rejected
- When R1 reads the own page after each step
- Then R1 always gets the description and every file; no `descriptionHidden` or `isHidden` while waiting; afterwards exactly the hidden text, f1 and e1 are marked, also as earlier evidence; after the rejection nothing is marked.

**AC-35** (P1, A) ← D-11, HIS-07
- Given C decided as Show all, followed by R2, reopened, then rejected by EX1
- When public answers, similar list, public page and `GET .../subscription` are read by a guest, R2 and R3
- Then it is in no list, page and subscription answer 404 identical to an unknown ID and no answer links e1; a link made earlier stops within 10 minutes; R1 and staff still see text, files, evidence of every round and the log with the closing.

### Subscriber, own answer, card

**AC-36** (P1, A) ← D-05, HIS-07, DF-15
- Given the complaint of AC-35, rejected as `DUPLICATE` with comment `MARKER-7777`
- When R2 calls `GET /me/followed-complaints/{id}`
- Then 200 with exactly `{id, status: REJECTED, category, createdAt, rejectedAt, timeZone, reason: {name}}`; no comment, marker, text, file, evidence or number.

**AC-37** (P1, A) ← HIS-07, PRV-01, MT-8, DF-16
- Given a rejected complaint of R1 followed by R2; a followed one that is still active
- When a guest, R1, R3, EX1, R2 (on the active one), and R2 after city A was switched off, call the route; and a guest reads the public page of the rejected and of an unknown ID
- Then guest and EX1 get 401; all others 404 identical to an unknown ID; the guest's two public answers are identical.

**AC-38** (P2, A) ← CMP-06, DF-15, PRV-07
- Given two subscribers of a rejected complaint
- When one deletes the subscription and the other the account, and each asks again
- Then delete answers 204; then 404 for the first and 401 for the second.

**AC-39** (P1, A) ← PRT-03, D-06, DF-5
- Given W, C and a rejected complaint
- When EX1, CO-A, PA-A and PL read the cards
- Then each gets every file with `id` and `isHidden` and `moderationVersion`; `canModerate` is true only for PA-A on complaints that are not rejected; `actions` is as in 6a for every role.

**AC-40** (P1, A) ← ROLE-02, LIF-10, invariant 7
- Given the permission matrix, and log entries of a decision and a reopening
- When every new route is called by every role for own and other city, and `UPDATE` and `DELETE` are run on `complaint_log` over the service's connection
- Then answers follow spec 4.1, every new route has a matrix entry, and both statements fail.

**AC-41** (P1, A) ← DOC-05, spec 5.2
- Given an installation of 6a with waiting, closed (one followed), rejected and unrouted complaints, evidence, staff and its own `.env`
- When `pnpm env:start` is run with the new version
- Then it starts without manual edits or volume deletion; texts, files, evidence and log entries are unchanged; the waiting list holds all that are not rejected; public and own pages show what they showed before; R1 can reopen a 6a closing within 168 hours of it, and the own answer has no `reopenUntil` for it.

**AC-42** (P2, A) ← DF-9, DF-12, DF-18
- Given C closed at test-clock time 2027-05-03T08:15:42Z, an open complaint, and one of a switched-off city
- When R1 reads the own pages before and after 2027-05-10T08:15:42Z
- Then `version` is given; `reopenUntil` is that instant and `canReopen` true before, false after; the open one has `canReopen` false and no end; the switched-off city's one has no `objectId` or `districtId`.

## Part B: screens

**AC-43** (P1, B) ← ROLE-01, ROLE-02, DF-1
- Given EX1, CO-A, PA-A, PL, and waiting complaints submitted 3 and 72 hours ago, one with a file processing
- When each signs in and PA-A opens "Moderation"
- Then only PA-A has the section; the others are told at `/moderation` that it is not available; entries are oldest first with the fields of spec 4.9, "Waiting: 3 d" and "Waiting: 3 h", and the processing mark; an empty city shows its empty text.

**AC-44** (P1, B) ← PRV-04, DF-2
- Given PA-A on the card of W
- When PA-A presses "Save decision" with nothing chosen, then with only the text chosen, then uses "Show everything", sets f1 to "Hide" and saves
- Then nothing is preselected; the first two show the missing-choice error and send nothing; "Show everything" saves nothing by itself; after saving "Decision saved." is announced, the card shows f1 "Hidden", the history has the entry, the complaint left the list and no comment was asked.

**AC-45** (P1, B) ← DF-3, D-13, R-4, DF-7
- Given PA-A on a complaint like C with a resident photo processing
- When PA-A opens the card and chooses "Hide" for e1, saves without and then with a comment
- Then the choices for text and resident files are unavailable with the processing text; the comment field appears with the hint that it cannot be deleted and must hold no personal data, and the 10 minutes hint is shown; saving without it shows the field error; with it e1 is marked "Hidden".

**AC-46** (P2, B) ← DF-4, MT-1, W-03, W-08
- Given PA-A and PA-A2 with the card of W open, PA-A2 with a choice made
- When PA-A saves and then PA-A2 saves; a save's answer is lost and it is sent again; with `media-service` stopped; and PA-A's session ends while choices and a comment are typed and PA-A signs in again in the same tab
- Then after signing in the choices and the comment are still there; PA-A2 sees that somebody changed the decision, the present state and the own choices still selected; the lost answer leads to one log entry and success; without links the form is unavailable.

**AC-47** (P1, B) ← D-14, HIS-04
- Given O1 with complaints in the states of AC-05 (1) to (5), one waiting, one closed with some and one with all evidence hidden
- When a guest reads history and pages in `uk` and `en`
- Then each shows exactly the note or notes of spec 4.6 in the words of 4.10; the waiting one shows the step 5 sentence; no reason appears; the B-19 sentence never stands beside a visible text or a visible file of the resident (evidence may be visible beside it).

**AC-48** (P1, B) ← D-12, R-3
- Given R1's complaint with hidden text, f1 and e1; then rejected
- When R1 opens the own page
- Then the hidden text, f1 and e1 are shown with "Not shown to the public", the others without it; after rejection no part is marked.

**AC-49** (P1, B) ← LIF-09, DF-9, DF-11, DF-12
- Given R1 on the own page of C at 360 px, browser time zone `America/New_York`, closed at 2027-05-03T08:15:42Z
- When R1 opens "Reopen", sends empty, then 30 characters
- Then the page shows the end as 10 May 2027, 11:15 Kyiv time; the form has the hint about staff and personal data; the empty send shows the field error; then "Your complaint has been reopened.", status "Waiting", no button, the own reason and e1 under "Earlier evidence". After the end of another closed complaint there is no button and the page says when it ended.

**AC-50** (P1, B) ← CMP-09, D-16, DF-12
- Given the reopening form with typed text
- When Send is double-clicked; the answer is lost and Send is pressed again; `catalog-service` is stopped; an old page is sent after the window ended; and the session ends before Send and R1 signs in again in the same tab
- Then one reopening results from the first two and the success message appears; the next two show their texts of 4.10 and keep the typed text; after signing in again the typed text is still there.

**AC-51** (P1, B) ← D-07, HIS-04
- Given the complaint of AC-30 with two earlier closings
- When a guest opens the public page, R1 the own page and EX1 the card
- Then "Earlier evidence" lists each closing with its date and photos; R1 also sees each closing comment and own reason; EX1 also the comments and hidden marks; the public no comment or reason.

**AC-52** (P1, B) ← D-05, DF-15, DF-16
- Given a rejected complaint followed by R2
- When its public address is opened by R2, a guest and R3, the guest signs in as R2 from the page, and R2 presses "Unsubscribe"
- Then R2 sees status, category, both dates and reason, nothing else, and the warning beside the button; the guest sees the not-found text with "If you follow this complaint, sign in." (also for an unknown address) and lands on the view after sign-in; R3 sees the not-found text only; after unsubscribing R2 sees it too.

**AC-53** (P2, B) ← DF-17, DF-18, B-20, HIS-05
- Given O1 with R1's and R2's complaints
- When R1 and a guest open the history; R1 follows the mark and then the object link; O1 is hidden; city A switched off; R1 deletes the account and reads the history as a guest; and in a separate run R1 signs out, R2 signs in in the same tab and goes back
- Then only R1 sees "Your complaint" on the own one, leading to the own page; the link opens the object; then the window says it is no longer on the map; then there is no link; afterwards no mark; R2 sees no mark, own page, subscriber view or typed text of R1.

**AC-54** (P2, B) ← LIF-10, DF-14, W-06
- Given a complaint reopened and then decided
- When EX1 opens the list and the card
- Then list and card show "Reopened" while it is waiting or in progress; the history shows "Reopened by the resident" with the reason and "Moderation decision" with the changes.

**AC-55** (P2, B) ← TESTING 5
- Given Storybook
- When `pnpm test:storybook` runs
- Then passing stories exist for: waiting list (loading, empty, processing), decision form (nothing chosen, processing, hiding evidence, somebody was faster), reopening (available, form, error, ended), public notes, earlier evidence, own marks, subscriber view; axe reports no A or AA violation.

**AC-56** (P2, B) ← DOC-02, DOC-03, DOC-05
- Given `docs/help`
- When read
- Then the three articles of spec 5.7 say in `uk` and `en` what that section lists, and the described steps match the screens.

## Non-functional

**AC-NFR-01** (P1, A) ← NFR-04, MT-9
- Given 100,000 complaints of city A on one named machine, all waiting for moderation and none rejected (50,000 `OPEN`, 10,000 `IN_PROGRESS`, 40,000 `CLOSED`)
- When the first and tenth page of the waiting list are each read 200 times, 10 at a time
- Then all answer 200 and each group's 95th percentile is under 500 ms.

**AC-NFR-02** (P1, A) ← PRV-01, PRV-02, invariants 3 and 8
- Given the actions of AC-05, AC-11, AC-33 and AC-36 with marker texts in every text, reason and comment
- When all public answers, events and the logs of gateway, complaint, identity, catalog and media are searched
- Then public answers hold no hidden or undecided text, link, comment or reason; events hold none of the markers or a person; logs hold no description, comment, reason, token or signed link.

**AC-NFR-03** (P1, B) ← NFR-03
- Given the screens of AC-43 to AC-53
- When used by keyboard only, in `uk`
- Then every control is reachable and named, focus is visible, goes to the heading of each loaded page, returns after "Cancel" to the button that opened the form, goes to the result message after sending, and is never left on the page body.

**AC-NFR-04** (P1, B) ← NFR-03
- Given the same screens with a screen reader (VoiceOver or NVDA) and an automated WCAG 2.2 AA check of every screen and story
- When results load, decisions and reopenings succeed or fail
- Then each is announced once; errors are tied to their fields; "Show" and "Hide" controls are named by their text or file; hidden and reopened states are words; the automated check reports no violation.

**AC-NFR-05** (P2, B) ← NFR-02
- Given a 360 px wide screen, and a 1280 px window at 200% zoom
- When every screen and state of spec 4.9 is viewed in `uk`, with a 1000-character reason and comment without spaces
- Then nothing needs horizontal scrolling, nothing overlaps and every control can be used.

**AC-NFR-06** (P2, B) ← NFR-01
- Given `uk` and `en`
- When every new screen, state, note, history entry and error is viewed
- Then the new texts are those of spec 4.10, the others the reused ones it names, with no key or other-language interface text; dates are in the city's time zone.
