# Acceptance report A (black-box verification): stage1-sign-in

## Environment

- Acceptance copy "a": citizen web http://localhost:4573, service portal http://localhost:4574, email stub http://localhost:8025. No version or commit shown by the application.
- Roles used: guest, resident, Google-only resident, executor, controller, portal admin, platform admin.
- Date 2026-12-24, about 14 minutes. Headless Chromium plus the raw API client; test clock reset at the end of runs.
- Settings differ from default only in the per-IP limit of public forms.
- Side effects in copy "a": test accounts created; recovery codes of seeded staff were consumed (pa-a has none left); for AC-61 the other platform admins (including seeded pl) were blocked and then unblocked; one test admin stays blocked; AC-84 ran UPDATE and DELETE inside rolled-back transactions (both refused).

## Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC-01 | PASS | UI (uk): "Перевірте пошту", no cookie, guest header; one Ukrainian confirmation email |
| AC-02 | PASS | UI: 11/129/123456789012/passwordpassword refused with reason tied to password field, email kept; 12/128/phrase accepted |
| AC-03 | PASS | Opening link and plain fetch: emailConfirmed false; submit: confirmed, no cookie; after sign-in account page shows confirmed |
| AC-04 | PASS | 23:59 -> 200; reuse and 24:00 -> TOKEN_INVALID, stays unconfirmed; UI shows "no longer valid" + "Get a new link" |
| AC-05 | PASS | L1 TOKEN_INVALID, L2 200 |
| AC-06 | PASS | UI: "Confirm your email" reminder with "Send again" on map and account pages; /me emailConfirmed false |
| AC-07 | PASS | Neutral 202 identical; "already exists" email without confirmation link; old password 200, new 401 |
| AC-08 | PASS | L1 TOKEN_INVALID, earlier session 401, P1 401, P2 200 |
| AC-09 | PASS | Both 401 INVALID_CREDENTIALS, same UI message |
| AC-10 | PASS | 30 d - 1 min: 200; 30 d: 401 |
| AC-11 | PASS | Replayed cookie: 401 UNAUTHENTICATED |
| AC-12 | PASS | 202/202, same UI message; one link email to account, none to unknown |
| AC-13 | PASS | UI reset: no cookie, both sessions 401, old 401, new 200 |
| AC-14 | PASS | 59 min works; 60 min, used, older -> TOKEN_INVALID; passwords unchanged |
| AC-15 | PASS | 11 chars 422 with UI reason; 12+ accepted with same link |
| AC-16 | PASS | Unconfirmed: sign-in 200, emailConfirmed true; Google-only: reset 204, sign-in 200 |
| AC-17 | PASS | Same account id both times, confirmed |
| AC-18 | PASS | Google sign-in gives same id; password still works |
| AC-19 | PASS | Confirmed, earlier session 401, old password 401 |
| AC-20 | PASS | error=GOOGLE_EMAIL_UNVERIFIED + message, /me 401, new address has no account, existing password works |
| AC-21 | PASS | Cancel and invented state: error=OAUTH_FAILED + message, /me 401 |
| AC-22 | NOT RUN | needs an environment started without Google settings; restarting is not allowed |
| AC-23 | PASS | uk and en "coming soon" message, /me 401; API 501 NOT_IMPLEMENTED |
| AC-24 | PASS | Password and Google both return to the A1 district URL |
| AC-25 | PASS | Registered from A1, confirmed and signed in in another browser -> A1 URL |
| AC-26 | PASS | Three hostile returnTo values, password and Google: stay on the app "/" (which shows city A map) |
| AC-27 | PASS | Google-linked account deleted in UI: both sessions 401, sign-in 401, recovery 202 with no email |
| AC-28 | PASS | Re-registration gives a different id (registration path; re-creation via Google not tried) |
| AC-29 | PASS | 9 min: 204; 11 min: 403 REAUTH_REQUIRED, account remains; UI asks to sign in again |
| AC-30 | PASS | Cancel in dialog: account and both sessions remain |
| AC-31 | PASS | UI: 10 units (5 departments x 2 districts of A), no B units; "Request received" |
| AC-32 | PASS | All invalid variants 400 VALIDATION_FAILED, UI field errors; 1 and 100 chars listed, 101 not |
| AC-33 | PASS | Pending: login INVALID_CREDENTIALS, /staff/me 401, no reset email; rejected: same, only the rejection email |
| AC-34 | PASS | 202 neutral; one pending for applicant, none for EX-A; "already being reviewed" and "account exists" emails |
| AC-35 | PASS | Approver UI changed units to Plumbing East and approved; left list; profile shows only that unit |
| AC-36 | PASS | English email with decision and reason; login refused; new request pending |
| AC-37 | PASS | Second decision 409 CONFLICT, UI "already been decided", one email |
| AC-38 | PASS | PA-A list has only A executor/controller requests (no B controller, no portal/platform admin); four calls 403, still pending |
| AC-39 | PASS | PL approved both; both set password + 2FA and signed in; platform admin page has no city |
| AC-40 | PASS | No units and two cities 400; two A units 200 |
| AC-41 | PASS | At 71:59 UI "Password saved", no cookie, login next=SETUP |
| AC-42 | PASS | 72 h and used link refused (API and UI); recovery link sets password |
| AC-43 | PASS | Password only / before 2FA finished: /staff/me and access-requests 401 |
| AC-44 | PASS | QR + key, 10 distinct codes, /staff/me 401 until the box is confirmed |
| AC-45 | PASS | Second sign-in: SETUP, new key and codes; old recovery and app codes refused |
| AC-46 | PASS | Profile shows name, role, city, unit (fresh executor; seeded ex-a checked too); next sign-in asks for code |
| AC-47 | PASS | Replayed code 401 |
| AC-48 | PASS | Recovery code works once; another still works |
| AC-49 | PASS | 6th attempt 429 RATE_LIMITED with Retry-After, no session |
| AC-50 | PASS | After 10 min: TOKEN_INVALID, no session |
| AC-51 | PASS | 29 min 200, 30 min 401 |
| AC-52 | PASS | Active every 20 min: 11:59 200, 12:00 401 |
| AC-53 | PASS | 59 min reset 204, session 401, next=VERIFY; 60 min TOKEN_INVALID |
| AC-54 | PASS | Blocked in staff UI: both sessions 401, sign-in same as wrong password, no recovery email |
| AC-55 | PASS | Unblock: sign-in works, old sessions 401 |
| AC-56 | PASS | Set-password link and open code step both TOKEN_INVALID |
| AC-57 | PASS | Session 401, next=SETUP, new key, old app code and recovery code refused |
| AC-58 | PASS | Next request shows CONTROLLER with no units |
| AC-59 | PASS | 13 calls all 403 FORBIDDEN, nothing changed; PA-A list only executors/controllers of A |
| AC-60 | PASS | 8 self-actions 403, unchanged |
| AC-61 | PASS | Simultaneous mutual block with no other active admin: one 200, one 401; one admin stays and signs in |
| AC-62 | PASS | guest/resident 401 x7, EX-A/CO-A 403 x7 |
| AC-63 | PASS | No management links; /requests and /staff show "Section not available" |
| AC-64 | PASS | Portal accepts only S, citizen app only R |
| AC-65 | PASS | Sign-out on one side leaves the other; cross-cookie calls 401 both ways |
| AC-66 | NOT RUN | needs an installation without a platform admin; none available |
| AC-67 | PASS | With valid piped password: exit 1 "An active platform admin already exists", no account |
| AC-68 | NOT RUN | precondition "no platform admin" not available |
| AC-69 | NOT RUN | 6th attempt 429 with Retry-After=900 passed; "works after Retry-After" not run (real 15-minute window, no restart allowed) |
| AC-70 | PASS | Both correct attempts 200 |
| AC-71 | PASS | Unknown address: 6th attempt 429 |
| AC-72 | PASS | 20 failures over 5 accounts, then correct one 429 |
| AC-73 | PASS | 4th recovery 429 (known and unknown), 3rd resend 429 with recovery still 202; staff recovery and access request 3 + 429 each |
| AC-74 | NOT RUN | separate pass |
| AC-75 | NOT RUN | separate pass |
| AC-76 | PASS | Decision emails in applicant language (uk/en, approve/reject) with approver on the other language |
| AC-77 | PASS | Resident (UI switch) and staff (PATCH /staff/me) switched to en: recovery email English |
| AC-78 | PASS | All 7 link targets opened in fresh browser: right app, no cookie; links carry only an opaque token in the fragment |
| AC-79 | PASS | Fetch and open without submit changed nothing; confirm and set-password links still worked |
| AC-80 | PASS | Exit 0, session 401, next=SETUP, new key, old codes refused, one null-actor RESET_2FA audit row without email. Deviation: the reset admin was not the only platform admin |
| AC-81 | PASS | EX-A, PA-A, unknown: exit 1 with message; no audit row; 2FA still enrolled |
| AC-82 | NOT RUN | separate pass (default per-IP value) |
| AC-83 | NOT RUN | needs the email stub stopped |
| AC-84 | PASS | 6 rows for 6 actions, none for the refused call; no email/name/reason; UPDATE and DELETE refused "append-only" |
| AC-85 | PASS | Both after 2FA reset and password reset: TOKEN_INVALID, no session |
| AC-86 | NOT RUN | 5x401, 6th 429 (Retry-After 900) and recovery alternative passed; "confirms after Retry-After" not run (real 15-minute window) |
| AC-87 | NOT RUN | separate pass |
| AC-NFR-01 | PASS | No saved language: uk first. All 4.1 screens, with validation errors, in uk then en, no keys or mixed text; choice survives reload (guest and signed-in) |
| AC-NFR-02 | PASS | All 8 templates seen in uk and en, no mixed-language lines |
| AC-NFR-03 | PASS | 360 px sweep of citizen and portal screens, dialogs, lists, QR and recovery codes, uk and en: no overflow detected (DOM bounds check) |
| AC-NFR-04 | NOT RUN | separate pass |
| AC-NFR-05 | NOT RUN | separate pass |
| AC-NFR-06 | PASS | __Host-msrp_resident and __Host-msrp_staff: HttpOnly, Secure, SameSite=Lax, Path=/ |
| AC-NFR-07 | PASS | Missing CSRF header, evil Origin, no Origin: 403 CSRF_REJECTED on block, delete, both sign-ins; nothing changed |
| AC-NFR-08 | PASS | Invented identity headers on gateway and identity/notification/geo ports: only 401/404 |
| AC-NFR-09 | NOT RUN | service console output not accessible to this tester |
| AC-NFR-10 | NOT RUN | separate pass |
| AC-NFR-11 | NOT RUN | separate pass |
| AC-NFR-12 | NOT RUN | separate pass |
| AC-NFR-13 | NOT RUN | needs notification-service stopped and RabbitMQ manipulation |
| AC-NFR-14 | NOT RUN | separate pass |

## Defects

None found.

## SPEC-ISSUEs

None.

## NOT RUN

| AC | Reason |
|---|---|
| AC-22 | needs an environment started without Google settings; restarting is not allowed |
| AC-66 | needs an installation without a platform admin; none available |
| AC-68 | precondition "no platform admin" not available |
| AC-69 | 6th attempt 429 with Retry-After=900 passed; "works after Retry-After" not run (real 15-minute window, no restart allowed) |
| AC-74 | separate pass |
| AC-75 | separate pass |
| AC-82 | separate pass (default per-IP value) |
| AC-83 | needs the email stub stopped |
| AC-86 | 5x401, 6th 429 (Retry-After 900) and recovery alternative passed; "confirms after Retry-After" not run (real 15-minute window) |
| AC-87 | separate pass |
| AC-NFR-04 | separate pass |
| AC-NFR-05 | separate pass |
| AC-NFR-09 | service console output not accessible to this tester |
| AC-NFR-10 | separate pass |
| AC-NFR-11 | separate pass |
| AC-NFR-12 | separate pass |
| AC-NFR-13 | needs notification-service stopped and RabbitMQ manipulation |
| AC-NFR-14 | separate pass |

## Verdict

**ACCEPTED** for what was checked. Blockers: 0. PASS 83, FAIL 0, NOT RUN 18.

P1 items still open before release sign-off, apart from those in the separate pass: AC-66, AC-69 and AC-86 (the after-Retry-After part), AC-83, AC-NFR-09, AC-NFR-13.
