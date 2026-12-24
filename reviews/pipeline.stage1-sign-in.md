# Pipeline log: stage1-sign-in

**Tier:** critical (authentication, personal data, new public API).

## Scope
Step 1 of the Stage 1 plan, approved by the product owner on 2026-12-24: "Residents use email or Google; staff need approval and 2FA; roles are enforced. New parts: identity-service, notification-service, event delivery." Gate 1 added a small service-portal.

- In: AUTH-01 to AUTH-06, STF-01 to STF-06, STF-08, ROLE-01 to ROLE-04, PRV-07 (identity part), NOT-05 to NOT-08 for the emails of this step, NFR-01 to NFR-03.
- Out: SSO (STF-07, stage 3), complaints, catalog, media, queue, analytics, real Diia.
- Approved: security design in ARCHITECTURE.md section 11; Google replaced by a test double until real credentials exist; local commit after the step.

## Timeline
| Stage | Outcome |
|---|---|
| S1 Analysis | Both MINOR QUESTIONS, tier critical confirmed |
| S2 Reconcile | 4 decisions, 3 contradictions; Gate 1: all resolved as recommended |
| S3 Spec and risk | 89 criteria, 2 open items; risk requires security, performance and accessibility passes. One spec revision requested to close gaps against risk.md section 3 |
| S4 Test plan | 101 criteria (72 P1, 29 P2) mapped; 3 SPEC-ISSUEs found and resolved before approval. Approved by the human on 2026-12-24 with DF-31, DF-32, all defaults, new dependencies and Node >=24.7; criteria locked |
| S5 Build | Done. Gate run on 2026-12-24: lint, typecheck, unit, contract, integration, Storybook (121), API (346, twice), browser (3 journeys), build, generated contracts and the lock check all pass. AC-NFR-12 rehearsed in a disposable copy: passes |
| S6 Code review | Round 1: CHANGES REQUESTED by both reviewers (backend: 2 blockers, 3 major, 5 minor; frontend: 2 major, 11 minor). All fixed except the items below. Round 2: PASS by both reviewers, with 6 new or remaining minor findings (backend m6 to m8, frontend R1 to R3). All six fixed afterwards and covered by the full gate. Round 3 (last): PASS, 2 minor findings, both fixed |
| S7 Acceptance | Round 1: testers A and B, security and performance ACCEPTED; accessibility REJECTED (F1 and F4 fixed, F2 needs a session warning). See `acceptance.stage1-sign-in.md` |
| Change 1 | Decided and approved by the human on 2026-12-24 (`docs/specs/stage1-sign-in/change-1.md`); criteria changed and locked again: 103 |
| Change 1: code review | Round 1: backend PASS (2 minor), frontend CHANGES REQUESTED (1 major, 5 minor). Round 2: both PASS, 1 new minor, fixed. All findings fixed |
| Change 1: acceptance | Round 2: tester A and accessibility ACCEPTED. Full gate on the final build: lint, typecheck, unit, contract, integration, API (376), browser (4), Storybook (130), build |
| S8 Human check | Accepted by the human on 2026-12-24 without changes |
| S9 Spec sync | Traceability and "As built" written; `docs/PROJECT-SPECIFICATION.md` follows in its own commit |

## Open after code review round 1
| Finding | State |
|---|---|
| Backend M2 (SPEC-ISSUE): deleting an account resets the per-address email limit | Closed by Change 1 |
| Backend M3 (SPEC-ISSUE): register then sign in shows whether an address has a confirmed account | Closed by Change 1 |
| Backend m5 (suspected): deletion scans Redis within one second | Measured: 52 ms with 200,000 extra keys. Low risk, not changed |

## Deviations for review
- Gateway and geo provider contract specs were extended, because the pact files now hold more consumers. No existing assertion was removed or weakened.
- Request logs hold the route pattern instead of the address. The API log scan found a link token in the gateway log after a test request with a token in the path.
- The gateway refused `GET` requests with an empty JSON body with a 502, and passed encoded slashes in an ID to the upstream. Both found by the API tests and fixed: IDs must be UUIDs.
- `drizzle-orm` 0.45.4 leaks a pool connection when `BEGIN` fails. Worked around in `identity-service/src/infrastructure/database.ts`, with a test.
- CI jobs are written but have never run: nothing is pushed.
