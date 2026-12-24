# Spec: stage1-sign-in

Stage 1, step 1. Tier: critical (authentication, personal data, new public API).

Sources, in order of authority: `docs/app-core/REQUIREMENTS.md` and the invariants in `docs/app-core/app.md`; `reviews/reconcile.stage1-sign-in.md`; `reviews/pipeline.stage1-sign-in.md`; `reviews/ba-business.stage1-sign-in.md` section 7 and `reviews/ba-technical.stage1-sign-in.md` sections 3 and 7; `docs/app-core/ARCHITECTURE.md`, `TESTING.md` and the code.

## 1. Goal and user value

Residents sign in with email or Google, so that later steps can accept their complaints. Municipal staff request access, are approved by a person with the right to approve them, and sign in with a password and 2FA. The server enforces roles. Account emails and decision emails are sent reliably in Ukrainian or English.

## 2. Scope

### 2.1 In scope

- AUTH-01 to AUTH-06, STF-01 to STF-06, STF-08, ROLE-01 to ROLE-04, PRV-07 (identity part), NOT-05 to NOT-08 (emails of this step), NFR-01 to NFR-03, NFR-04 for the session-checked reads of this step.
- New: `identity-service`, `notification-service`, event delivery (outbox and RabbitMQ), `apps/service-portal` (sign-in and staff administration screens only), a Google test double.
- Changed: `api-gateway`, `citizen-web`, `service-kit`, `contracts`, `i18n`, `ui`, local environment scripts.
- Help articles about staff access in `uk` and `en` under `docs/help/`.

### 2.2 Out of scope

SSO (STF-07, stage 3), complaints, catalog service, media, the complaint queue, analytics, the admin panel, real Diia, real Google credentials, production deployment.

### 2.3 Deferred to later steps

| What | Why | Covered by |
|---|---|---|
| AUTH-02: refusing a complaint from an unconfirmed resident | No complaint API exists. No unconfirmed resident has a session (DF-05) | Complaint submission step |
| AUTH-05: return to the same object after "Submit a complaint" | No object window or button exists. This step returns the resident to the same page address | Complaint submission step (object window) |
| STF-06: complaints in progress return to the queue | `complaint-service` has only a domain model. This step ends sessions and publishes `staff.blocked.v1` | Complaint step. It must declare its queue before it accepts complaints |
| PRV-07: complaints stay and are unlinked (API-20) | Same. This step erases the identity data and publishes `citizen.deleted.v1` | Complaint step |
| ROLE-01 and the complaint, moderation, statistics and map-settings rows of the role table | Those endpoints do not exist | The step that adds each endpoint, with its permission matrix rows |
| NOT-01 to NOT-04 and the complaint form of NOT-06 and NOT-07 | No complaints or analytics | Complaint and analytics steps |
| Unit ownership by `catalog-service` | The service is not built. It takes over the same unit IDs (D-02) | Catalog step |
| Queue screens in `service-portal` | Planned step | Portal step (step 6) |
| Searchable Help section (DOC-01 to DOC-04) | No help backend. Articles are written as files now (DOC-05) | Catalog step |
| Staff SSO | Stage 3 | STF-07 |
| Consent text and retention periods, including rejected access requests | Open in `docs/app-core/README.md`. Blocks real users, not development | Before launch |
| Pact Broker and `can-i-deploy` | The code uses local pact files | CI work |

## 3. Decisions

### 3.1 Human decisions

| ID | Decision | Source |
|---|---|---|
| D-01 | A small `service-portal` is created now: access request, sign-in, 2FA, request approval, staff blocking and 2FA reset | Gate 1, D1 |
| D-02 | Until the catalog exists, units are the five departments of REQUIREMENTS 7.3 in every district, with permanent IDs | Gate 1, D2 |
| D-03 | The approval email holds a one-time link to set the password, valid 72 hours | Gate 1, D3 |
| D-04 | Whoever can approve a role can block, unblock, change the role of and reset the 2FA of a holder of that role. Nobody acts on themselves | Gate 1, D4 |
| D-05 | The blocking and 2FA reset screen is in the portal, not API only | Gate 1, contradiction resolution |
| D-06 | One role per staff member, several units (ROLE-03) | Gate 1, contradiction resolution |
| D-07 | 5 failed sign-ins per account and IP and 20 per IP in 15 minutes, configurable; no permanent lock | Gate 1, contradiction resolution |
| D-08 | The security design of ARCHITECTURE section 11 is approved | Plan approval |
| D-09 | Google is replaced by a test double until real credentials exist | Plan approval |
| D-10 | A local commit is made after the step | Plan approval |

### 3.2 Defaults chosen, not in REQUIREMENTS.md

Please review these at approval. Items marked (A) were agreed by both analysts. Items marked (W) were added or completed while writing this spec. Items marked (P) are proposed and need human confirmation at approval.

| ID | Default |
|---|---|
| DF-01 | Password: 12 to 128 characters (Unicode code points), common passwords refused, no composition rules; paste and password managers work (A) |
| DF-02 | Email addresses are trimmed and compared without regard to case; at most 254 characters. Name: 1 to 100 characters. Rejection reason: optional, at most 500 characters (W) |
| DF-03 | Sessions: residents 30 days from sign-in; staff 12 hours from sign-in or 30 minutes idle, whichever comes first; a 2FA code at every staff sign-in (A) |
| DF-04 | A password reset ends all sessions of the account. There is no separate "change password" screen (W) |
| DF-05 | Unconfirmed residents cannot sign in with a password. The answer is the same as for a wrong password, and it counts as a failed attempt. The message for everybody says that a new account must be confirmed first and links to the page that sends the email again |
| DF-06 | Links: confirmation 24 h, recovery 1 h, first staff password 72 h (D-03). Each works once; a new link of the same kind cancels the old one. No link signs the user in (A) |
| DF-07 | Reading of NOT-06: it covers notices. One-time links that only confirm an address or set a password are allowed (A) |
| DF-08 | Registration, recovery, resend and access request answer the same for known and unknown emails. The owner of a registered address gets an email instead (A) |
| DF-09 | Registering again with an unconfirmed address replaces its password with the new one and cancels older links |
| DF-10 | Completing password recovery on an unconfirmed account also confirms the address (W) |
| DF-11 | Password recovery for a Google-only resident sends a link that sets a password (W) |
| DF-12 | Google with a verified address: links to a confirmed account; removes the password and links of an unconfirmed one first. An unverified Google address is refused |
| DF-13 | Account deletion needs a confirmation and a sign-in within the last 10 minutes ("recent" is 10 minutes (W)). It is immediate and final. The address can be registered again as a new account (A) |
| DF-14 | The same email may exist once as a resident and once as staff, with separate passwords and sessions (A) |
| DF-15 | A portal admin sees and decides only executor and controller requests of their city, and cannot grant an admin role or another city. An executor needs at least one unit; all units of one staff member are in one city (A, last clause W) |
| DF-16 | All four staff roles can be requested through the form. The form always asks for a city (STF-01); units are asked only for executors, one or more. A platform admin role is stored without a city (W) |
| DF-17 | One pending request per email; a repeat creates nothing and the address gets a "request already waiting" email. A new request is allowed after rejection. The first decision wins (A, email W) |
| DF-18 | A role or unit change applies from the next request and does not end sessions. Unblocking restores sign-in with the same password and 2FA, not old sessions (W) |
| DF-19 | A blocked staff member gets the same answer as a wrong password, and no recovery email (W) |
| DF-20 | 2FA: TOTP, 10 single-use recovery codes shown once. Setup counts only after the user confirms the codes are saved; an abandoned setup starts again with a new secret and codes. A used code is not accepted again (A, restart rule W) |
| DF-21 | The second-factor step must be finished within 10 minutes and allows 5 wrong codes; wrong codes also count as failed sign-ins (W) |
| DF-22 | A 2FA reset ends all sessions and requires new setup at the next sign-in (A) |
| DF-23 | First platform admin: a command that refuses to run when an active platform admin exists, reads the password from a prompt (never arguments) and leaves 2FA to be set up at first sign-in. The last active platform admin cannot be blocked or lose the role (A) |
| DF-24 | Requests that can send email are limited per address, by default 3 per hour, with a separate, configurable counter for each of: (a) registration and resend together, (b) resident recovery, (c) staff recovery, (d) staff access request. Every request counts, whether the address is known or unknown and whether or not an email is sent. Separate counters stop an earlier registration from changing when recovery answers 429, which would reveal the address (W). As a consequence, one address can receive more than 3 requested emails per hour in total (up to 12). Decision emails do not count. In addition, at most 30 requests per IP per hour, together, to registration, resend, recovery (resident and staff) and access request. It is higher than the sign-in limit because offices, homes and mobile networks share one address and every request counts, not only failed ones (A, per-IP limit W) |
| DF-25 | Email language is the interface language at registration or request, updated when a signed-in user switches language. Signing in does not override the language chosen in the browser (A, last sentence W) |
| DF-26 | A failed email is retried for 24 hours; an expired one-time link is not sent. SMTP cannot give exactly-once: a crash between delivery and recording can send a second copy (A) |
| DF-27 | The return address after sign-in accepts only paths of this application and survives email confirmation (A) |
| DF-28 | Approvers get no email about new requests. No email is sent on block, unblock, 2FA reset or account deletion. Any email domain counts as a work email (A, block and reset W) |
| DF-29 | Department names in Ukrainian and unit IDs derived as described in 5.3 (W) |
| DF-30 | Without Google credentials the Google button is hidden. The test double is not part of the production start (A) |
| DF-31 | A server-side operator command resets the 2FA of a platform admin, ends their sessions and second-factor steps and writes an audit entry. It is the way back for a sole platform admin who lost the authenticator and recovery codes. It is not an action in the application, so D-04 still holds there. (P) proposed, needs human confirmation at approval |
| DF-32 | Confirming an address also asks for the account password. Opening the link alone confirms nothing; a wrong password does not consume the link and counts as a failed sign-in; someone who does not know the password uses recovery (DF-10). This stops a password chosen by someone else from becoming valid. (P) proposed, needs human confirmation at approval |
| DF-33 | The staff portal warns 5 minutes before a session ends. The idle limit (30 minutes) can be extended with "Stay signed in", any number of times. The 12-hour limit cannot be extended: it is a deliberate security limit, the exception to WCAG 2.2.1. The warning time is a setting |

## 4. Functional behaviour

### 4.1 Applications and screens

`citizen-web` (`http://localhost:5173`):

| Path | Screen |
|---|---|
| `/sign-in` | Email and password (a refusal names DF-05 and links to `/check-email`), Google button, Diia button, links to register and recover |
| `/register` | Email, password |
| `/check-email` | "Check your email", "Send again" |
| `/confirm-email#t=…` | Asks for the account password, confirms the address, then offers sign-in; link to recovery; expired or used link offers a new one |
| `/forgot-password`, `/reset-password#t=…` | Recovery |
| `/account` | Email, shown as confirmed, sign out, delete account |

The header of every page has "Sign in" (guest) or "Account" (resident) and the language switch.

`apps/service-portal` (`http://localhost:5174`): `/request-access`, `/sign-in`, `/2fa/setup`, `/2fa`, `/recovery-codes`, `/forgot-password`, `/set-password#t=…` (first password and recovery), `/` (own name, role, city, units, sign out), `/requests` (approvers), `/staff` (approvers). Every signed-in page shows the session warning (DF-33). All tabs share the time of the last request. When the time is over, the page asks the server, and closes if nobody answers.

### 4.2 Resident rules

1. **Register.** Valid input always gives the same "Check your email" result and no session. A new address creates an unconfirmed account and sends a confirmation link. A confirmed account gets an "account already exists" email. An unconfirmed one follows DF-09.
2. **Confirm.** The page asks for the account password and sends it with the token by `POST`. Opening the link, with or without running the page, confirms and consumes nothing. A wrong password leaves the link usable and counts as a failed sign-in (5.9). Success confirms the address, creates no session and keeps the return path. Whoever does not know the password uses recovery, which confirms the address too (DF-10).
3. **Sign in.** Wrong password, unknown email, Google-only account, deleted account and unconfirmed account (also with its right password) give the same error and count as failed attempts. The message for everybody mentions confirmation (DF-05).
4. **Recovery.** Always the same message. A link is sent only if a resident account exists. Setting the password ends all sessions, creates none, and follows DF-10.
5. **Google.** Order: (a) the Google subject is already linked: sign in that account; (b) the address is not verified by Google: refuse, create nothing; (c) confirmed password account: link and sign in; (d) unconfirmed account: DF-12; (e) no account: create a confirmed one. A cancelled or failed Google flow returns to `/sign-in` with a message.
6. **Diia.** The button shows "Coming soon". The API answers `501`. The code is behind the `IdentityProvider` interface.
7. **Return path.** Sign-in (password or Google) returns to the page the user came from. Accepted: a path starting with a single `/`, without `\` or a scheme. Anything else becomes `/`.
8. **Language.** A signed-in switch is saved to the account.
9. **Delete account.** DF-13. Erases email, password hash, Google link, locale, sessions and unused links; cancels unsent emails; removes the address from email requests; deletes the resident Redis counters of the address (sign-in, registration and resend, recovery). Only the ID and deletion time remain.

### 4.3 Staff access request

Fields (STF-01): name, work email, city, requested role (`EXECUTOR`, `CONTROLLER`, `PORTAL_ADMIN`, `PLATFORM_ADMIN`), units (executor only). The interface language is sent as the request locale. A valid submission always gives the same "Request received" result. States: `PENDING` to `APPROVED` or `REJECTED`; both are final.

A second request creates nothing when the address has a staff account (any status) or a pending request (DF-17).

### 4.4 Decision

The approver sees pending requests in their scope and can change role, city and units before approving (STF-03). Approval creates an active staff account without a password and emails the set-password link. Rejection creates no account and emails the decision with the optional reason. Deciding an already decided request returns a conflict.

### 4.5 Staff sign-in and 2FA

```mermaid
stateDiagram-v2
    [*] --> NoPassword: approved
    NoPassword --> NotEnrolled: password set
    NotEnrolled --> NotEnrolled: setup abandoned
    NotEnrolled --> Enrolled: code verified and recovery codes acknowledged
    Enrolled --> NotEnrolled: 2FA reset
```

- A correct email and password never creates a session. It gives a second-factor step: setup (not enrolled) or verification (enrolled).
- Setup: QR code and text key, a 6-digit code, then 10 recovery codes and a checkbox "I saved the codes". The session starts after the checkbox is confirmed.
- Verification: a 6-digit code or a recovery code.
- A staff member without a password cannot sign in; recovery sends a new set-password link valid 72 h.
- Recovery of an existing password uses a 1 h link; 2FA is still required.

### 4.6 Staff administration

Account status: `ACTIVE` or `BLOCKED`. Actions on a staff member within the approver's scope (D-04): block, unblock, change role and units, reset 2FA.

- Block ends all sessions and second-factor steps, cancels unused links and refuses sign-in (STF-06).
- A role change needs the right to approve both the old and the new role in the affected city. The new role follows DF-15.
- Nobody can act on their own account. The system always keeps at least one active platform admin, including under concurrent requests.
- A 2FA reset and a staff password reset also end open second-factor steps.
- A platform admin's 2FA can also be reset by the operator command (DF-31, 5.11).

**Audit.** Approve, reject, block, unblock, role change and 2FA reset (in the application or by command) each write exactly one append-only entry: who (empty for a server command), whom (staff account or access request), when, action, old and new value (status, role, city, unit IDs, 2FA state). An entry holds no email, name or free-text reason. A refused action writes none. There is no screen in this step: verification reads the `staff_audit_log` table of the `identity` database in the local environment and checks that `UPDATE` and `DELETE` on it are refused (AC-84).

### 4.7 Roles and scope (ROLE-01 to ROLE-04)

- One role per staff member (D-06). `CONTROLLER` is one view-only role; in this step it has no management action. `EXECUTOR` has one or more units (ROLE-03).
- Resident and staff accounts and sessions are separate (ROLE-04). A staff session is not accepted on resident endpoints, and the reverse.
- The server checks every protected request. The portal hides what a role cannot use, but the hiding is not the control (ROLE-02).

### 4.8 Emails

| Template | When | Link |
|---|---|---|
| `email-confirmation` | Register, resend | `/confirm-email#t=…`, 24 h |
| `account-exists` | Register with a confirmed address | `/sign-in`, `/forgot-password` |
| `password-reset` | Resident recovery | `/reset-password#t=…`, 1 h |
| `staff-access-approved` | Approval (NOT-05) | portal `/set-password#t=…`, 72 h |
| `staff-access-rejected` | Rejection (NOT-05) | portal `/request-access` |
| `staff-account-exists` | Request for an existing staff address | portal `/sign-in` |
| `staff-request-pending` | Request while one is pending | none |
| `staff-password-reset` | Staff recovery | portal `/set-password#t=…`, 1 h (72 h if no password was ever set) |

Each exists in `uk` and `en` (NOT-08). A link never signs in and carries no personal data (NOT-06).

### 4.9 Errors and edge behaviour

- Email service down: registration, request and decision still succeed; the email is sent after recovery (NOT-07). RabbitMQ down: the same, through the outbox.
- Redis down: sign-in, confirmation and the other rate-limited endpoints answer `503`; existing sessions and public map pages keep working.
- `identity-service` down: protected routes answer `502`; public map routes keep working.
- `geo-service` down: the unit list and request validation answer `502`.

## 5. Technical design

### 5.1 Modules and boundaries

```mermaid
flowchart LR
    CW[citizen-web] --> GW[api-gateway]
    SP[service-portal] --> GW
    GW --> ID[identity-service]
    GW --> GEO[geo-service]
    ID -. HTTP .-> GEO
    ID -- outbox --> MQ{{RabbitMQ}}
    MQ --> NOT[notification-service]
    NOT -. internal HTTP .-> ID
    NOT --> MAIL[SMTP]
    ID --> REDIS[(Redis)]
    ID -. OIDC .-> G[Google or test double]
```

`identity-service` owns accounts, access requests, roles, 2FA, sessions, one-time links, attempt limits and the temporary unit list. `notification-service` owns templates and delivery. Each has its own database (invariant 5). Services follow the `domain / application / infrastructure / api` layout.

Deviation from ARCHITECTURE section 3: attempt limits are enforced in `identity-service`, which knows the account and the outcome; the gateway passes the client IP. The developer updates ARCHITECTURE sections 1, 5, 8 and 9 for this step.

### 5.2 Data model

`identity` database:

| Table | Columns |
|---|---|
| `citizen` | id, email?, email_verified_at?, password_hash?, locale?, created_at, deleted_at? ; email unique where not deleted |
| `citizen_identity` | citizen_id, provider, subject ; unique (provider, subject) |
| `staff` | id, email unique, password_hash?, name, status, locale, totp_secret? (encrypted), totp_key_id?, totp_enrolled_at?, totp_last_step?, created_at |
| `staff_role` | staff_id, role, city_id?, unit_id? ; one role value per staff member |
| `recovery_code` | staff_id, code_hash, used_at? |
| `access_request` | id, name, email, city_id, role, unit_ids, locale, status, reason?, decided_by?, decided_at?, created_at ; one `PENDING` per email |
| `session` | id, token_hash unique, account_id, account_type, created_at, last_seen_at, expires_at, revoked_at? |
| `auth_challenge` | id, token_hash, staff_id, kind, attempts, expires_at, consumed_at? |
| `email_request` | id, kind, account_type, account_id?, recipient for unknown-account notices, locale, return_to?, expires_at?, used_at?, cancelled_at? |
| `staff_audit_log` | id, actor_id?, subject_type (`STAFF` or `ACCESS_REQUEST`), subject_id, action, old, new, created_at ; append-only, `UPDATE` and `DELETE` rejected by the database (invariant 7) |
| `outbox` | id, type, payload, correlation_id, occurred_at, published_at? |

`notification` database: `delivery` (event_id unique, kind, reference_id, status, attempts, next_attempt_at, last_error_code, sent_at?). No addresses, links or bodies are stored.

Migrations are additive; there is no existing identity data. No change to `geo`.

### 5.3 Units (D-02)

- Department codes: `public-amenities` (Public amenities / Служба благоустрою), `plumbing` (Plumbing service / Сантехнічна служба), `electrical` (Electrical service / Електрослужба), `road` (Road service / Дорожня служба), `repair` (Repair service / Ремонтна служба).
- Department ID = UUIDv5(fixed namespace, `<cityId>:<code>`). Unit ID = UUIDv5(same namespace, `<districtId>:<code>`). District IDs are stable across imports. The catalog step must keep these IDs.
- Units exist for active districts of published cities. A unit name is department and district in both languages.

### 5.4 Public endpoints

Prefix `/api/v1`. "Public" needs no session. Every unsafe method needs the CSRF checks of 5.6. Errors are `application/problem+json` with `code`.

| Method and path | Access | Success | Error codes |
|---|---|---|---|
| `GET /auth/providers` | Public | 200 enabled providers | |
| `POST /auth/register` `{email,password,locale,returnTo?}` | Public | 202 | `VALIDATION_FAILED` 400, `PASSWORD_REJECTED` 422, `RATE_LIMITED` 429 |
| `POST /auth/email/confirm` `{token,password}` | Public | 200 `{returnTo}` | `TOKEN_INVALID` 400, `INVALID_CREDENTIALS` 401, `RATE_LIMITED` |
| `POST /auth/email/resend` `{email}` | Public | 202 | `VALIDATION_FAILED`, `RATE_LIMITED` |
| `POST /auth/login` `{email,password}` | Public | 200, resident cookie | `INVALID_CREDENTIALS` 401, `RATE_LIMITED` |
| `POST /auth/logout` | Resident | 204 | `UNAUTHENTICATED` 401 |
| `POST /auth/password/forgot` `{email}` | Public | 202 | `VALIDATION_FAILED`, `RATE_LIMITED` |
| `POST /auth/password/reset` `{token,password}` | Public | 204 | `TOKEN_INVALID`, `PASSWORD_REJECTED` |
| `GET /auth/google?returnTo=` | Public | 302 | `NOT_FOUND` 404 if disabled |
| `GET /auth/google/callback` | Public | 302 to the return path; on failure 302 to `/sign-in?error=<code>` | `OAUTH_FAILED`, `GOOGLE_EMAIL_UNVERIFIED` (query values) |
| `POST /auth/diia` | Public | none | `NOT_IMPLEMENTED` 501 |
| `GET /me` | Resident | 200 id, email, emailConfirmed, locale | `UNAUTHENTICATED` |
| `PATCH /me` `{locale}` | Resident | 200 | `UNAUTHENTICATED`, `VALIDATION_FAILED` |
| `DELETE /me` | Resident | 204 | `UNAUTHENTICATED`, `REAUTH_REQUIRED` 403 |
| `GET /cities/{cityId}/units` | Public | 200 paged | `NOT_FOUND`, `UPSTREAM_UNAVAILABLE` 502 |
| `POST /staff/access-requests` | Public | 202 | `VALIDATION_FAILED`, `RATE_LIMITED` |
| `GET /staff/access-requests?status=` | Approver | 200 paged, scoped | `UNAUTHENTICATED`, `FORBIDDEN` 403 |
| `POST /staff/access-requests/{id}/decision` `{decision,role?,cityId?,unitIds?,reason?}` | Approver | 200 | `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` 409, `VALIDATION_FAILED` |
| `POST /staff/auth/login` `{email,password}` | Public | 200 `{next: "SETUP" or "VERIFY"}`, challenge cookie | `INVALID_CREDENTIALS`, `RATE_LIMITED` |
| `POST /staff/auth/2fa/setup` | Challenge (SETUP) | 200 secret and `otpauth` URI | `TOKEN_INVALID` |
| `POST /staff/auth/2fa/confirm` `{code}` | Challenge (SETUP) | 200 recovery codes | `INVALID_CREDENTIALS`, `TOKEN_INVALID`, `RATE_LIMITED` |
| `POST /staff/auth/2fa/recovery-codes/acknowledge` | Challenge (confirmed SETUP) | 200, staff cookie | `TOKEN_INVALID` |
| `POST /staff/auth/2fa` `{code}` or `{recoveryCode}` | Challenge (VERIFY) | 200, staff cookie | `INVALID_CREDENTIALS`, `TOKEN_INVALID`, `RATE_LIMITED` |
| `POST /staff/auth/logout` | Staff | 204 | `UNAUTHENTICATED` |
| `POST /staff/auth/password/forgot` `{email}` | Public | 202 | `VALIDATION_FAILED`, `RATE_LIMITED` |
| `POST /staff/auth/password/reset` `{token,password}` | Public | 204 | `TOKEN_INVALID`, `PASSWORD_REJECTED` |
| `GET /staff/me` | Staff | 200 id, name, email, role, city, units, locale, session (seconds: idle time, time to the 12-hour limit, warning time) | `UNAUTHENTICATED` |
| `PATCH /staff/me` `{locale}` | Staff | 200 | `UNAUTHENTICATED`, `VALIDATION_FAILED` |
| `GET /staff/accounts` | Approver | 200 paged, scoped | `UNAUTHENTICATED`, `FORBIDDEN` |
| `POST /staff/accounts/{id}/block` | Approver | 200 | `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` |
| `POST /staff/accounts/{id}/unblock` | Approver | 200 | same |
| `PUT /staff/accounts/{id}/role` `{role,cityId?,unitIds?}` | Approver | 200 | same and `VALIDATION_FAILED` |
| `POST /staff/accounts/{id}/2fa-reset` | Approver | 200 | `FORBIDDEN`, `NOT_FOUND` |

Every route also can return `CSRF_REJECTED` 403 (unsafe methods), `UPSTREAM_UNAVAILABLE` 502, `SERVICE_UNAVAILABLE` 503 and `INTERNAL_ERROR` 500. `RATE_LIMITED` carries `Retry-After` in seconds. Request bodies are parsed explicitly (`tsx` emits no decorator metadata).

### 5.5 Internal endpoints

Under `/internal`, never routed by the gateway, absent from the public OpenAPI file, each caller with its own credential.

| Method and path | Caller | Returns |
|---|---|---|
| `POST /internal/sessions/introspect` | `api-gateway` | Signed assertion, or 401 |
| `GET /internal/email-requests/{id}` | `notification-service` | Recipient, locale, template, link; `410` if cancelled, used or expired |
| `GET /internal/access-requests/{id}/notice` | `notification-service` | Recipient, locale, decision, reason, link |

Neither side logs these responses.

### 5.6 Session, CSRF and service trust

- **Session token:** 256-bit random value in the cookie; only its SHA-256 hash is stored; `session.id` is a different value.
- **Cookies:** `__Host-msrp_resident`, `__Host-msrp_staff`, `__Host-msrp_staff_challenge`, `__Host-msrp_oauth`, all `HttpOnly; Secure; SameSite=Lax; Path=/`. `/staff` and `/admin` routes read only the staff cookie; all other protected routes read only the resident cookie. `Secure` cookies on `http://localhost` must be checked early in Safari and the Playwright request client; local HTTPS is the fallback.
- **CSRF:** unsafe methods need an `Origin` from a configured list and the header `x-msrp-csrf: 1`; no CORS. This also covers login CSRF. Google sign-in uses state, nonce and PKCE bound to the browser cookie.
- **Session check:** the gateway asks `identity-service` on every protected request, with no cache. Public routes skip it. Idle time is measured from the last protected request.
- **Assertion:** Ed25519-signed, 60 s, with audience, account ID and type, role and scope (city, units), and for residents the confirmed flag and session start time. The gateway forwards it in `x-msrp-assertion`; every service, including identity, verifies it and checks role, city and unit. Client-supplied headers are never forwarded as identity.
- **Direct access:** services bind beyond loopback, so each one refuses protected calls without a valid assertion, and public identity calls without the gateway credential (the client IP header is trusted only with it).
- **Secrets at rest:** passwords Argon2id (19 MiB, 2 passes, parallelism 1); recovery codes hashed; TOTP secret AES-256-GCM with a key ID.
- **TOTP:** 6 digits, 30 s step, SHA-1, one step of clock drift each way; a used step is refused.

### 5.7 One-time link delivery

The event carries only an ID. At send time `notification-service` calls the internal endpoint. The token is `<emailRequestId>.<HMAC-SHA-256 of the ID and kind>`, so retries produce the same link and no plaintext token is stored. It is checked against `email_request` (expiry by `Clock`, single use, not cancelled). A link is invalid from the exact expiry instant. A rejected password does not consume it. The token travels in the URL fragment and is sent by `POST`; it is never in a path or query. The common-password list is a file in `identity-service` and includes at least `123456789012`, `passwordpassword` and `qwertyuiopas`.

### 5.8 Events and delivery

Envelope as in ARCHITECTURE section 9. Topic exchange `msrp.events` (durable), quorum queues, dead-letter queue, publisher confirms. The outbox relay uses `FOR UPDATE SKIP LOCKED`. Events hold no email, password, token or free text (invariant 8). Schemas live in `packages/contracts`.

| Event | Data | Consumer |
|---|---|---|
| `identity.email-requested.v1` | `emailRequestId`, `kind` | notification |
| `staff.access-decided.v1` | `accessRequestId`, `decision` | notification |
| `staff.blocked.v1` | `staffId` | complaint (later) |
| `citizen.deleted.v1` | `citizenId` | complaint (later) |

`notification-service` stores a delivery row per `eventId` and retries from its own database: delays doubling from 30 s to at most 5 minutes during the first hour, then hourly up to 24 h, then `FAILED` with an error log line.

**Dead-letter rule.** Queues: `notification.events` and `notification.events.dlq`.

- A temporary failure (notification database, `identity-service` or SMTP unavailable, or any unexpected error) never dead-letters or drops a message. The only end to retrying is the 24 h limit of a delivery row (DF-26).
- Until the delivery row exists, the message stays in `notification.events`: the consumer waits (doubling from 1 s to at most 30 s) and then returns it to the queue. It is acknowledged only after the row is committed; from then on retries run from the row.
- Only a message that can never be processed (invalid envelope or schema, unknown type or version) is rejected without requeue and goes to the dead-letter queue, with an error log line that holds the event ID and reason but no payload.
- RabbitMQ 4 quorum queues have a default delivery limit of 20. `notification.events` is declared with `x-delivery-limit: -1`, so retries, crashes and lost connections cannot dead-letter or drop a message. Checked in the RabbitMQ documentation source (`rabbitmq-website`, `docs/quorum-queues`); not run against the Compose image.
- The queue and its binding are asserted by the outbox relay as well as by `notification-service`, with the same arguments from `packages/contracts`, so an event published before the consumer's first start is not lost.

### 5.9 Rate limits

| Limit | Default | Result |
|---|---|---|
| Failed sign-ins per account (or unknown email) and IP | 5 in 15 min | 6th attempt 429, even with the right password |
| Failed sign-ins per IP | 20 in 15 min | 21st attempt 429 |
| Wrong 2FA codes per challenge | 5 | Challenge ends; also counted above |
| `register` and `email/resend` per address, one shared counter | 3 per hour | 4th request 429, known or unknown address alike |
| `auth/password/forgot` per address | 3 per hour | same |
| `staff/auth/password/forgot` per address | 3 per hour | same |
| `staff/access-requests` per address | 3 per hour | same |
| Requests per IP to `register`, `email/resend`, both `password/forgot` and `access-requests`, one shared counter | 30 per hour | 31st request 429, before any hashing or email |

The four per-address counters are independent; each counts every request, whether or not an email is sent. Decision emails do not count. Counters are in Redis, and their windows use real time. A limit is checked before the password, code or challenge. A successful sign-in clears the counter of that account and IP pair, not the per-IP total; for staff, "successful" means after the second factor, not after the password. The same rules apply to resident and staff sign-in, counted separately. Trusted proxy hops are configurable; local users otherwise share one IP. The per-IP limit for email and hashing endpoints counts every request whatever its outcome; it is higher than the sign-in limit because shared networks put many people behind one address. A wrong password at confirmation counts against the account-and-IP and per-IP sign-in limits; an invalid token does not. Redis keys never contain an address: they use an HMAC of the normalised address with `RATE_KEY_HMAC_KEY`. To keep response times alike, sign-in for an unknown address verifies a dummy Argon2 hash, registration hashes the password for known addresses too, and email is sent asynchronously.

### 5.10 Permission matrix

G guest, R resident, E executor, C controller, PA portal admin, PL platform admin. "own/other" is the city of the target resource against the actor's city. `Y` allowed, `401`, `403`.

A resident cookie on a `/staff` route is treated as no session (401). A staff cookie on a resident route gives 401.

Public endpoints, `Y` for every role and city: `/auth/providers`, `register`, `email/confirm`, `email/resend`, `login`, `password/forgot`, `password/reset`, `google`, `google/callback`, `diia` (answers 501), `GET /cities`, `GET /cities/{id}/districts`, `GET /cities/{id}/units`, `POST /staff/access-requests`, `/staff/auth/login`, `/staff/auth/password/forgot`, `/staff/auth/password/reset`. The four `/staff/auth/2fa*` endpoints need the matching challenge cookie; a session of any role does not replace it (`TOKEN_INVALID`).

| Endpoint | G | R | E own / other | C own / other | PA own / other | PL own / other |
|---|---|---|---|---|---|---|
| `POST /auth/logout`, `GET`, `PATCH`, `DELETE /me` | 401 | Y (self) | 401 / 401 | 401 / 401 | 401 / 401 | 401 / 401 |
| `POST /staff/auth/logout`, `GET`, `PATCH /staff/me` | 401 | 401 | Y (self) | Y (self) | Y (self) | Y (self) |
| `GET /staff/access-requests` | 401 | 401 | 403 / 403 | 403 / 403 | Y filtered / not listed | Y / Y |
| `POST …/decision`, executor or controller request | 401 | 401 | 403 / 403 | 403 / 403 | Y / 403 | Y / Y |
| `POST …/decision`, portal or platform admin request | 401 | 401 | 403 / 403 | 403 / 403 | 403 / 403 | Y / Y |
| `GET /staff/accounts` | 401 | 401 | 403 / 403 | 403 / 403 | Y filtered / not listed | Y / Y |
| `block`, `unblock`, `role`, `2fa-reset` on executor or controller | 401 | 401 | 403 / 403 | 403 / 403 | Y / 403 | Y / Y |
| the same on portal or platform admin | 401 | 401 | 403 / 403 | 403 / 403 | 403 / 403 | Y / Y |
| the same on own account | n/a | n/a | 403 | 403 | 403 | 403 |

A portal admin approving with a changed role or city must stay within executor or controller and own city, otherwise 403. An unknown ID is 404. "Unit" scope has no endpoint yet. A check fails if a gateway route is missing from OpenAPI or a protected operation is missing from the matrix.

### 5.11 Commands and local environment

- `pnpm staff:reset-admin-2fa -- --email <address>` (DF-31, proposed): for a platform admin only; resets 2FA, ends sessions and second-factor steps, keeps password and status, writes an audit entry. Non-zero exit with a message and no change for an unknown address or another role.
- `pnpm staff:create-admin -- --email <address> --name "<name>" --locale uk|en`: prompts for the password (reads standard input when piped). Exit code 0 on success; non-zero with a message when an active platform admin exists, the password is refused or the address has a staff account.
- Ports: gateway 3000, geo 3002, identity 3003, notification 3004, Google test double 3099, `citizen-web` 5173, `service-portal` 5174. Email stub UI 8025.
- Google test double: a separate local OpenID Connect process outside `services/`, built on `node:crypto`, that lets a tester choose the subject, email and verified flag. Plain HTTP and a non-Google issuer are allowed only in development and test entry points; `main.ts` refuses them.
- One database is made unavailable without stopping the shared PostgreSQL container: in `psql` connected to the `postgres` database inside it, run `ALTER DATABASE notification ALLOW_CONNECTIONS false` and then `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'notification'`; restore with `ALLOW_CONNECTIONS true`. The same works for `identity`.
- Test clock: a separate test entry point adds clock control; `main.ts` never imports it. `Clock` moves to a framework-free export of `service-kit`. Expiry uses `Clock`, not SQL `now()`. Clock tests run in a serial project. Redis windows use real time.

### 5.12 Configuration

| Variable | Used by |
|---|---|
| `IDENTITY_DATABASE_URL`, `IDENTITY_TEST_DATABASE_URL`, `NOTIFICATION_DATABASE_URL`, `NOTIFICATION_TEST_DATABASE_URL` | identity, notification |
| `IDENTITY_SERVICE_PORT`, `IDENTITY_SERVICE_URL`, `NOTIFICATION_SERVICE_PORT` | services, gateway |
| `REDIS_URL`, `RABBITMQ_URL`, `SMTP_URL`, `MAIL_FROM` | identity, notification |
| `ASSERTION_PRIVATE_KEY` (identity), `ASSERTION_PUBLIC_KEY` (all services) | trust |
| `IDENTITY_GATEWAY_TOKEN`, `IDENTITY_NOTIFICATION_TOKEN` | internal credentials |
| `LINK_HMAC_KEY`, `RATE_KEY_HMAC_KEY`, `TOTP_ENCRYPTION_KEY`, `TOTP_KEY_ID` | identity |
| `ALLOWED_ORIGINS`, `TRUSTED_PROXY_HOPS` | gateway |
| `CITIZEN_WEB_URL`, `SERVICE_PORTAL_URL` | links |
| `GOOGLE_ISSUER`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | identity; Google is disabled if unset; the callback never comes from `Host` |
| `STAFF_SESSION_WARNING_SECONDS` (300, shorter than the idle limit) | identity |
| `RATE_LOGIN_ACCOUNT_MAX`, `RATE_LOGIN_IP_MAX`, `RATE_LOGIN_WINDOW_SECONDS`, `RATE_EMAIL_REGISTER_MAX`, `RATE_EMAIL_RECOVERY_MAX`, `RATE_EMAIL_STAFF_RECOVERY_MAX`, `RATE_EMAIL_ACCESS_REQUEST_MAX`, `RATE_EMAIL_WINDOW_SECONDS`, `RATE_PUBLIC_IP_MAX`, `RATE_PUBLIC_IP_WINDOW_SECONDS` | identity |

Secrets are generated at random into the local `.env` for each installation and per run in CI, never committed; `.env.example` holds no usable key. Attempt limits are operational configuration, not ADM-08 product settings.

### 5.13 Dependencies (approval of this spec approves them, `app.md`)

| Need | Choice |
|---|---|
| Argon2id | Node built-in `crypto.argon2`; raise `engines.node` to `>=24.7` |
| RabbitMQ | `amqplib` 2.4.4 with `amqp-connection-manager` 5.0.1 (Node >=22) |
| Redis | `redis` 6.4.0 |
| Google OIDC | `openid-client` 6.9.1 |
| TOTP, QR | `otpauth` 9.6.0, `uqr` 0.1.3 (QR drawn in the browser) |
| Email | `nodemailer` 11.1.0 |
| Database | `drizzle-orm` 0.45.4 and `pg` as in `geo-service` |

Versions come from npm metadata; only Argon2 was executed.

### 5.14 Required fixes to existing code

| ID | Fix |
|---|---|
| C1 | `api-gateway/src/upstream.ts`: all methods, bodies, cookies, `Set-Cookie`, `Location`, `Retry-After`, redirects passed through, `501` kept. Headers are still built from an allow-list. Existing map tests pass unchanged |
| C2 | `service-kit/src/problem.ts`: never log query parameters or other request values; keep error type, code and stack locations. Fix first, with a test |
| C3 | Existing setups: `ensure-env.mjs` appends missing variables to `.env`; missing databases are created on an existing volume |
| C4 | `ProblemFilter` keeps 401, 403 and 429 codes instead of `VALIDATION_FAILED` |
| C5 | Root `db:migrate` covers identity and notification; API tests start all required services |
| C6 | `contracts` gets event schemas and the internal API, separate from the public OpenAPI, which gets security schemes and new `ProblemCode` values |
| C7 | `citizen-web/src/api.ts`: writes, CSRF header, cache reset on sign-out |
| C8 | `turbo.json`: new contract test pairs (portal and gateway, gateway and identity, notification and identity, events) |

### 5.15 Build order

1. C2, C1, C3, C4 and contracts.
2. Outbox, broker, `notification-service`.
3. Residents: identity API, Google double, `citizen-web`.
4. Staff: requests, approval, 2FA, administration, install command.
5. `service-portal`, `packages/ui` form components with stories, help articles, ARCHITECTURE updates, README link to `app.md`.

Compatibility: existing public map endpoints and contracts do not change. There is no data migration.

## 6. Non-functional requirements

| Area | Target |
|---|---|
| Language (NFR-01) | Every screen and email of this step in `uk` and `en`, default `uk`, no hard-coded text |
| Small screens (NFR-02) | At 360 px width no horizontal scrolling or clipped control |
| Accessibility (NFR-03) | WCAG 2.2 AA: no axe A or AA violation on any new story; every flow completes by keyboard; errors are announced and tied to fields; paste allowed in password and code fields. Exception: WCAG 2.2.1 for the 12-hour limit (DF-33) |
| Security | Controls of 5.6 to 5.9; no password, token, TOTP secret, recovery code or email address in logs or events |
| Reliability (NFR-06 spirit) | Email or broker outage does not fail a user action; public map works when identity is down |
| Observability | Every service has `/health/live` and `/health/ready`; `correlationId` passes through HTTP, events and logs |

| Area | Target |
|---|---|
| Performance (NFR-04) | p95 under 500 ms locally for `GET /me`, `GET /staff/me`, `GET /staff/access-requests`, `GET /staff/accounts` |

NFR-05 is not part of this step's scope.

Waivers (no acceptance criterion):

| Item | Reason |
|---|---|
| Timing difference between known and unknown addresses | Not reliably decidable as pass or fail on a shared local machine. Assigned to the security pass, which compares medians and reports a difference above 50 ms as a finding |
| TOTP and signing key rotation | No production deployment in this step. The TOTP secret already carries a key ID; rotation is designed with deployment |
| Test and CI reports free of personal data and secrets | Not product behaviour. Assigned to the security pass |
| Retention of rejected access requests, consent text | Open in `docs/app-core/README.md`; before launch |

## 7. Open items

None. DF-31 and DF-32 are proposals that need human confirmation at approval.

## 8. As built

Accepted by the human on 2026-12-24, with Change 1 (`change-1.md`). Built as specified; tests per criterion are in `traceability.md`. Worth knowing:

- An ended or unconfirmed account loses its session at the next request, because the gateway asks `identity-service` every time.
- The idle time of a staff session counts from the last request that needs the session. Returning to a portal tab sends one, so it extends the session.
- An unconfirmed account shares the attempt counter with its confirmation link: five refused sign-ins also block the link for up to 15 minutes from the same address.
- Google is a local stand-in until real credentials exist.
- Open points: `reviews/acceptance.stage1-sign-in.md`.
