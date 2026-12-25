# Acceptance criteria: stage1-emails (slice 7a)

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. All criteria are service behaviour. "D-" and section numbers refer to `spec.md`; the texts and tables they name are part of the criterion.

## Test conditions

- The local test environment with default settings; each service and container can be started, stopped and suspended on its own. Emails are read from the test mail server.
- City A, `Europe/Kyiv`, object O1, category "Road surfacing". EX1 executor of the unit, PA-A portal admin. Residents, each with a confirmed address: R1 (author, language `uk`), R2 (follows where stated, `en`), R3 (follows where stated, `uk`).
- **W**: a new complaint of R1 on O1 with the description `Яма, MARKER-4471`, submitted when the test clock of `complaint-service` shows `2026-12-24T22:30:00Z` (25 December in Kyiv). **Close** is EX1 taking and closing with one evidence photo and the comment `MARKER-CLOSE`. **Reject** is PA-A rejecting with the reason "Spam" and the comment `MARKER-REJECT`.
- "Gets one email" means: exactly one new message to that address, also 1 minute later, with one address in `To`.
- **Test clock**, **fault proxy** as in the criteria of step 5. Database tables are only read; only `geo` may be changed, to switch a city off.

## Criteria

**AC-01** (P2, A) ← NOT-01, NOT-06, D-03, D-05, D-15
- Given all services up
- When R1 submits W
- Then within 2 minutes R1 gets one email with subject `Ваше звернення № {its number} отримано`, the `complaint-received` text of 4.5 in `uk` (plain text and HTML) with "Подано: 25 грудня 2026 р.", and exactly one link, `{CITIZEN_WEB_URL}/my-complaints/{id}`. No other address gets an email, and `MARKER-4471` is in no part of it.

**AC-02** (P1, A) ← NOT-02, NOT-06, HIS-07, D-03, D-05, D-11, D-14, D-15
- Given W, shown by PA-A's moderation, followed by R2 and R3, and R1's "received" email arrived
- When it is closed
- Then within 2 minutes R1, R2 and R3 each get one email: R1 `complaint-closed-author` (`uk`) with the number and the link `/my-complaints/{id}`; R2 (`en`) and R3 (`uk`) `complaint-closed-subscriber` without the number, with the sentence about following, and the link `/complaints/{id}`, which shows the evidence to them. No email holds `MARKER-CLOSE`, `MARKER-4471`, a file link or another recipient's address. The moderation and the taking sent nothing.

**AC-03** (P1, A) ← NOT-03, NOT-06, HIS-07, D-03, D-05, D-15
- Given W followed by R2
- When it is rejected
- Then within 2 minutes R1 gets one `complaint-rejected-author` email (`uk`) with number, object, the reason "Спам" as the complaint page names it, and `/my-complaints/{id}`; R2 gets one `complaint-rejected-subscriber` email (`en`) with "Reason: Spam", "Sign in to see the page.", `/complaints/{id}`, and neither the object nor the number. Neither holds `MARKER-REJECT` or `MARKER-4471`. Each link, opened by its recipient signed in, shows the rejected complaint.

**AC-04** (P2, A) ← NOT-08, D-10
- Given W followed by R2, and `notification-service` stopped
- When it is closed, then R1 switches to `en` and R2 to `uk` while signed in, then the service is started
- Then R1's closing email is wholly in `en` (subject, lines, category and object names, "25 December 2026" as the submission date, application name, `<html lang="en">`) and R2's wholly in `uk`.

**AC-05** (P1, A) ← CMP-06, PRV-07, NOT-02, D-06, D-07, D-13
- Given W followed by R2 and R3, the mail server stopped, W closed, and `notification-service` having one waiting email for each of the three
- When R2 unsubscribes and R3 deletes the account, then the mail server is started
- Then within 6 minutes of the start R1 gets the closing email, no row is waiting any more, and R2 and R3 got none. And for a second complaint followed by R2, closed with `notification-service` stopped and city A then switched off and synchronised: after the start R1 gets the closing email and R2 none.

**AC-06** (P2, A) ← NOT-02, LIF-09, D-04, D-11
- Given W followed by R2 and `notification-service` stopped
- When it is closed, R1 reopens it, it is closed again, and the service is started
- Then R1 and R2 each get exactly one closing email (none for the undone closing, none about the reopening). When R1 then reopens it and it is closed a third time with the service running, R1 and R2 each get one more.

**AC-07** (P1, A) ← NOT-07, NFR-06, invariant 6
- Given W1 and W2, each followed by R2, with their "received" emails arrived, and the mail server, `notification-service` and the broker stopped
- When a new complaint W3 is submitted, W1 is closed and W2 is rejected; after 1 minute the broker and `notification-service` are started, and 2 minutes later the mail server
- Then all three actions succeeded as usual during the outage, and within 6 minutes of the last start R1 has one "received", one closing and one rejection email, and R2 one closing and one rejection email.

**AC-08** (P2, A) ← NOT-07, D-14
- Given W followed by R2 and R3, and the fault proxy answering 503 to `notification-service` for R3's contact only
- When it is closed; `notification-service` is restarted; the same `complaint.closed.v1` message is published again; then the fault is removed
- Then R1 and R2 have one closing email each and no more; R3 gets one within 6 minutes of the removal, and nobody else gets another.

**AC-09** (P2, A) ← D-16
- Given `complaint-service` suspended and 200 valid `complaint.created.v1` messages with unknown complaint IDs published
- When R2 requests a password reset
- Then the reset email arrives within 30 seconds. Within 6 minutes of `complaint-service` resuming, all 200 are finished without an email and `notification.complaints.dlq` is empty. And with all services running and the emails of one closing for 200 followers waiting, a password-reset email arrives within 30 seconds.

**AC-10** (P2, A) ← NOT-05, NOT-07, D-12, D-17, spec 5.5
- Given the environment at commit `475f306` with every earlier event published, a submitted complaint Old of R1, a pending staff access request of each of two people, and a password-reset email waiting because the mail server is stopped
- When the databases are migrated, `identity-service` and `complaint-service` are upgraded, R1 submits New while the old `notification-service` is still running, then it is upgraded, the mail server is started, one request is approved, one rejected, and Old is closed
- Then the reset, approval and rejection emails each arrive once with the subjects and links of step 1; New gets its "received" email; Old gets a closing email and no "received" one; every dead-letter queue is empty.

## Non-functional

**AC-NFR-01** (P1, A) ← PRV-07, PRV-01, invariant 8, D-06
- Given W followed by R2 and R3, taken through submission and closing; a second complaint followed by R2 and R3 and closed with the mail server stopped; R3 then deleting the account; and, separately, a third closing whose emails still fail 24 hours after the event (test clock)
- When the `notification-service` database, the service logs and the queue messages are inspected
- Then within 1 minute of the deletion no row holds R3's ID; after the mail server returns and the rows of the second complaint are finished, none of them holds the ID of R1, R2 or R3; each recipient of the third closing is `FAILED` without an ID; no row, log line of any service or queue message holds an address, `MARKER-4471`, `MARKER-CLOSE` or an email text; no log line of `notification-service` or `complaint-service`, none written by any service for the three new reads, and no complaint event holds a resident ID.

**AC-NFR-02** (P1, A) ← invariant 4, D-01, spec 5.3
- Given a closed complaint W of R1
- When each of the three internal reads is called without a credential, with the credential the gateway uses for that service, with those `complaint-service` and `media-service` use to call others, through `api-gateway`, and with the `notification` credential
- Then only the last gets 200; the direct others 401; through the gateway 404. With the `notification` credential, 410 is the answer of the one-recipient read for a resident who does not follow W, of both recipient reads for an unknown complaint, and, once `complaint-service` has processed a deletion, of the one-recipient and contact reads for that resident. No answer holds the description, a comment or a file.
