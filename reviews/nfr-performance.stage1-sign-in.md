# NFR performance pass: stage1-sign-in

**Verdict: ACCEPTED, 0 blockers.** AC-NFR-14 passes. One Low finding and one Info note.

## Scope and method

- AC-NFR-14 and `risk.md` 2.2 points 1 to 3. Point 4 (email or broker outage) is covered separately.
- Also the open question: resident account deletion with a large Redis keyspace.
- Acceptance copy "e" through the gateway `http://localhost:4900`. Node scripts using `fetch` and the acceptance kit, closed loop, at most 18 requests in flight. Times include reading the body. Milliseconds.
- AC-NFR-14 data: 100 staff accounts and 100 pending requests, created and approved through the API and counted in the database. 500 calls per endpoint, 10 concurrent clients sharing one valid session (platform admin for staff routes, one resident for `/me`). The platform admin sees all rows.
- A failure is any status other than the expected one, or a transport error.

## Machine

Apple M5, 10 cores, 16 GB, macOS 27.3, Node 26.4.0. PostgreSQL (PostGIS 18), Redis 8, RabbitMQ 4 in Docker. Services run from source with `tsx` and the test clock. Load average 2.3 to 3.8. Load generator on the same machine. No email or outbox backlog at the start of the measurement.

## AC-NFR-14: PASS

| Endpoint | Calls | p50 | p95 | max | Failures |
|---|---|---|---|---|---|
| `GET /me` | 500 | 6.3 | 9.0 | 17.5 | 0 |
| `GET /staff/me` | 500 | 7.0 | 13.2 | 20.1 | 0 |
| `GET /staff/access-requests` (50 items) | 500 | 8.9 | 12.6 | 23.5 | 0 |
| `GET /staff/accounts` (50 items) | 500 | 10.5 | 13.3 | 15.7 | 0 |

Extra, largest page:

| Endpoint | p50 | p95 | max | Failures |
|---|---|---|---|---|
| `GET /staff/access-requests?limit=100` | 9.3 | 12.3 | 17.6 | 0 |
| `GET /staff/accounts?limit=100` | 13.4 | 17.1 | 21.2 | 0 |

## risk.md 2.2

### Point 1, public map reads: PASS for the current build

500 calls, 10 concurrent.

| Endpoint | Path | p50 | p95 | max | Failures |
|---|---|---|---|---|---|
| `GET /cities` | gateway | 3.2 | 4.6 | 19.9 | 0 |
| `GET /cities` | geo-service direct | 1.5 | 2.8 | 3.9 | 0 |
| `GET /cities/{id}/districts` | gateway | 3.6 | 4.9 | 29.3 | 0 |
| `GET /cities/{id}/districts` | geo-service direct | 2.4 | 3.3 | 4.4 | 0 |

The "before the gateway change" build was not available, so there is no before and after comparison. The gateway adds under 2 ms at p95 over a direct call.

### Point 2, parallel sign-ins and registrations: PASS

| Load (16 concurrent) | Calls | p50 | p95 | max | Failures |
|---|---|---|---|---|---|
| Sign-in, unknown email (401) | 400 | 60.2 | 65.3 | 251.6 | 0 |
| Registration, new email (202) | 100 | 66.0 | 81.8 | 85.3 | 0 |
| Sign-in already rate limited (429) | 200 | 3.4 | 6.0 | 6.8 | 0 |

Probes running during the load (identity `/health/ready` direct, `GET /me` through the gateway):

| Phase | health p95 / max | `/me` p95 / max | identity RSS, start to peak |
|---|---|---|---|
| idle | 5.3 / 8.7 | 13.5 / 18.1 | 164 to 185 MB |
| unknown sign-ins | 4.8 / 13.9 | 16.9 / 236.9 | 146 to 221 MB |
| registrations | 4.1 / 6.3 | 14.9 / 14.9 | 221 to 224 MB |

No probe failed. The single `/me` outlier of 237 ms is within the limit. The limit starts after 5 attempts for one account and address, and a 429 takes about 3 ms against 60 ms for a hashed attempt, so limiting runs before hashing on sign-in.

### Point 3, pagination, queries, session index: PASS (measurement and code reading)

- Both lists default to 50 items and return `nextCursor`. 100 items cost little more than 50.
- Code reading: staff rows are loaded in two queries whatever their number, and city names once per distinct city. No query per row was found. SQL statements were not traced.
- Session lookup is by `session.token_hash`, which is `UNIQUE`. The request list has an index on `(status, id)`.

## Account deletion with a large Redis keyspace

60 residents, each with their own `register`, `recovery` and two `login:RESIDENT` counters. 200,000 `perftest-nfr:*` keys with a 900 s expiry were added to Redis database 6 only. All deletions returned 204.

| `DELETE /me` | Keys in db 6 | Deletions | p50 | p95 | max | Failures |
|---|---|---|---|---|---|---|
| one at a time | under 1,000 | 20 | 8.0 | 8.7 | 9.1 | 0 |
| 10 at once | under 1,000 | 10 | 16.2 | 19.3 | 19.3 | 0 |
| one at a time | about 200,000 | 20 | 52.1 | 58.0 | 60.5 | 0 |
| 10 at once | about 200,000 | 10 | 99.0 | 99.4 | 99.4 | 0 |

- **Complete:** of the 60 register, 60 recovery and 120 resident sign-in counters that appeared during preparation, 0 remained. The per-IP counters are keyed by address hash, not by person, and were not counted.
- **Fast at this size:** yes. The time grows with the total number of keys (see F1).
- **Clean-up:** 200,000 keys removed, 0 `perftest-nfr:*` keys left.

## Findings

### F1 (Low): deletion time grows with the whole keyspace and has a 1 s ceiling

- **Where:** `services/identity-service/src/infrastructure/rate-limiter.ts`, `forgetResident`. It walks the whole database with `SCAN` (`COUNT 1000`) inside `run()`, whose `TIMEOUT_MS = 1000` covers the entire walk.
- **Reproduction:** time `DELETE /me` with a small keyspace and again with 200,000 unrelated keys. p50 goes from 8 ms to 52 ms.
- **Estimate, not tested:** by linear extrapolation the walk would exceed 1 s at roughly 4 million keys for single deletions, or roughly 2 million with 10 at once. `DELETE /me` would then return 503 on every retry while the keyspace stays that large, so the person could not delete the account. The walk also keeps running after the timeout, because it is not cancelled.
- **Likelihood:** low. These keys are short-lived counters and normal Stage 1 use stays far below this. Reaching it would take abuse from many addresses or a shared Redis.
- **Suggested fix:** keep a per-resident Redis set of that person's sign-in counter keys (added in the same script as `INCR`, with the same or a longer expiry) and delete its members, with no `SCAN`. A smaller alternative is to apply the timeout to each `SCAN` call instead of the whole walk.

### F2 (Info, code reading only): session delete on account erasure may not use an index

`resident-accounts.ts` deletes all sessions by `account_id`, including revoked ones. The index `session_account` is partial (`WHERE revoked_at IS NULL`), so PostgreSQL cannot use it for this statement and would scan the `session` table. Not measured with a large table. Suggested fix if the table grows: a full index on `session (account_id)`.

## Not covered

- Public map reads on the build before the gateway change.
- Lists or sessions at volumes above the criterion (thousands of rows), many distinct sessions at once, soak, stress or capacity.
- Parallel staff sign-ins and 2FA, password reset under load, CPU sampling, libuv pool saturation above 16 concurrent hashes.
- Deletion above 200,000 keys, so the F1 ceiling is an estimate.
- `risk.md` 2.2 point 4.
- Production build and production-like infrastructure.

## Side effects and notes

- Copy "e" now holds 100 staff accounts, 100 pending requests, 60 deleted and about 100 unconfirmed test residents, the related emails in Mailpit and short-lived `rate:*` counters. The test clock was not moved, Redis was not cleared and nothing was restarted.
- The first platform admin sign-in with a recovery code from `state-e.json` was refused (401). Sign-in with an app code worked. The staff session used here was signed out afterwards.
- `identity-service.log` has one database error entry (code 55000). Every request of this pass returned its expected status, so it does not appear to come from this pass.
- Scripts: `reviews/acceptance-state/stage1-sign-in/perf-*.mjs`. Before the guard refused writes, three helpers (`lib.mjs`, `setup.mjs`, `login.mjs`) and the now invalid `sess.json` were created in the scratchpad `acc/work/performance/` folder with shell redirection or by script. `perf-lib.mjs` reads that `sess.json`.
