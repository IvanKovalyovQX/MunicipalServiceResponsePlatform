# BA technical review: stage1-sign-in

**Verdict:** MINOR QUESTIONS (3 decisions). **Tier:** critical (authentication, personal data, new public contract). Feasible within the approved architecture; nothing needs a redesign.

## 1. Inputs reviewed

- `reviews/pipeline.stage1-sign-in.md`; `docs/app-core/` REQUIREMENTS, ARCHITECTURE, TESTING, README, app.md.
- Code: `services/api-gateway`, `services/geo-service`, `services/complaint-service/src/domain`, `packages/{service-kit,contracts,i18n,config}`, `packages/ui` configuration, `apps/citizen-web`, `infra/compose`, `scripts`, `tests/api`, `.github/workflows`, `turbo.json`.
- `docs/PROJECT-SPECIFICATION.md` does not exist. The code is the only baseline for current behaviour.
- Checks run: native Argon2id on the local Node 26.4.0; the text of a Drizzle query error; public npm metadata for candidate packages (package names only were sent).
- Not inspected or run: `tools/osm-import` internals, map rendering, the existing test suites, the Compose stack (not running), candidate packages in this workspace.

## 2. Requirement to implementation map

Everything in scope is NOT IMPLEMENTED unless noted. There is no identity, session, event, email or Redis code in the repository.

| Requirement | Code touched | Note |
|---|---|---|
| AUTH-01, 02, 03, 06 | new `identity-service`; gateway `upstream.ts`; `contracts`; `citizen-web` | Endpoints missing in ARCHITECTURE 8 (section 3.2) |
| AUTH-04 | same | `501` cannot pass the gateway today (C1) |
| AUTH-05 | `citizen-web` router (`main.tsx`) | PARTIAL in this step: there is no object page and no "Submit a complaint" button. Build a safe `returnTo`; test it on the district page; finish with complaints |
| STF-01, 03; ROLE-03 | identity, geo (city check) | Unit source missing: D1 |
| STF-02, 04, 05 | identity, a staff UI | No `apps/service-portal`: D2 |
| STF-06 | identity, outbox | PARTIAL: sessions end now. Returning complaints needs the complaint-service runtime, which is only a domain model today; `release` by `SYSTEM` is already allowed in `transitions.ts`. This step publishes `staff.blocked.v1` |
| STF-08 | identity CLI | Follows the `migrate-cli.ts` pattern |
| ROLE-01, 02, 04 | gateway, `service-kit`, identity | Matrix covers only endpoints that exist in this step |
| PRV-07 (identity part) | identity | Publishes `citizen.deleted.v1`; unlinking complaints (API-20) comes later |
| NOT-05 to 08 | new `notification-service` | `staff` has no `locale` column, needed by NOT-08 |
| NFR-01 to 03 | `i18n`, `ui`, applications | `packages/ui` has no form components; add them with stories. Storybook already picks up `apps/*` |

## 3. Feasibility and design

### 3.1 Session, CSRF and trust between services (technical defaults)

1. **Session:** 256-bit random cookie value; the database stores only its SHA-256 hash. ARCHITECTURE's `session.id` must not be the cookie value itself.
2. **Cookies:** different names for resident and staff, `__Host-` prefix, `HttpOnly; Secure; SameSite=Lax; Path=/`. Different names are required because cookies are shared between ports on `localhost`. `/staff` and `/admin` routes read only the staff cookie; all others read only the resident cookie.
3. **CSRF:** for unsafe methods the gateway requires an allow-listed `Origin` and a custom header; no CORS. Compare with a configured list, not with `Host`: the Vite proxy shorthand in `vite.config.ts` sets `changeOrigin: true`. This also covers login CSRF. API tests must send both headers.
4. **Session check:** on protected routes the gateway asks identity-service on every request, with no cache, so blocking takes effect at once (STF-06). Public map routes skip the check and keep working if identity is down.
5. **Trust:** identity-service returns a signed assertion (Ed25519, about 60 seconds, audience, account ID and type, role assignments with city and units). The gateway forwards it; every service verifies it with the public key and then checks role, city and unit. Plain `X-User` headers are not enough: `app.listen(port)` binds every interface, so services can be reached without the gateway.
6. **Spoofing:** `HttpUpstream` builds headers from scratch, so client headers do not leak through today. Keep that property when it is extended, and test it.
7. **Internal endpoints** (session check, email address by ID): under `/internal`, never routed by the gateway, and requiring a separate credential for each calling service.
8. **2FA:** a correct password gives only a short-lived challenge that opens the 2FA setup and verification endpoints. The staff session exists only after TOTP succeeds. A used TOTP step is not accepted again. The secret uses AES-256-GCM with a key ID.

### 3.2 Missing endpoints

| Area | Add to ARCHITECTURE 8 |
|---|---|
| Resident | `POST /auth/email/confirm`, `/auth/email/resend`, `/auth/password/forgot`, `/auth/password/reset`; `GET /me`; `PATCH /me` (language) |
| Staff sign-in | `POST /staff/auth/2fa/setup`, `/staff/auth/2fa/confirm` (returns recovery codes), `/staff/auth/logout`, `/staff/auth/password/forgot`, `/staff/auth/password/reset`; `GET /staff/me`; `PATCH /staff/me` (language) |
| Staff administration | `GET /staff/access-requests`; staff list, block, unblock, role change, 2FA reset (D3) |
| Form data | `GET /cities/{id}/units` (D1) |
| Error codes | At least `UNAUTHENTICATED`, `FORBIDDEN`, `CSRF_REJECTED`, `INVALID_CREDENTIALS`, `RATE_LIMITED`, `TOKEN_INVALID`, `NOT_IMPLEMENTED`, `CONFLICT` |

### 3.3 Events and delivery of one-time links

- ARCHITECTURE 9 has no events for confirmation, recovery or password setup. Add `identity.email-requested.v1` with `{ emailRequestId, kind }`. `staff.access-decided.v1` carries the request ID: a refused applicant has no staff account.
- **Token delivery (default):** the event carries only the ID. At sending time notification-service calls the internal identity endpoint and receives the address, language and link. The token is derived as an HMAC of the request ID, so every retry produces the same link and no plaintext token is stored. It is single-use and expires. Neither service logs that response.
- **Links:** the token goes in the URL fragment, and the page sends it by `POST`. This keeps it out of access logs, and email scanners that open links do not consume it. `correlationMiddleware` logs the path, so a token must never be in a path.
- **NOT-06** forbids "sign-in tokens" in links, while AUTH-02 and AUTH-03 need one-time links. Default: these links never create a session.
- **Outbox:** relay with `FOR UPDATE SKIP LOCKED`, publisher confirms, durable topic exchange, quorum queues, dead-letter queue.
- **Email retries:** notification-service stores a delivery row unique by `eventId` and retries from its own database, so a long outage does not exhaust broker redeliveries. SMTP cannot give exactly-once: a crash between SMTP acceptance and commit can still send a second copy. Record this limit in the spec for NOT-07.
- `staff.blocked.v1` and `citizen.deleted.v1` have no consumer yet, so the broker drops them. This is harmless while no complaints exist. The complaint step must declare its queue before it accepts complaints.

### 3.4 Data missing in ARCHITECTURE 5

- identity: `staff.locale`, `access_request.locale`, recovery code hashes, one-time requests, last used TOTP step, `outbox`, append-only log of role and block changes.
- notification: its own database (`processed_event`, delivery rows). ARCHITECTURE has no data section for it.
- City IDs are checked against geo-service over HTTP. Add this pair to the diagram and the contract list.

### 3.5 Test clock

- Services run from source with `tsx`; there is no production build. "Not included in the production build" (TESTING 4) must therefore be structural: a separate test entry point adds the clock control, and `main.ts` never imports it. An environment flag is not enough.
- A shifted clock affects the whole service, while `playwright.config.ts` uses `fullyParallel`. Run clock tests in a separate serial project.
- Expiry must use `Clock`, not SQL `now()`. Redis expiry uses real time, so test rate-limit windows below the API level.
- `Clock` lives in `complaint-service/src/domain/settings.ts`. Move the type to a framework-free export of `service-kit`. Lint forbids `new Date()` only in `domain/`, so application code needs review attention.

### 3.6 Google test double

- A small local OpenID Connect server, used by `pnpm dev` and API tests, so that state, nonce, PKCE and ID-token validation run for real. It is a separate process outside `services/`.
- `openid-client` rejects plain HTTP unless explicitly allowed. That permission and any non-Google issuer belong only in the development and test entry points; `main.ts` refuses them.
- The callback URL comes from configuration, never from `Host`.

### 3.7 Permission matrix

- Mark each OpenAPI operation as public, resident or staff with allowed roles. One check fails if a gateway route is missing from OpenAPI or a protected operation is missing from the matrix. The gateway already lists routes explicitly, which makes this practical.
- Nothing exists today: OpenAPI has no security schemes.

### 3.8 Rate limits

- Redis is in Compose but unused. Default limits: 5 failed sign-ins per account and IP in 15 minutes, 20 per IP; 5 TOTP attempts per challenge; 3 emails per address per hour. Return `429` with `Retry-After`. Throttle, never lock an account permanently.
- These are operational configuration, not product settings (ADM-08 does not list them), so catalog-service is not needed.
- If Redis is down, sign-in returns `503`; the public map is unaffected.
- Client IP: Express `trust proxy` is off and the Vite proxy adds no forwarding header, so all local users share one IP. Make trusted proxy hops configurable, and raise the per-IP limit in the test entry point.

### 3.9 Dependencies

| Need | Recommendation | Finding |
|---|---|---|
| Argon2id | Node built-in `crypto.argon2` | Ran on 26.4.0: 19 MiB, 2 passes, about 13 ms. Types are present. Needs Node 24.7+; `engines` says `>=24`, so raise it |
| RabbitMQ | `amqplib` 2.4.4 | Node >=18, own types. Reconnection must be written, or use `amqp-connection-manager` 5.0.1 (Node >=22) |
| Redis | `redis` 6.4.0 | Node >=20 |
| Google | `openid-client` 6.9.1 | No engine limit declared |
| TOTP and QR | `otpauth` 9.6.0, `uqr` 0.1.3 | No engine limit declared. Draw the QR code in the browser |
| Email | `nodemailer` 11.1.0 | Node >=20, ships its own types |
| Database | `drizzle-orm` 0.45.4, already used | See C2 |

These versions come from npm metadata; only Argon2 was executed. `tsx` does not emit decorator metadata, so validation that relies on it (`class-validator` DTOs) will not work. Keep explicit parsing, as in `pagination.ts`. `app.md` requires approval of major dependencies: include this table in the plan approval.

## 4. Conflicts with the current code

| ID | Severity | Conflict | Evidence |
|---|---|---|---|
| C1 | HIGH | The gateway can only send `GET`. It drops bodies and cookies, rejects redirects, loses `Set-Cookie`, `Location` and `Retry-After`, and turns `501` into `502` | `services/api-gateway/src/upstream.ts` |
| C2 | HIGH | A failed database query writes its parameters to the log: email addresses and password hashes. Breaks invariant 8. Reproduced: the error text contains `params: person@example.test`, and `ProblemFilter` logs `error.stack` for every 500 | `packages/service-kit/src/problem.ts` |
| C3 | HIGH | An existing local setup breaks. New databases are created only on an empty volume, and `.env` is copied only if missing, so new variables are absent and `requireEnv` stops the services. An `msrp_postgres` volume exists on this machine | `infra/compose/postgres-init.sql`, `scripts/ensure-env.mjs` |
| C4 | MEDIUM | `ProblemFilter` turns every framework 4xx except 404 into `VALIDATION_FAILED`, including 401, 403 and 429 | `packages/service-kit/src/problem.ts` |
| C5 | MEDIUM | Root `db:migrate` covers geo-service only; API tests start only geo-service and the gateway | `package.json`, `tests/api/playwright.config.ts` |
| C6 | MEDIUM | `contracts` has no place for event schemas or the internal API. Internal endpoints must not enter the public OpenAPI file | `packages/contracts` |
| C7 | MEDIUM | `ApiClient` supports only paged `GET`; it needs writes, the CSRF header, and a cache reset on sign-out | `apps/citizen-web/src/api.ts` |
| C8 | LOW | Contract tests run in an order fixed in `turbo.json`; the new pairs must be added | `turbo.json` |

## 5. Documentation and code drift

| Topic | Correct side |
|---|---|
| Endpoints, events and tables listed in 3.2 to 3.4 are missing from ARCHITECTURE | REQUIREMENTS wins; update ARCHITECTURE in this step |
| TESTING requires Pact Broker and `can-i-deploy`; the code uses local pact files | Code, for now. Not part of this step |
| TESTING has no API scenarios for AUTH-01 to 06; only API-15 and API-20 touch this step | Add scenarios in the test plan |
| `packages/service-kit` is absent from ARCHITECTURE 4 | Code |
| `docs/app-core/README.md` links to `CLAUDE.md`; the file is `app.md` | Code |
| `.claude/CLAUDE.md` describes a `playwright/` and `lib/` layout that does not exist | Code |

## 6. Main risks

1. **Account takeover by pre-registration.** Someone registers another person's email with a password, and the owner later uses Google. Default: a verified Google sign-in discards the unconfirmed account with its password and sessions, then creates a clean one. Google accounts with an unverified email are refused.
2. **Personal data in logs** (C2). Fix before identity-service stores data, with a test.
3. **Gateway rewrite** (C1) touches working map routes. Keep the current unit, contract and API tests unchanged as the regression gate.
4. **Bypassing the gateway or 2FA.** Needs negative tests: missing, forged, expired and wrong-audience assertions; a challenge used as a session.
5. **Size.** Two services, messaging, a possible new application and a test provider form one large diff. Recommended order: C1 to C4 and contracts; events and email; residents; staff; screens.

## 7. Decisions needed

**D1. Where do units come from before catalog-service exists?** STF-01, STF-03 and ROLE-03 need them, but the catalog is out of scope.
- A. A temporary list inside identity-service: the five departments of REQUIREMENTS 7.3 for each district, with permanent IDs that catalog-service later takes over. The public contract does not change later.
- B. Approve executors now without units and assign units after the catalog step. Less work, but STF-01, STF-03 and ROLE-03 stay incomplete.
- C. Build a minimal catalog-service now. No temporary code, but the approved scope grows.
- **Recommended: A.**

**D2. Is `service-portal` created in this step?** The application does not exist and is not among the approved "new parts", yet the staff form, 2FA setup and approvals need screens.
- A. Yes, with only these screens: access request, sign-in, 2FA, request approval and staff blocking. The platform admin uses them too until `admin-panel` exists.
- B. No, API only. Faster, but staff cannot use anything, and NFR-01 to 03 are unverified for staff.
- **Recommended: A.**

**D3. Who can block staff, change their roles and reset lost 2FA?** The role table defines approval only.
- A. Whoever can approve that role: the portal admin for executors and controllers in their city, the platform admin for everyone. Nobody can act on their own account, and the last platform admin cannot be blocked.
- B. The platform admin only. Stricter, but every city depends on one role for urgent blocks.
- **Recommended: A.**

### Defaults (no answer needed; recorded for the plan approval)

- After approval, staff set a password through a one-time emailed link: the STF-01 form has no password field.
- Residents can sign in before confirming their email but cannot submit complaints (AUTH-02).
- Registration, like recovery, answers identically for known and unknown emails. A known address receives an "account already exists" email.
- Staff can also recover a password by email; 2FA is still required afterwards. A password change ends all sessions.
- Session length: residents 30 days; staff 12 hours, or 30 minutes idle. Confirmation link 24 hours, recovery link 1 hour. Password: at least 12 characters.
- Account deletion requires a recent sign-in and erases the email, password hash, Google link and sessions. Only the ID and deletion time remain.
- The first-admin command reads the password from a prompt, never from arguments, and refuses to run if a platform admin exists.
- An account can hold several role assignments; permissions add up.

## 8. Lower-priority notes

- README lists consent text and retention periods as open before launch. Registration collects personal data, so launch stays blocked on them; development does not.
- DOC-05 and the definition of done require help articles, but the pipeline scope does not mention them. Default: write uk and en articles for the staff screens in `docs/help`.
- Later endpoints used by both residents and staff (`/media`, `/complaints/{id}`) need a rule for which cookie applies. Settle it in the media and complaints steps.
- Not verified: `Secure` cookies on `http://localhost` in Safari and in Playwright's request client. Check early; local HTTPS is the fallback.
- API tests can read emails through the existing Mailpit HTTP interface.

## 9. Readiness

**MINOR QUESTIONS.** The spec can be written once D1 to D3 are answered. No conflict requires changing a requirement.
