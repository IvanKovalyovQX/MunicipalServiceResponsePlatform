# Business analysis: stage1-emails (slice 7a)

Lens: business and requirements. Date: 2026-12-25. Base: commit `475f306`. Read-only: no tests were run, no code or document was changed.

**Verdict: MINOR QUESTIONS.** The slice fits in 12 criteria. Eight questions, each with a recommended answer; Q-1 to Q-4 change what residents receive or what is stored about them.

## 1. Inputs reviewed

- `docs/app-core/SLICES.md`, `REQUIREMENTS.md` (3.3 to 6, 7.1, 11), `README.md` (assumptions), `ARCHITECTURE.md` (1, 5, 9, 11, 12), `TESTING.md` (contracts, API-01, API-16, API-20).
- `docs/PROJECT-SPECIFICATION.md` (3.6, 5.1, 7, 11, 12). For 6b: `docs/specs/stage1-moderation/spec.md` and its criteria.
- Earlier decisions: `docs/specs/stage1-sign-in/spec.md` 4.8, 5.8 and AC-74 to AC-79, AC-87; `docs/specs/stage1-complaints/spec.md` 2.2 and 3; `docs/specs/stage1-queue/spec.md` 2.
- Code: `services/notification-service/src`; `packages/contracts/src/events.ts`, `openapi/internal.yaml` (Notice); `services/complaint-service` (events, subscribers, erasure, views); `services/identity-service` (notices, language, deletion); `apps/citizen-web` (complaint pages, return path, language); `docs/help/en`.

**Not inspected:** `reviews/reconcile.*.md` (a repository guard denies them to this agent; the decisions were taken from the approved specs instead, so the orchestrator should check that none is missing), the other analyst's report, running behaviour, email display in real mail programs, load.

## 2. What works and what is missing

| Requirement | Status | Evidence |
|---|---|---|
| NOT-01 received | NOT IMPLEMENTED | `complaint.created.v1` is published, but `NOTIFICATION_QUEUE.bindings` has only the two identity events (`events.ts`); `emailFor` returns null for every complaint event (`domain/delivery.ts`) |
| NOT-02 closed | NOT IMPLEMENTED | Same; `complaint.closed.v1` with `resolutionNo` is published. Pages exist: `/my-complaints/{id}`, `/complaints/{id}` |
| NOT-03 rejected | NOT IMPLEMENTED | Same; the event holds `reasonCode`; the complaint keeps the reason name in `uk` and `en` (`rejection_name`) |
| NOT-05 access decision | IMPLEMENTED | `accessRequestNotice` in `identity-service`, two templates, step 1 AC-36, AC-41, AC-76 |
| NOT-06 link | Account emails IMPLEMENTED (AC-78); complaint emails missing | `notices.ts`; origins checked in `domain/notice.ts` |
| NOT-07 failure, retry, no duplicates | PARTIALLY IMPLEMENTED | Retry for 24 h and one delivery per event exist. One delivery per **recipient** does not: the key of `delivery` is `event_id` alone |
| NOT-08 language | Account emails IMPLEMENTED; complaint emails missing | `citizen.locale` is filled for every live account and saved when a signed-in resident switches language (`session.tsx`) |
| Subscribing and unsubscribing (CMP-06) | IMPLEMENTED | `complaint_subscriber`; leaving works in every status |

Reuse: outbox, queue and dead-letter rules, retry schedule, rendering in both languages, sign-in return path, both complaint pages, the subscriber view.

## 3. Requirement quality

| Requirement | Assessment |
|---|---|
| NOT-01 | Clear event and recipient. Content undefined |
| NOT-02 | Ambiguous: "link to the evidence" against NOT-06 "leads to the complaint page"; repeated closings not covered |
| NOT-03 | Ambiguous: "the reason" does not say whether the staff comment is included |
| NOT-05 | Clear, met |
| NOT-06 | Ambiguous: "the complaint page" is two pages. Literally untrue for one-time account links (known as OP-07) |
| NOT-07 | "Sending is retried" has no limit in the requirement; 24 h is an accepted decision (DF-26). "Not sent twice" cannot be fully guaranteed (C-3) |
| NOT-08 | Clear for accounts; the moment at which the language is read is not stated |
| All | No requirement says how soon a normal email arrives. A criterion needs a figure |

## 4. Gaps

**G-1 (high). A resident-to-complaint link in the email store.** To send one email per recipient and retry it, something must remember who receives which email about which complaint. PRV-07 says complaints are "no longer linked" to a deleted account. Today `eraseCitizen` clears `author_id` and subscriptions, but `notification-service` receives no `citizen.deleted.v1` (ARCHITECTURE 9). A stored pair of resident and complaint would survive deletion. → Q-1

**G-2 (high). A result that is out of date when the email goes out.** Email may be delayed up to 24 h, and the author can reopen at once (LIF-09). "Your complaint is resolved" could then arrive for a complaint that is waiting again or rejected. No rule exists. → Q-2

**G-3 (high). Two pages, two readers.** The public address answers 404 to the author of a rejected complaint: only a follower gets the reduced view (6b, 4.8). A follower cannot open `/my-complaints/{id}`. One common link would be broken for one group. → Q-3

**G-4 (high). What the email may say.** HIS-07 denies a subscriber the comment, text, files and evidence. PRV-02 hides the text before moderation. D-10 of step 5 keeps the complaint number to author and staff. NOT-03 does not repeat these limits, and an email cannot be withdrawn. → Q-4

**G-5 (medium). Who is a recipient, and when.** Not stated for: someone who unsubscribes or deletes the account before sending; someone who joins after the closing (not possible: only active complaints can be joined). → Q-5

**G-6 (medium). Unsubscribing from the email.** CMP-06 says that the resident can unsubscribe, but no requirement says that the email tells how. NOT-06 forbids tokens, so a one-click link without sign-in is excluded. → Q-6

**G-7 (medium). Repeated closing.** The number of reopenings is unlimited. "Duplicate emails are not sent" could be misread as one closing email per complaint. → Q-2

**G-8 (low). City switched off.** The public page and the subscriber view answer 404, the author's page still works. A subscriber's link would lead to "not found". → default DF-4

## 5. Conflicts

**C-1 (medium). Two sources on help articles.** `app.md` (definition of done) and DOC-05 require updated help with the feature; `SLICES.md` rule 6 moves help to 8c. Steps 6a and 6b did update `docs/help`. → Q-7

**C-2 (low). NOT-06 against the account emails.** One-time links carry a single-use token (OP-07, DF-07 of step 1). This slice owns NOT-06, so it is the right moment to correct the wording. → Q-8

**C-3 (low). NOT-07 "duplicate emails are not sent".** The product specification, section 7, accepts that a crash between sending and recording can send a second copy (with the same Message-ID). The same limit will hold here. The criterion must say "one email per recipient and event in the tested outages", not "never".

**C-4 (low). Documents.** ARCHITECTURE shows `notification-service` calling only `identity-service`, and TESTING lists only that contract. The author and subscribers are known only to `complaint-service`, and events may not carry people (invariant 8, spec section 7). Some new internal exchange is needed; the technical analysis chooses it and the documents must follow.

**No conflict, but to be respected:**
- Closing must not wait for email (NOT-07, NFR-06); events only through the outbox (invariant 6).
- No address, text or comment in events or logs (invariant 8).
- No later emails for complaints of earlier steps (DF-20 of step 5).
- Resident emails never name the author or say that somebody else is following (PRV-01).

## 6. Task against the product specification and the code

- **New:** three resident emails, two of them with several recipients. Section 7 of the specification has no home for them yet.
- **Changed statements after 7a:** "No email is sent about a complaint" and "all `complaint.*` events are published but no queue receives them" (section 7); "emails (step 7)" (sections 1 and 3.6).
- **Overlap:** NOT-05 is finished. Building it again would be duplicate work; 7a needs only a regression check of it.
- **Drift found:** none between specification and code in this area beyond OP-07. The specification predates 6b, which is expected.
- **Existing promise:** the message after submission already says "We will email you about the outcome" (`en-complaint.ts`). 7a makes it true.

## 7. Questions

**Q-1. What may stay stored about recipients?**
- A. Keep recipient and complaint together only while an email is waiting; erase the recipient after sending, final failure or cancelling, and at once when the account is deleted. **Recommended.**
- B. Keep them as a permanent sending history. Easier support, but conflicts with PRV-07 after a deletion.
- C. Keep them for a fixed time, for example 30 days. Needs a new retention rule.

Consequence of A: later nobody can prove from the database who received an email, only that one was sent.

**Q-2. Closed, but no longer closed when the email is sent?**
- A. Send only if that same closing still stands; otherwise cancel. Every new closing sends a new email. **Recommended.**
- B. Always send, with the closing date in the text. Simpler, but tells people something untrue.
- C. One closing email per complaint. Then a second closing is silent, against NOT-02.

Consequence of A: after a long outage a resident who reopened gets no closing email for the undone closing. "Received" and "rejected" are always sent, because they stay true.

**Q-3. Which page does the link open?**
- A. Author: `/my-complaints/{id}`. Subscriber: `/complaints/{id}`. **Recommended.** Both exist; after sign-in the reader returns to the page.
- B. Everybody: the public page. Broken for the author of a rejected complaint and does not show the closing comment.

The evidence is on both pages, so "link to the evidence" means a link to the page that shows it. If the portal admin hid the evidence, the public page says so.

**Q-4. What does the email contain?**
- A. Category, object name or address, submission date, the result and, for a rejection, the reason from the list. The number only for the author. Never the description, any staff comment, or files. The author's email says that the full answer is on the page. **Recommended.**
- B. As A, plus the rejection or closing comment in the author's email. More useful at a glance, but free text that may hold personal data leaves the platform and cannot be withdrawn.
- C. Only "there is news about your complaint" and the link. Safest, but does not meet NOT-03 "with the reason".

For a rejected complaint the subscriber's email must leave out the object: the 6b view does not show it either (spec 4.8). Under A the subscriber sees category, dates and reason only.

**Q-5. When is the list of recipients decided?**
- A. Subscribers at the moment of closing or rejection, checked again just before sending: whoever unsubscribed or deleted the account gets nothing. **Recommended.**
- B. Only at the moment of the event. Someone who unsubscribed can still get an email.

**Q-6. How does the email tell a subscriber to unsubscribe?**
- A. One sentence: "You receive this because you follow this complaint. You can stop on its page." The button is there; sign-in is needed. **Recommended.**
- B. A one-click link with a token. Needs a change of NOT-06.
- C. Nothing.

Authors get no such sentence: no requirement lets them switch off emails about their own complaint.

**Q-7. Help articles in this slice?**
- A. Two or three sentences in the executor and portal admin articles, `uk` and `en`: who is emailed on closing and rejection, and that the comment is not in the email. **Recommended**, as in 6a and 6b.
- B. All in 8c, as `SLICES.md` rule 6 says. Until then the definition of done is not met.

**Q-8. Correct the wording of NOT-06?**
- A. Yes. **Recommended.** Proposed: "The link in an email about a complaint leads to the complaint page: the author's own page for the author, the public page for a subscriber. No link signs anybody in or contains personal data. One-time links that confirm an address or set a password are allowed." It closes OP-07.
- B. Leave it; OP-07 stays open.

## 8. Defaults, applied unless the human objects

| ID | Default |
|---|---|
| DF-1 | Language: the one stored in the account at the moment of sending. Category, object and reason in that language, from the copies kept in the complaint. Dates in the city's time zone |
| DF-2 | Nothing is sent for taking, releasing, transfer, moderation, reopening or hidden evidence: section 6 of REQUIREMENTS does not list them |
| DF-3 | Emails start with events after 7a is installed. A complaint submitted earlier and closed later does produce the closing email |
| DF-4 | City switched off: the author's email is sent; the subscriber's is not, because the link would not open |
| DF-5 | Each recipient gets a separate email, so nobody sees another address, and a failure for one does not delay or repeat the others |
| DF-6 | Retry stays as accepted: up to 24 h, then an error in the log. The staff member who closes sees nothing about emails |
| DF-7 | In normal operation the email leaves within 2 minutes of the action (figure for the criterion; not in REQUIREMENTS) |
| DF-8 | Email texts are approved with the specification in both languages. They stay with the existing templates in `notification-service`; editing them is stage 3 |

## 9. Size: fits in 12 criteria

| # | Proposed criterion | From |
|---|---|---|
| 1 | Received: the author gets one email, with the content of Q-4 | NOT-01 |
| 2 | Closed: author and each subscriber get one email, each with the right link to the evidence | NOT-02, NOT-06 |
| 3 | Rejected: author and subscribers get the reason, without the comment; the links open for both | NOT-03, HIS-07 |
| 4 | Privacy: no description, comment, number (subscriber), author, token or other address in any email; separate emails | NOT-06, PRV-01, PRV-02 |
| 5 | Language per recipient, also after a change before sending | NOT-08 |
| 6 | Closed, reopened, closed again; and reopened before a delayed email | NOT-02, LIF-09 |
| 7 | Unsubscribed or account deleted before sending: no email, and no stored link remains | CMP-06, PRV-07 |
| 8 | Email, broker or a needed service down: submitting, closing and rejecting succeed; later one email per recipient | NOT-07, NFR-06 |
| 9 | Repeated event, and failure for one of several recipients: nobody gets a second email | NOT-07 |
| 10 | Access decision and account emails work as before, also after an upgrade with existing data | NOT-05 |
| 11 | NFR: no addresses, texts or people in events, logs and queues; the new internal route refuses other callers | Invariants 4 and 8 |
| 12 | NFR: every template in `uk` and `en`, plain text and HTML, link text that makes sense alone; help updated (Q-7) | NFR-01, NFR-03, DOC-05 |

If planning exceeds 12, split: **7a-1** received, closed and rejected for the author, with criteria 1, 5, 8, 10 to 12 and the author's half of 2 to 4 and 6; **7a-2** subscribers, with 7, 9 and the other half. Not recommended now: several recipients shape the stored data, so splitting would mean changing it twice.

## 10. Lower-priority notes

- After a long outage "received" can arrive after "closed" for the same complaint. Harmless if the email shows the submission date.
- The author's closing email could mention that the complaint can be reopened for a limited time (LIF-09). Suggested as a sentence without a date; the page shows the exact end.
- Someone signed in with another account who opens the author's link sees "not found". Existing behaviour.
- The number of subscribers is not limited, so one closing can create many emails. No requirement gives a volume; note it for slice 9.
- An address that the mail server refuses for good is retried for 24 h like any failure. Existing behaviour.
- Release: earlier specs say that nothing is released to residents before step 7. Step 7 is now 7a and 7b, so 7a alone does not lift that.
- `risk-triage` should look at Q-1: if recipients are stored, personal data is affected and the tier may rise.

## 11. Readiness

**MINOR QUESTIONS.** No blocking conflict. With answers to Q-1 to Q-8 (or acceptance of the recommendations) the specification can be written.
