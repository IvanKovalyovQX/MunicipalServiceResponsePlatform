# NFR security: stage1-queue (delivery 6a)

**Verdict: ACCEPTED. Blockers: 0.** No Critical, High or Medium finding.

## Scope and environment

- Focus: `risk.md` 3.1 (D1-D9, S6, S11, S12), AC-01 to AC-05, AC-11, AC-30, AC-44, AC-45, AC-65, AC-66, AC-NFR-02.
- Local isolated acceptance copy `d`, invented data. Through the gateway, directly at `complaint-service`, `identity-service` and `media-service`, and in a headless browser.
- Fault injection (copy `d` only, all removed afterwards): temporary database triggers to fail a closing after attach and to delay the access event; city A switched off for AC-45.
- No load testing; bursts of 20 requests at most.

## Criteria

| Criterion | Result | Evidence |
|---|---|---|
| AC-01 | PASS | Guest and resident: 401 on list, unrouted, units, card, the five actions and `/staff/media`; nothing changed |
| AC-02 | PASS | CO-A, PA-A and PL get 403 for actions their role never has, identical to the answer for an unknown ID |
| AC-03 | PASS | Other unit, other city and unrouted: 404 with a body identical to an unknown ID, also with a stale or future version |
| AC-04 | PASS | A colleague's work in progress: no action saved (403, or 409 for a wrong version) |
| AC-05 | PASS | No version and extra `assigneeId`: 400. Missing CSRF header, foreign, `null` or empty `Origin`, on all five actions: 403 `CSRF_REJECTED` |
| AC-11 | PASS (security part) | `actions` as specified for EX1, PA-A, CO-A, PL; no author or subscriber identity. Full field list not compared |
| AC-30 | PASS | Another executor's, resident's, removed, used, other city's and unknown file: 404 `FILE_UNAVAILABLE`; 6 photos: 422; not ready and empty list: 422 `EVIDENCE_REQUIRED` |
| AC-44 | PASS | Assertion signed before block, role or unit change, delivered after the event was handled: 403 |
| AC-45 | PASS | Switched-off city: read, close, take, release, reject answer 200; transfer 409 `NO_DEPARTMENT` |
| AC-65 | PASS | Only the complaint credential gets 200, with `id` and `name`; all other service tokens, a wrong one and none: 401; 101 IDs: 400; gateway: 404; other internal identity routes: 401 |
| AC-66 | PASS | Transfer against a waiting take or reject: exactly one is saved (the other 409 or 404). After unit loss with the event held back, new release and close: 404 |
| AC-NFR-02 | PASS (limits below) | Markers in release, return, transfer, rejection and closing comments: none in public, other resident's or (for staff-only comments) author's answers; no staff name or ID, no unit. Author sees rejection and closing comments. Outboxes and logs hold no marker, staff name, email, session token, assertion or signed link |

## Focus areas

- **D1-D9:** 1414 matrix checks (9 staff accounts, resident, guest; open, in progress, closed, rejected, unrouted, other city; gateway and direct) with no unexpected answer; state unchanged. List, unit filter and units list showed nothing out of scope. A foreign or altered cursor, invalid filters and malformed IDs: 400.
- **Direct access:** no or wrong gateway token, wrong audience and a tampered assertion: 401. Media internal routes without the complaint token: 401. Internal routes through the gateway: 404. Another executor's file: GET and DELETE 404, absent from their list.
- **Revocation (S6, D2):** block, role change and unit removal during a burst of takes and one closing, then with the event delayed: no complaint stayed assigned to the person; system returns were logged. A signed-in tab of a blocked executor went to sign-in on the next click and saved nothing.
- **Closing (S1, S3):** three rounds of 20 parallel closings with three file sets: one closing, one evidence file, one log entry. Closing against deletion of the same file (8 rounds): either `CLOSED` and delete 409, or delete 204 and close 404; evidence links of closed complaints answered 200. A save that failed after attach left the complaint in progress and the file invisible to public, author and staff.
- **Input:** NUL, lone surrogate, 1001 emoji, wrong types, bad JSON, unknown field: 400; 2 MB body: 413; nothing changed. Markup and direction-changing characters were shown as text on the staff card with log and on the resident's page; no script ran.
- **Browser:** no comment or token in addresses, console, local or session storage or IndexedDB. A draft stayed out of storage, was not on screen after expiry, and the next person in the same tab got an empty form. After sign-out and Back: sign-in page, no complaint data, no cookies.

## Findings

No defects. One informational note:

- **Info: window between an access change and its event.** An assertion signed before the change (valid 30 s) is accepted until `complaint-service` has handled the event. Reproduction: delay the event, sign an assertion, change the role or unit, send `take` directly to the service: 200. The take was returned when the event was handled. Only `take` was tried; by the spec (4.7) a close or reject in this window would stand. It needs service credentials or an already running request, and matches AC-44 as written. No fix required.

## Not covered

- RabbitMQ message bodies were not read from the broker (shared); outbox rows were searched instead.
- Block then unblock delivered in reverse order (S7), account deletion during actions (S12), lost commit answer (S2), release job timing (S1 after 24 h).
- Security response headers, cookie attributes, dependency scan, ZAP: unchanged areas or outside this change.
- Direction-changing characters were not judged visually.
- The 15-minute time box of the pass was exceeded.

## State left behind and process note

- Copy `d`: test complaints and residents remain. City, routing rule, roles, units, blocks and clock were restored; triggers were dropped.
- Recovery codes of `ex-r1`, `ex-r2` and `pa-a` in copy `d` are used up or nearly so; sign in with app codes.
- Early in the run, `lib.mjs`, `setup.mjs` and `sessions.json` (test session cookies) were written to the scratchpad folder `acc/work/s6-sec` by shell. The guard then showed that this agent may not write files that way; later checks ran as inline scripts.
