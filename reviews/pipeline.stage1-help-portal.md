# Pipeline: stage1-help-portal (Stage 1, slice 8c-1)

## Current state

Stage: closed · accepted by the human on 2026-12-27 · review 2/3 · acceptance 1/3
Open blocking: none
Next action: none
Waiting for human: no

## Log

- **Intake (2026-12-26).** The human: "start 8c when the regression is green". The regression of 8b-2 is green; 8b-2 is commit `2998e18`.
- **Slice.** Help section of the staff portal and the admin panel: DOC-01 to DOC-05. The articles exist in `docs/help/{uk,en}`; no screen shows them.
- **Slice check (open).** Two applications are named, the limit is one. A split is decided at Gate 1, with the analyses.
- **Tier (provisional): Standard.**
- An early "agree with all recommendations and defaults" came before any question existed and is not used as an answer to Gate 1.
- **S1 and S2 (2026-12-26).** Both analyses: minor questions. Stopped at Gate 1 with eight questions.
- **Gate 1 (2026-12-26).** The human: "agree with all recommendations and defaults, start with the staff portal". Q-1 to Q-8 and D-1 to D-8 as recommended. 8c is split into 8c-1 `stage1-help-portal` (this log) and 8c-2 `stage1-help-admin`. DOC-06 added to `REQUIREMENTS.md`, `SLICES.md` updated. The analyses and the reconciliation keep the name `stage1-help` and serve both parts.
- **S3 and S4 documents (2026-12-26).** 11 criteria (P1 4, P2 7), tier Standard, narrow accessibility pass, UI E2E budget 0. `test-strategist` found nine wording problems (W-1 to W-9), all corrected. Checked by the orchestrator: the search examples on the real articles, and the names of buttons and filters in the new texts against the interface texts.
- **S4 approval (2026-12-26).** The human, after the summary: "approve all, lock the criteria and start building". Criteria, plan, risk and the three choices (related articles at the end, no "14" in the text, unfinished work survives Help) are approved; the criteria are locked.
- **S5 build (2026-12-26).** Step 1: `import.meta.glob` loads `docs/help` in `vite dev`, `vite build`, Vitest, Storybook and the type check; no fallback. Then parser, search, views, portal routes (`routes.tsx`), links, articles, texts, `turbo.json`, `ARCHITECTURE.md`. Green: `packages/ui/src/help` 52, `access.spec.ts` 45, `packages/i18n` 13, `scripts/help.spec.mjs` 12, 224 stories (help and all of the portal), type check and lint of the changed packages.
- **Deliberate breaks:** all 17 of the test plan were made in disposable copies, and each was caught by the test it was meant for (13 in two halves). Breaks 3 (search with the role of another person) and 14 (link missing in the error state) were caught by stories.
- **AC-10 build check (2026-12-26), in a copy of the repository.** `pnpm build` and `pnpm test:unit` passed. After "Перевірка збірки 7391." was added to `uk/complaints-executor.md`: `service-portal#build` was a cache miss, the two other applications were hits; `service-portal/dist` holds the sentence, `citizen-web/dist` and `admin-panel/dist` hold neither it nor "Якщо кодів не залишилося". After it was replaced by a link: `@msrp/ui#test:unit` was a cache miss and failed with `docs/help/uk/complaints-executor.md:74: this syntax is not supported`. **AC-10 passed.**
- **S6 review round 1 (2026-12-26): CHANGES REQUESTED**, 0 blockers, 1 major, 3 minors (backlog B-01 to B-03). M-1: no test noticed when paragraphs, lists or bold of an article are not shown. Fixed in tests only: `shows()` compares every piece of text and its element with the file, `readByGuest` finds every line of the article. Proof in copies: without a change 41 of 41 pass; without paragraphs 15 fail, without lists 14, numbered lists as bulleted 9, bold as plain text 10.
- **Regression (2026-12-26), on the code of review round 1:** lint, typecheck, unit, portal contract, Storybook, E2E and build green. After it only the two story files of M-1 changed; their 41 stories, type check and lint are green.
- **S6 review round 2 (2026-12-26): PASS.** M-1 closed, nothing new.
- **S7 preflight (2026-12-26): passed** on three disposable copies (v for tester A, w for tester B, x for accessibility): applications open, every account signs in, a complaint can be submitted, `identity-service` and `complaint-service` stop and start, the catalog can be reset.
- **S7 acceptance round 1 (2026-12-26): ACCEPTED** by tester A (6 criteria), tester B (4) and the accessibility pass; 0 blockers, 0 majors, no SPEC-ISSUE; minors B-04 to B-09. AC-10 by the build check.
- **Final check (2026-12-27).** On the final code: lint and Storybook (588) green.
- **S8 (2026-12-27).** The human: "accept", with the nine minor remarks left in the backlog.
- **S9 (2026-12-27).** Traceability, "As built", `SLICES.md` and the product specification updated. Nothing is committed. Run closed.
