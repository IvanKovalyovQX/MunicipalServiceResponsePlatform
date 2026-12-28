# Acceptance criteria: stage1-browsers (slice 9d-2)

Locked once the human approves the slice. Priority: P1 blocks release, P2, P3. "D-", "J-" and "R-" refer to `spec.md`. AC-01 (Firefox) was taken out before the approval ("skip FF", 2026-12-28); its number is not used again.

## Test conditions

This computer; `pnpm infra:up` done, `pnpm dev` stopped, no other test run at the same time; Playwright 1.66.1 with its WebKit. The test stack and its data are those of the journeys.

## Criteria

**AC-02** (P1) ← NFR-01, NFR-02, D-02, D-03

- Given the test conditions
- When `pnpm test:webkit` runs
- Then J-1 to J-9 of `spec.md` 4.2 pass in WebKit in one run, without a retry, a skipped test or step, or a weaker assertion (only the differences of `spec.md` 4.3), signing in as resident, staff member and platform admin over `https`, with the photo of J-4 and the evidence of J-7 loaded from file storage and the map of J-3 drawn; the summary line reads `PASSED` with the browser version and 9 of 9 main journeys; the exit code is 0

**AC-03** (P2) ← NFR-03, D-03

- Given the test conditions
- When `pnpm test:webkit` runs
- Then R-1 to R-8 also run (17 tests in all, none skipped); the summary names each of the eight that failed; such a failure does not turn `PASSED` into `FAILED`; R-1 to R-3 move with `Alt+Tab` to the same targets as in Chromium and check the same focus

**AC-04** (P1) ← D-03, D-06

- Given (a) a computer state in which WebKit cannot start; (b) a main journey made to fail; (c) `openssl` not on the path
- When `pnpm test:webkit` runs
- Then (a) the result is `NOT RUN` with the reason and what to do; (b) the result is `FAILED`; (c) the message names `openssl` and the result is `NOT RUN`; in all three the exit code is not 0, and a browser that did not run is never shown as passed

**AC-05** (P1) ← NFR-01, NFR-03, D-04

- Given the stories of the repository
- When `pnpm test:storybook` runs
- Then every story with a `play` function, the first of each file included, runs it once with the page in `uk` and once in `en`; the output gives the result and story count of both; no story is left out of a language; the exit code is 0 only if both pass, and a `play` that fails in only one language makes it not 0 and names the story and the language

**AC-06** (P2) ← D-02

- Given a clean tree before the run
- When `pnpm test:webkit` has ended, passed or failed
- Then the run has created no certificate or key in the repository (tracked or ignored), its certificate directory is gone, its proxy accepted connections from this computer only and no longer listens, no certificate was added to the computer's trust settings, and the four cookies of a signed-in visit still carry `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax` and `Path=/` (the slice changes none of them)

**AC-07** (P2) ← D-06

- Given the test conditions
- When `pnpm test:e2e` runs
- Then it runs the 17 journeys once, in Chromium only, with the applications, API and storage on the same `http` addresses as before this slice, and passes; it starts no certificate step or proxy; `pnpm test:api` and `pnpm test:speed` keep their `http` addresses too

**AC-08** (P2) ← D-01, D-03, D-05

- Given the runs of AC-02, AC-03 and AC-05 are done
- When a reader opens `reviews/checks.stage1-browsers.md`
- Then it has the date, the commit, the version of WebKit, a result for each of the 17 journeys, the story count and time per language, every browser difference used, every repair or exception, and states that Firefox, real Safari, a real phone and the built files are not proved; `README.md` names `pnpm test:webkit` and when to run it
