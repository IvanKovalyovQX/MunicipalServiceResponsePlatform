# Test plan: stage1-look-complaints (slice 10b-3)

Inputs: `spec.md`, `acceptance-criteria.md` (not approved yet), `risk.md`, `docs/app-core/TESTING.md`. Baseline: commit `98693f0`. Nothing was started or run. What is said here about today's behaviour is read from the code. Section 10 lists what must be settled before approval.

## 1. Layer map

`integration` is a Storybook story played by the test runner in Chromium, with the runner checks of `packages/ui/.storybook`. `ui` is the black-box tester with a headless browser. `automated` means a passing check is the evidence. Letters point to sections 3 and 4; `E` is the existing stories.

| AC-ID     | Behaviour (short)                | Layer           | Why this layer                                                         | Test location (planned) | Acceptance check |
| --------- | -------------------------------- | --------------- | ---------------------------------------------------------------------- | ----------------------- | ---------------- |
| AC-01     | Order of the own page            | integration     | Order, widths and "in sight" need layout; every state is drawn by data | S1                      | ui               |
| AC-02     | Reopening: place, message, focus | integration     | A fake port gives each answer, also those hard to produce for real     | S2, m-6, E              | ui               |
| AC-03     | Public page                      | integration     | Public answers and reader roles are props                              | S3, E                   | ui               |
| AC-04     | Followed page, no-page states    | integration     | Slow, failing and unknown are fakes                                    | S4, E                   | ui               |
| AC-05     | "My complaints"                  | integration     | Cards, "Show more" focus, guest                                        | S5, E                   | ui               |
| AC-06     | Account and "account deleted"    | integration     | Blocks, sizes, question, focus                                         | S6, E                   | ui               |
| AC-07     | Nothing else changes             | integration     | Existing stories hold the actions; appearance is a one-off comparison  | E, U2, B1               | ui               |
| AC-NFR-01 | Contrast, forced colours, link   | integration     | The runner emulates forced colours and reads computed colours          | R1, S7, U1              | ui               |
| AC-NFR-02 | Order, keyboard, names           | integration     | Real Tab walk, DOM order against boxes, roles and names                | R2, S1 to S6, B1        | ui               |
| AC-NFR-03 | Narrow, low, long content        | integration     | The runner sets sizes and text spacing                                 | R2, S8                  | ui               |
| AC-NFR-04 | A change of size loses nothing   | integration     | The runner turns the page and compares the same elements               | R3, S9                  | ui               |
| AC-NFR-05 | Weight, origin, libraries        | acceptance-only | One-off measurement against `98693f0`; no permanent size test          | M1, M2, U2              | automated        |

Placement: no new unit test except where the build puts the order of the dates into a pure function (then `vitest` beside it, as `dates.spec.ts`). No contract, API, integration-with-database or new E2E test: no service, contract, schema, permission or configuration change. "Public answers hold no author data" (AC-07) stays with API-05 and API-23; U2 shows that nothing behind them changed.

## 2. Order of work

Red first: write the check, run it on the old code, record the red result in the pipeline log. Where the old code already passes, make the named temporary change, see red, revert. A check that was not seen red is reported as such.

| Step | What                                                                                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Before any code change: keep the old Storybook outside `storybook-static` (B1); build the three applications from a `git worktree` of `98693f0` (M1); take the "before" pictures of spec section 7 |
| 1    | Runner R1 to R3 on unchanged code, each with its seeded fault. A finding on a portal or admin story is a named entry with a backlog ID, not a fix                                                  |
| 2    | m-6                                                                                                                                                                                                |
| 3    | S1 to S4 red, then `complaint-view`, `followed-view`, dates. S2 status-change cases by the temporary `key`                                                                                         |
| 4    | **Early look by the human:** resolved own page and account at 360 x 640 and 1280 x 800                                                                                                             |
| 5    | S5, S6 red, then list and account. S7 red, then C-13                                                                                                                                               |
| 6    | S8, S9, then the gate (section 9), B1, M1; final look                                                                                                                                              |

## 3. Checks

### 3.1 Runner (`look-checks.ts`, `test-runner.ts`)

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                                         | Red first                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| R1  | Forced colours on pages: every new block (one class name, matched as `[class*="_<name>_"]`) and every card in `main` has a solid edge. Today only cards inside a `dialog` are checked                                                                                                                                                                                                         | Remove the block border once, then the card border                      |
| R2  | No new code: residents' page stories get `header: true` (Tab walk, frames, no jump back, 320 px) and `windows`, `focusAt`                                                                                                                                                                                                                                                                     | Put one part out of place with CSS `order` once: "the focus jumps back" |
| R3  | `turns` on a page. Today `contentOfWindow` returns `no window` without a modal dialog, before and after, so **a page story with `turns` passes without checking anything**. Read `main` when no dialog is open: same elements (textarea, form, alerts, status, video), same values and text; a video that played is not `paused` and its `currentTime` goes on. No dialog and no `main` fails | A `key` on the view that depends on `innerWidth >= 768` once            |

### 3.2 Stories

All run in `uk` and `en`. Extend the listed files and `story-data.ts`; texts come from `@msrp/i18n`.

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Location                                                                                  | Red first                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| S1  | Own page for W, P, C, J, T with the real `Reopening` slot, 360 x 640 and 1280 x 800: the parts in AC-01 order by DOM and by boxes; dates oldest first, two closings of one day with times; no date under the status; no evidence block for W and P; column 328 and at most 640; gaps at least 16; 2 px `--resolved-ink` edge; C: evidence heading in sight with `scrollY` 0; headings h1, h2, h3 and 20 and 18 px; "Мої звернення" and the object link 44 px high | `my-complaints.stories.tsx`                                                               | Back link is last, dates stand under the status, no "Опис" heading                                             |
| S2  | One story each: success, empty, changed (page becomes "Очікує" at `reread`), expired (`canReopen` false), service down, cancel. Message above "Опис", focused and in sight, typed reason kept; the form is the same element before and after. Cancel without a button left: focus on `h1`                                                                                                                                                                         | `reopening.stories.tsx` (`Available`, `ChangedMeanwhile`, `Expired`, `Mistakes` extended) | Old code keeps the message (same slot): give the slot `key={status}` once. "In sight": remove `takeFocus` once |
| S3  | Guest, other resident, author on: waiting; resolved; all evidence hidden; resolved twice with one earlier photo hidden. Order as AC-03; dates only "Подано" and "Вирішено"; notes in their places; joining button keeps place and focus; no number, comment or reason term. Resolved and followed: after "Не стежити" the focus is not on `body` (SPEC-ISSUE 2)                                                                                                   | `complaint-page.stories.tsx`                                                              | Old order and no "Опис"; note alone has no heading; focus is lost on old code                                  |
| S4  | Followed: the exact order of AC-04 and nothing else (keeps the no-`img`, no-`link`, no-`list` assertions). Files message directly under the status on own and public page. Guest link of the not-found page 44 px                                                                                                                                                                                                                                                 | `complaint-page.stories.tsx`, `my-complaints.stories.tsx`                                 | Date line stands above the category; files message is last                                                     |
| S5  | List with resolved, rejected, failed files: card edges, 8 px apart, column width; only the number link is a link. Two pages: after "Show more" the first new entry has the focus and is in sight. Phone button full width                                                                                                                                                                                                                                         | `my-complaints.stories.tsx`                                                               | No cards                                                                                                       |
| S6  | One block with e-mail, state, "Вийти"; delete button at least 32 px below, outside it; 448 px; phone widths; question opens with focus not on delete; failed deletion keeps the focus in the question; deleted: one block, heading focused                                                                                                                                                                                                                        | `account.stories.tsx`                                                                     | No block                                                                                                       |
| S7  | The link in the ended-session alert of the form has the `--accent` colour. Own page and account with marks, form with error: field and button edges are `--field` or `--accent`                                                                                                                                                                                                                                                                                   | `report.stories.tsx` `SessionEnded`, S2, S6                                               | Link is the browser's blue on old code                                                                         |
| S8  | 320 x 568, 360 x 640, 320 x 256, 1280 x 800, 640 x 400 (stands for 200%), with spacing: e-mail of 100, description of 2000, reason of 1000 (`UNBROKEN`), longest names, 5 files, 3 earlier closings; rejected with earlier closings; all hidden                                                                                                                                                                                                                   | page and account stories                                                                  | A fixed height with hidden overflow on one block, then one element wider than the window                       |
| S9  | `turns` 640 x 360, 1280 x 800, 360 x 640 on: form with reason and error; refusal; success; playing video (story records a short clip from a canvas); delete question                                                                                                                                                                                                                                                                                              | `reopening`, `my-complaints`, `account` stories                                           | R3                                                                                                             |

**m-6, `Reopening/FieldInLowWindow`.** It passes on old code: the walk brings a field that is wholly out of sight into view whole, without the fix. Change the play so that the field gets the keyboard focus while it is already cut by the lower edge with its first line in sight (scroll to that position, then Tab from the control before it), at 360 x 480 and 1280 x 480, and assert that its whole box is in the window. It is done only when it fails with `onFocus={revealField}` removed from `packages/ui/src/fields.tsx` (temporary) and passes with it. Not tried.

Existing assertions: none should change. The dates block must not be a named list containing "Докази виконання", and `Subscriber` requires no list at all on the followed page: draw the dates as lines, or report the need to narrow that assertion. `LeavingARejectedOne`, `ReopeningWithoutAnyAnswer`, `SessionEndsAtReopening` run unchanged.

### 3.3 Static and one-off

| ID  | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Red first                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| U1  | `tokens.spec.ts`: `--field`, `--accent`, `--resolved-ink` on the block surface; add a pair only if missing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Exists for the first two                                               |
| U2  | `git diff 98693f0 -- services packages/contracts packages/i18n` is empty; `git diff 98693f0 -- '**/package.json' pnpm-lock.yaml` shows no new runtime dependency; `complaint-pages.tsx`, `account-pages.tsx` unchanged                                                                                                                                                                                                                                                                                                                                                                           | Read at the gate                                                       |
| B1  | Old against new Storybook, not committed. Story ids from each `index.json`: none removed or renamed. `ariaSnapshot()` in `uk` and `en` and pictures at 360 and 1280. **Must be identical:** every portal and admin story, staff windows and headers, object window, object search and history, map, header, sign-in, registration, shared `packages/ui` stories. **May differ:** own, public, followed pages, "My complaints", reopening, account, account deleted, complaint wiring, the page part of `public-notes`; in the form only the colour of the link. Any other difference is a defect | A build against itself gives 0; it must report the allowed differences |
| M1  | Gzip sum of all `.js` and `.css` of each application, built with `tests/human/src/build-app.mjs` from the worktree and from the result: growth at most 10 kB each; no new `url(`, `@import` or `src` of another origin                                                                                                                                                                                                                                                                                                                                                                           | A build against itself gives 0                                         |
| M2  | Requests recorded while the changed pages are opened on the local system, old and new: no new origin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | The old list is the reference                                          |

## 4. Browser journeys

All run without change. Read from the code: their names and roles stay, as long as spec section 5 holds.

| Journey             | Covers here                                                                    | What must stay true                                                                 |
| ------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `reopen-journey`    | Own page on a phone, reopening with real reread, public page, earlier evidence | "Earlier evidence" is a `section` with that heading; list "Evidence"; one "Waiting" |
| `followed-rejected` | Own page from the object window, object link, followed page, "Unsubscribe"     | One link with the street name in `main`; focus on `h1`                              |
| `resolve-complaint` | Public resolved page with photo and video                                      | List "Evidence"                                                                     |
| `submit-complaint`  | Own page and "My complaints" after sending; the form (C-13)                    | Header link "My complaints"; number link                                            |

**Account deletion has no browser journey.** None is proposed: S6, `account-pages.spec.tsx` and API-20 prove the question, the call and the result, and this slice changes only layout there. No journey changes, no new file, no new `test()`.

Chromium: the four files. WebKit: `pnpm test:webkit` takes no arguments, so it runs all journeys. Not run here: what stays unproven is real data through the new order (G-1 on a real reread) and anything in WebKit.

## 5. Black-box tester (`ui`, headless)

Running local system, invented data, `uk` and `en`. Does not rerun stories or journeys.

- AC-01, AC-03, AC-04: the five complaints and the public variants as guest, follower, other resident, author.
- AC-02: success, empty, second tab, service stopped. "Time ended" cannot be produced by hand in the interface; S2 is its evidence.
- AC-05, AC-06: list with two pages, guest return, account, question, deletion of a throwaway account.
- AC-NFR-01 to -04: forced colours dark and light, keyboard only, the sizes and text spacing, rotation with a playing video and an open question.
- AC-07: usual actions, one moderation form, portal evidence, one admin window, the object window; request list (M2).

## 6. E2E budget

**0 new journeys, 0 changed.** No `playwright-test-planner` or generator work.

## 7. Regression scope

- All stories of the three applications in both languages: `PageLayout`, `form.module.css`, `complaints.module.css`, `fields.tsx` (temporary change) and the runner are shared.
- Named: `my-complaints`, `complaint-page`, `complaint-wiring`, `reopening`, `account`, `report`, `object-complaints`, `public-notes`, `header`; portal complaint card, waiting list, moderation, evidence.
- Unit: `account-pages.spec.tsx`, `reopen-draft.spec.ts`, `dates.spec.ts`, `tokens.spec.ts`, `run-result.spec.mjs`.
- Journeys: the four of section 4.

## 8. Data and environment

Story data: the states of section 3, 100-character e-mail, 2000 and 1000 characters without spaces, 3 earlier closings, two on one day, a recorded clip. Journeys and tester: local stack with the test city (`pnpm infra:up`, `db:migrate`, `db:seed`), Chromium and WebKit, accounts from the API test fixtures, no `try:system` at the same time. No real personal data, feature flags or new stubs.

## 9. Gate

During the build, affected only: `pnpm --filter @msrp/ui test:unit`, `pnpm --filter citizen-web test:unit`, `pnpm --filter @msrp/ui build:storybook`, then `node packages/ui/.storybook/run-tests.mjs <story file>`; type check of touched packages. After a change to the runner or a shared CSS module, all stories.

**Before acceptance**, once on the frozen tree: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm build`, `pnpm test:storybook`, U2, M1, B1, the four journeys in Chromium, `pnpm test:webkit`.

**Before the last human check:** if nothing changed since, the results above stand. After any fix, run the whole set again on the final tree, and take the "after" pictures from that tree.

The record says what ran and its exit status. Contract, API, integration and database tests are not run: U2 shows no change behind them.

## 10. SPEC-ISSUES and gaps

Found while mapping and settled in the spec and the criteria before approval:

1. Public dates list every closing that the public answer has; one whose evidence is all hidden is missing there. The note on hidden evidence then stands in "Докази виконання".
2. After "Не стежити" on a resolved public page the button disappears: the focus goes to the `h1`. New behaviour, red on old code.
3. C-13 also covers the guest's "Увійти" in the "Мої звернення" tab of the object window. It is the only difference that B1 may show in the object window; a check of its colour joins S7.
4. Blocks: reason, facts, evidence, "Опис", dates. The earlier evidence is none. R1 follows this list.
5. After "Скасувати" the focus is on the page heading when "Відкрити повторно" is gone.
6. The object link in the facts is held to 44 px.

Notes and limits:

7. Spec section 10 asks for a status change at "expired"; an expired complaint stays resolved, so S2 changes `canReopen` only.
8. OI-1 (agreed): S10, stories of the sent message in `report.stories.tsx`: the link "Мої звернення" stands above "Закрити", is at least 44 px high, leads to the page of own complaints and asks nothing; red on old code. B1 may differ in the sent message only by it. OI-2: the heading does not change.
9. "Announced" is proven as names, roles and status regions only. 640 x 400 stands for 200% zoom; emulated forced colours for a real contrast theme. Real Safari, screen reader speech, a real phone: 9e-2.
10. Appearance has no permanent guard until the snapshots of 9f; B1 and M1 are one-off.

## Counts

- Criteria: 12. Layers: integration 11, acceptance-only 1, unit 0, contract 0, api 0, e2e 0.
- Acceptance check: `ui` 11, `automated` 1 (AC-NFR-05).
- E2E budget: 0 new journeys, 0 changed; 4 existing ones run.
