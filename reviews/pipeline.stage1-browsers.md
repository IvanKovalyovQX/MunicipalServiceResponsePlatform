# Pipeline: stage1-browsers (slice 9d-2)

## Current state

Stage: closed 2026-12-28 · review 1/3 · acceptance 2/3
Open blocking: none
Next action: none; 9e follows
Waiting for human: no

Tier: Standard. Tests and test tools; no planned product change.

## Log

- **2026-12-28.** Started after the acceptance of 9d-1. S1 and Gate 1 were done for all of 9d; decisions taken over in `reconcile.stage1-browsers.md`.
- **S3 (2026-12-28).** Specification with 8 criteria (P1 4, P2 4); risk: Standard, no specialist pass, 3 charters. Tried: Option+Tab in WebKit works, the four ports are free, the first story after opening the page does not take the language yet. Added from the risk list: proxy on this computer only, API and speed tests unchanged.
- **S4 (2026-12-28).** Test plan: 8 criteria, all proved by automated tests and recorded runs, no new journey, one tester for 3 charters and the after-run checks. R-0 changed so that it does not depend on the Firefox permission. Gate 2 presented.
- **Firefox left out (2026-12-28).** The human: "skip FF". It still did not start; the folder was not there. AC-01 removed before locking, command now `pnpm test:webkit`, 7 criteria (P1 3, P2 4). A person tries Firefox in 9e. Gate 2 presented again: "skip FF" is not taken as the approval of the rest.
- **Gate 2 (2026-12-28).** The human: "approve all, lock the criteria and start building" (7 criteria). **S5 started.**
- **S5, stories (2026-12-28).** `pnpm test:storybook` plays every story in `uk` and in `en`: 613 and 613 passed, 53 s and 22 s (before: one run, 47 s). A-5 true, with `lang` set before the story plays. Probe P-3: each run failed only for the story of the other language and named it, exit 1; removed, tree as before.
- **S5, WebKit (2026-12-28).** Proxy, certificate, switch, runner with 30 fast tests (`node --test`, as `api-tests` does, so no new dependency; the plan had said Vitest). A-1, A-2, A-3, A-4 true. First full run: 15 of 17; the two others ran out of time. Cause: the journeys never closed their windows and Playwright goes on recording a trace of each, which slows WebKit down (same run without recording: under 1 s per journey; maps alone do not slow it). `newBrowser` now closes the windows of earlier journeys. Second run: `PASSED`, 9 of 9 and 8 of 8, 1.3 min. No product change.
- Lint, format, types, unit tests: passed. **S6 round 1** started; R-0, P-4, P-5 and `pnpm test:e2e` run beside it, because they change no files.
- **Runs without a change of files (2026-12-28).** `pnpm test:e2e` (Chromium, http): 17 journeys and the setup passed, exit 0. R-0 (no WebKit): `NOT RUN` with the reason and the install command, exit 1. P-4 (no `openssl`): `NOT RUN`, names `openssl`, exit 1. P-5 (interrupted in the journeys): `INTERRUPTED, no result`, exit 130; no folder, no listening port and no key left.
- **S6 round 1.** PASS, 8 minors (W-1 to W-8).
- **Probes P-1, P-2 (2026-12-28).** One of the eight broken: `PASSED`, 9 of 9 and 7 of 8, title named, exit 0. One main journey broken: `FAILED`, 8 of 9, title named, exit 1. The first try of P-2 changed nothing by my mistake and was repeated.
- **S7 round 1 (2026-12-28).** Tester: 0 blockers, 1 major (D-1), 2 minors (W-9, W-10). D-1: a date typed into the queue filters "from" and "to" was not accepted, in both engines and since the filters exist, because every key went into the address and the field was written anew. Repaired within D-01 (one application, no contract, text or permission): `day-field.tsx` keeps what is typed and hands on a finished year, or anything when the field is left. New story `DateTyped` failed before the repair and passes after it, in both languages; real keys in WebKit and Chromium: old code wrong, new code right.
- **S7 round 2** started: D-1 only.
- **S7 round 2.** ACCEPTED: D-1 fixed, 0 blockers, 0 majors, 2 minors (W-11, W-12). The calendar popup was tried in Chromium only. The held stack was stopped and the complete set started on the final tree.
- **Complete set (2026-12-28).** All passed except integration of complaint-service: "The service did not start" in one file, twice, in different files. My first explanation (a port used by an outgoing connection) was wrong; a port on which another program listens gives exactly this error (tried on purpose). Record and W-13.
- **Human:** "accept 9d-2, commit locally, then start 9e", sent while the set was running and before the failure was known: asked again.
- **S8 (2026-12-28).** Human: "yep" to accepting 9d-2 with the known test failure, a local commit, a separate commit for the test helper, then the analysis of 9e.
