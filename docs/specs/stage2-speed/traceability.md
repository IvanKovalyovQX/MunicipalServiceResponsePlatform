# Traceability: stage2-speed (11h-3)

Results of 2026-12-31. Integration tests and browser journeys were not run (owner's rule); API, contract, Storybook and `test:look` were not run, because no product code changed.

| Requirement | AC | Evidence | Result |
|---|---|---|---|
| NFR-04 | AC-01 | `tests/perf/speed/history.spec.ts` | pass |
| NFR-04 | AC-02 | `history.spec.ts`, `run.spec.ts` | pass |
| NFR-04, ANL-01 | AC-03 | `statistics.spec.ts` | pass |
| NFR-04, NFR-05 | AC-04 | The one full `pnpm test:speed`, record in `SPEED.md` 3 | pass |
| NFR-04 | AC-05 | `SPEED.md` 2 to 4; code review | pass |
| | AC-NFR-01 | `lifecycle.spec.ts`, `safety.spec.ts`; lists of containers, start times and volumes before and after the run | pass |
