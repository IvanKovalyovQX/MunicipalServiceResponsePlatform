# Acceptance criteria: stage1-sign-in

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3.

## Test conditions

- A local test environment with a test clock (to move time), the email stub (`http://localhost:8025`), the Google test double (choose subject, email and verified flag) and default limits, unless a criterion says otherwise.
- The per-IP limit for registration, resend, recovery and access requests (30 per hour) is raised in the test environment for every criterion except AC-82.
- Attempt-limit windows use real time; the test clock does not move them. Limits and the maximum `Retry-After` are checked with default settings. Only the "works again after `Retry-After`" part of AC-69, AC-82 and AC-86 may be checked on a separate run with the window shortened through `RATE_LOGIN_WINDOW_SECONDS` or `RATE_PUBLIC_IP_WINDOW_SECONDS`.
- One database is made unavailable while PostgreSQL keeps running: in `psql` connected to the `postgres` database, `ALTER DATABASE <name> ALLOW_CONNECTIONS false`, then `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '<name>'`; it is restored with `ALLOW_CONNECTIONS true`.
- `citizen-web` is at `http://localhost:5173`, the staff portal at `http://localhost:5174`, the API under `/api/v1`. Requests made outside the applications send the application's `Origin` and `x-msrp-csrf: 1`, unless a criterion says otherwise.
- Two published cities, A and B, each with districts. A1 is a district of A.
- Resident Olena: `olena@example.test`, password `Sunny-Harbor-2026`.
- Staff, all approved with 2FA set up, password `Quiet-Meadow-2026`: PL `pl@example.test` (platform admin); PA-A and PA-B (portal admins of A and B); EX-A (executor, A, unit "Electrical service, A1"); CO-A (controller, A).
- Where a criterion needs a clean limit counter or a fresh account, the tester uses a new address.
- "Neutral response" means the same status, body and on-screen message as for an address the system does not know.

## Resident registration, confirmation, sign-in

**AC-01** (P1) ← AUTH-01, AUTH-02, NOT-08
- Given no account for `olena@example.test` and the interface in Ukrainian
- When a guest registers with that email and `Sunny-Harbor-2026`
- Then a "Check your email" screen appears, the guest is not signed in, and within 1 minute one Ukrainian email with a confirmation link arrives.

**AC-02** (P1) ← AUTH-01, DF-01
- Given the registration form
- When passwords of 11, 12, 128 and 129 characters are submitted, then `123456789012`, `passwordpassword` and a 12-character lowercase uncommon phrase
- Then 11 and 129 are refused, 12 and 128 are accepted, both common passwords are refused and the phrase is accepted; each refusal shows the reason at the password field and keeps the email.

**AC-03** (P1) ← AUTH-02, DF-06
- Given the confirmation email of AC-01
- When the link is opened within 24 hours, and then `Sunny-Harbor-2026` is entered and submitted
- Then opening alone confirms nothing (sign-in with this password still fails as in AC-06); after submitting, the address is shown as confirmed, the visitor is not signed in by this, and signing in works and the account page shows the email as confirmed.

**AC-04** (P1) ← AUTH-02, DF-06
- Given three new registrations
- When one link is submitted with the correct password 23 h 59 min after registration, one exactly 24 h 00 min after, and the first one is submitted a second time
- Then the first submission confirms; the one at 24 h and the second use show "link no longer valid" with a way to get a new one, and change nothing.

**AC-05** (P1) ← AUTH-02, DF-06
- Given an unconfirmed account with link L1
- When "Send again" produces link L2
- Then L1 with the correct password is refused and L2 with it confirms.

**AC-06** (P1) ← AUTH-02, AUTH-03, DF-05
- Given an unconfirmed account registered with password P, and Olena's confirmed account
- When sign-in is tried 6 times with P for the first address, and 6 times with P for Olena's address
- Then for both addresses the first 5 attempts give the same 401 `INVALID_CREDENTIALS` with the same message, the sixth gives 429 `RATE_LIMITED`, and no session is created; the message says that a new account must be confirmed first and leads to the page that sends the email again.

**AC-07** (P1) ← AUTH-03, DF-08
- Given a confirmed account for Olena
- When a guest registers again with `OLENA@example.test ` (capitals, trailing space) and `Other-Password-2026`
- Then the response is neutral, Olena gets an "account already exists" email with no confirmation link, `Sunny-Harbor-2026` still works and `Other-Password-2026` does not.

**AC-08** (P1) ← AUTH-02, DF-09
- Given an unconfirmed account registered with password P1, with link L1
- When the same address is registered again with password P2, which sends link L2
- Then L1 is refused, L2 with P1 is refused, L2 with P2 confirms, and after that only P2 signs in.

**AC-09** (P1) ← AUTH-01, DF-08
- Given Olena's account and no account for `nobody@example.test`
- When sign-in is tried with a wrong password for Olena and with any password for `nobody@example.test`
- Then both show the same message and API code `INVALID_CREDENTIALS` (401).

**AC-10** (P1) ← AUTH-01, DF-03
- Given Olena signed in at time T
- When she opens the account page at T + 30 days - 1 min and at T + 30 days
- Then she is signed in at the first time and signed out at the second.

**AC-11** (P1) ← AUTH-01, ROLE-02
- Given Olena signed in and a copy of her session cookie
- When she signs out and the copy is replayed to `GET /me`
- Then the response is 401 `UNAUTHENTICATED`.

**AC-86** (P1) ← AUTH-02, DF-32, DF-10, D-07
- Given an unconfirmed account and its confirmation link, one client address
- When a wrong password is submitted 5 times, then the correct one, and after the `Retry-After` time the correct one again
- Then each wrong attempt gets 401 `INVALID_CREDENTIALS` and confirms nothing, the sixth gets 429 `RATE_LIMITED`, and the last one confirms with the same link; a person who does not know the password can instead complete recovery, after which the address is confirmed and the old password does not work.

## Password recovery

**AC-12** (P1) ← AUTH-03
- Given Olena's account and no account for `nobody@example.test`
- When recovery is requested for each
- Then both responses and messages are identical; Olena gets one email with a link, `nobody@example.test` gets no email.

**AC-13** (P1) ← AUTH-03, DF-04
- Given Olena signed in on two browsers and a recovery link
- When she sets `New-Harbor-2026!` with the link
- Then she is not signed in by the link, both browsers are signed out, the old password fails and the new one works.

**AC-14** (P1) ← AUTH-03, DF-06
- Given recovery links
- When one is used 59 min after the request, one exactly 60 min after, a used one again, and an older one after a newer was requested
- Then only the first sets a password; the other three are refused as no longer valid and passwords do not change.

**AC-15** (P2) ← AUTH-03, DF-01
- Given a valid recovery link
- When an 11-character password is submitted and then a 12-character one with the same link
- Then the first is refused with the reason and the second succeeds.

**AC-16** (P2) ← AUTH-03, DF-10, DF-11
- Given an unconfirmed password account and a Google-only account
- When each completes recovery with a new password
- Then each can sign in with that password, and the first is shown as confirmed.

## Google, Diia, return path

**AC-17** (P1) ← AUTH-01
- Given the test double returns subject `g-1`, `ivan@example.test`, verified, and no such account
- When the guest uses "Sign in with Google" twice, signing out between
- Then both times they are signed in to the same account, shown as confirmed.

**AC-18** (P1) ← AUTH-06
- Given Olena's confirmed account
- When Google sign-in returns her address, verified
- Then she is in the same account, and `Sunny-Harbor-2026` still works.

**AC-19** (P1) ← AUTH-06, DF-12
- Given an unconfirmed account for `victim@example.test` with password `Attacker-Pass-2026` and its confirmation link
- When Google sign-in returns that address, verified
- Then the Google user is signed in to a confirmed account, the earlier link is refused and `Attacker-Pass-2026` does not work.

**AC-20** (P1) ← AUTH-06
- Given Google returns an unverified address, once for Olena's address and once for a new address
- When the sign-in completes
- Then no session is created, a message says Google has not confirmed the address, Olena's account is unchanged and no account exists for the new address.

**AC-21** (P2) ← AUTH-01
- Given the Google flow
- When the user cancels at the provider, or the callback address is opened directly with an invented `state`
- Then no session is created and the sign-in page shows an error.

**AC-22** (P2) ← AUTH-01, DF-30
- Given the environment started without Google settings
- When the sign-in page opens
- Then there is no Google button and `GET /api/v1/auth/google` returns 404.

**AC-23** (P2) ← AUTH-04
- Given the sign-in page in `uk` and then `en`
- When the Diia button is pressed
- Then a "Coming soon" message in that language appears and no one is signed in; `POST /api/v1/auth/diia` returns 501 `NOT_IMPLEMENTED`.

**AC-24** (P1) ← AUTH-05, DF-27
- Given a guest on `/cities/{A}/districts/{A1}`
- When they choose "Sign in" and sign in by password, and separately by Google
- Then both times they return to that same page.

**AC-25** (P2) ← AUTH-05, DF-27
- Given a guest who started from the A1 district page and then registered
- When they confirm the email with their password in another browser and sign in there from the confirmation page
- Then they arrive at the A1 district page.

**AC-26** (P1) ← AUTH-05, DF-27
- Given sign-in addresses with `returnTo` of `https://evil.example`, `//evil.example` and `/\evil.example`
- When the user signs in by password or Google
- Then they land on `/` of the application and never leave it.

## Account deletion

**AC-27** (P1) ← PRV-07, DF-13
- Given Olena signed in 1 minute ago on two browsers, with Google linked
- When she chooses "Delete account" and confirms
- Then both browsers are signed out, her password and recovery give the neutral results for an unknown address, and no email is sent on recovery.

**AC-28** (P2) ← PRV-07, DF-13
- Given the deleted account of AC-27
- When the same address is registered again, or used through Google
- Then a new account with a different ID in `GET /me` is created.

**AC-29** (P1) ← PRV-07, DF-13
- Given sessions that are 9 and 11 minutes old
- When each requests account deletion
- Then the first succeeds; the second gets 403 `REAUTH_REQUIRED`, is asked to sign in again, and the account remains.

**AC-30** (P2) ← PRV-07
- Given the delete confirmation dialog
- When the user cancels
- Then nothing is deleted and they stay signed in.

**AC-83** (P1) ← PRV-07, DF-13
- Given the email stub stopped, a resident signed in, and 3 recovery requests for their address within the hour (their emails unsent)
- When they delete the account, the stub is started, and recovery is requested once more for that address
- Then the last request gets the neutral success (not 429), and after 6 minutes no email for the earlier requests or the last one has arrived.

## Staff access requests and decisions

**AC-31** (P1) ← STF-01, ROLE-03, D-01, D-02
- Given a guest on `/request-access` choosing city A and role executor
- When the form is opened and then submitted with name "Petro Koval", `petro@example.test` and units "Electrical service" and "Road service" in A1
- Then the unit choice offers five departments for every district of A and none of B, and "Request received" appears.

**AC-32** (P2) ← STF-01
- Given the request form
- When it is submitted with an empty name, a 101-character name, `not-an-email`, no role, no city, or an executor without units; or by API with a unit of B for city A
- Then each is refused with a field error (400 `VALIDATION_FAILED` by API) and no request appears for approvers; a 1-character and a 100-character name are accepted.

**AC-33** (P1) ← STF-02, STF-04
- Given Petro's request is pending, or has been rejected
- When he tries to sign in to the portal or recover a password
- Then sign-in fails with `INVALID_CREDENTIALS`, recovery sends nothing, and no staff page is reachable.

**AC-34** (P1) ← STF-02, DF-08, DF-17
- Given a pending request for Petro, and EX-A's account
- When requests are submitted again for each address
- Then both responses are neutral, approvers still see one request from Petro and none from EX-A, Petro gets a "request already waiting" email and EX-A an "account exists" email.

**AC-35** (P1) ← STF-03
- Given PA-A signed in and Petro's executor request for A
- When PA-A changes the units to "Plumbing service, A1", and approves
- Then the request leaves the pending list, and after Petro's first sign-in his page shows executor, city A and only that unit.

**AC-36** (P2) ← STF-03, NOT-05, DF-17
- Given a pending request with locale `en`
- When PA-A rejects it with the reason "Unknown person"
- Then the applicant gets an English email with the decision and reason, cannot sign in, and can submit a new request that appears as pending.

**AC-37** (P2) ← STF-03, DF-17
- Given two approvers with the same pending request open
- When both decide, one after the other
- Then the first decision applies, the second gets 409 `CONFLICT` with a message that it is already decided, and exactly one decision email is sent.

**AC-38** (P1) ← STF-03, ROLE-02, DF-15
- Given PA-A signed in, pending requests: executor A, controller B, portal admin A
- When PA-A lists requests, and calls the decision API for the other two, and approves the executor request as portal admin or for city B
- Then the list shows only the executor A request; all four calls return 403 `FORBIDDEN` and nothing changes.

**AC-39** (P1) ← STF-03, DF-16
- Given PL signed in and pending requests for a portal admin of A and a platform admin
- When PL approves both
- Then both can set passwords and 2FA and sign in with those roles; the platform admin's page shows no city.

**AC-40** (P2) ← STF-03, ROLE-03, DF-15
- Given PL approving an executor request
- When approving with no unit, or with units from two cities
- Then 400 `VALIDATION_FAILED`; with two units from A it succeeds and the staff page shows both.

**AC-41** (P1) ← NOT-05, D-03, STF-05
- Given an approved request
- When 71 h 59 min later the set-password link is opened and `Quiet-Meadow-2026` is set
- Then the password is saved, the person is not signed in, and sign-in leads to 2FA setup.

**AC-42** (P1) ← D-03, DF-06
- Given approval links
- When one is used exactly 72 h after approval, and a used one is opened again
- Then both are refused; requesting recovery sends a new link that sets the password.

## Staff sign-in and 2FA

**AC-43** (P1) ← STF-04
- Given any staff account before 2FA is finished, and EX-A after entering only the password
- When `GET /api/v1/staff/me` or `GET /api/v1/staff/access-requests` is called with the cookies held
- Then each returns 401.

**AC-44** (P1) ← STF-05
- Given a new staff member at first sign-in
- When they add the shown QR code or text key to an authenticator app and enter the current code
- Then exactly 10 distinct recovery codes are shown, and the portal opens only after "I saved the codes" is confirmed.

**AC-45** (P2) ← STF-05, DF-20
- Given a staff member who saw the codes and closed the browser before confirming
- When they sign in again
- Then 2FA setup starts again with a new key and new codes, and the old codes do not work.

**AC-46** (P1) ← STF-04, DF-03
- Given EX-A with 2FA set up
- When they sign in with the correct password and the current app code
- Then the portal shows name, role executor, city A and unit "Electrical service, A1"; at the next sign-in a code is asked again.

**AC-47** (P1) ← STF-04, DF-20
- Given EX-A has just signed in with code K and signed out
- When K is entered again in a new sign-in within its 30-second period
- Then it is refused.

**AC-48** (P1) ← STF-05
- Given EX-A and a saved recovery code R
- When they sign in with R, sign out, and try R again
- Then the first works and the second is refused; another unused code still works.

**AC-49** (P1) ← STF-04, DF-21
- Given EX-A at the code step
- When 5 wrong codes are entered and then the correct one
- Then the sixth attempt is refused (429 `RATE_LIMITED` with `Retry-After`) and no session exists.

**AC-50** (P2) ← STF-04, DF-21
- Given EX-A passed the password step
- When the correct code is submitted 10 minutes later
- Then it is refused and the user must enter the password again.

**AC-51** (P1) ← STF-04, DF-03
- Given EX-A signed in
- When the next action comes 29 min after the last, and in another session 30 min after the last
- Then the first works and the second asks to sign in.

**AC-52** (P1) ← STF-04, DF-03
- Given EX-A active at least every 20 minutes
- When 11 h 59 min and 12 h have passed since sign-in
- Then the session works at the first time and has ended at the second.

**AC-53** (P2) ← STF-04, DF-06
- Given EX-A with a session open
- When they recover the password by email and set a new one, once with a link 59 min old and once trying a link 60 min old
- Then the 59-minute link works, ends the session, and sign-in still asks for a 2FA code; the 60-minute link is refused.

**AC-88** (P1) ← STF-04, NFR-03, DF-03, DF-33
- Given PA-A in the portal with a half-filled decision, and no action for 25 minutes
- When the warning appears, "Stay signed in" is chosen, and the same happens a second time
- Then the warning says when the session ends, is announced, takes the focus and can be used with the keyboard; after each choice it closes, the focus returns, the half-filled decision is unchanged, and the session lasts another 30 minutes. Without a choice the session ends at 30 minutes as in AC-51, with the explanation on the sign-in page.

**AC-89** (P2) ← STF-04, DF-03, DF-33
- Given PA-A signed in and active in one of two open tabs
- When 25 minutes pass since the last action in the other tab, and later 11 h 55 min have passed since sign-in
- Then the unused tab shows no warning while the first one is in use; at 11 h 55 min a warning says that the session ends in 5 minutes and that signing in again will be needed, without an offer to extend it.

## Staff administration

**AC-54** (P1) ← STF-06, D-04, D-05
- Given EX-A signed in on two browsers
- When PA-A blocks EX-A on the staff screen
- Then EX-A's next request on both is 401, sign-in with the correct password fails like a wrong password, and recovery sends no email.

**AC-55** (P2) ← STF-06, DF-18
- Given blocked EX-A
- When PA-A unblocks them
- Then they can sign in with the same password and 2FA; the earlier sessions stay ended.

**AC-56** (P1) ← STF-06, D-04
- Given an unused set-password link and an open second-factor step of a staff member
- When that person is blocked
- Then the link is refused and the code step cannot be completed.

**AC-57** (P1) ← D-04, DF-22
- Given EX-A signed in
- When PA-A resets their 2FA
- Then EX-A's session ends, the next sign-in requires setup of a new key, and old app codes and recovery codes are refused.

**AC-58** (P1) ← D-04, STF-03, ROLE-01, DF-18
- Given EX-A signed in
- When PA-A changes their role to controller
- Then on EX-A's next request the portal shows controller with no units, without a new sign-in.

**AC-59** (P1) ← D-04, ROLE-02
- Given PA-A signed in; EX-B an executor of B; PA-A2 a second portal admin of A
- When PA-A calls block, unblock, role change and 2FA reset for EX-B, PA-A2 and PL, and tries to change CO-A to portal admin
- Then every call returns 403 `FORBIDDEN` and nothing changes; PA-A's staff list shows only executors and controllers of A.

**AC-60** (P1) ← D-04
- Given PL and PA-A signed in
- When each tries to block, unblock, change the role of or reset the 2FA of themselves
- Then every call returns 403 and nothing changes.

**AC-61** (P1) ← D-04, STF-08, DF-23
- Given exactly two active platform admins
- When each sends a request to block the other at the same moment
- Then at least one of them remains active and can sign in.

**AC-84** (P1) ← STF-03, STF-06, D-04
- Given PA-A approves one request, rejects another with a reason, blocks, unblocks, changes the role of and resets the 2FA of a staff member, and makes one call that is refused with 403
- When the tester reads the table `staff_audit_log` in the `identity` database and then tries to `UPDATE` and `DELETE` a row
- Then there is exactly one row for each of the six actions and none for the refused call; each shows actor, subject, time, action, old and new value and contains no email address, name or reason text; both statements are refused.

**AC-85** (P1) ← STF-04, STF-06, D-04, DF-22
- Given a staff member who passed the password step and has not yet entered the code
- When their 2FA is reset by an approver, or in a separate run their password is reset by email link
- Then the open code step is refused and they must enter the password again.

## Roles and separation

**AC-62** (P1) ← ROLE-02
- Given no session, then Olena, EX-A and CO-A
- When each calls request listing, request decision, staff listing, block, unblock, role change and 2FA reset directly by API
- Then guest and Olena get 401, EX-A and CO-A get 403, and nothing changes.

**AC-63** (P1) ← ROLE-01
- Given CO-A signed in to the portal
- When they look for management functions and type the addresses `/requests` and `/staff`
- Then no approval or staff management is offered and no data of other people is shown.

**AC-64** (P1) ← ROLE-04, DF-14
- Given `petro@example.test` as a staff member with password S and as a resident with password R
- When each password is tried in each application
- Then only S passes the portal's password step and only R signs in to the citizen application.

**AC-65** (P1) ← ROLE-04
- Given EX-A signed in to the portal and Olena signed in to the citizen application in the same browser
- When each application is used and one signs out, and separately each session is used alone on the other side's `/me`
- Then signing out of one leaves the other signed in; a staff cookie on `/api/v1/me` and a resident cookie on `/api/v1/staff/me` both get 401.

## Platform admin installation

**AC-66** (P1) ← STF-08, DF-23
- Given an installation without a platform admin
- When `pnpm staff:create-admin` is run with an email and name and a password is typed at the prompt
- Then it succeeds without showing the password, and that person signs in, must set up 2FA, and can decide requests in both cities.

**AC-67** (P1) ← STF-08, DF-23
- Given an active platform admin exists
- When the command is run again
- Then it exits with a non-zero code and a message, and creates no account.

**AC-68** (P2) ← STF-08, DF-01
- Given no platform admin
- When the command gets an 11-character password, or a password passed as an argument
- Then it fails with a non-zero code and creates no account.

**AC-80** (P1) ← STF-04, STF-05, STF-08, DF-31 (proposed)
- Given the only platform admin, signed in, who has lost the authenticator and recovery codes
- When `pnpm staff:reset-admin-2fa -- --email pl@example.test` is run on the server
- Then it exits with code 0, the existing session gets 401, the next sign-in with the same password requires 2FA setup with a new key, old app codes and recovery codes are refused, and `staff_audit_log` has one new row for the reset with no actor and no email address.

**AC-81** (P2) ← STF-08, DF-31 (proposed)
- Given EX-A, PA-A and an unknown address
- When the reset command is run for each
- Then each run exits with a non-zero code and a message, and sessions and 2FA are unchanged.

## Attempt limits

**AC-69** (P1) ← AUTH-01, D-07
- Given Olena and one client address
- When 5 wrong passwords are entered and then the correct one
- Then the sixth gets 429 `RATE_LIMITED` with `Retry-After` of at most 900 seconds; after that time the correct password works.

**AC-70** (P2) ← AUTH-01, D-07
- Given one client address
- When 4 wrong passwords and then the correct one are entered for Olena, followed by 4 more wrong and the correct one
- Then both correct attempts succeed.

**AC-71** (P1) ← AUTH-03, D-07
- Given an unknown address
- When it gets 6 failed sign-ins
- Then the sixth gets the same 429 as a known account would.

**AC-72** (P1) ← STF-04, AUTH-01, D-07
- Given one client address
- When 20 failed sign-ins spread over at least 5 accounts are followed by a correct one for another account
- Then the last gets 429.

**AC-73** (P2) ← AUTH-02, AUTH-03, DF-24
- Given one address registered within the last hour and one unknown address
- When resident recovery is requested 4 times within an hour for each; and, for another new address, registration once and then "Send again" 3 times
- Then for both recovery addresses the first 3 are neutral successes and the fourth gets 429 with `Retry-After`, the registered one getting at most 3 recovery emails besides its confirmation email; the third "Send again" gets 429, and recovery for that address is still accepted. Staff recovery and access requests for one address are each accepted 3 times and refused the fourth, independently of each other.

**AC-82** (P1) ← AUTH-02, AUTH-03, STF-01, DF-24
- Given one client address with no earlier requests this hour and default limits
- When 30 requests spread over registration, resend, recovery and access request, each for a different address, are made within an hour, then a 31st, then one more after the `Retry-After` time
- Then the first 30 are accepted, the 31st gets 429 `RATE_LIMITED` with `Retry-After` of at most 3600 seconds and causes no account, request or email, and the last one is accepted.

## Emails

**AC-74** (P1) ← NOT-07
- Given the email stub is stopped
- When a guest registers and an approver approves a request, and the stub is started 2 minutes later
- Then both actions succeeded immediately, and within 6 minutes of the restart each recipient has exactly one email with a working link.

**AC-75** (P2) ← NOT-07
- Given RabbitMQ is stopped
- When a guest registers, and RabbitMQ is started 2 minutes later
- Then registration succeeds and exactly one email arrives within 6 minutes of the restart.

**AC-87** (P1) ← NOT-07
- Given the `notification` database made unavailable as described in the test conditions
- When a guest registers, and the database is restored 2 minutes later
- Then registration succeeds at once, exactly one confirmation email with a working link arrives within 2 minutes of the restore, and `notification.events.dlq` receives nothing.

**AC-76** (P2) ← NOT-05, NOT-08, DF-25
- Given approved and rejected requests submitted with `uk` and with `en`
- When the decisions are made by an approver whose interface is in the other language
- Then each email is in the applicant's language.

**AC-77** (P2) ← NOT-08, DF-25
- Given a resident registered in `uk` and a staff member requested in `uk`
- When each switches the interface to `en` while signed in and then requests password recovery
- Then the email is in English.

**AC-78** (P1) ← NOT-06
- Given every email type of this step
- When its links are inspected and opened in a fresh browser
- Then each leads to the citizen application or portal, none signs the visitor in, and no link contains a name, email address or session value.

**AC-79** (P2) ← NOT-06, DF-06
- Given a confirmation or set-password link
- When the address is fetched without running the page (as a mail scanner does), or the page is opened and nothing is submitted
- Then nothing is confirmed or changed, and the link still works when the user submits the password.

## Language, small screens, accessibility

**AC-NFR-01** (P1) ← NFR-01
- Given a browser with no saved language
- When every screen listed in spec 4.1 is opened, and then the language is switched to English
- Then all text, errors, titles and validation messages are first Ukrainian, then English, with no keys or mixed language; the choice survives a reload.

**AC-NFR-02** (P2) ← NFR-01, NOT-08
- Given each email type of spec 4.8 in `uk` and `en`
- Then subject and body are fully in that language.

**AC-NFR-03** (P1) ← NFR-02
- Given a viewport 360 px wide
- When every screen and dialog of both applications is used, including the staff and request lists, QR code and recovery codes, in both languages
- Then there is no horizontal scrolling and no clipped or overlapping control.

**AC-NFR-04** (P1) ← NFR-03
- Given keyboard only
- When a tester registers, confirms, signs in, recovers, deletes an account, requests access, approves, sets up 2FA and blocks a staff member
- Then every step completes with a visible focus indicator, a logical order, no trap, and dialogs keep focus and return it when closed.

**AC-NFR-05** (P2) ← NFR-03
- Given each new screen
- When checked with axe and a screen reader
- Then there are no level A or AA violations, every field has a label, errors are announced and tied to their fields, and passwords and codes can be pasted.

## Security

**AC-NFR-06** (P1) ← AUTH-01, STF-04
- Given any sign-in response
- When cookies are inspected
- Then each session cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, and resident and staff cookies have different names.

**AC-NFR-07** (P1) ← ROLE-02
- Given a signed-in staff member and resident
- When an unsafe request (for example block, or account deletion) is sent without `x-msrp-csrf`, or with `Origin: https://evil.example`, or without `Origin`
- Then it gets 403 `CSRF_REJECTED` and nothing changes; the same applies to sign-in.

**AC-NFR-08** (P1) ← ROLE-02
- Given no session
- When protected calls are sent to the gateway or directly to a service port with invented identity or role headers or an invented assertion, and any `/internal` address is requested through the gateway or directly without a credential
- Then none succeeds (401, 403 or 404) and no data is returned.

**AC-NFR-09** (P1) ← AUTH-03, STF-05
- Given the flows of this step, including a forced server error during registration (`identity` database made unavailable as in the test conditions)
- When the console output of all services is searched
- Then it contains no email address, password, password hash, link token, session value, TOTP key or recovery code.

**AC-NFR-10** (P2) ← AUTH-01, MAP-01
- Given `identity-service` is stopped
- When a guest opens the city and district maps, and then tries to sign in
- Then the maps work and sign-in shows a temporary error.

**AC-NFR-11** (P1) ← AUTH-01, MAP-01, NOT-07
- Given a resident already signed in
- When Redis is stopped, then separately RabbitMQ, then the email stub, and in each case the city and district maps and the account page are opened and a sign-in is tried
- Then maps and the signed-in account page work in all three cases; with Redis stopped, sign-in and registration show a temporary error (503) and create no session or account, and work again after Redis is started; with RabbitMQ or the email stub stopped, sign-in works.

**AC-NFR-12** (P1) ← AUTH-01, STF-08
- Given a local setup made before this step: its own `.env` without the new variables (one existing value changed by the tester) and existing volumes with map data
- When `pnpm env:start` is run without deleting volumes or `.env`
- Then all services start and are ready, a resident can register and receives the email, the maps still show the data, the existing `.env` values are unchanged, the missing variables are added, and the added keys and tokens differ between two separate installations.

**AC-NFR-13** (P1) ← AUTH-03, NOT-07, DF-32
- Given registration, recovery, an access request, an approval and failed sign-ins for `leak-check@example.test` made while `notification-service` is stopped
- When the tester copies one waiting message, changes its version to `v99`, publishes it to `notification.events` in the RabbitMQ console, and starts the service; then searches the messages that were waiting, the dead-letter queue, the rows of the `outbox` table, all Redis keys and values and the service's console output
- Then only the changed message is in the dead-letter queue, with an error log line that does not show its content; the other emails arrive; and none of the places searched contains the email address, a password or a link token.

**AC-NFR-14** (P2) ← NFR-04
- Given a local environment with 100 staff accounts and 100 pending requests
- When `GET /me`, `GET /staff/me`, `GET /staff/access-requests` and `GET /staff/accounts` are each called 500 times with a valid session by 10 concurrent clients
- Then for each endpoint 95% of responses complete in under 500 ms and none fails.

## Waived (no criterion, with reason)

| Item | Reason |
|---|---|
| Comparable response time for known and unknown addresses (AUTH-03, DF-08) | No reliable pass or fail threshold on a shared local machine. The security pass compares medians and reports a difference above 50 ms as a finding |
| Rotation of TOTP and signing keys | No production deployment in this step; designed with deployment |
| Test and CI reports contain no personal data or secrets | Not product behaviour; checked by the security pass |
| Retention of rejected access requests and consent text | Still open in `docs/app-core/README.md`; before launch |

## Deferred (not testable in this step)

| Requirement | Behaviour | Covered by |
|---|---|---|
| AUTH-02 | An unconfirmed resident cannot submit a complaint | Complaint submission step |
| AUTH-05 | Return to the same object after "Submit a complaint" | Complaint submission step (object window) |
| STF-06 | Blocked staff member's complaints return to the queue | Complaint step |
| PRV-07 | Complaints remain and are unlinked | Complaint step (API-20) |
| ROLE-01 | Controller sees everything in the city but changes no complaint | Complaint, moderation and analytics steps |
| ROLE-02, role table | Unit and city permissions on complaints, statistics, map settings | The step that adds each endpoint |
| ROLE-04 | A staff member submits a complaint only as a resident | Complaint submission step |
| NOT-06, NOT-07 | Complaint page links; an email failure does not block closing | Complaint step (API-16) |
| STF-07 | SSO | Stage 3 |
