# Code review: stage1-help-admin (slice 8c-2), round 1

**Verdict: PASS.** Blockers 0, majors 0, minors 2.

## Scope

Working tree against `8dd30b4`: `apps/admin-panel`, `apps/service-portal/src/help-pages.stories.tsx`, `packages/ui/src/help`, `docs/help`, `scripts/help.spec.mjs`, `turbo.json`, `SLICES.md`. The shared help components of 8c-1 were reviewed only where this diff changes them. Not reviewed: `reviews/acceptance-state/`.

## Blockers and majors

None.

## Minors (backlog, no effect on the verdict)

- **m-1. "Here" in the first steps article is also read in the portal.** `docs/help/en/panel-first-steps.md:10` ("Here you set up the published cities") and `docs/help/uk/panel-first-steps.md:10` ("Тут налаштовують опубліковані міста"). The article is shown in both applications (D-13). A platform admin who reads it in the portal can take "here" for the portal. `risk.md` R-2 asked that the article never say "here". The next sentence names the portal, so the harm is small. The files equal the approved text of spec 5.6, so this is a wording question for the human, not a build error. Confidence: high on the text, medium on the effect. Suggestion: "In the panel you set up the published cities." / "У панелі налаштовують опубліковані міста." The spec block and the files must change together, because the test compares them.
- **m-2. The new return-path rows run under the title of an older slice.** `apps/admin-panel/src/session.spec.ts:76-88`: the rows for `/help` are reported as "AC-01(c) D-06: after sign-in ...". Only a comment names `stage1-help-admin AC-03`, so a failure report points to the wrong criterion. Confidence: high. Suggestion: a `test.each` of their own with the title of the test plan.

## What was checked and is in order

- **Header link (P-1).** `hasHelp` defaults to the presence of `person`. All uses of `PanelPage` were read: `person` is passed on the cities list, the five city pages, unknown city, the help pages and `NoAccessScreen`; only the last must not have the link, and it passes `hasHelp={false}`. Sign-in, second factor, setup needed, page not found and "session is being checked" pass no `person`.
- **Access (P-3).** Both help routes render only inside `Protected`. The article is looked up inside its child, so a guest, another role, a pending check and a failed check get no article.
- **Return path.** `HELP` is anchored and tested on the normalised path. `/help/../2fa`, foreign origins, `/help/`, `/help/A`, `/help/a--b`, `/help/a/b` are refused; the query and hash are dropped. All earlier rows of the spec file remain.
- **Page links.** Each of the five pages has the link in both places where it renders a page: `CityPage` (cities loading or failed) and its own page (loading, failed, empty, shown, after a save). The slugs match 4.3. Unknown city has none.
- **Shared `expectHelp`.** It runs as `afterEach` in seven story files. In the installed Storybook 10.6.11 and test runner 0.26.1, an error in `afterEach` is sent as an exception before the "finished" event that the runner waits for, so the story fails (read in the code of both packages). A missing `help` parameter fails too. Every `'header'` override is on an unknown or unpublished city or on the cities list. Every `'none'` is on the sign-in screens or on "No access", where the play function first finds that heading. So no override hides a page that must have the link. The failed stories also call it before the retry.
- **Languages in the runner.** Play functions run in `uk` only, and a failure of `afterEach` in the later `en` render is not reported. This is how the present runner works, not a change of this slice. In `en` the runner checks for Cyrillic text, width and axe, and the unit tests check order, bold names and search in both languages.
- **Tests changed on purpose.** Those of spec 5.4 and `markdown.spec.ts` (22 to 24, two new files) only follow the new article, link and panel import. The check that `citizen-web` has no articles stays. Nothing was removed, loosened or skipped. The extracted `boldIn` keeps the old assertion.
- **Truth of the texts, both languages.** Compared with the code: initial departments and routes and units in every district (`initial-data.ts`, `postgres-catalog-writer.ts`), movement of routes with the main department (`routes.ts`), 30 minutes and 12 hours (`session-policy.ts`), the way to "setup needed", the button names, the forgotten password link, and that the panel stores no typed values. No contradiction found. The five-minute warning is a configured value; its configuration was not checked.
- **`turbo.json`.** The two new tasks keep the fields of the general task and add the articles.
- **E2E.** The names used by `admin-categories.spec.ts` were read; the new links do not collide with them.

## AC to test

`AP` is `apps/admin-panel/src`, `UH` is `packages/ui/src/help`.

| AC | Planned layer | Test found | Fails when the behaviour breaks? |
|---|---|---|---|
| AC-01 P1 | integration | `AP/help-pages.stories.tsx:74`, `:104`; `expectHelp` (`AP/story-kit.tsx:112`) after the page stories; `UH/articles.spec.ts:31`; portal `MenuPlatformAdmin` | Yes |
| AC-02 P1 | integration | `AP/help-pages.stories.tsx:104`, `:137`, `:138`; `UH/help.stories.tsx:173` (`shows`) | Yes; the language switch and reload by testers |
| AC-03 P2 | integration | `AP/help-pages.stories.tsx:150-214`; `AP/session.spec.ts:76`; `afterEach` of `AP/sign-in.stories.tsx:27` | Yes |
| AC-04 P1 | integration | `expectHelp` in the five page story files and `cities.stories.tsx`; `Shown` of settings and reasons (place of the link); `AP/help-pages.stories.tsx:223` | Yes |
| AC-05 P2 | unit | `UH/search.spec.ts:28`; `ListInPanel` | Yes |
| AC-06 P2 | unit | `scripts/help.spec.mjs:342`; `UH/articles.spec.ts:112`; `PanelFirstSteps` | Yes |
| AC-07 P3 | unit | `scripts/help.spec.mjs:357` | Yes |
| AC-08 P2 | unit | `scripts/help.spec.mjs:301`, `:316`; build check in the pipeline report | Yes |
| AC-NFR-01 P2 | integration | Runner (axe, 360 px, both languages) on every story; `ListInPanel` (keyboard, focus) | Yes |

E2E budget 0 is kept.

## Checks

| Check | Result |
|---|---|
| `guard.mjs verify stage1-help-admin` | exit 0, criteria intact |
| `node --test scripts/help.spec.mjs` | 14 passed, 0 failed |
| `UH/articles.spec.ts`, `UH/search.spec.ts` | 23 passed |
| `UH/markdown.spec.ts` | 31 passed |
| `AP/session.spec.ts` | 45 passed |

Results are read from the printed summaries. **Not run:** stories, lint, typecheck, builds, E2E (a regression runs on this machine). The ten deliberate breaks and the build check of AC-08 are the developer's record in the pipeline report; they were not repeated.

**Verdict: PASS.** Blockers 0, majors 0, minors 2.
