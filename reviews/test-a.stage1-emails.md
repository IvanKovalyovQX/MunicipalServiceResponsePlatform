# Acceptance report, Tester A: stage1-emails (slice 7a), round 1

**Verdict: ACCEPTED.** Blockers: 0. Majors: 0. AC-01 to AC-09 all PASS.

## 1. Environment

- Acceptance copy "a": resident app http://localhost:4273, staff portal :4274, mail server :4226, control page :4290. No version or commit is shown in the UI.
- Roles: residents (acNN-r1..r3, ac05b-r1/r2, spare1-r2/r3, crowd), EX1 (ex1@example.test), PA-A (pa-a@example.test).
- Time of run: 2026-12-25 21:50Z to 22:14Z (26 December in Kyiv from 22:00Z).
- Emails were read from the test mail server. Row states and queue counts were read from the control page.

## 2. Results

| AC | Result | Evidence |
|---|---|---|
| AC-01 (P2) | PASS | complaint-service clock set to 2026-12-24T22:30:00Z; ac01-r1 submitted in the resident app (No. 100015) at 22:05:34Z. One email at 22:05:36Z, one `To`, no Cc/Bcc; total 257 -> 258. Subject and uk text/HTML as spec 4.5, "Подано: 25 грудня 2026 р.", one link `/my-complaints/{id}`, no MARKER in the raw message. Clock returned to real time |
| AC-02 (P1) | PASS | EX1 took and closed ac02 W (100001) in the portal with a photo and MARKER-CLOSE, 21:51:13Z. No mail from moderation or taking (245 before closing). Three emails at 21:51:16Z, one `To` each: R1 closed-author uk with number and `/my-complaints/{id}`; R2 en and R3 uk closed-subscriber without number, with the following sentence and `/complaints/{id}`. No MARKER, no file link, no other address. R2 and R3 signed in see the evidence on that page. No further email later |
| AC-03 (P1) | PASS | PA-A rejected ac03 W (100002) in the portal, reason "Спам", 21:51:55Z. Two emails at 21:51:57Z: R1 uk with number, object, "Причина: Спам", `/my-complaints/{id}`; R2 en with "Reason: Spam", "Sign in to see the page.", `/complaints/{id}`, no object or number. No MARKER. Both links, signed in, show the rejected complaint with the reason |
| AC-04 (P2) | PASS | notification-service stopped, ac04 W closed, R1 switched to EN and R2 to УК while signed in, service started. R1 email wholly en ("Road surfacing", "Tsentralna Street, 1", "Submitted: 25 December 2026", "City complaints", `<html lang="en">`); R2 wholly uk. "Resolved: 26 December 2026" is correct: closed at 00:06 Kyiv time |
| AC-05 (P1) | PASS | Part 1: mail server stopped, ac05 W closed, three PENDING rows with resident IDs. R2 unsubscribed and R3 deleted the account in the app. Mail started 21:53:06Z; R1 got the closing email at 21:54:00Z; no row PENDING or holding an ID; R2 and R3 got none. Part 2: notification-service stopped, ac05b W closed, city A switched off, service started; R1 got the closing email at 21:55:48Z, ac05b-r2 got none. City switched on again |
| AC-06 (P2) | PASS | notification-service stopped; ac06 W closed, reopened, closed; service started: exactly one closing email each to R1 and R2 (22:07:07Z), none about the reopening. Reopened and closed a third time with the service running: one more each (22:07:50Z). Reopening and closing were done with the control page buttons |
| AC-07 (P1) | PASS | Mail server, notification-service and broker stopped (21:57:35-42Z). W3 (No. 100014) submitted in the resident app, W1 closed, W2 rejected; all succeeded. Broker and notification-service started 21:59:25-35Z (more than 1 minute after the actions), mail server 22:01:20Z. At 22:03:08Z: R1 one "received" (W3), one closing (W1), one rejection (W2); R2 one closing and one rejection. Exactly 5 new messages |
| AC-08 (P2) | PASS | Fault proxy 503 for ac08-r3; ac08 W closed: R1 and R2 got one each, R3 row PENDING `IDENTITY_503`. notification-service restarted and the closed event published again: nobody got another. Fault removed 22:09:06Z: R3 got one at 22:09:51Z. Total 264 -> 267 |
| AC-09 (P2) | PASS | (a) complaint-service suspended, 200 created events published, reset requested for spare1-r2: email in 1.1 s while 200 notices were PENDING. (b) After a first batch of 200, all notices were CANCELLED within about 46 s of resume, no email, `notification.complaints.dlq` 0; the second batch also finished without email. (c) ac09 W closed with notification-service stopped, then started; reset for spare1-r3 requested when 16 of 201 closing emails were out: it arrived in 1.1 s. All 201 closing emails were delivered (total 268 -> 470) |

Cross-check: the final mail total of 470 equals the baseline of 245 plus exactly the expected messages, so no unexpected email went to any address. At the end no row is PENDING or FAILED and every dead-letter queue shown is 0.

## 3. Defects

None.

## 4. SPEC-ISSUEs

None.

## 5. NOT RUN / NOT UI-CHECKABLE

None within AC-01 to AC-09. AC-10, AC-NFR-01 and AC-NFR-02 were not part of this task.

## 6. Notes (not defects)

- For AC-09 there is no seeded resident "ac09-r2"; spare1-r2 (en) and spare1-r3 (uk) requested the password resets.
- In AC-09 (c) the 201 closing emails drained within about a second of the reset request, so the backlog that the reset had to pass was short-lived.
- Services, broker and mail server are left running, faults removed, city A on, clocks on real time. The seeded complaints and accounts used are consumed (ac05-r3 is deleted).

## 7. Verdict

**ACCEPTED.** 0 blockers, 0 majors.
