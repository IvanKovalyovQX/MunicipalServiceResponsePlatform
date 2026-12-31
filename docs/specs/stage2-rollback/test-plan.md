# Test plan: stage2-rollback

E2E budget: 0.

| AC | Layer | How |
|---|---|---|
| AC-01, AC-02 | trial by hand, once | spec 4.3, R1 to R5, through commands and the API; script and snapshots in the scratch folder, not committed |
| AC-03 | trial by hand, once | spec 4.3, R6 to R8 |
| AC-04 | unit, then the trial | new spec for the choice of services in `tools/backup` |
| AC-05 | review | the command of section 2 is run; documents read |
| AC-NFR-01 | by hand | lists of containers and volumes before and after |

Before the trial the comparison of snapshots is shown to notice a changed row, a missing row and a missing file.

**Checks before the review:** lint, types, all unit tests. **Not run:** integration suites (backup and restore included), browser journeys, API, contract, Storybook, `test:look`, `test:speed`.

Order: tool and unit test, review of them, trial, documents, second short review of the documents. The trial needs about 5 GB of Docker space and no mains power, because no time is judged.
