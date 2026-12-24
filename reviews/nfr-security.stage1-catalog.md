# Security pass: stage1-catalog

**Verdict: ACCEPTED, 0 blockers.** 0 critical, 0 high, 0 medium, 1 low (hardening).

Date: 2026-12-24. Target: local disposable copy `c` only. Scope: `risk.md` 3.1, AC-NFR-02, AC-NFR-03 and the access criteria.
Method: HTTP calls to the gateway, catalog and identity, read-only SQL on identity, forced failures in copy c, log search, targeted code reading. No browser, load, session, password, 2FA or rate-limit testing.
Scripts: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/sec3/` (`p1.mjs` to `p4.mjs`, `scan.mjs`).

## AC results

| AC | Result | Evidence |
|---|---|---|
| AC-NFR-02 | PASS | See "Catalog access guard" below |
| AC-NFR-03 | PASS | See "Logs" below |
| AC-07 | PASS | As PL: 12 write calls and 3 reads all 404; categories, units, settings and route count unchanged |
| AC-21 | PASS (API parts) | Guest with inactive Road E, EX-2 given Road E, approval with Road E: each 400 on `unitIds`; audit, request and role rows unchanged. The public form in the browser was not checked |
| AC-23 | PASS | Move to city B keeping Road E and city A with a unit of B: 400; change to controller: 200, units removed; back to executor with Road E: 400 |
| AC-24 | PASS (API run) | Save keeping Road E held in flight (catalog paused), role changed to controller meanwhile: late save 400, EX-A ends without the unit. Two-tab run not done |

## Checks (risk.md 3.1)

1. **Role and city matrix.** All refused, with `staff_role`, audit, request and staff counts unchanged:
   - 401: role change without a session.
   - 403: executor or controller changing a role or deciding; portal admin on own account, granting portal or platform admin, acting on another city's staff, moving staff to another city; portal admin of B deciding a request of A; portal admin of A approving into city B or as portal admin.
   - 400 on `unitIds`: foreign, random or inactive unit added by role change or approval, including to a controller being made executor.
   - Held inactive unit: kept on save with and without `unitIds` (200), not retrievable once removed.
2. **Guest access request.** Inactive, foreign, random, mixed and non-UUID unit IDs, and an extra `heldUnitIds` field: all 400 with only `{field: "unitIds", reason: "INVALID"}`.
3. **Catalog access guard.**
   - Direct public reads: 401 without a credential, with identity's, with forged assertion, client-IP, Bearer or cookie values, junk, empty or doubled tokens; 200 only with the gateway's.
   - Direct `/internal`: the same set all 401, gateway's included; 200 only with identity's, also as `/INTERNAL/.../`.
   - Gateway: `/api/v1/internal`, `/internal`, `%2e%2e`, `..;/`, `../`, backslash and `%75nits` variants 404, encoded-slash variants 400; no unit data, even with identity's token sent by the client.
   - POST, PUT, DELETE, OPTIONS on `/internal`: 404. HEAD without a credential: 401. Health endpoints are open and carry no data.
4. **Guards moved to `service-kit`.** Not applicable: no guard or body reader is in `packages/service-kit`.
5. **Hostile input.** About 30 `limit`, `cursor` and `cityId` values on both public reads and several on `/internal`: 200, 400 or 404, never 5xx. The 200s are ignored unknown keys (`limit[a]`, `cursor[]`, `x`) and an upper-case city ID. Public bodies hold only the contract fields; no routes, settings or status.
6. **Logs** (whole logs of catalog, identity and gateway in `logs-c`), after: catalog table renamed, catalog database refusing connections for 60 s, geo stopped, geo `district` table renamed, catalog stopped, catalog paused.
   - No service token, key, secret or database password from `.env`; no connection string, email address, geo body or SQL text.
   - Failed synchronisation runs carry a reason: `UNREACHABLE`, `STATUS` 500, `ERROR DatabaseError 55000`.
   - Read failures log error type and code only (`42P01`, `55000`); public answers were generic 503 or 502.

## Findings

### SEC-1 (Low, hardening): catalog accepts identical caller tokens
- **Where:** `services/catalog-service/src/main.ts`, `requireEnv` for `CATALOG_GATEWAY_TOKEN` and `CATALOG_IDENTITY_TOKEN`. Found by code reading; not reproduced.
- **Steps:** set both variables to the same value and start the service. Only emptiness is checked.
- **Impact:** a misconfigured installation silently loses the separation: the gateway's credential would open `/internal`. The gateway still does not route `/internal`, so there is no outside exposure. The current `.env` values are distinct.
- **Fix:** refuse to start when the two values are equal.

## Not checked

- Browser screens, including the two-tab run of AC-24 and the public form of AC-21.
- Exact scripts of AC-19, AC-20 and AC-22 (adjacent refusals and retention were covered by API).
- AC-28 (disabled city), AC-25 (unknown units after a recreated catalog database) and AC-26 (names never seen).
- AC-NFR-03 preconditions were approximated: the geo stand-in faults of AC-12 (slow, 404, bad body, second page), the empty-database start of AC-13 and the full AC-27 run were not repeated. Startup failure with a bad connection string was not forced.
- Dependency audit and scanner run.

## State of copy c afterwards

- East District active, tables renamed back, catalog database accepting connections, EX-A's units restored (`staff_role` identical to the start).
- Left behind: one rejected probe access request (`secpending-...`), its emails, 5 audit entries, used recovery codes.
- Test-harness incident, not a product defect: my cleanup called `/start` on geo and catalog while they were running, so the stack supervisor tracked the failed duplicates (an `EADDRINUSE` entry in `logs-c/catalog-service.log`). I stopped the two processes my script had started and started both again through the supervisor. All checked services are ready, and pause and resume work.
