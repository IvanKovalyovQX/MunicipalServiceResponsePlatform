# Traceability: stage1-rollback

Made on 2026-12-27. There is no automated test (D-02): the evidence is the recorded trial in `docs/app-core/ROLLBACK.md` section 7 and `reviews/acceptance.stage1-rollback.md`.

| Criterion | Priority | Requirement                                    | Evidence                                               | Acceptance                                                                         |
| --------- | -------- | ---------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| AC-01     | P1       | TESTING 9, NFR-07, LIF-07, NOT-07, invariant 1 | Trial, way back; tester B by the records               | PASS                                                                               |
| AC-02     | P2       | D-03, D-08                                     | Tester A in the browser; present sessions by the trial | PASS                                                                               |
| AC-03     | P1       | TESTING 9, NFR-07, LIF-07                      | Trial, way forward; comparisons recomputed by tester B | PASS                                                                               |
| AC-04     | P2       | TESTING 9, D-02, D-04, D-05                    | Reading by the review and tester B                     | PASS with one exception accepted by the human: `infra:up` after stopped containers |

For 9f: "Rollback and database migrations have been tested" may be ticked for `0a346df` and `176750b`. Not tried: the ways back over 8a-1, 8a-2 and 8b-1. Tried in their own slices: 7a (notification service only) and 7b. Upgrades of data: `upgrade-rows.spec.ts` of `catalog-service`.
