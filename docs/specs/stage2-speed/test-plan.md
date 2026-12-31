# Test plan: stage2-speed

E2E budget: 0. The measuring tool itself is tested with unit tests, as in `stage1-speed`.

| AC | Layer | Test |
|---|---|---|
| AC-01 | unit | new spec in `tests/perf/speed`: events of each state go through `parseEvent` of the contract and `applyEvent` of `analytics-service`, compared with the complaint |
| AC-02 | unit | `judge.spec.ts`, `run.spec.ts` (new faults of the stand-in) |
| AC-03 | unit | spec of the reads: a good answer and one broken answer for each condition |
| AC-04 | speed run | `pnpm test:speed`, once |
| AC-05 | review | SPEED.md |
| AC-NFR-01 | unit; by hand | present `lifecycle.spec.ts`, `safety.spec.ts`; `docker ps -a` and volumes before and after |

**Before the review:** lint, types, all unit tests. **Not run:** integration, browser journeys, API, contract, Storybook and `test:look` (no product code, contract or interface changes).

No specialist pass: the slice is itself the performance check, and changes no product code.
