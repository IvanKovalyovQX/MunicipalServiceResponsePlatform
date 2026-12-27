# Pipeline: stage1-help-admin (Stage 1, slice 8c-2)

## Current state

Stage: closed · accepted by the human on 2026-12-27 · review 1/3 · acceptance 1/3
Open blocking: none
Next action: none
Waiting for human: no

## Log

- **Intake (2026-12-27).** The human: "yep" to committing 8c-1, correcting the "Unrouted" text in a separate commit and starting 8c-2. Commits `3140903` and the one after it, local only.
- **Slice.** A platform admin reads and searches the help in the admin panel and reaches the right article from the five city pages; new article with the first steps: DOC-01 to DOC-05 (panel).
- **Tier: Standard.** Uses the existing access rules; no service, API, event or data change.
- **S1 and S2: not repeated.** The analyses and Gate 1 of slice 8c covered both applications (`ba-*.stage1-help.md`, `reconcile.stage1-help.md`, Q-1 to Q-8 and D-1 to D-8, answered on 2026-12-26).
- **S3 (2026-12-27).** 9 criteria (P1 3, P2 5, P3 1); tier Standard; only a very narrow accessibility pass. Added after the check of both documents: the order in which a city is set up (article `panel-first-steps`) and P-8, the portal is named in two articles (risk R-2).
- **S4 plan (2026-12-27).** 4 criteria by unit tests, 5 by stories, no API, contract or E2E test. `test-strategist` found 8 wording problems (W-1 to W-8); all are corrected. The most important: the units of the five departments that a city starts with have no executors either, and the article now says so.
- **S4 approval (2026-12-27).** After the summary the human wrote: "approve all, lock the criteria and start building". Criteria, plan, risk and P-1 to P-8 are approved; the criteria are locked.
- **S5 build (2026-12-27).** Articles exactly as in 5.6 to 5.8, order, turbo inputs; panel: `help-pages.tsx`, header link, page links, return paths. No text key, dependency, service or API change. Every story of the panel's pages now ends with a check of its help links (`expectHelp`, parameter `help`).
- **Change of a present test that the plan had not listed:** `markdown.spec.ts` counts the article files, 22 before and 24 now.
- **Deliberate breaks (test plan 6): all 10 caught,** made in disposable copies. 1, 2, 3 and 5 were made together, and 4, 7 and 8 together; 5 leaves the page, so also later stories of `Admin/Help` failed in that run.
- **Build check AC-08 (2026-12-27): PASS,** in a copy. Second build: all three applications from the cache. After the sentence was added to `panel-first-steps.md` only: `admin-panel` and `service-portal` built again and contain it; `citizen-web` came from the cache and contains neither the sentence nor the title. Main script of the panel: 643 KB, 191 KB compressed.
- **S6 review round 1 (2026-12-27): PASS.** 0 blockers, 0 majors, 2 minors (backlog B-01, B-02).
- **Regression (2026-12-27): green.** Lint, type check, unit, contract of the panel (43), Storybook 609, E2E 18, build. API and integration suites not run, as the plan says: no service, API or data change.
- **S7 round 1 started (2026-12-27).** Copies v (tester A, 83xx), w (tester B, 85xx), x (accessibility, 87xx); preflight passed for all three.
- **S7 acceptance round 1 (2026-12-27): ACCEPTED** by tester A (5 criteria), tester B (3) and the accessibility pass; 0 blockers, 0 majors, no SPEC-ISSUE; minors B-03 and B-04. AC-08 by the build check.
- **S8 (2026-12-27).** The human: "accept 8c-2, make the four small fixes, mark it done".
- **Fixes after the acceptance (2026-12-27).** Backlog B-01 to B-04: three wordings in the articles (with `spec.md` 5.6 and 5.8 and their tests) and the title of a test. The locked criteria were not edited; spec section 8 names the two places where they now differ. Run afterwards: lint, type check, build, unit of `ui`, panel and portal (166, 83, 120), article scripts (28), the 54 help stories: green. Not repeated: E2E, contract, the other stories; their code did not change.
- **S9 (2026-12-27).** Traceability, "As built", `SLICES.md` and the product specification updated. Nothing is committed. Run closed.
