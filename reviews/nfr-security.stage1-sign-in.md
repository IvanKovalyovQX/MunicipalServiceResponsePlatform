# NFR security pass: stage1-sign-in

**Verdict: ACCEPTED, 0 blockers.** 3 non-blocking findings (2 Low, 1 Info). Some parts were not run, see the last section; in particular the leak check under forced failures (part of AC-NFR-09 / AC-NFR-13) is not proven by this pass.

## Scope

Uncommitted working tree on `main`; acceptance copy "c" on localhost (plus this machine's LAN address for the bind check). Test clock entry point, local Google stand-in, default limits except the raised per-IP public-form limit. Black-box HTTP probes, read-only database and Redis queries, targeted source reading, `pnpm audit`. Scripts: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/security/`.

## AC-NFR results

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-06 cookies | PASS | Resident, staff, challenge and OAuth cookies: `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`; resident and staff names differ. |
| AC-NFR-07 CSRF | PASS | Missing header, foreign, empty and `null` origin give 403 `CSRF_REJECTED` for account deletion, logout, sign-in and staff block; nothing changed. |
| AC-NFR-08 bypass | PASS | Invented identity headers and assertions give 401 at gateway and identity port, on localhost and LAN address; `/internal/*` is 401 direct without credential and 404 (or 400) through the gateway, including dot and encoded paths. |
| AC-NFR-09 logs | NOT RUN (forced-error part) | All copy-c logs after the flows: no test email, test password, link token, cookie, TOTP URI or password hash. Making the identity database unavailable was not allowed here. |
| AC-NFR-13 (leak part) | NOT RUN (dead-letter part) | `outbox` (424 rows) and notification `delivery` (406 rows): no email or link; Redis (1524 keys): no email in key names. Stopping notification-service, DLQ and Redis values not checked. |

## Focus points (risk.md 2.1)

| # | Result | Evidence |
|---|---|---|
| 1 Gateway bypass | PASS | With the valid service credential: missing, unsigned, tampered, wrong-audience and expired (61 s) assertions all 401; resident assertion on a staff route 401. Notification service, test clock and Google stand-in are not reachable on the LAN address. |
| 2 Permission matrix | PASS | PA-A on EX-B, PA-B, PA-A2, PL and self: block, unblock, role, 2FA reset all 403; grants of admin roles and of city B 403; city B request decision 403; unit of city B refused (400); no city B rows in PA-A lists. EX-A and CO-A: 403 on all 7 approver operations. |
| 3 2FA | PASS | Challenge is not a session; setup restart for an enrolled account with password only `TOKEN_INVALID`; one recovery code in 10 parallel requests and one TOTP code in 4 parallel requests succeed once; 5 attempts per challenge, then 429. |
| 4 Revocation | PASS | Role demotion, block, 2FA reset and account deletion take effect on the next request; block and 2FA reset end pending challenges; block and deletion kill unused links; blocked staff get no recovery email and cannot sign in; unblock does not revive old sessions. Revocation by password change was checked in code only. |
| 5 One-time links | PASS | Single use under 5 parallel requests (confirm, resident reset); expiry after 24 h, 1 h, 72 h; new link cancels old; tampered and wrong-kind or wrong-account-type tokens refused; no link creates a session; token in fragment; forged `Host` and `X-Forwarded-Host` do not change the link base. |
| 6 Account linking | PASS | PKCE S256, `state`, `nonce` sent; replayed, cookie-less and wrong-state callbacks fail; unverified Google email refused; pre-registration takeover removes the attacker's password and link; case and space variants give one account. ID token signature and nonce mismatch were not forged (library `openid-client`, by code). |
| 7 Enumeration | PASS | 30 interleaved samples (24 for register and access request). Median spread: sign-in 0.3 ms, staff sign-in 0.3 ms, forgot 1.7 ms, staff forgot 1.3 ms, resend 1.8 ms, register 1.2 ms, access request 0.4 ms. Same status, code, title and header names. See note below. |
| 8 Sessions and CSRF | PASS | Random session ID issued at each sign-in (by code, `createSession`); raw cookie value absent from `session`; staff idle 29 min OK, 31 min 401; absolute end at 12 h; cross-type and renamed cookies 401; authenticated responses `no-store`. |
| 9 Abuse | PASS | 20 parallel wrong sign-ins: exactly 5 x 401, 15 x 429; per-IP 20 then 429; extra `X-Forwarded-For` hop and client-sent `x-msrp-client-ip` do not reset; per-email 3 then 429 on register, both recoveries and access request; 20 kB body 413, 5000-char password 400. |
| 10 Leaks | NOT RUN (partly) | Normal and refused flows clean (see AC-NFR-09/13 rows); TOTP secrets not stored in plain form; password hashes all Argon2id. No forced database, SMTP, broker or OIDC outage; RabbitMQ messages, DLQ, Redis values and CI report not searched. |
| 11 Secrets and test doubles | PASS | Session-related keys and service credentials in `.env.example` are generated placeholders; `pnpm --filter identity-service start` with the local issuer exits 1 (only the real Google issuer with HTTPS callback); `main.ts` uses the system clock. Committed defaults exist only for local PostgreSQL and RabbitMQ (and the key ID, not a secret). |
| 12 Injection and redirect | PASS | 11 `returnTo` forms (`//`, backslash, encoded, `javascript:`, absolute, tab, dot segments) stay on the application; name with CR/LF refused; script in rejection reason is escaped in the HTML email, no injected recipient; no `dangerouslySetInnerHTML` found. Portal rendering of a markup name was not opened in a browser. |
| 13 Dependencies | PASS | `pnpm audit --prod`: no known vulnerabilities. |

Note on point 7: an address whose per-email limit is used up answers 429, known or not; this is the same for all addresses by design and was excluded by using fresh accounts in the register timing rerun.

## Findings (none blocking)

### SEC-1 (Low): no security response headers
- Reproduce: `curl -sI http://localhost:4700/api/v1/auth/providers`.
- Evidence: no `X-Content-Type-Options`, `Content-Security-Policy` (`frame-ancestors`), `Referrer-Policy` or HSTS; no code in `apps/`, `services/`, `packages/`, `infra/` sets them. The web applications here are served by the test harness, and the repository has no production web host.
- Not required by an AC-NFR criterion.
- Fix: set `nosniff` and `Referrer-Policy` in api-gateway; when the hosting of `citizen-web` and `service-portal` is defined, add CSP with `frame-ancestors 'none'` and HSTS there.

### SEC-2 (Low): moderate advisories in development dependencies
- Reproduce: `pnpm audit`.
- Evidence: 7 moderate (`uuid`, `glob`, `minimatch`), all through Storybook tooling in `apps/citizen-web` and `packages/ui`; none in production dependencies.
- Fix: update the Storybook test-runner and docgen plugin, or add overrides, when convenient.

### SEC-3 (Info): services listen on all interfaces
- Evidence: gateway, identity-service and geo-service answer on the LAN address. Identity routes and `/internal/*` still require the service credential (401 verified); geo data is public.
- Fix: in deployment, keep service ports on a private network or make the bind address configurable.

## Not covered
- Forced database, SMTP, broker and OIDC failures (not allowed in this copy; covered separately), and therefore the leak search after them; DLQ and RabbitMQ message content; Redis values; CI report.
- Forged Google ID tokens; concurrent admin decisions and mutual block; Google sign-in cancel path; revocation by password change at run time.
- No scanner (ZAP or SAST) run. The 15-minute box was used for the focus list.

Test data (accounts, requests, blocked test staff) remains in copy "c"; the test clock was reset.
