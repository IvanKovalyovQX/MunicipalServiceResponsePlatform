# Risk triage: stage1-sign-in

**Tier:** critical. Written before the spec and the acceptance criteria existed; based on the pipeline log, the reconciliation, both BA reviews, `docs/app-core/` and the code. Re-check section 3 against the criteria before approval.

References: "tech C1-C4, 3.x" = `reviews/ba-technical.stage1-sign-in.md`; "D1-D4" = `reviews/reconcile.stage1-sign-in.md`.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | Sign-in, 2FA, sessions, role/city/unit checks, approval and blocking (AUTH-*, STF-*, ROLE-*, D4) |
| `pii` | yes | Names, work and resident emails, password hashes, TOTP secrets; a failed query already logs parameters (`packages/service-kit/src/problem.ts`, tech C2) |
| `money` | no | No billing, payments or paid entitlements in scope |
| `data-integrity` | yes | New databases, outbox, single-use tokens, concurrent decisions, account erasure (PRV-07; tech 3.3, 3.4) |
| `external-input` | yes | Unauthenticated forms, Google ID token and callback, `returnTo`, free-text names and rejection reason |
| `perf` | yes | Session check on every protected request, Argon2 on unauthenticated endpoints, new staff and request lists (tech 3.1, 3.8) |
| `ui` | yes | New `service-portal`, new account screens in `citizen-web`, emails (D1; NFR-01 to 03) |
| `public-contract` | yes | Gateway gains write methods, cookies, new error codes and events; OpenAPI changes (tech 3.2, C1, C4) |

## 2. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, pii, external-input | 2.1 |
| performance | yes | perf | 2.2 (bounded; no load test of the whole platform) |
| accessibility | yes | ui | 2.3 |

### 2.1 Security

Run on a local stack only.

1. **Gateway bypass:** call every service port directly, and from a non-loopback address (`app.listen(port)` binds all interfaces). Missing, forged, expired, wrong-audience and unsigned assertions and client `X-User`-style headers are refused. `/internal/*` is unreachable through the gateway (also with encoded or `..` paths) and needs the caller's own credential.
2. **Permission matrix:** every role x protected operation x own and other city. A portal admin cannot read or decide another city's request by ID, grant an admin role, send units of another city, or act on themselves (D4).
3. **2FA:** the challenge is not a session; no staff access before TOTP and saved recovery codes; a TOTP step or recovery code used twice in parallel succeeds once; 2FA setup cannot be restarted for an enrolled account with the password alone.
4. **Revocation:** block, role change, 2FA reset, password change and account deletion take effect on the next request and also kill pending challenges and unused one-time links. A blocked staff member cannot recover back in.
5. **One-time links:** single use under parallel requests; expiry 24 h, 1 h, 72 h; a new link cancels the old; a link never creates a session; a link of one kind or account type fails for another; token only in the URL fragment; base URL from configuration, not `Host`.
6. **Account linking:** pre-registration takeover (AUTH-06), unverified Google email, replayed or missing `state`, `nonce`, PKCE; identity keyed by Google `sub`; email case and whitespace variants do not create a second account.
7. **Enumeration:** registration, sign-in, recovery, resend and access request give the same status, body, headers and comparable timing for known, unknown, unconfirmed, blocked and Google-only emails.
8. **Sessions and CSRF:** cookie flags and prefix; new ID after sign-in; only the hash stored; staff idle 30 min and absolute 12 h; unsafe methods without an allowed `Origin` and the custom header are refused; a resident cookie never works on staff routes and vice versa; authenticated responses are `no-store`.
9. **Abuse:** limits per account+IP, per IP, per TOTP challenge and per email address; client-sent `X-Forwarded-For` does not reset them; the public access-request form is limited too; oversized passwords and bodies are refused before hashing.
10. **Leaks:** after a run that includes forced database, SMTP, broker and OIDC failures, search service logs, RabbitMQ and dead-letter messages, `outbox`, Redis keys and the CI report for test emails, passwords, tokens, cookies and TOTP secrets.
11. **Secrets and test doubles:** session, HMAC, signing, TOTP and service credentials have no usable committed default outside local development; production entry points refuse the test clock, a non-Google issuer and HTTP OIDC.
12. **Injection and redirect:** `returnTo` rejects `//host`, backslashes, encoded and `javascript:` forms; names with markup or CR/LF are inert in emails (body and headers) and in the portal.
13. **Dependencies:** `pnpm audit` for the new packages.

### 2.2 Performance

1. NFR-04 (p95 under 500 ms) for public map reads before and after the gateway change, and for `GET /me`, `GET /staff/me` and the staff lists.
2. Parallel sign-ins and registrations (unknown emails included): Argon2 memory and thread use must not stall health checks or session checks; rate limiting runs before hashing.
3. Request and staff lists are paginated, with no query per row; session lookup is indexed.
4. Email or broker outage: requests stay fast, the outbox drains after recovery without duplicate emails (NOT-07), and retries do not spin.

### 2.3 Accessibility

WCAG 2.2 AA in `uk` and `en`, at 360 and 1280 px, in `citizen-web` and `service-portal`.

1. axe on stories of every new form and block, including error, loading, empty and success states.
2. Keyboard only: register, sign in, 2FA setup, approve, reject, block, delete account; dialog focus is trapped and returned.
3. Labels and `autocomplete` (`email`, `current-password`, `new-password`, `one-time-code`); paste and password managers work (SC 3.3.8); errors are linked to fields and announced.
4. 2FA setup offers the secret as copyable text beside the QR code; recovery codes can be selected and saved.
5. Session expiry (staff idle 30 min) is explained and does not silently lose a half-filled approval (judge whether SC 2.2.1 applies).
6. Emails: language per NOT-08, meaningful link text, readable as plain text. Manual screen reader check of sign-in and 2FA.

## 3. Missing NFR criteria

No `AC-NFR-*` criteria exist yet, so none of these is covered. Each needs a criterion or an explicit waiver before the human gate (SPEC-ISSUE candidates).

1. No passwords, tokens, emails or secrets in logs, events, queues or reports, failure paths included.
2. Direct calls to services without a valid assertion are refused.
3. Revocation takes effect on the next request and covers links and challenges.
4. Neutral responses, including a timing tolerance.
5. Numeric rate limits, `Retry-After`, and behaviour when Redis is down.
6. Dependency failure: the public map works when identity, Redis, RabbitMQ or email is down (NFR-06 covers only complaints).
7. An existing local setup upgrades without deleting volumes (section 4).
8. NFR-04 for session-checked requests.
9. Secret management: how local and CI keys are generated; TOTP and signing key rotation by key ID.
10. Audit record of approve, reject, block, unblock, role change and 2FA reset: who, whom, when, no email.
11. Erasure (PRV-07) covers one-time requests, notification delivery rows and Redis keys, not only the account row.
12. Retention of rejected access requests and consent text (both still open before launch).

## 4. Regression watch

| Existing behaviour | How it can break | Guard |
|---|---|---|
| Public `GET /cities`, `/districts` | Proxy rewrite changes query forwarding, status or content type; session or CSRF checks applied to public routes; `501` pass-through weakens the 5xx to 502 mapping elsewhere; new `GET /cities/{id}/units` goes to the wrong upstream | Existing unit, Pact and `tests/api/src/map.spec.ts` stay unchanged and pass |
| Map screen in `citizen-web` | A failing or `401` `GET /me` blocks or retries the whole page; header change overflows at 360 px | Storybook run; map usable with identity stopped |
| Error format | `ProblemFilter` change alters 400/404 codes (tech C4) | Existing contract tests |
| Local setup | `postgres-init.sql` runs only on an empty volume and `.env` is copied only when missing, so services fail to start (tech C3) | Upgrade test from the current `.env` and volume, without deleting volumes |
| Node | Built-in Argon2 needs 24.7+, `engines` says `>=24` | Raise `engines`; CI uses 26 |
| CI `api` job | Only geo is migrated and only geo and gateway are started; new variables, databases, OIDC double; 20 min limit | Clean-runner run of the `ci.yml` steps |
| API tests locally | `reuseExistingServer` can pick up a `pnpm dev` service without the test clock or raised limits; the first-admin command and rate limits depend on leftover data | Isolated test databases and Redis namespace; test entry points verified at start |
| Pact order | New pairs missing from the fixed order in `turbo.json` | `pnpm test:contract` from a clean checkout |

## 5. Exploratory charters

1. Explore sign-in with two tabs and both applications on `localhost` with one email registered as resident and staff, using back, refresh and sign-out, to discover cookie mix-ups, stale cached data after sign-out and confusing states.
2. Explore the staff lifecycle with two approvers in two browsers (approve, reject, change units, block, reset 2FA, acting while the other has the page open) to discover lost decisions, privilege left behind and lockout with no way back.
3. Explore email links with an old message, a repeated "Send again", a link opened on another device or in the other language, and Mailpit stopped then restarted, to discover dead ends, wrong-language or duplicate emails and links that act twice.
4. Explore an upgrade of an existing local setup (`pnpm env:start`), then stop identity, Redis and RabbitMQ one at a time, to discover startup failures, a broken public map and requests that hang or lose events.
5. Explore 2FA with a real authenticator app on a phone, a skewed device clock, an abandoned setup and the last recovery code, to discover problems the test double and test clock hide.
