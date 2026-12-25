# Tester B report: stage1-emails, round 1 (validation and impact regression)

Status: COMPLETE. Verdict: ACCEPTED (0 blockers, 0 majors, 0 defects)

## 1. Environment
Acceptance copy "b": citizen-web :4373, service-portal :4374, gateway :4300, mail :4326, control :4390. Working tree on top of 475f306 (uncommitted). Real time 2026-12-25 about 23:50 Europe/Kyiv at start.

Accounts: seeded residents, a new resident tbnew, EX1, PA-A, two new access requests (tb-ap, tb-rj). Method: browser on both applications, test mail server, control page. No unit, integration, API or E2E suites run.
End state: mail server, broker and notification-service running, city A on, no faults added. Data created stays in copy b (complaints 100014, 100015; several seeded complaints closed; spare3-r1 deleted; spare3-r2 re-registered, unconfirmed; ac08-r2 password changed to Sunny-Harbor-2026-new).

## 2. Validation

| Workflow | Roles | Completed | Friction / evidence |
| --- | --- | --- | --- |
| Register, confirm, submit two complaints (short description and missing photo first, then recovery) | resident (EN) | yes | Clear field errors. Both "received" emails (100014, 100015) arrived within seconds, EN, one link to /my-complaints/{id} |
| Follow from the complaint page | residents EN (spare1-r2), UK (spare1-r3) | yes | - |
| Take, close with a photo (100014); reject with reason Spam (100015); show by moderation | EX1, PA-A | yes | Emails to author and both followers within seconds, each in own language, texts as spec 4.5. No number to followers, no object in the rejection to followers, no description or comment in any email. Moderation and taking sent nothing |
| Open every link, signed out and signed in | author, followers | yes | Sign-in returns to the target. Closed: follower sees status and evidence even signed out. Rejected, follower signed out: "not public / if you follow, sign in", then the status and reason. Author sees reason and comment. A non-author on an author link gets "not found" (never sent such a link) |
| Close, reopen, close again while the mail server is stopped, follower unsubscribes in between (spare2 W) | author, followers, EX1 | yes | After restart: author and remaining follower exactly one closing email, unsubscribed follower none; undone closing rows CANCELLED |
| Account deletion with waiting emails (spare3 W), re-registration with the same address, language change | author, followers | yes | Author and r2 deleted in the UI: rows CANCELLED with no resident ID within seconds. Re-registered r2 got only the new confirmation email. r3 switched to EN after the event and got the email wholly in EN |
| Follower unsubscribes while the closing email is already waiting (ac05 W, mail server stopped) | author, followers | yes | Unsubscribed follower got none; author got it |
| City A switched off before the email left (ac03 W, notification-service stopped) | author, follower | yes | Author got the email and the link works; follower got none |
| Close while the broker is stopped (ac04 W) | author, follower | yes | Both emails after the broker returned; dead-letter queues empty |

Sweep of all 231 complaint emails in the mail server: one recipient, exactly one link (same in text and HTML, no query or fragment), no MARKER / TBSECRET / TBCOMMENT strings, no file links, no attachments. Dates follow Kyiv time (submitted 25 December, resolved 26 December after local midnight).

## 3. Impact regression

| Workflow | Result |
| --- | --- |
| Registration and confirmation (including re-registration after deletion) | PASS |
| Password reset, requested right after a closing with 200 followers (email about 1 s later; new password signs in) | PASS |
| Staff access request: one approved, one rejected in the portal while the mail server was stopped and complaint emails were waiting; all arrived after restart with correct links | PASS |
| Follow and unfollow | PASS |
| Moderation (show everything, public page shows it, no email) | PASS |
| Account deletion | PASS |
| Help for executors and portal admins, uk and en | PASS as text: the added sentences are those of spec 5.7, the languages agree and match what was observed. Read as files; there is no Help section in the applications yet (slice 8c) |

## 4. AC cross-check

| AC | Result | Evidence / not covered |
| --- | --- | --- |
| AC-01 | PASS | uk and en "received" emails. MARKER text absent |
| AC-02 | PASS | 100014 journey (description strings TBSECRET/TBCOMMENT instead of MARKER) |
| AC-03 | PASS | 100015 journey and links |
| AC-04 | PASS (partial) | Variant: mail server stopped instead of notification-service, only the uk to en direction |
| AC-05 | PASS | Deletion and city-off variants as above; unsubscribe with an email already waiting run on ac05 W (mail server stopped): its row CANCELLED, the author got the email, the unsubscribed follower none, the other follower row SENT |
| AC-06 | PASS (partial) | Variant with mail server stopped; third closing not run |
| AC-07 | NOT RUN in full | Only broker-stopped closing was run |
| AC-08 | NOT RUN | Fault proxy, repeat and restart not used; left to tester A |
| AC-09 | PASS (second part only) | 200 followers, 201 SENT. complaint-service suspension not run |
| AC-10 | NOT RUN | Upgrade from 475f306 is not possible on this copy |
| AC-NFR-01 | partial | Finished and cancelled rows hold no resident ID (control page). Logs, queues, 24 h failure not inspected |
| AC-NFR-02 | NOT RUN | API-level, not a user journey |

## 5. Defects

None found.

## 6. SPEC-ISSUEs and usability notes

No SPEC-ISSUE.

- Minor (existing 6b page, not changed here): a signed-out follower opening the rejected-complaint link first reads "there is no such complaint or it is not public" before the sign-in line. The email does say "Sign in to see the page", so the goal is reachable.
- Environment note: ac01-r2 could not sign in, and ac01-r2/r3, ac03-r3 and ac04-r3 have no mail at all in copy b, so they appear not to be seeded. spare1 to spare3 and tbnew were used instead. Not a product finding.

## 7. NOT RUN

- Risk charter 5 with long, quoted or URL-like object names: object names come from the map import and cannot be set through the UI or control page. Only the normal names and the HTML source were checked; rendering in mail clients not checked.
- Risk charter 2: a follower who deletes during the reclose flow was covered separately (spare3), not in the same run.
- Fault proxy, repeated event, unknown events, complaint-service suspension, clock-based 24 h failure, upgrade path: see section 4.

## 8. Verdict

ACCEPTED. Blockers: 0. Majors: 0. Minors: 0 defects (1 usability note).
