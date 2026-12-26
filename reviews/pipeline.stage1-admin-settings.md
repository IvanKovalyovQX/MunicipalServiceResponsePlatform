# Pipeline: stage1-admin-settings (Stage 1, slice 8b-1)

## Current state

Stage: closed · accepted by the human on 2026-12-26
Open blocking: none
Next action: none
Waiting for human: no

## Log

- **Intake (2026-12-26).** The human: "yep, add both rules, commit 8a-3 locally, then start 8b". 8a-3 is commit `b86b514`.
- **Slice check.** 8b (ADM-08 without email templates, SLA-05, STF-06) is more than one journey. Proposed: 8b-1 numeric settings of a city (this run), 8b-2 rejection reasons. STF-06 (blocking) already exists in the staff portal; proposed to trace it and not to build it again. The human confirms or changes this at Gate 1.
- **Tier (provisional): Standard.** Uses the existing permission rules; no change to them is planned. Settings change rules of complaints and files, so `risk-triage` decides about more.
- **S1 done:** both analyses MINOR QUESTIONS. Two contradictions (largest photo, wrong file named), both with a proposal in the reconcile file. **Gate 1:** stopped for the human.
- **Gate 1 (2026-12-26):** "agree with the split, continue with 8b-1". Q-1 answered; Q-2 to Q-5 go on as proposals and are confirmed at S4. `SLICES.md` shows the split.
- **S3 and S4 (2026-12-26):** spec, 12 criteria (4 P1, 8 P2), `risk.md` (Standard; accessibility and a narrow performance pass, no security pass) and `test-plan.md` written. W-1 to W-3 of the plan settled in spec and criteria. The orchestrator measures the proposed largest files with the real scanner and converter before the gate, in a copy of the repository.
- **Largest files measured (2026-12-26):** all five became `READY` within the limits; numbers in spec OI-3. **S4:** stopped for the approval.
- **Approval (2026-12-26):** the human approved criteria, plan, risk, Q-2 to Q-5 and the limits OI-2 to OI-6. Criteria locked, `REQUIREMENTS.md` changed as in spec 3.2.
- **S5 build (2026-12-26):** done by spec section 5 and the test plan. Lint, type check, unit tests, build, contract tests, the affected API tests (51) and the stories of the page (17) pass. Added beyond the plan: `FieldGroup` in `packages/ui` with a story, and the general failure message of the long form stays in the window (`position: sticky`). Without it nobody who looks at a phone would see that a save failed: the message is about 900 px above the button.
- **Deliberate breaks:** made in copies of the repository, which are deleted. All 17 of the plan were noticed, those for the page by unit tests and stories. Also noticed: an old reading kept in the cache, a message that is not sticky, a message that covers the focused field. **Not noticed:** removing `revealFocus` from the form, because Chromium keeps the place by itself. It stays for browsers that do not (as in the other forms); no test proves it.
- **S6 round 1 (2026-12-26): PASS**, 0 blockers, 0 majors, 3 minors (backlog B-04 to B-06). Full Storybook beside it: 514 passed.
- **Regression, first run (2026-12-26): not green.** Contract and E2E passed. Integration: the preparation of `complaint-service` `moderation/input.spec.ts` ran into its 60 s limit, so the script stopped and `media-service` did not run. API: 13 failed, 18 did not run. The computer slept three times during the API run (20:49 to 21:30), and the failed tests lasted as long as those sleeps. The integration failure was before the first sleep; the full Storybook ran at that time. Both suites run again, awake and with nothing else beside them.
- **Regression, reruns (2026-12-26): green.** No product or test code changed between the runs. Integration alone: 989 passed. API, second run: 1 failed (`complaint-lost-answer`, AC-21), 18 did not run. Cause: the first run, broken by the sleep, left the test's own gateway running on port 4020, and the second run talked to it. That process and a media service left by the timed-out integration file were stopped. API, third run: 1077 passed, no sleep, nothing left running. The time-out of `moderation/input.spec.ts` did not come back; that the load of the Storybook run caused it is a guess, not proven.
- **S7 preflight, round 1 (2026-12-26): passed** on three disposable copies (tester A, tester B, specialist passes). All accounts, all control actions, uploads of exact sizes and the reset work. It found one fault in the control page (a stub in place of a real short video), fixed before any tester started.
- **S7 round 1, first three checkers (2026-12-26): ACCEPTED** by `tester-a`, `tester-b` and the accessibility pass: 0 blockers, 0 majors. Minors are B-08 to B-13; one SPEC-ISSUE, B-05 (text after a lost answer), goes to the human at S8. `tester-a` first stopped because the guard did not let it read the sign-in instructions in the scratchpad. The details were sent in the brief and the same round went on; the guard was not changed. The help files stayed closed to it, so the orchestrator, who wrote them, compared them with spec 5.7.
- **S7 round 1, performance pass (2026-12-26): ACCEPTED.** Photo of 51.6 MB ready after 4.8 s, 4K video of 253 MB after 136 s with 1,017 MiB, complaint with 25 files accepted in 59 ms. Round 1 as a whole: **ACCEPTED**, 12 of 12 criteria.
- **SIGN-OFF (2026-12-26).** The human: "accept 8b-1, fix both messages after, commit locally". Both messages (B-04, B-05) are corrected in a separate small change after the slice.
- **S9 (2026-12-26):** `traceability.md`, "As built", `SLICES.md` and `docs/PROJECT-SPECIFICATION.md` are updated.
