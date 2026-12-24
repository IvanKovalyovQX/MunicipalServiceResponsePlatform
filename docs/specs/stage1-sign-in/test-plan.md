# Test plan: stage1-sign-in

Tier: critical. Inputs: `acceptance-criteria.md` (103 criteria: AC-01 to AC-89, AC-NFR-01 to AC-NFR-14), `spec.md`, `risk.md`, `docs/app-core/TESTING.md`, `REQUIREMENTS.md`. Planned only: nothing here has been run.

Approval note: AC-80 and AC-81 depend on proposed DF-31; AC-03 and AC-86 on proposed DF-32. If either is rejected, those rows change.

## 1. Layer map

Each AC appears once, at the layer that carries its proof. "Split:" marks a criterion with a second behaviour proved elsewhere.

Location keys (all planned unless marked "exists"):

| Key | Path | What it runs against |
|---|---|---|
| `U-ID` | `services/identity-service/src/domain/` | Nothing external; fake `Clock` |
| `U-SP` | `apps/service-portal/src/` | Nothing external; the clock of the browser is faked |
| `I-ID` | `services/identity-service/test/integration/` | In-process identity app, real PostgreSQL, Redis, RabbitMQ; fake `Clock`, geo client and OIDC stubbed unless stated |
| `I-NOT` | `services/notification-service/test/integration/` | Real PostgreSQL, RabbitMQ, Mailpit; identity internal API stubbed |
| `I-GW` | `services/api-gateway/test/integration/` | Gateway with real or deliberately closed upstreams |
| `API` | `tests/api/src/` | Full stack through the gateway, test entry points |
| `SB` | `apps/*/src/**/*.stories.tsx`, `packages/ui/src/` | Built Storybook, axe, 360 and 1280 px, `uk` and `en` |
| `E2E` | `tests/e2e/src/` | Real browser, full stack |

### Resident registration, confirmation, sign-in, recovery

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-01 | Register, no session, `uk` email within 1 min | api | Needs the whole delivery chain and Mailpit | `API/resident.spec.ts` |
| AC-02 | Password length and common-list table | unit | Boundary table (11, 12, 128, 129, code points). Split: error at the field keeps the email, `SB` | `U-ID/password-policy.spec.ts`; `SB` register form |
| AC-03 | Opening confirms nothing; password confirms | api | Observed through `GET /me` with a real cookie | `API/resident.spec.ts` |
| AC-04 | 24 h boundary, single use | unit | Exact instant, 1 ms each side, with fake `Clock` | `U-ID/one-time-link.spec.ts` |
| AC-05 | New link cancels the old | integration | Persisted cancellation | `I-ID/links.spec.ts` |
| AC-06 | Unconfirmed account answers like a wrong password | integration | Same answers, attempt counter and no session row. Split: refusal over the public API, `API`; message with its link, `SB` | `I-ID/registration.spec.ts`; `API/resident.spec.ts`; `SB` sign-in |
| AC-07 | Re-register confirmed address | integration | Neutral response plus email request and hashes in the database | `I-ID/registration.spec.ts` |
| AC-08 | Re-register unconfirmed address | integration | Password replaced and links revoked in one transaction | `I-ID/registration.spec.ts` |
| AC-09 | Same `INVALID_CREDENTIALS` | api | Public error contract | `API/resident.spec.ts` |
| AC-10 | 30-day session | unit | Time boundary | `U-ID/session-policy.spec.ts` |
| AC-11 | Replayed cookie after sign-out is 401 | api | Revocation is proved only through gateway introspection | `API/resident.spec.ts` |
| AC-86 | Confirm attempt limit, link survives; recovery path | integration | Redis counter and token state. Default window for the 429 and `Retry-After`; shortened login window for "works again" | `I-ID/confirm-limits.spec.ts` |
| AC-12 | Neutral recovery | api | Status, body and email presence | `API/recovery.spec.ts` |
| AC-13 | Reset ends both sessions | integration | Session rows revoked | `I-ID/recovery.spec.ts` |
| AC-14 | 60 min, used, superseded links | unit | Time and state table | `U-ID/one-time-link.spec.ts` |
| AC-15 | Refused password does not consume the link | integration | Token state must survive a failed request | `I-ID/recovery.spec.ts` |
| AC-16 | Recovery for unconfirmed and Google-only | integration | Persisted account state | `I-ID/recovery.spec.ts` |

### Google, Diia, return path, deletion

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-17 | Google creates, then reuses the account | api | Full OIDC redirect with the test double | `API/google.spec.ts` |
| AC-18 | Links to a confirmed account | unit | Linking decision table (spec 4.2 rule 5) | `U-ID/google-linking.spec.ts` |
| AC-19 | Takeover of unconfirmed account blocked | integration | Password and links removed in the database | `I-ID/google.spec.ts` |
| AC-20 | Unverified Google email refused | unit | Same decision table; use a subject not yet linked | `U-ID/google-linking.spec.ts` |
| AC-21 | Cancel or invented `state` | integration | State, nonce, PKCE and cookie binding against the double | `I-ID/google.spec.ts` |
| AC-22 | No Google settings: no button, 404 | integration | Needs a boot without configuration. Split: hidden button, `SB` | `I-ID/google-disabled.spec.ts`; `SB` sign-in |
| AC-23 | Diia "Coming soon", 501 | api | 501 must pass the gateway unchanged. Split: message in both languages, `SB` | `API/google.spec.ts`; `SB` sign-in |
| AC-24 | Return to the district page (password and Google) | e2e (E2E-3) | API cannot prove the SPA remembers the page, nor `SameSite=Lax` cookies across the provider redirect | `E2E/google-return.spec.ts` |
| AC-25 | Return path survives confirmation in another browser | e2e (E2E-1) | Spans two browser contexts, a fragment token and SPA routing; an API client has none of these | `E2E/resident-journey.spec.ts` |
| AC-26 | Hostile `returnTo` becomes `/` | unit | Input table, including encoded and `javascript:` forms; same table in identity and `citizen-web` | `U-ID/return-path.spec.ts`; `apps/citizen-web/src/return-path.spec.ts` |
| AC-27 | Deletion ends everything | integration | Erasure checked in PostgreSQL, Redis and delivery rows | `I-ID/account-deletion.spec.ts` |
| AC-28 | Same address gives a new ID | integration | Partial unique index | `I-ID/account-deletion.spec.ts` |
| AC-29 | 10-minute recent sign-in | unit | Time rule (403 code also in the permission matrix) | `U-ID/session-policy.spec.ts` |
| AC-30 | Cancel deletes nothing | storybook | Dialog behaviour; `play` asserts the delete callback is not called | `SB` delete dialog |
| AC-83 | Deletion cancels unsent emails, resets counters | integration | Outbox, delivery and Redis state; move `Clock` instead of waiting 6 min | `I-ID/account-deletion.spec.ts`; `I-NOT/cancelled-link.spec.ts` |

### Staff access requests and decisions

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-31 | Units of city A only; request accepted | api | Unit list crosses identity and geo. Split: form choices, `SB` | `API/access-request.spec.ts`; `SB` request form |
| AC-32 | Field validation table | unit | Boundaries 0, 1, 100, 101; one API case for the 400 shape | `U-ID/access-request.spec.ts` |
| AC-33 | Pending or rejected cannot sign in | api | Public behaviour of both endpoints | `API/access-request.spec.ts` |
| AC-34 | Repeat request is neutral, creates nothing | integration | One `PENDING` per email constraint, email requests | `I-ID/access-requests.spec.ts` |
| AC-35 | Approve with changed unit | api | Result visible in `GET /staff/me` after first sign-in | `API/staff-approval.spec.ts` |
| AC-36 | Reject with reason, can reapply | integration | State transition and decision event | `I-ID/access-requests.spec.ts`; `I-NOT/decision-email.spec.ts` |
| AC-37 | Second decision is 409, one email | integration | Real concurrent transactions | `I-ID/access-requests.spec.ts` |
| AC-38 | Portal admin scope | api | Authorization | `API/staff-approval.spec.ts` |
| AC-39 | Platform admin approves admin roles | api | Authorization and full activation | `API/staff-approval.spec.ts` |
| AC-40 | Executor units rule | unit | Validation | `U-ID/role-rules.spec.ts` |
| AC-41 | Set-password link at 71 h 59 min | unit | Time boundary; the following 2FA setup is AC-44 | `U-ID/one-time-link.spec.ts` |
| AC-42 | 72 h and used link; recovery renews | unit | Time and state table | `U-ID/one-time-link.spec.ts` |

### Staff sign-in and 2FA

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-43 | Challenge cookie is not a session | api | Authorization at the gateway | `API/staff-auth.spec.ts` |
| AC-44 | First sign-in: QR, code, 10 codes, confirm | e2e (E2E-2) | API cannot prove the QR and key are shown, or that the portal stays closed until the box is ticked | `E2E/staff-journey.spec.ts` |
| AC-45 | Abandoned setup restarts | integration | Secret and codes replaced in the database | `I-ID/two-factor.spec.ts` |
| AC-46 | Portal shows role, city, unit; code asked again | api | `GET /staff/me` through the gateway | `API/staff-auth.spec.ts` |
| AC-47 | TOTP step not reusable | integration | `totp_last_step`, including two parallel submissions | `I-ID/two-factor.spec.ts` |
| AC-48 | Recovery code single use | integration | Atomic consume, including parallel use | `I-ID/two-factor.spec.ts` |
| AC-49 | 5 wrong codes, then 429 | integration | Challenge attempts plus Redis counter | `I-ID/two-factor.spec.ts` |
| AC-50 | 10-minute second-factor step | unit | Time boundary | `U-ID/challenge.spec.ts` |
| AC-51 | 30-minute idle limit | unit | Time boundary | `U-ID/session-policy.spec.ts` |
| AC-52 | 12-hour absolute limit | unit | Time boundary | `U-ID/session-policy.spec.ts` |
| AC-53 | Staff reset ends session, 2FA kept | integration | Revocation; the session must be kept active while `Clock` moves 59 min, or idle expiry hides the effect | `I-ID/staff-recovery.spec.ts` |
| AC-88 | Warning, "Stay signed in" twice, end | unit | Time boundaries. Split: time left and extension, `I-ID`; focus, keyboard, announcement and unchanged draft, `SB` | `U-SP/session-clock.spec.ts`, `U-SP/session.spec.ts`; `I-ID/two-factor.spec.ts`; `SB` session warning |
| AC-89 | Two tabs, 12-hour limit | unit | Messages between tabs and time boundaries. Split: the text without an offer to extend, `SB` | `U-SP/session-clock.spec.ts`, `U-SP/session.spec.ts`; `SB` session warning |

### Staff administration, roles, installation

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-54 | Block takes effect on next request | api | Revocation through the gateway | `API/staff-admin.spec.ts` |
| AC-55 | Unblock restores sign-in only | integration | Persisted state | `I-ID/staff-admin.spec.ts` |
| AC-56 | Block kills link and code step | integration | Cross-table revocation | `I-ID/staff-admin.spec.ts` |
| AC-57 | 2FA reset | integration | Sessions, secret and codes | `I-ID/staff-admin.spec.ts` |
| AC-58 | Role change applies on next request | api | New assertion per request; no cache | `API/staff-admin.spec.ts` |
| AC-59 | Portal admin scope on staff actions | api | Authorization, state unchanged, filtered list | `API/permissions/permissions.spec.ts` |
| AC-60 | No action on oneself | api | Matrix "own account" row | `API/permissions/permissions.spec.ts` |
| AC-61 | Concurrent mutual block keeps one admin | integration | Needs exactly two admins: own database. Repeat the race 20 times | `I-ID/last-admin.spec.ts` |
| AC-84 | Audit rows, append-only | integration | Direct database read and `UPDATE`/`DELETE` | `I-ID/audit-log.spec.ts` |
| AC-85 | Reset kills open code step | integration | Challenge revocation, both causes | `I-ID/staff-admin.spec.ts` |
| AC-62 | Guest, resident, executor, controller refused | api | Matrix | `API/permissions/permissions.spec.ts` |
| AC-63 | Controller sees no management | unit | Portal route and menu access function; data refusal is AC-62. Split: menu per role, `SB` | `apps/service-portal/src/access.spec.ts`; `SB` portal header |
| AC-64 | Resident and staff passwords separate | api | Both sign-in surfaces | `API/separation.spec.ts` |
| AC-65 | Sessions independent, cookies not interchangeable | api | Cookie routing in the gateway | `API/separation.spec.ts` |
| AC-66 | First platform admin command | integration | Spawn the CLI, password on stdin, empty own database | `I-ID/admin-cli.spec.ts` |
| AC-67 | Second run refused | integration | Same | `I-ID/admin-cli.spec.ts` |
| AC-68 | Short or argument password refused | integration | Same | `I-ID/admin-cli.spec.ts` |
| AC-80 | Operator 2FA reset | integration | CLI, sessions and audit; needs a sole admin | `I-ID/admin-cli.spec.ts` |
| AC-81 | Reset refused for other addresses | integration | Exit code and unchanged rows | `I-ID/admin-cli.spec.ts` |

### Attempt limits and emails

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-69 | 6th attempt 429, then works | integration | Real Redis TTL: assert `Retry-After <= 900` with defaults; "works again" with a 2 s login window | `I-ID/rate-limit.spec.ts` |
| AC-70 | Success clears the pair counter | integration | Redis | `I-ID/rate-limit.spec.ts` |
| AC-71 | Unknown address limited alike | integration | Redis | `I-ID/rate-limit.spec.ts` |
| AC-72 | 20 failures per IP | integration | Redis; unique IP per test | `I-ID/rate-limit.spec.ts` |
| AC-73 | Four independent per-address email counters, 3 per hour each | integration | Redis. Cases: freshly registered and unknown address answer recovery alike (4th is 429); register plus resend share one counter (3rd resend is 429) and recovery stays open; staff recovery and access request each refuse the 4th independently; at most 3 recovery emails besides the confirmation | `I-ID/email-limits.spec.ts` |
| AC-82 | 30 per IP per hour, shared | integration | Default config, which the API stack deliberately raises: `Retry-After <= 3600`, no rows or outbox entries; "accepted again" with a shortened per-IP window that still fits the 30 requests | `I-ID/public-ip-limit.spec.ts` |
| AC-74 | SMTP down, then one email each | integration | Stop SMTP with a per-test TCP proxy; drive retries with `Clock` | `I-NOT/retry.spec.ts` |
| AC-75 | RabbitMQ down, then one email | integration | Outbox relay with the broker behind a proxy; duplicate event is delivered once | `I-ID/outbox.spec.ts`; `I-NOT/dedupe.spec.ts` |
| AC-87 | `notification` database unavailable, then exactly one email, nothing dead-lettered | integration | Real consumer, queue and database: `ALLOW_CONNECTIONS false` on the suite's own database, publish, hold a few backoff steps, restore; one working link, DLQ count 0, service still alive. Split: backoff 1 s doubling to 30 s (unit, `services/notification-service/src/domain/backoff.spec.ts`), which bounds the 2-minute delivery | `I-NOT/database-outage.spec.ts` |
| AC-76 | Decision email in applicant's language | integration | Locale stored on the request, not the approver's | `I-NOT/decision-email.spec.ts` (stub from the `I-ID` notice contract) |
| AC-77 | Language switch changes later email | integration | `PATCH /me` persisted and used | `I-ID/locale.spec.ts` |
| AC-78 | Links lead to the apps, never sign in, no personal data | api | Needs every real email from Mailpit | `API/email-links.spec.ts` |
| AC-79 | Fetch or open without submit consumes nothing | api | Plain GET, then submit succeeds | `API/email-links.spec.ts` |

### Non-functional and security

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-NFR-01 | `uk`/`en` on every screen, choice persists | storybook | A story per screen and state in both languages. Split: key parity (unit, `packages/i18n/src/index.spec.ts`, exists); reload persistence (acceptance) | `SB` all screens |
| AC-NFR-02 | Email subject and body per language | unit | Render every template in both locales | `services/notification-service/src/domain/templates.spec.ts` |
| AC-NFR-03 | No overflow at 360 px | storybook | Existing runner fails on overflow. Split: clipping and overlap inside containers (accessibility pass) | `SB` all screens and dialogs |
| AC-NFR-04 | Keyboard-only flows | acceptance-only | Focus order and visibility across whole flows; `play` functions cover single components | Accessibility pass |
| AC-NFR-05 | axe and screen reader | acceptance-only | Screen reader has no automation. Split: axe runs on every story (`SB`) | Accessibility pass |
| AC-NFR-06 | Cookie attributes and names | api | `Set-Cookie` of each sign-in path | `API/cookies-csrf.spec.ts` |
| AC-NFR-07 | CSRF refusals, sign-in included | api | Gateway rule; loop over every unsafe operation in the matrix | `API/cookies-csrf.spec.ts` |
| AC-NFR-08 | No access with forged identity or `/internal` | api | Gateway and every service port. Split: assertion claims table (unit, `packages/service-kit/src/assertion.spec.ts`) | `API/gateway-bypass.spec.ts` |
| AC-NFR-09 | No secrets in console output | api | Scans output of all real services after the run. The forced registration error (`identity` database unavailable) cannot run against the shared API database, so it is in `I-ID` on that suite's own database, with output captured and searched | `API/log-scan.teardown.ts`; `I-ID/leaks.spec.ts` |
| AC-NFR-10 | Maps work with identity down | integration | Gateway with identity URL closed. Split: temporary-error state (`SB`) | `I-GW/identity-down.spec.ts` |
| AC-NFR-11 | Redis, RabbitMQ, SMTP down | integration | Per-test TCP proxy, no container is stopped. Real stops repeated at acceptance | `I-ID/dependency-down.spec.ts`; `I-GW/dependency-down.spec.ts` |
| AC-NFR-12 | Upgrade of an existing local setup | acceptance-only | Needs a pre-step `.env` and volumes. Split: append-only `.env` and distinct keys (unit, `scripts/ensure-env.spec.mjs`, needs a test script and a CI step) | Scripted upgrade check, section 4 |
| AC-NFR-13 | Only an unprocessable message dead-letters; no email, password or token anywhere | integration | Publish events with the consumer down, add a `v99` copy of one, start the consumer: only the copy is in `notification.events.dlq`, error line without payload, other emails arrive. Search waiting messages, DLQ, `outbox`, all Redis keys and values, console output. The copy keeps the original `eventId`, so validation must come before de-duplication or it is silently acknowledged | `I-NOT/dead-letter.spec.ts`; `I-ID/leaks.spec.ts` |
| AC-NFR-14 | p95 under 500 ms | acceptance-only | Load measurement; a PR gate would be noisy | Performance pass, script `tests/perf/staff-reads.mjs` |

### 1.1 Supporting tests (no AC of their own)

| Test | Location | Proves |
|---|---|---|
| Delivery limit disabled (spec 5.8), against the Compose RabbitMQ image | `I-NOT/delivery-limit.spec.ts` | See below |
| Queue declared by the relay first, then the consumer, with the same arguments from `packages/contracts` | `I-ID/outbox.spec.ts` | An event published before the consumer's first start survives; no `PRECONDITION_FAILED` |
| Password hashing, TOTP, recovery codes, link HMAC | `U-ID/crypto.spec.ts` | RFC 6238 vectors, drift of one step each way, wrong kind or account type |
| Approver scope table (actor role x target role x city) | `U-ID/approval-scope.spec.ts` | DF-15, D-04; 90% branch coverage on `domain/` |
| Query values are never logged (fix C2, first) | `packages/service-kit/src/problem.spec.ts` | Risk section 3, item 1 |
| `ProblemFilter` keeps 401, 403, 429 (C4) | same | |
| Proxy: methods, body, cookies, `Set-Cookie`, redirects, `Retry-After`, 501, 5xx to 502, header allow-list | `services/api-gateway/src/upstream.spec.ts` (extend) | C1 |
| HTTP pacts: `citizen-web` to gateway (extend), `service-portal` to gateway, gateway to identity, gateway to geo (units), identity to geo, notification to identity | `*/test/contract/` | Shapes only; add every pair to the `turbo.json` order (C8) |
| Message pacts: `email-requested.v1`, `access-decided.v1` | identity and notification `test/contract/` | Producer and consumer agree |
| Schemas of all four events, backward compatibility against a committed snapshot; no email, password, token or free-text field | `packages/contracts/src/events.spec.ts` | `staff.blocked.v1` and `citizen.deleted.v1` have no consumer yet |

No criterion is proved by a contract test alone: contracts do not check business rules (TESTING.md section 3).

**Delivery-limit test.** Declare `notification.events` with the production arguments, publish one message, and fail its delivery 25 times (more than the default limit of 20), then receive it, acknowledge it and check the DLQ is empty. It must be able to fail: the same loop runs on a control queue with `x-delivery-limit: 5`, and the control message must be dead-lettered or dropped. Without the control, a way of returning messages that the broker does not count would pass vacuously. Fail deliveries the way a crash does (close the channel without acknowledging) as well as by requeue. Record the broker version in the output, because the image tag `rabbitmq:4-management` floats.

## 2. Placement rules applied

- Rules, boundary tables, time limits, linking and scope decisions: `unit`, with the domain free of NestJS, database and network.
- Persistence, concurrency, revocation, Redis limits, outbox, queues, CLI commands and dependency failures: `integration`.
- Cookies, CSRF, session check, authorization, public error codes: `api`.
- Component state and dialogs: `storybook`, using props-driven stories; MSW is not installed and is not needed for this.
- Each boundary is tabled once in `unit`; higher layers check one representative case.
- Test titles start with the AC-ID and requirement ID (TESTING.md section 8), for example `AC-38 STF-03: portal admin cannot decide an admin request`.

### 2.1 Permission matrix

- Data: `tests/api/src/permissions/matrix.ts`, one entry per method and path, transcribed from spec 5.10: actors G, R, E, C, PA, PL; own and other city; target variants (executor or controller, portal or platform admin, self). Public operations have an entry too (all allowed), so nothing is protected only by omission.
- Runner: `tests/api/src/permissions/permissions.spec.ts`, one generated test per cell. A 401 or 403 cell also reads the target back and asserts it is unchanged. Each allowed mutation gets a fresh target. A resident cookie on staff routes and the reverse are cells.
- Completeness, two links, both without a running stack:
  1. `services/api-gateway/src/route-coverage.spec.ts`: enumerate the routes registered in the gateway app and compare with `packages/contracts/openapi/api.yaml` in both directions (health routes are a named exception list).
  2. `tests/api/src/permissions/completeness.spec.ts`: every OpenAPI operation has exactly one matrix entry, no entry is orphaned, and an operation with `security: []` has no refusing cell.
- Prove the check can fail: a self-test feeds it a fake route and a fake operation and expects a failure.
- Direct service ports are covered by AC-NFR-08, looping over the same matrix with no assertion. Unit scope has no endpoint in this step.

### 2.2 Audit log and no-leak checks (invisible to a black-box tester)

- `audit-log.spec.ts`: one row per action including the command reset; old and new values; none for 401, 403, 404, 409 or a rolled-back action; no email, name or reason; `UPDATE` and `DELETE` rejected using the application's own database user.
- Canary values (unique email, name, password, reason per run) plus every link token, cookie, TOTP secret and recovery code the test obtained.
- Searched in: captured stdout and stderr of all services (API run and the notification integration run), `outbox`, `delivery`, every Redis key and value (`SCAN`), main and dead-letter queue payloads and headers.
- Forced failures: database unavailable, SMTP, broker, OIDC, unprocessable message.
- A finding reports the location and the kind of value, never the value.
- `log-scan` first asserts the captured logs are non-empty, so it cannot pass on missing output.

## 3. E2E budget

Recommended: 3 scenarios, the maximum TESTING.md allows. They are outside its required set, so the human can drop them at plan approval; AC-24, AC-25 and AC-44 would then be acceptance-only. The reason to keep them: two new browser applications, `__Host-` `Secure` cookies on `http://localhost`, fragment tokens and provider redirects cannot be proved by a request client or by Storybook.

| ID | Journey | Carries |
|---|---|---|
| E2E-1 | Guest on a district page registers, opens the Mailpit link in a second context, confirms, signs in, lands on that page | AC-25 |
| E2E-2 | Request access, approver approves in the portal, set password from the email, 2FA setup, portal home | AC-44 |
| E2E-3 | From a district page, sign in by password and by the Google double, return to it | AC-24 |

Chromium only, in a new `tests/e2e/` package (no browser suite exists). Only these three go to `playwright-test-planner` and `playwright-test-generator`. Delete account, rejection, blocking and limits stay out.

## 4. Regression scope

Rerun before hand-off: `pnpm lint`, `typecheck`, `test:unit`, `test:contract`, `test:integration`, `test:api`, `test:storybook`, `build`, contracts `check:generated`.

**Map tests stay unchanged** (`git diff` on them must be empty): `tests/api/src/map.spec.ts`, gateway and geo contract specs, the existing cases of `upstream.spec.ts`, geo `page` and `pagination` specs, `packages/map`, `apps/citizen-web/src/api.spec.ts`, map stories, `tools/osm-import` tests. Two traps for C1:

- the gateway provider spec passes an upstream stub with only `get`, and the consumer spec calls `HttpUpstream.get`; keep that signature usable;
- `upstream.spec.ts` compares a response with `toEqual({status, contentType, body})`; new header fields must be absent or `undefined` when the upstream sends none.

New cases are added to those files, existing ones are not edited.

**Local upgrade path** (AC-NFR-12, before review and again at acceptance): use a disposable Compose project name and copy of the repository, never the developer's volumes. Create the setup with the pre-step code (`pnpm env:start`), change one `.env` value, switch to the new code, run `pnpm env:start`; check readiness, registration email, map data, unchanged values, added variables; repeat a second installation and compare keys. Stop the development stack first (fixed ports).

**CI on a clean runner:** run the `ci.yml` jobs on an empty volume. Needed changes: create and migrate the identity and notification databases; generate secrets per run; start identity, notification and the OIDC double for API tests; `engines` `>=24.7`; `playwright install` for E2E; new jobs as in section 7.

## 5. Test data, environment and isolation

| Concern | Control |
|---|---|
| Databases | Separate from development: `identity_test`, `notification_test` for integration; `identity_api`, `notification_api`, `geo_api` for API and E2E. Not `geo_test`, which the osm-import suite truncates. Every suite refuses to start if the database name is not on its allow-list. A spec file that needs global state or makes its database unavailable gets its own database: `admin-cli`, `last-admin`, `leaks`, `database-outage` |
| Database outage | The method of the test conditions (`ALLOW_CONNECTIONS false`, then terminate the backends), from a connection to `postgres`, only on the suite's own database, restored in `finally`. Services must survive terminated pool connections |
| RabbitMQ | A vhost per suite, so a running development `notification-service` never consumes test events. Queue names stay as in spec 5.8 |
| Redis | A logical database or key prefix per suite. Never `FLUSHALL` |
| Ports | A test port range for all services; `reuseExistingServer: false`, so a `pnpm dev` process is never picked up. Readiness asserts the test entry point is running |
| Data | Each test creates its own accounts with a run marker in the address. No shared Olena or EX-A. Fixtures: `tests/api/src/fixtures/{resident,staff,mail,totp,google}.ts`. A global setup creates the first admin by CLI, then one platform admin per worker through request and approval, so workers never compete for one TOTP step |
| Cities | A and B with districts: add a second test city to the seed used by `geo_api`; the `TEST_CITY` totals in `map.spec.ts` stay as they are |
| Time, integration | Injected fake `Clock` per app instance; no sleeps except waiting out a shortened Redis window or consumer backoff |
| Time, API | A separate serial project run after the parallel one, only for cases that must move time. Freeze, move, reset in `afterEach`. All services that check expiry, including assertion verification (60 s), must share the clock, or moving identity alone breaks every request. TOTP codes are computed from the test clock |
| Email | Mailpit API, filtered by the unique recipient, `expect.poll`. Never delete all messages. Absence is proved at integration (no email request or outbox row), not by waiting |
| Google | The double takes subject, email, verified or cancel per authorization request, with no global "next user" |
| Attempt limits | Unique address per test; unique client IP through `X-Forwarded-For` with `TRUSTED_PROXY_HOPS=1` in the test stack only (one case with 0 proves a spoofed header is ignored, `I-GW`). `RATE_PUBLIC_IP_MAX` raised except in `public-ip-limit.spec.ts`. The four per-address limits (`RATE_EMAIL_REGISTER_MAX`, `RATE_EMAIL_RECOVERY_MAX`, `RATE_EMAIL_STAFF_RECOVERY_MAX`, `RATE_EMAIL_ACCESS_REQUEST_MAX`) stay at defaults. Windows are shortened (`RATE_LOGIN_WINDOW_SECONDS`, `RATE_PUBLIC_IP_WINDOW_SECONDS`) only in the app instance checking "works again" |
| Stopped dependencies | In-process TCP proxy per test (`node:net`, no new dependency) for Redis, RabbitMQ and SMTP; the database outage as above. No automated test stops a container |
| Flags | Google configured or not; test entry points must be refused by `main.ts` (one unit test each) |

## 6. Proven only outside the automated suites

| Where | Items |
|---|---|
| Acceptance | AC-NFR-12; language persistence on reload (NFR-01); real container stops (AC-NFR-10, 11; AC-74, 75 with real 6-minute timing); the 2-minute database outage of AC-87 with real timing; the console steps of AC-NFR-13; a real authenticator app; Safari with `Secure` cookies on `http://localhost` (spec 5.6) |
| Security pass | Response timing of known and unknown addresses (waived, median difference above 50 ms is a finding); reports free of secrets; `pnpm audit`; adversarial cases of risk 2.1 beyond the matrix (encoded `/internal` paths, parallel link use, CR/LF in names, committed default secrets) |
| Performance pass | AC-NFR-14; map reads before and after the gateway change; Argon2 under parallel sign-ins; outbox drain after an outage |
| Accessibility pass | AC-NFR-04, AC-NFR-05, clipping in AC-NFR-03, session expiry during approval, manual screen reader check of sign-in and 2FA |

### Gaps (no automated proof at any layer)

- Screen reader output and visible focus quality: manual only.
- "Exactly one email" across a crash between SMTP acceptance and recording: cannot be guaranteed (DF-26).
- Comparable response time: waived in the criteria.
- Service startup wiring of the real `main.ts` entry points is covered only by the upgrade check and acceptance.

## 7. Run time and parallel jobs

Estimates, not measured. Record real times at first green run.

| Suite | Target | Split |
|---|---|---|
| Unit, completeness checks | 1 min | turbo per package |
| Contract | 2 min | Fixed pact order; not parallel within a chain |
| Integration identity | 3 min | Three shards (residents, staff, admin and limits), each with its own database, vhost, Redis space |
| Integration notification, gateway | 2 min | Parallel with identity |
| API parallel (incl. matrix) | 4 min | Playwright workers; `--shard=1/2` if above 6 min |
| API serial clock project | 1 min | One worker, after the parallel project |
| E2E | 2 min | One worker |
| Storybook | 5 min | Each story is checked 4 times; shard if above 10 min |

CI jobs: `checks`, `storybook`, `integration`, `api` (parallel then serial), `e2e`. Target under 15 minutes wall clock per job. Run `log-scan` in the same job as the services. One retry in CI, every retry reported; a concurrency test (AC-37, 47, 48, 61) that needs a retry is a defect, not a flake.

## 8. Gates

### Entry to code review

- C2 landed with its test.
- All commands of section 4 run with exit status recorded; no `skip`, `only` or weakened assertion.
- Completeness checks pass and their self-test fails as expected.
- The delivery-limit test passes against the Compose image and its control queue loses the message.
- Every AC above has a titled test at its layer, except the acceptance-only rows.
- Map tests unchanged and passing; upgrade check done once; 90% branch coverage on identity `domain/`.

### Exit from code review / entry to acceptance

- No open Critical or High finding; CI green on a clean runner.
- The acceptance stack starts with the test clock, Mailpit, the Google double and default limits (per-IP raised), with written instructions for moving time, shortening a window and reading the audit table.
- `tester-a`, `tester-b` and the `nfr-tester` passes use separate stacks, or take clock moves, dependency stops, database outages, restarts with shortened windows and admin-state cases (AC-61, 66, 67, 80) in exclusive time slots: the clock, containers and configuration are global.

### Exit from acceptance

- All P1 criteria pass; P2 failures are fixed or recorded as exceptions by the human.
- Security, performance and accessibility passes done, no Critical or High open.
- Help articles and ARCHITECTURE updated.

## 9. SPEC-ISSUEs

None open. The three earlier ones are resolved in the revised spec and criteria:

1. Email limits (DF-24, AC-73): four independent per-address counters, so registration no longer changes when recovery answers 429.
2. "Works again" after `Retry-After` (AC-69, AC-82, AC-86): a separate run with a shortened window is allowed.
3. Dead-letter precondition (spec 5.8, AC-NFR-13, AC-87): only unprocessable messages dead-letter, and the test conditions define how one database is made unavailable.

Not yet verified: spec 5.8 states that `x-delivery-limit: -1` was checked in documentation only. The delivery-limit test (section 1.1) is its verification; if it fails on the Compose image, raise a SPEC-ISSUE then.

## 10. Main test risks

1. The global test clock: cross-service expiry mismatch and interference between tests and testers.
2. Test events or emails reaching development services if vhost, ports or database isolation is incomplete.
3. Rate limits and TOTP single use making parallel tests flaky if accounts or IPs are shared.
4. The gateway proxy rewrite (C1) breaking public map behaviour.
5. Route enumeration under Express 5 silently returning nothing: the coverage spec must assert a minimum non-zero route count.
6. The notification consumer crashing on terminated database connections, or de-duplicating before validating (AC-87, AC-NFR-13).

## 11. Totals

Per primary layer (103 criteria).

| Layer | Criteria |
|---|---|
| unit | 19 |
| integration | 47 |
| contract | 0 |
| api | 27 |
| storybook | 3 |
| e2e | 3 |
| acceptance-only | 4 |

E2E budget: 3 journeys (E2E-1, E2E-2, E2E-3).
