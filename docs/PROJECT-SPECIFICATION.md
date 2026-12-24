# MSRP project specification (as built)

This document describes what the Municipal Service Response Platform does **now**. It is not the target product: [REQUIREMENTS.md](app-core/REQUIREMENTS.md) defines required behaviour and wins any conflict, and [ARCHITECTURE.md](app-core/ARCHITECTURE.md) describes the target design. Differences are listed in [Open points](#12-open-points-and-drift), not resolved here.

State on 2026-12-24: stage 0 (foundation) and stage 1 step 1, sign-in (`stage1-sign-in`, including Change 1), are built and accepted.

## 1. Overview

| Part                   | What it does now                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `citizen-web`          | Public city and district map; resident registration, sign-in, recovery and account      |
| `service-portal`       | Staff access request, sign-in with 2FA, request decisions, staff administration         |
| `api-gateway`          | Single public entry: forwards listed routes, CSRF check, session check                  |
| `geo-service`          | Published cities and districts, map releases                                            |
| `identity-service`     | Accounts, access requests, roles, 2FA, sessions, one-time links, attempt limits, units  |
| `notification-service` | Sends account and access-decision emails                                                |
| `complaint-service`    | Domain model only: no API, database or events                                           |
| `tools/osm-import`     | Imports a city from OpenStreetMap, seeds a test city, publishes map tiles               |
| `tools/google-double`  | Local stand-in for Google in development and tests                                      |
| Shared packages        | Contracts, UI components and Storybook, map, i18n, service kit, test kit, configuration |

Not built: complaint submission, object window and history, "My complaints", media, catalog (categories, departments, routes, settings), complaint queue, analytics, admin panel, SSO, real Diia.

## 2. Public map

Available to everyone without sign-in (A8).

| Requirement    | Built behaviour                                                                                                                 | State                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| MAP-01         | `/` opens the default city (configured, otherwise the first one) divided into districts, with names in the interface language   | Built                   |
| MAP-02         | Clicking a district, or choosing it in the list, opens `/cities/{cityId}/districts/{districtId}`                                | Built                   |
| MAP-03         | The district map shows buildings, street segments and other areas, with a legend                                                | Shown, not clickable    |
| MAP-04         | Highlighting an object and opening its window                                                                                   | Not built               |
| MAP-05         | Layers are drawn as street, area, building from bottom to top                                                                   | Drawing order only      |
| MAP-06         | Address search                                                                                                                  | Not built               |
| MAP-07         | The panel beside the city map lists its districts                                                                               | No object search        |
| MAP-08         | A district page links back to its city                                                                                          | No choice of city       |
| MAP-09         | The map credits OpenStreetMap contributors                                                                                      | Built                   |
| NFR-01, NFR-02 | Interface text is in `uk` (default) and `en`; the language is remembered in the browser; screens of this stage work from 360 px | Built for these screens |

Loading, empty, not-found and error states are shown. If map tiles cannot be loaded, the map is replaced by a message and the panel keeps working. The map does not depend on `identity-service`.

### 2.1 Public map API

- `GET /api/v1/cities`: active cities with a published map release (name `uk`/`en`, time zone, bounding box, tiles URL).
- `GET /api/v1/cities/{cityId}/districts`: active districts of such a city; 404 otherwise.
- Cursor pagination, `limit` 1 to 100, default 50. Errors are `application/problem+json`.
- There are no object endpoints.

### 2.2 City import

- `pnpm map:import <city> [--publish] [--refresh] [--if-missing]`. Without `--publish` the data is staged and a report is printed (counts, buildings without an address, objects outside districts, overlaps). With `--publish` it is merged and new tiles are released in one transaction; on failure the live map stays as it was. City configuration exists for Kyiv.
- `pnpm db:seed` publishes a small fictional test city.
- Street lines are split at intersections into segments of at most 300 m, widened by road class, and buildings are cut out. Bus and tram stops become circles. An object goes to the district holding most of its area.
- On re-import, buildings and areas are matched by OSM ID, then by outline overlap (at least 50%); street segments by overlap only. Missing objects are hidden, not deleted. Rows marked as manually edited are not changed (nothing can set that mark yet).
- Districts are matched by their Ukrainian name (see OP-03).
- Tiles are PMTiles files, one for the city and one per district, in a publicly readable bucket, versioned by release.

## 3. Complaint domain model

`complaint-service` holds rules and unit tests only. Nothing calls it, stores its results or publishes its events, so no user can submit or process a complaint.

- **Statuses (LIF-01, LIF-03, LIF-05, LIF-07 to LIF-09):** `OPEN`, `IN_PROGRESS`, `CLOSED`, `REJECTED`. `take` (`OPEN` to `IN_PROGRESS`), `release` (back to `OPEN`; assignee or system), `transfer` (to `OPEN`; new category or district and a comment; deadline kept), `reject` (from `OPEN` or `IN_PROGRESS`; listed reason and comment), `close` (from `IN_PROGRESS`; assignee only), `reopen` (from `CLOSED`; author only; within the window, the last instant included). Every other transition is refused.
- **Evidence (LIF-05, LIF-06):** closing needs at least one `READY` evidence file, all files owned by the assignee, within the count limits. A comment is optional.
- **Submission (CMP-02, CMP-03, CMP-10):** description of 10 to 2000 characters after trimming, an enabled category, at least one photo or video owned by the author, count limits and a daily limit. File size and format are not checked here.
- **Unrouted (LIF-02):** a complaint without a unit is `OPEN` and cannot be taken. There is no queue.
- **Deadline (SLA-01, SLA-02, SLA-04):** set from settings at submission and reopening; overdue from the exact deadline; `markOverdue` sets the priority once. No scheduled job runs it.
- **Log and concurrency (LIF-04, LIF-10):** each change returns a log entry and raises a version; a stale version is refused. The log is not stored.
- Limits, windows and reasons are passed in as settings, not constants.

Permission checks by role, city and unit are left to the caller, which does not exist yet.

## 4. Resident accounts

Detail and error codes: [sign-in feature spec](specs/stage1-sign-in/spec.md), sections 4 and 5; [Change 1](specs/stage1-sign-in/change-1.md).

| Screen                                | Purpose                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------- |
| `/sign-in`                            | Email and password, Google (if configured), Diia, links to register and recover |
| `/register`, `/check-email`           | Registration; sending the confirmation email again                              |
| `/confirm-email`                      | Confirming the address with the account password                                |
| `/forgot-password`, `/reset-password` | Password recovery                                                               |
| `/account`                            | Email, confirmed status, sign out, delete account                               |

Every page header has "Sign in" or "Account" and the language switch.

- **Registration (AUTH-01, AUTH-02).** Email and a password of 12 to 128 characters that is not on the common-password list. The answer is the same for known and unknown addresses; a confirmed address receives an "account already exists" email instead. Registering again with an unconfirmed address replaces its password and cancels older links.
- **Confirmation (AUTH-02).** The emailed link works once, for 24 hours, and only together with the account password. It does not sign the person in.
- **Sign-in (AUTH-01, AUTH-02).** An unconfirmed address cannot sign in. It gets the same answer as a wrong password, an unknown address or a Google-only account; the message shown to everybody mentions confirmation and links to resending.
- **Recovery (AUTH-03).** The answer is always the same. The link works once, for 1 hour. A new password ends all sessions, confirms the address and does not sign in. A Google-only account can set a password this way.
- **Google (AUTH-06).** A linked Google account signs in. Otherwise an address not verified by Google is refused; a confirmed account with the same address is linked; an unconfirmed one loses its password and links and is then linked; otherwise a confirmed account is created. Without Google settings the button is hidden. Only the local stand-in has been used.
- **Diia (AUTH-04).** The button shows "Coming soon"; the API answers 501.
- **Return path (AUTH-05).** After sign-in the resident returns to the page they came from, also across email confirmation. Only paths of the application are accepted. There is no "Submit a complaint" button yet.
- **Session.** 30 days from sign-in.
- **Deletion (PRV-07).** Needs a sign-in within the last 10 minutes. It is immediate and final: email, password, Google link, language, sessions, links and the address's attempt counters are removed; the ID and deletion time remain, and `citizen.deleted.v1` is published. The address can be registered again. Unlinking complaints is not built.

## 5. Staff access

Detail: [feature spec](specs/stage1-sign-in/spec.md), sections 4.3 to 4.6. Help articles: [staff access](help/en/staff-access.md), [staff management](help/en/staff-management.md), [platform administrator setup](help/en/platform-admin-setup.md) (also in [Ukrainian](help/uk/staff-access.md)).

| Screen                                              | Purpose                                                    |
| --------------------------------------------------- | ---------------------------------------------------------- |
| `/request-access`                                   | Access request                                             |
| `/sign-in`, `/2fa/setup`, `/2fa`, `/recovery-codes` | Sign-in and two-step verification                          |
| `/forgot-password`, `/set-password`                 | First password and recovery                                |
| `/`                                                 | Own name, role, city, units, sign out                      |
| `/requests`, `/staff`                               | Portal and platform administrators: decisions and accounts |

### 5.1 Request and decision (STF-01 to STF-03, NOT-05)

- Fields: name, email, city, requested role and, for an executor, one or more units. Any email domain is accepted.
- The answer is always "Request received". A known staff address, or one with a pending request, gets an email and no new request.
- Until approval there is no account. The approver can change role, city and units. Approval creates an account and emails a set-password link valid 72 hours; rejection emails the decision with an optional reason. A decision is final; a second one is refused as a conflict.

### 5.2 Sign-in and sessions (STF-04, STF-05)

- Email and password never open a session on their own. The second step is valid for 10 minutes and allows 5 wrong codes.
- First sign-in: QR code or key, a 6-digit code, 10 single-use recovery codes, and a confirmation that they are saved. Later: a code from the app or a recovery code; a used code is refused.
- The session ends after 30 minutes without a request that needs it, and always 12 hours after sign-in. The portal warns 5 minutes before (configurable): the idle limit can be extended with "Stay signed in", the 12-hour limit cannot. Tabs share the activity time.
- Password recovery uses a 1 hour link (72 hours if no password was ever set); 2FA stays required. A new password ends all sessions and second-factor steps.

### 5.3 Administration (STF-06, STF-08, ROLE-01 to ROLE-04)

- **Block** ends all sessions and pending steps, cancels links, refuses sign-in and publishes `staff.blocked.v1`. A blocked person gets the same answer as a wrong password. **Unblock** restores sign-in with the same password and 2FA. Returning complaints to the queue is not built.
- **Change role** applies from the next request. **Reset 2FA** ends all sessions; setup is required again.
- Nobody acts on their own account. The last active platform administrator cannot be blocked or lose the role.
- Approve, reject, block, unblock, role change and 2FA reset each write one entry to an append-only audit log in the `identity` database. There is no screen for it.
- `pnpm staff:create-admin` creates the first platform administrator and refuses while an active one exists; it writes no audit entry. `pnpm staff:reset-admin-2fa` resets the 2FA of a platform administrator and writes one.

## 6. Roles and permissions

- Staff roles: `EXECUTOR`, `CONTROLLER`, `PORTAL_ADMIN`, `PLATFORM_ADMIN`; one role per person. An executor has one or more units (ROLE-03), all in one city. A platform administrator has no city. A controller has no management action (ROLE-01).
- Resident and staff accounts, cookies and sessions are separate (ROLE-04); one email address may have both.
- The server checks every protected request (ROLE-02).

| Action                                             | Portal admin                          | Platform admin |
| -------------------------------------------------- | ------------------------------------- | -------------- |
| List and decide requests; list and manage accounts | Executors and controllers of own city | All            |
| Grant or manage admin roles                        | No                                    | Yes            |

Guests, residents, executors and controllers have none of these. The per-endpoint matrix is in the [feature spec](specs/stage1-sign-in/spec.md), section 5.10.

**Units.** Until the catalog exists, `identity-service` derives five departments (public amenities, plumbing, electrical, road, repair) for every active district, with IDs computed from the district ID. `GET /api/v1/cities/{cityId}/units` is public.

## 7. Emails and events

| Email                     | When                                  | Link                               |
| ------------------------- | ------------------------------------- | ---------------------------------- |
| Email confirmation        | Registration, resend                  | Confirm, 24 h                      |
| Account exists            | Registration with a confirmed address | Sign-in and recovery               |
| Password reset            | Resident recovery                     | Reset, 1 h                         |
| Access approved, rejected | Decision on a request (NOT-05)        | Set password 72 h, or request form |
| Staff account exists      | Request for an existing staff address | Portal sign-in                     |
| Request pending           | Request while one is waiting          | None                               |
| Staff password reset      | Staff recovery                        | Set password, 1 h or 72 h          |

- Each is in `uk` and `en` (NOT-08), in the language of registration or request, updated when a signed-in person switches language. Links never sign in and carry no personal data (NOT-06).
- Events go through a transactional outbox to RabbitMQ and hold IDs only. `identity.email-requested.v1` and `staff.access-decided.v1` are consumed by `notification-service`, once per event ID.
- A failed email is retried for up to 24 hours (NOT-07). Cancelled, used or expired links are not sent. A crash between sending and recording can send a second copy. Only a message that can never be processed goes to the dead-letter queue.
- `staff.blocked.v1` and `citizen.deleted.v1` are published but no queue receives them (see section 11).

## 8. Security and limits

| Limit                                                                                   | Default          |
| --------------------------------------------------------------------------------------- | ---------------- |
| Failed sign-ins per account and IP (residents and staff counted separately)             | 5 in 15 minutes  |
| Failed sign-ins per IP                                                                  | 20 in 15 minutes |
| Per address: registration and resend; resident recovery; staff recovery; access request | 3 per hour each  |
| Those requests together, per IP                                                         | 30 per hour      |

- Limits are configurable and answer 429 with `Retry-After`; there is no permanent lock.
- Passwords are hashed with Argon2id, the TOTP secret is encrypted, recovery codes and session tokens are stored as hashes.
- Cookies are `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`. Every unsafe request needs an allowed `Origin` and `x-msrp-csrf: 1`; there is no CORS.
- The gateway checks the session with `identity-service` on every protected request, without cache, and passes a signed 60-second assertion. `/internal` routes are not reachable through the gateway.
- Logs hold route patterns, not addresses or request values.

## 9. Non-functional behaviour

- **Outages.** Email or RabbitMQ down: user actions succeed and emails follow. Redis down: sign-in and other limited endpoints answer 503; existing sessions and the map work. `identity-service` down: protected routes answer 502; the map works. `geo-service` down: units and request validation answer 502, and screens may show a dash for names.
- **Accessibility (NFR-03).** The target is WCAG 2.2 AA; automated checks, keyboard use and error announcement were accepted. The 12-hour session limit is a deliberate exception to 2.2.1. No real screen reader was used.
- **Performance (NFR-04).** Session-checked reads measured well under 500 ms (p95) locally with 100 accounts and 100 requests; no production-like measurement.
- **Observability.** Services with an HTTP server expose `/health/live` and `/health/ready`; a correlation ID passes through HTTP, events and logs.

## 10. Running it

Node 24.7 or later, Docker. `pnpm env:start` starts infrastructure, migrates, seeds, imports Kyiv if missing and runs the applications. `citizen-web` is on port 5173, `service-portal` on 5174, the email inbox on 8025. Migrations exist for the `geo`, `identity` and `notification` databases. There is no production deployment or web hosting.

## 11. Known limits

- **Events without a consumer:** blocked-staff and deleted-account events are marked as published and are not kept by any queue. The complaint step must declare its queue before it accepts complaints (STF-06, PRV-07).
- **Not yet enforceable:** refusing complaints from unconfirmed residents (AUTH-02), returning to the same object (AUTH-05), and the complaint, moderation, statistics and settings rows of the role table.
- **Not verified by anyone:** a real authenticator app, a real screen reader, Safari and Firefox, real Google sign-in, a native reader of the Ukrainian texts, the CI jobs (never run).
- **Behaviour accepted as is:** returning to a background portal tab extends the session; Escape on the warning extends it; five refused sign-ins on an unconfirmed account also block its confirmation link from the same address for up to 15 minutes; the "too many attempts" message does not mention confirmation; `/check-email` is headed "Check your email" before anything is sent.
- **Usability remarks:** a signed-in employee opening `/sign-in` sees an empty form; a blocked employee gets no hint what to do; the message about an outdated action also mentions platform administrators; a used reset link is refused only on submit.
- **Security and performance:** no CSP or HSTS; services listen on all interfaces; moderate advisories in Storybook tooling; account deletion scans the whole Redis database and could fail with millions of keys.
- **Accessibility:** short status messages may not be read out (finding F3).
- **Before real users:** legal status of complaints, consent text and retention periods, and organisational roles are open in [README.md](app-core/README.md#to-clarify-before-launch).
- The API and browser tests cannot start while `pnpm dev` runs.

Full list: [acceptance report](../reviews/acceptance.stage1-sign-in.md).

## 12. Open points and drift

| ID    | Point                                                                                                                                                                                                                                                       | Between                                       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| OP-01 | Stage 0 is complete and requires a district map with real data, but MAP-04, MAP-06, object search (MAP-07) and choosing another city (MAP-08) are not built, and objects are not clickable (MAP-03, MAP-05). No document says which step delivers them      | REQUIREMENTS and README vs code               |
| OP-03 | The spec says district IDs are stable across imports, and unit IDs depend on them. The import matches districts by Ukrainian name, so a renamed district gets a new ID and its executors' stored units no longer match any unit                             | Feature spec vs code                          |
| OP-04 | TESTING requires a Pact Broker and `can-i-deploy`; contracts are local pact files                                                                                                                                                                           | TESTING vs code                               |
| OP-05 | ARCHITECTURE section 5 does not show what is built in `geo`: there is no `geo_object_lineage`; `map_release`, the import staging schema and the manual-edit mark are missing from the document. It also does not say that erased accounts lose `created_at` | ARCHITECTURE vs code                          |
| OP-06 | ARCHITECTURE section 9 lists `geo.changed.v1`; the import publishes no event                                                                                                                                                                                | ARCHITECTURE vs code (no consumer exists yet) |
| OP-07 | NOT-06 says a link contains no sign-in tokens or personal data. One-time confirm and set-password links carry a single-use token, which never signs in; the spec reads NOT-06 as covering notices (DF-07), and REQUIREMENTS does not say so                 | REQUIREMENTS vs spec and code                 |

ARCHITECTURE and TESTING also describe services, endpoints and scenarios of later steps; those are plans, not drift.

## Change history

- 2026-12-24 · stage1-sign-in · Created the specification: stage 0 as built, and sign-in for residents and staff including Change 1 · sections: all
