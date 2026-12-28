# Traceability: stage1-speed

Fast tests are in `tests/perf/speed/`. "Full run" is the run recorded in `docs/app-core/SPEED.md`, section 3. Results: `reviews/acceptance.stage1-speed.md`.

| Criterion | Priority | Requirement    | Evidence                                                                                |
| --------- | -------- | -------------- | --------------------------------------------------------------------------------------- |
| AC-01     | P1       | NFR-04, NFR-05 | `verdict.spec.ts`, `run.spec.ts`, full run                                              |
| AC-02     | P1       | D-13, D-09     | `safety.spec.ts`, comparison of the development data before and after the full run      |
| AC-03     | P1       | NFR-04         | `judge.spec.ts`, `run.spec.ts`, `build.spec.ts` (a program without figures)             |
| AC-04     | P2       | NFR-04         | `contract-list.spec.ts`                                                                 |
| AC-05     | P2       | NFR-05         | `verdict.spec.ts`, `build.spec.ts`, `map.browser.spec.ts`                               |
| AC-06     | P2       | D-13           | `lifecycle.spec.ts`, `contract-list.spec.ts` (another system), live cases L1 to L4      |
| AC-07     | P2       | D-04           | `cli.spec.ts`, `safety.spec.ts` (unknown part)                                          |
| AC-08     | P2       | NFR-05         | `report.spec.ts`; `docs/app-core/SPEED.md` and `TESTING.md` section 7, read by a tester |
| AC-09     | P2       | NFR-06, PRT-04 | `tests/api/src/status-seen.spec.ts` and the two tables below                            |
| AC-NFR-01 | P1       | NFR-04         | `judge.spec.ts`, full run                                                               |
| AC-NFR-02 | P1       | NFR-04         | `mix.spec.ts`, `judge.spec.ts` (refused connections), full run                          |
| AC-NFR-03 | P1       | NFR-05         | `verdict.spec.ts`, full run                                                             |

## NFR-06: complaints without email or analytics

- **Submitting while the broker is down; the event follows later:** `services/complaint-service/test/integration/service/broker-outage.spec.ts`, "AC-13 NFR-06, invariant 6: without the broker a complaint is saved, its event comes later".
- **Emails after an outage of broker and mail server arrive once:** `services/notification-service/test/integration/complaint-retry.spec.ts`, "AC-07 NOT-07 NFR-06: after an outage of broker and mail server each email arrives once".
- **Complaints stay public while another service is stopped:** `services/api-gateway/test/integration/dependency-down.spec.ts`, "stage1-complaints AC-44 NFR-06: complaints are public while identity-service is stopped".
- **Analytics:** not built, stage 2.
- **API-16:** not covered, a gap for 9f.

## PRT-04: the resident sees every new status

- **Take, return, transfer:** `tests/api/src/status-seen.spec.ts`, "stage1-speed AC-09 PRT-04: the resident reads each new status after take, return and transfer".
- **Close:** `tests/api/src/staff-close.spec.ts`, "AC-28 LIF-05, LIF-06, PRV-06, HIS-02: from a submission to a resolved page".
- **Reject:** `tests/api/src/admin-reasons.spec.ts`, "stage1-admin-reasons AC-03 ADM-08 LIF-07 NOT-03 HIS-07: a rejection with an added reason reaches the author and a follower". The author reads the rejection on the own page.
