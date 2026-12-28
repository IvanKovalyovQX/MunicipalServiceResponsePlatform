# Pipeline: stage1-speed (slice 9c)

## Current state

Stage: closed · review PASS after round 2/3 · acceptance PASS after round 2/3
Open blocking: none
Next action: none; 9d only with the human's approval
Waiting for human: no

Tier: Standard. A measuring command and its record; no rule of permissions, data or contracts changes. Raised if the measurement leads to a change of the product.

## Log

- **S1 (2026-12-27).** Started after the human's "yep, commit 9b-2 locally, then start 9c".
- **Gate 1 (2026-12-27).** S-1 to S-6 and the defaults: as recommended.
- **S3 (2026-12-27).** Spec with 12 criteria (6 P1, 6 P2), risk: performance pass, one, narrow. Added after the risk report: slowing proved for map tiles too (P-14), refusal beside another disposable system (P-15).
- **S4 (2026-12-27).** Test plan: 11 criteria automated, 1 by reading. Nine SPEC-ISSUEs, all applied before the approval.
- **Gate 2 (2026-12-27).** The human: "approve" (criteria, test plan, risks, P-1 to P-15, removal of the four old scripts). Criteria locked.
- **S5 (2026-12-27/28).** Built. The three open points of spec section 7 are proven: tiles come from the disposable storage, every admin list of Kyiv has data, a full run takes about six minutes. Trials (not release results): `--only map` 2.17 s at most, `--only reads` p95 293 ms at most, `--only mix` 361 ms at most with 71 connections. Live cases L1 to L4 and a killed run with its manual cleanup: nothing left. Found and fixed by them: Ctrl+C reached the docker commands of the removal; the wait for the tools of an import found nothing; a long container name was hidden in the refusal.
- **Regression (2026-12-28).** `perf-tests` 77 unit, 5 browser; backup 236 integration (with `safety.spec.ts`) and 20 system; `scanner-*` 5; `status-seen` 1; typecheck, ESLint, Prettier green. Earlier runs in the night failed because the computer slept on battery; repeated awake without a change of code.
- **Order.** The full run comes after the review: a fix in measuring code would make an earlier one worthless.
- **S6 round 1 (2026-12-28).** 0 blockers, 2 majors, 9 minors (backlog). M1: `withClient` takes the lost connection, the sampler has a handler, `orchestrate` turns stray errors into a reason; tests in `lifecycle.spec.ts`; live Ctrl+C twice in `data` and in `mix`: clean. M2: the stages moved from `cli.ts` to `run.ts`, which `run.spec.ts` runs through `orchestrate` and `verdictOf` with stand-ins; four deliberate breaks were each caught.
- **S6 round 2.** PASS, two more minors (backlog 10, 11).
- **Full run.** `SPEED: PASSED` in five minutes; development data identical before and after.
- **S7 round 1.** A-01 and F-1 (majors) fixed; second full run `SPEED: PASSED`. 14 minors to the backlog.
- **S7 round 2.** Performance retest: accepted, F-1 closed. All 12 criteria pass.
- **S8 (2026-12-28).** The human: "accept 9c, fix the sentence, commit locally". Backlog 12 done.
