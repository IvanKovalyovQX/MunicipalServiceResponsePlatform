# Code review, back end: stage1-sign-in

**Current verdict: PASS (Change 1, round 2, at the end of this file).** The earlier rounds below are kept as written.

# Round 1

**Verdict: CHANGES REQUESTED.** Blockers: 2 (both are P1 tests that cannot fail; the product code behind them reads as correct). Major: 3. Minor: 5.

## Scope

Uncommitted work in `services/identity-service`, `services/api-gateway`, `services/geo-service`, `packages/service-kit`, `packages/contracts`, `scripts/`, `.env.example`, `infra/compose`, `tools/google-double`. API tests were read where they carry criteria of this area.

"Verified" means executed. "Traced" means followed through the code, not executed. "Suspected" means not proved.

## Blockers

### B1. AC-27 and AC-28: deletion of a Google-linked account is not tested
- `services/identity-service/test/integration/account-deletion.spec.ts:15` and `:35`. Confidence: high. Traced.
- AC-27 (P1) requires "with Google linked". The test uses a password-only resident, so `citizen_identity` is empty before the deletion and the assertion on line 35 always passes. No other test deletes a linked account or uses Google after deletion.
- Failure it would miss: the delete of `citizenIdentity` in `ResidentAccounts.delete` (`src/application/resident-accounts.ts`) is removed. `google-sign-in.ts` then finds the erased account by subject and answers `SIGN_IN`. The owner gets a session that introspection refuses, and can never use Google again.
- Fix: sign in through the double first, assert one `citizen_identity` row, delete, assert none, then sign in with the same subject and expect a different ID.

### B2. AC-82 (P1) and AC-73 (P2): the access-request limit is not tested
- `services/identity-service/test/integration/rate-limit.spec.ts:99-134`. Confidence: high. Traced; no test in the identity or API suites expects 429 from `POST /staff/access-requests`.
- AC-82 spreads the 30 requests over registration, resend, recovery and access request. The test uses resend and the two recovery endpoints, with registration only as the 31st. Default settings (`Retry-After` at most 3600) are not checked for this limit either: the harness uses a 2-second window.
- AC-73 requires staff recovery and access request each to refuse the 4th request. The test sends one staff recovery request and no access request.
- Failure it would miss: `limiter.countEmailRequest` is removed from `src/application/access-requests.ts:44`. The public form becomes unlimited and no test notices.
- Fix: include access requests and registrations in the 30; add an access request as a refused 31st and assert no row; check `Retry-After` with the default window; loop 4 requests for staff recovery and for access request.

## Major

### M1. With geo-service down, committed staff actions answer 502 and staff cannot sign in
- `services/identity-service/src/application/staff-sign-in.ts:262`, `staff-administration.ts:139`, `access-requests.ts:149`; cause in `infrastructure/geo-directory.ts:41-50`. Confidence: high.
- City names are looked up after the transaction has committed. `cityUnitsForDisplay` throws 502 when the city has not been looked up since the process started. Verified in memory: `toStaffMe` and `toStaffAccounts` both throw 502. The effect after commit is traced.
- Scenario 1: identity-service restarts while geo-service is down. EX-A enters a correct code. The code is consumed and a session row is created, but the reply is 502 without a cookie. Nobody with a city can sign in, and `GET /staff/me` fails.
- Scenario 2: PL blocks a person. The block is committed, the reply is 502, and the retry is 409 `CONFLICT`. Rejecting a request behaves the same.
- Spec 4.9 limits the effect of a geo-service outage to the unit list and request validation, and the comment at `geo-directory.ts:14` promises that display lookups work while it is down.
- The harness has a `geoIsDown` switch that no test uses.
- Fix: do not let a display lookup fail the operation. Changing the reply (for example, names absent) touches the contract, so agree its shape first. Add tests with `geoIsDown` for sign-in, block and reject.

### M2. Deleting an account resets the per-address email limit (SPEC-ISSUE)
- `ResidentAccounts.delete` in `services/identity-service/src/application/resident-accounts.ts` with `infrastructure/rate-limiter.ts:99`. Confidence: high. Traced.
- Scenario: an attacker registers `victim@example.test`, signs in (allowed while unconfirmed), waits for the email to go out, deletes the account and repeats. Each round clears the `register` counter, so the victim gets far more than 3 emails per hour. Only the per-IP limit of 30 remains, and it multiplies with addresses.
- The code follows spec 4.2 rule 9 and AC-83, so this needs a human decision. One option: clear the email counters only when the address was confirmed.

### M3. Registration followed by sign-in reveals whether an address has a confirmed account (SPEC-ISSUE)
- `ResidentAccounts.register` and `signIn` in `services/identity-service/src/application/resident-accounts.ts`. Confidence: high. Existing passing tests show both halves: AC-07 in `registration.spec.ts` (401) and AC-08 in the same file (200).
- Scenario: register the address with a password of your own, then sign in with it. 200 means there was no confirmed account; 401 means there is one. This defeats the neutral response of DF-08.
- It follows from DF-05 (unconfirmed residents can sign in) together with DF-08 and DF-09. The code matches the approved spec, so the human must accept the risk or change a default. Not a developer fix.

## Minor

| ID | Place | Problem | Status | Fix |
|---|---|---|---|---|
| m1 | `src/application/staff-sign-in.ts:158` | Staff recovery reads the account without a row lock. If a block commits between that read and the insert, a live link remains on the blocked account and is emailed. It is refused while blocked, but works after an unblock within its lifetime, against spec 4.6 | Traced | Read with `FOR UPDATE` |
| m2 | `src/infrastructure/geo-directory.ts:37` | Public `GET /cities/{id}/units` caches a null for every unknown UUID, without a bound. An anonymous client can grow memory | Verified: 500 unknown IDs, 500 entries | Do not cache null, or bound the cache |
| m3 | `scripts/env-file.mjs:10-15` | Quotes in an existing `.env` are kept, so `POSTGRES_PASSWORD="abc"` gives `postgres://msrp:%22abc%22@...` and the new services cannot connect (AC-NFR-12) | URL verified; connection failure traced | Strip matching quotes when reading |
| m4 | `scripts/ensure-env.mjs:9` | `mode: 0o600` applies only to a new file. An existing `.env` keeps its permissions while signing and encryption keys are added | Traced | `chmod` after writing |
| m5 | `src/infrastructure/rate-limiter.ts:104` | Account deletion scans all of Redis within a 1-second limit. With a very large key count every deletion would answer 503 | Suspected | Keep an index of keys per address |

Paths starting with `src/` are in `services/identity-service`.

## Checked, no finding

- Password, link, session and challenge changes re-read state under a row lock. No deadlock found between registration, recovery, Google, deletion, block and decision.
- Google: an unconfirmed account loses its password, sessions and links; state, nonce and PKCE are bound to the browser cookie.
- Scope: role, city, self and last-admin checks run again inside the transaction.
- Attempt limits count before checking; parallel guesses and changing IPs do not extend a challenge.
- Gateway: explicit route list, no client identity headers forwarded, IDs must be UUIDs. Services need the credential and an assertion.
- `main.ts` of identity-service refuses a non-Google issuer and never imports the test clock.
- Outbox rows are written in the business transaction and marked only after publisher confirms.
- Deviations: the contract specs were extended, with no assertion weakened. The `drizzle-orm` workaround releases the connection on every path.

## AC to test traceability

Integration paths are in `services/identity-service/test/integration/`, unit paths in `services/identity-service/src/domain/`, API paths in `tests/api/src/`. "Yes" is a judgement from reading; no mutation was run.

| AC | Planned layer | Test | Can fail? |
|---|---|---|---|
| 01, 03, 06, 09, 11, 12, 17, 23 | api | `resident.spec.ts` | Yes |
| 02, 04, 10, 14, 18, 20, 26, 29, 32, 40, 41, 42, 50, 51, 52 | unit | matching domain spec | Present; found by title, content not reviewed. Integration tests also cover 02, 04, 10, 14, 18, 20, 29, 42 |
| 05, 07, 08 | integration | `registration.spec.ts` | Yes |
| 13, 15, 16, 53 | integration | `recovery.spec.ts`; `google.spec.ts` | Yes |
| 19, 21, 22 | integration | `google.spec.ts` | Yes |
| 27, 28 | integration | `account-deletion.spec.ts:14` | **Not for Google (B1)** |
| 83 | integration | `account-deletion.spec.ts:14` | Yes for identity |
| 31, 33, 35, 38, 39, 43, 46, 54, 58 | api | `staff.spec.ts` | Yes |
| 34, 36, 37 | integration | `access-requests.spec.ts` | Yes |
| 45, 47, 48, 49 | integration | `two-factor.spec.ts` | Yes |
| 55, 56, 84, 85 | integration | `staff-admin.spec.ts` | Yes |
| 57 | integration | `staff-admin.spec.ts` | Partly: an old code is tried only in the setup step, which refuses any code |
| 59, 60, 62 | api | `permissions/permissions.spec.ts` (titles carry ROLE-02, not the AC) | Yes |
| 61 | integration | `last-admin.spec.ts` | Yes |
| 64, 65 | api | `separation.spec.ts` | Present; content not reviewed |
| 66, 67, 68, 80, 81 | integration | `admin-cli.spec.ts` | Yes |
| 69, 70, 71, 72, 86 | integration | `rate-limit.spec.ts` | Yes |
| 73 | integration | `rate-limit.spec.ts:99` | **Not for staff recovery or access request (B2)** |
| 82 | integration | `rate-limit.spec.ts:119` | **Not for access request or default window (B2)** |
| 75, 77 | integration | `outages.spec.ts`; `access.spec.ts` | Yes for identity |
| 78, 79 | api | `email-links.spec.ts` | Present; content not reviewed |
| NFR-06, 07, 08 | api | `cookies-csrf.spec.ts`, `gateway-bypass.spec.ts` | Yes |
| NFR-09 | api, integration | `log-scan.spec.ts`, `database-outage.spec.ts` | Present; content not reviewed |
| NFR-10, 11 | integration | gateway `identity-down.spec.ts`, `dependency-down.spec.ts`; `outages.spec.ts` | Yes |
| NFR-12 | acceptance (unit split) | `scripts/env-file.spec.mjs` | Yes for the unit part |
| NFR-13 | integration | `outages.spec.ts` | Yes for identity |

AC-74, 76 and 87 belong to `notification-service`; AC-24, 25, 30, 44, 63 and the remaining NFR criteria are UI, end-to-end or acceptance. They are outside this area.

## SKILL-IMPROVEMENT (proposal)

- Skill: `developer`. Class: a criterion ID in a test title while part of its "Given" or "When" is missing.
- Evidence: `account-deletion.spec.ts:35` (no Google link was created); `rate-limit.spec.ts:119` (no access request among the requests).
- Rule to add: "Before putting an AC-ID in a title, set up every Given and When clause. Before asserting that something is gone, assert that it existed."

## Checks run

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| `typecheck` for identity-service, api-gateway, geo-service, service-kit, contracts, google-double | Exit 0 each |
| Unit tests | Exit 0: identity 153, gateway 82, geo 19, service-kit 26, contracts 13. `env-file.spec.mjs`: 5 passed, 0 failed. google-double has none |
| `identity-service test:integration` | Exit 0: 14 files, 78 tests |
| In-memory probes of `HttpGeoDirectory` and `completeEnv` | As stated in M1, m2, m3 |

Not run: contract suites, gateway integration, lint, API, E2E, any CI job. `internal.yaml`, `api.yaml` and generated types were not reviewed.

# Round 2

**Verdict: PASS.** Blockers: 0. Major: 0 for the developer. New or remaining minors: 3. M2, M3 and m5 stay open, outside the verdict as agreed.

## Round 1 findings

| ID | Result | Evidence |
|---|---|---|
| B1 | Fixed | `google.spec.ts`, last test: asserts one link before the deletion and none after, then the same profile opens an account with a different ID. Without the delete, the "none after" assertion fails |
| B2 | Fixed | `rate-limit.spec.ts:130-172`: a 4th staff recovery and a 4th access request are refused; 30 requests of all five kinds are accepted with the default window, then each kind is refused with `Retry-After` up to 3600 and no new row in four tables |
| M1 | Fixed | `staff-views.ts:26` turns a failed lookup into the city ID with a dash. This covers sign-in, `/staff/me`, block, reject and both lists. Decisions still use `cityUnits`, which fails with 502, so no scope check became weaker. `geo-down.spec.ts` covers sign-in, block, reject and the staff list |
| m1 | Fixed | The staff row is read with `FOR UPDATE`. Lock order stays address, staff row, links; no new deadlock found. The test holds the row lock in a real transaction and would find a link without the fix |
| m2 | Fixed | Unknown cities are not stored. The two geo calls now run in parallel, which bounds the wait for single-page results |
| m3 | Fixed for quoted values | New test passes. Two related forms remain, see m6 |
| m4 | Fixed | `chmodSync` after writing. Read only, no test. It runs only when variables are added |
| AC-57 | Improved | The old app code is now refused after the new setup as well. See m8 |

The geo contract gained one interaction (cities requested while looking for an unknown city). geo-service verifies it.

`resident-accounts.ts` and `access-requests.ts` also have newer timestamps but were not on the fix list. I read both in full: the protected lines are present and I saw no difference from round 1. That fits the reported trial removal of those lines.

## New or remaining minors

| ID | Place | Problem | Status | Fix |
|---|---|---|---|---|
| m6 | `scripts/env-file.mjs:3,5` | An `.env` with Windows line endings is read as empty, so defaults are appended for variables that exist, for example a second `POSTGRES_PORT=5432` after the user's 6543. A comment after a quoted value becomes part of the password. Missed in round 1 | Verified | Split on `\r?\n`; read values as Node does, for example with `util.parseEnv` |
| m7 | `apps/service-portal/src/assignment.ts:22`, caused by the M1 fix | A list loaded during a geo-service outage shows an executor without units, and the edit form starts with none selected. If geo-service returns before the approver acts, they choose units without knowing which were requested or held, and approval or a role change replaces them. The form does refuse an empty choice | Traced | Say in the portal that units could not be loaded, or reload the entry before editing |
| m8 | `staff-admin.spec.ts`, AC-57 | No test tries an old recovery code after the new setup. The code deletes them both at the reset and at the new setup, so the risk is low | Traced | Create the person through a real setup and try one old code at the end |

## Open, not counted

- **M2 and M3:** SPEC-ISSUEs waiting for the human's decision.
- **m5:** to be measured in the performance pass.

## Checks run in round 2

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Criteria intact |
| identity-service `typecheck` | Exit 0 |
| identity-service unit | Exit 0: 155 tests |
| identity-service integration | Exit 0: 15 files, 84 tests |
| identity-service contract | Exit 0: 5 tests |
| geo-service contract | Exit 0: 1 test |
| `env-file.spec.mjs` | 6 passed, 0 failed |
| In-memory probe of `completeEnv` | As stated in m6 |

Not run: lint, API, E2E, gateway and notification suites. I did not repeat the developer's trial of removing the protected lines, because I may not change files; that the new tests would fail is my judgement from reading. Changes in `notification-service` and the applications belong to the other reviewer.

# Change 1, round 1

**Verdict: PASS.** Blockers: 0. Major: 0. Minor: 2. Scope: the back end of `docs/specs/stage1-sign-in/change-1.md`.

## Can an unconfirmed account be told apart from a wrong password?

No difference found in the sign-in path (`resident-accounts.ts`, `signIn`). Traced, except where a test is named.

| Channel | Result |
|---|---|
| Answer | The same `invalidCredentials()` is thrown on one line for a wrong password, an unknown address and an unconfirmed account. AC-06 test compares status and body of six answers |
| Counters | The attempt is counted before the account is read. `finishSignIn`, which clears the counter, runs only after the confirmation check. If it moved before the check, the sixth answer would be 401 and the AC-06 test would fail |
| Work and timing | One account query and one Argon2 check in every case, also without an account or password. The confirmation check adds no query. Timing was not measured |
| Register, then sign in | 401 for a confirmed and for an unconfirmed address. **M3 is closed** |
| Older sessions | `introspect` refuses a resident whose address is unconfirmed; tested |
| Account deletion | Needs a session, so only a confirmed resident can reset the email counters. **M2 is closed**, as the human decided |

The AC-06 test does not compare response headers. The code sets none that depend on the account.

## The 400 or 401 in the AC-47 and AC-48 tests

Accepting both is right. The winner ends all open steps of the person. A loser that arrives after that gets 400 `TOKEN_INVALID`; a loser that arrives before it gets 401 for the used code. Both are refusals, and the criteria only say "refused". Exactly one 200 is still required, and the same code is still refused with 401 in a new sign-in. It does hide one thing, see c1.

## Minor

| ID | Place | Problem | Status | Fix |
|---|---|---|---|---|
| c1 | `services/identity-service/test/integration/two-factor.spec.ts`, `expectOneIn` | If `useTotp` or `useRecoveryCode` stopped being atomic (read, then write), both requests could pass it. `finish` would still refuse the second with 400, which the test now accepts. No second session appears, because the person row is locked, so this is lost regression detection and not a security hole | Traced | Keep `expectOneIn`. Add a direct check of the atomic update, or require the pairs 400 `TOKEN_INVALID` or 401 `INVALID_CREDENTIALS` and assert one session row |
| c2 | `services/identity-service/src/start.ts:51`, `readSessionWarning` | No test covers the refusal of a warning time equal to or longer than the idle limit. The harness only reads the valid default. If the check were lost, a setting of 1800 would show the warning permanently | Traced; no test found by search | Unit test with 1799 accepted and 1800 refused |

## For information, no change needed

- An unconfirmed resident who tries the right password five times is also refused with 429 when opening the confirmation link from the same IP, for up to 15 minutes. This follows from DF-05 and spec 4.2 rule 2, which share one counter. The AC-06 test moves the clock 15 minutes for this reason. Worth knowing for the help text.
- `services/identity-service/src/application/notices.ts` has two doc comments above `gone`. The first is left over.
- `test-plan.md` names `API/resident-register.spec.ts` for AC-03; the test is in `resident.spec.ts`.

## Checked, no finding

- `StaffMe.session`: the contract, generated types, code, consumer specs and stub agree. The 12-hour value uses the session start from the signed assertion, so a request cannot move it. `GET /staff/me` renews the idle time through introspection, as DF-33 needs.
- `internal.yaml`: removing 404 matches `notices.ts`, which now answers 410 in every "do not send" case. The notification client treats 404 as a failure to retry, so a wrong address does not lose an email.
- `.env.example`: the new setting is present, and the environment script adds it to an existing `.env`.
- Gateway: parameters must be UUIDs and a GET is sent without a body; both have tests.
- Tests that signed in before confirming were changed because AC-03, 06, 08 and 19 changed. Apart from c1, I found no weakened assertion in the listed files.

## Earlier findings

| ID | Result |
|---|---|
| M2, M3 | Closed by the human's decision and this change |
| m6 | Fixed: Node's own parser is used; the new test covers Windows line endings and comments |
| m8 | Fixed: an old recovery code is refused after the new setup |
| m7 | Not checked again; portal code belongs to the other reviewer |
| m5 | Not checked again |

## AC to test traceability

| AC | Planned layer | Test | Can fail? |
|---|---|---|---|
| 03 | api | `tests/api/src/resident.spec.ts:14`; also `registration.spec.ts:26` | Yes |
| 06 | integration, api | `registration.spec.ts:38`; `resident.spec.ts:14` | Yes: answers, counter and no session row |
| 08 | integration | `registration.spec.ts`, "the newest registration" | Yes: L1 with both passwords, L2 with P1, then P2 |
| 19 | integration | `google.spec.ts`, "an account prepared by someone else" | Yes: the account is confirmed by then, so a kept password would sign in |
| 88, server part | integration | `two-factor.spec.ts:154` | Yes: two renewals at 29 minutes, then the end at 30 |
| 89, server part | unit | `session-policy.spec.ts:44`; also `two-factor.spec.ts:154` | Yes: 300 seconds left at 11 h 55 min |

The dialog, focus and tab parts of AC-88 and AC-89 and the sign-in message of AC-06 belong to the front-end review. "Yes" is a judgement from reading; no mutation was run.

## Checks run

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| `typecheck` for identity-service, api-gateway, contracts | Exit 0 each |
| Unit tests | Exit 0: identity 158, gateway 83, contracts 13 |
| identity-service integration | Exit 0: 15 files, 87 tests |
| identity-service contract | Exit 0: 5 tests |
| api-gateway contract | Exit 0: 2 tests |
| `env-file.spec.mjs` | Exit 0: 7 passed, 0 failed |

Not run: lint, API, E2E, gateway integration, portal and notification suites, CI.

# Change 1, round 2

**Verdict: PASS.** Blockers: 0. Major: 0. Minor: 0. Scope: the fixes for c1 and c2, the comment in `notices.ts` and the file names in `test-plan.md`.

| Item | Result | Evidence |
|---|---|---|
| c1 | Fixed | `two-factor.spec.ts:77`, `sendTogether`: both requests must be waiting for a database lock before the row is released. By then both have passed the check of their open step, so the loser can only be refused by the single-use update, with 401. The tests again require exactly `[200, 401]`. If the requests never wait, the helper times out and the test fails |
| c2 | Fixed | `services/identity-service/src/start.spec.ts`: 1799 is accepted; 1800, 0 and text are refused |
| `notices.ts` | Fixed | One comment, and it matches the code |
| `test-plan.md` | AC-03 fixed, others remain | See below |

`staff-sign-in.ts` has a newer timestamp, which fits the reported trial. I reread the class: both atomic conditions are present and I saw no difference from round 1. I did not repeat the trial, because I may not change files. From reading, a read-then-write version would give `[200, 400]`, as reported.

**For information:** `test-plan.md` still names 17 files that do not exist under the `API` and `I-ID` keys, for example `API/staff-auth.spec.ts` and `I-ID/email-limits.spec.ts`. The column is headed "planned", so this is not a defect of the change. The earlier traceability tables give the real files for this area.

## Checks run

| Check | Result |
|---|---|
| `guard.mjs verify stage1-sign-in` | Exit 0, criteria intact |
| identity-service `typecheck` | Exit 0 |
| identity-service unit | Exit 0: 14 files, 159 tests |
| `two-factor.spec.ts`, three runs | Exit 0 each: 11 tests |

Not run: the other integration files, contract suites, lint, API, E2E, CI.
