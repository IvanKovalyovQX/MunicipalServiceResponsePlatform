# Backlog: stage1-speed (slice 9c)

From code review round 1 (`code-review.stage1-speed.md`, minors 1 to 9). None affects the present result.

1. `orchestrate.ts`, `system.ts`: errors of the removal are not shown after a signal, and a failed wait for the import tools skips the removal by name.
2. `system.ts`: a signal in the milliseconds after `Scenario.build` is seen only by the next step.
3. `safety.spec.ts`: the refusals do not assert that no connection was made, as the test plan asks.
4. The order of `checkAll` (no container before the other checks) has no test.
5. Rounding can show 499.96 ms as 500 ms and 3,001 ms as 3.00 s. The verdict uses the exact value.
6. `reportOf` has no test; only the filter `clean` has one.
7. Refused database connections are searched for in the mix, not in the map stage.
8. A signal in the first moments, before anything is started, ends with exit code 1 without `SPEED: INTERRUPTED`.
9. `turbo.json`: the sources of `citizen-web` and `complaint-service` are not inputs of the cached unit tests.

From code review round 2:

10. `run.ts`: no test notices when the handler of the connection sampler is removed. `orchestrate` is a second line of defence.
11. `orchestrate.ts`: a stray error is recorded as a reason but does not end the stage under way.

From acceptance (tester B, R1 to R7):

12. Done at the sign-off: `SPEED.md` says that stopped containers are not noticed after a power-off.
13. `SPEED.md`: interrupted runs and runs that fail early write no record; a `PARTIAL` record does not belong in section 3.
14. `SPEED.md` section 4: the old entry has a form now, but no instruction.
15. `TESTING.md` section 7: "load test for NFR-04" stands beside `pnpm test:speed` for NFR-04; say which is which.
16. NFR-06: no listed test closes a complaint while email is unavailable (belongs to API-16, 9f).
17. PRT-04: the reject test asserts the reason on the own page, not the status `REJECTED`.
18. The recorded run was made with uncommitted changes. Ask for a run on a committed state before a release.

From the performance audit (F-2 to F-8):

19. No test proves the latency of 170 ms or the upload speed.
20. The record shows neither the connection profile nor the times of the probes.
21. The kB column is not explained and seems 124 to 177 kB low.
22. No test fails if job times or database settings are no longer applied.
23. Rounding, see 5.
24. `SPEED.md` does not say that the mix lasts only about 7 s.
25. `ANALYZE` is ensured only for the complaint database.
