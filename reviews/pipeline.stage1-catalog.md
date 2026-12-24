# Pipeline log: stage1-catalog

**Tier:** critical (public contract, staff access, new service and database).

| Stage | Outcome |
| --- | --- |
| S1 Analysis | Both: minor questions |
| S2 Reconcile | One contradiction, six decisions. Gate 1: all six as recommended, Ukrainian texts approved by the human |
| S3 Spec, risk | 4 open business questions; security and accessibility passes required |
| S4 Test plan | 6 imprecise criteria, 5 corrected and 1 accepted; 1 criterion added. 40 criteria, no new browser journey. Gate 2: all approved, criteria locked by IvanKovalyovQX |
| S5 Build | Catalog service, gateway move, identity, portal, help. Lint, types, 833 unit, 89 contract, 216 integration, 474 API, 173 Storybook tests, 11 browser journeys, build and generated types: all passed. 14 deliberate breaks tried: 13 caught at once, the last one after a new test |

## Orchestrator checks

- **Upgrade (AC-30, AC-31):** the previous release was run on its own databases with 11 role rows and 9 requests, then this release was started on the same data. The 50 Kyiv and 10 Test City units are identical, no role or request row changed, and an old pending request can be approved.
- **`pnpm env:start` on the local installation:** starts in 11 s; the unit lists of Kyiv (50) and Test City (10) are identical to those recorded with the previous release; Kyiv has 5 categories, 50 units and 50 routes for 10 districts. This installation has no staff, so roles and requests were compared on the copy above.
- **AC-31:** with `resolution_hours` of Kyiv set to 240, a second `pnpm env:start` changed no catalog row, 65 s of synchronisation included. The value was set back to 336 afterwards.
- **AC-32:** the development catalog holds the same 178 rows before and after `pnpm test:api`.
- **AC-NFR-01:** 95th percentiles 13 ms (categories), 10 ms (units), 40 ms (staff list with 100 accounts); no errors.
- **Deliberate breaks in the portal rules:** 7 of 7 caught.

## S6 Code review

**Round 1: PASS with comments** (2 major, 2 minor). All four were fixed before acceptance.

| ID | Change | Proof |
| --- | --- | --- |
| M-1 | An executor change or approval describes its result with the units it has already read | `catalog-down.spec.ts`, catalog that needs 2.6 s; fails without the fix |
| M-2 | Test of the synchronisation loop with different intervals | `sync-failures.spec.ts`; fails with the intervals swapped or the short one always used |
| m-1 | The log scan also searches for database passwords | `log-scan.spec.ts` |
| m-2 | A database query also ends when the connection is lost silently | `database-outage.spec.ts`; fails without the limit |

**Round 2: CHANGES REQUESTED** (1 major, 1 minor, both new). M-3: with the m-2 fix, a connection that stalled and came back could leave a city half filled for good. The writer now closes a connection whose rollback failed; `database-outage.spec.ts` stalls and thaws a real connection and fails without the fix. m-3: the speed script requires 50 executors.

**Round 3: PASS**, nothing open.

## S7 Acceptance

Testers A and B, security and accessibility: all ACCEPTED in round 1, no blocker. Tester A: 35 PASS, 0 FAIL, 5 NOT RUN (AC-17 needs two instances and is proven by `sync-concurrency.spec.ts`; AC-30, AC-31, AC-32 and AC-NFR-01 were checked by the orchestrator).

- Testers A, B, security and accessibility tested the code before the fixes below. The fixes were checked by the automated suites, and D-1 and A1 also in a browser; the testers did not repeat their passes.
- AC-24, second run: Tester A saw both saves succeed in the harmless order. The order that must be refused was seen by the security pass (400) and is proven by `inactive-units-concurrency.spec.ts`.
- The guard refused one shell command of Tester A that wrote its own report, and later let the Write tool create the same report. No locked file was touched (`guard.mjs verify` passes).

| ID | Finding | Result |
| --- | --- | --- |
| B D-1 (low) | "Try again" did not recover a role dialog opened during an outage | Fixed: people and requests are read again as well. `queries.spec.ts`; checked in a browser at 360 px |
| B D-2 (low) | The access form asked for a unit when none could be loaded | Fixed: sending is unavailable then, as in the other forms. Story `UnitsUnavailable` |
| B D-3 (low) | Help did not mention that no role can be saved in a switched-off city | Fixed in both languages |
| SEC-1 (low) | Equal tokens for both callers were accepted | Fixed: the service refuses to start. `settings.spec.ts` |
| A1 (moderate) | Focus lost after "Try again" | Fixed in the shared `Loaded`. Story `UnitsLoadedOnRetry`; checked in a browser |
| A2, A3 (minor) | The unavailable button and the message were not connected | Fixed: the message is a status and describes the button |
| A4 (minor) and B remark | A refused inactive unit says only "Check this value." | Fixed: the human approved a new text for the units field. Stories `UnitsRefused` and the refused approval |

After the fixes: lint, types, 836 unit, 89 contract, 220 integration, 474 API, 174 Storybook tests, 11 browser journeys, build and generated types passed. The integration and contract suites failed once when they ran at the same time beside four application copies: PostgreSQL had no free connections (`too many clients`). One after the other, with two copies fewer, both passed.
