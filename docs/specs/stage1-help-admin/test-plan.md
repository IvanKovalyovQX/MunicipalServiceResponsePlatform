# Test plan: stage1-help-admin (slice 8c-2)

Base: commit `8dd30b4`. Inputs: `spec.md`, `acceptance-criteria.md` (not locked), `risk.md`, the [8c-1 plan](../stage1-help-portal/test-plan.md), the code and the existing tests. No test suite was run. The search examples of AC-05 were run with a throwaway script over the present articles, the text of 5.6 and the changes of 5.7 and 5.8: they hold.

Short names: AP = `apps/admin-panel/src`, UH = `packages/ui/src/help`. New file: **pages** = `AP/help-pages.stories.tsx` (`panelRoutes` in a memory router as `SP/help-pages.stories.tsx` does, session by `answerAs`). **help script** = `scripts/help.spec.mjs`.

**Not proved again** (8c-1 does): parser, search rules, role filter, rendering of each old article, scrolling tables and commands, announcement of results. The panel is tested for its own routes, shell and links, and for the new article.

## 1. Layer map

| AC-ID | Behaviour (short) | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Header link, list, order | integration | Rendered header and list of the real routes | pages; `UH/articles.spec.ts`; existing page stories | `ui` |
| AC-02 | Address, article, language, related, not found | integration | Routes and router links of the panel | pages; `UH/help.stories.tsx` | `ui` |
| AC-03 | Sign-in, return, no access | integration | Session states of real routes; return rule is a pure function | pages; `AP/session.spec.ts`; `AP/sign-in.stories.tsx` | `ui` |
| AC-04 | Help links of city pages, typed value | integration | Each page state is a story already | five page story files; pages | `ui` |
| AC-05 | Search examples | unit | Pure function over the real files | `UH/search.spec.ts` | `ui` |
| AC-06 | First steps article | unit | Words of files and names against i18n | help script; `UH/articles.spec.ts`; `UH/help.stories.tsx` | `ui` |
| AC-07 | `staff-access` paragraph, portal named | unit | Words of files | help script | `ui` |
| AC-08 | A changed article reaches the build | unit | Build settings; behaviour by the build check (5) | help script | `automated` |
| AC-NFR-01 | Languages, 360 px, keyboard, axe | integration | Story runner: axe, both widths and languages | pages; page stories; `UH/help.stories.tsx` | `ui` (axe by tests) |

### 1.1. Test titles and what each shows

Titles begin with `stage1-help-admin`, then the text below.

| File | Title or story | Shows |
|---|---|---|
| pages | `ListInPanel` (AC-01 DOC-01) | From `/`, the header link: `/help`, heading, hint, the ten `href`s in order, `aria-current`, no `target` |
| pages | `RelatedAndBack` (AC-02 D-12 D-15) | `settings`, `categories`, related `routes`, "All help articles" by router; heading focus; tab title; link not current on an article |
| pages | `OtherRoleArticle`, `UnknownSlug` (AC-02) | `complaints-executor` and an unknown slug: "not found", only the link to `/help` |
| pages | `GuestSentToSignIn`, `GuestSentFromStaffAccess` (AC-03 P-3) | `returnTo` for `/help?x=1` and `/help/staff-access` |
| pages | `ReturnAfterSignIn` (AC-03) | Password and code from the sign-in page with `returnTo=/help/settings` end on the article |
| pages | `ArticleSessionEnds`, `WhileChecking` (AC-03) | Sign-in with `returnTo`; with `getMe` pending no article text (and `getMe` was called) |
| pages | `NoAccessOnHelp` (AC-03 ROLE-02) | Portal admin on `/help/staff-access`: "No access", no article text, no header link |
| pages | `PageNotFound` (AC-03 P-7) | No header link on `/no-such-page` |
| pages | `TypedValueAfterHelp` (AC-04 P-2) | `settings`: type 15, header link, router back, field shows 14 |
| session | `AC-03: after sign-in %s opens %s` (new rows) | `/help`, `/help/settings`, `/help/staff-access?x=1` (query dropped); refused: `/help/`, `/help/A`, `/help/a--b`, `/help/a/b`, `/help/../2fa`, `/helpx`. Present rows stay |
| sign-in stories | assertion in `Password`, `SecondFactor`, `SetupNeeded`, `NoAccess` | No header link (AC-03) |
| articles | `AC-01: ten articles of the platform admin` (present tables) | Order; related list of the new article; other roles unchanged |
| articles | `AC-06: the names in bold are interface texts` | The set of bold names equals, per language: `admin.setupTitle`, `field.email`, `field.password`, `auth.signIn`, `portal.setup.code`, `portal.verify.useRecovery`, `auth.forgot`, `cities`, the five city links, `admin.allCities`, `admin.routes.missing`, `help.title`, `admin.save`, `auth.signOut` |
| search | `AC-05 DOC-03: examples in the panel` | `набір тексту`, `typing in a form`: only the new article; `panel`: it is first; `zzz`: none |
| help script | `AC-06: the first steps article is the approved text` | Each file equals its block in 5.6; two blocks were read |
| help script | `AC-07: the panel paragraph and the portal is named` | 5.7 paragraph directly after the named one; the eight rows of 5.8 (count asserted): "New" present, "Old" absent |
| help script | `AC-08: the panel reads the articles` | See 2.1 |
| help stories | `PanelFirstSteps = shows('panel-first-steps')` | Whole text, related links, no Markdown signs |

**AC-04 in the page stories** (categories, departments, routes, settings, reasons). One helper in `AP/story-kit.tsx`, `expectHelpLink(canvas, globals, slug)`: exactly one link with that name, `href`, `target="_blank"`. Use it in the ready story, `Loading`, `CitiesLoading`, the failed stories (`Failed`, `ReadFailed`, `RoutesFailed`) and the empty stories (`None`, `NoCategories`, `Empty`; settings has none, W-1), after a save in one story per page, and add a failed-cities story where the failed one does not cover it. Assert absence in `cities.stories.tsx`, an `UnknownCity` story (where the header link must be present) and `ListInPanel`.

**AC-NFR-01.** The runner covers axe, 360 px and both languages on every story, so no separate story is needed. `ListInPanel` adds one keyboard walk (header link, search, first result).

## 2. Placement rules

Words, order and return rule are unit tests; page states and routes are stories. No API, contract, integration-with-services or E2E test: no endpoint, event or permission changes.

### 2.1. Build inputs (help script)

Extend the present 8c-1 cache test with `admin-panel#build` and `admin-panel#test:unit` (inputs, and the other fields equal to the general task). The import test requires `apps/admin-panel` to use `@msrp/ui/help`, keeps `citizen-web` at zero and keeps the `packages/ui` re-export check; rename its title.

### 2.2. Proof that the arrangement was used

Hidden article: the same list shows other slugs for this admin and `UH` shows the hidden one. No article while checking: `getMe` was called. Typed value: 15 is asserted before leaving. Spec-driven tests: the number of blocks and rows read is asserted.

## 3. Existing tests

### 3.1. Change on purpose

The list in spec 5.4 is complete: no other present assertion was found that this slice breaks.

| File | Change |
|---|---|
| help script | Import test and cache test (2.1) |
| `UH/articles.spec.ts` | Platform admin list, related map |
| `UH/help.stories.tsx` | `ListPlatformAdmin`; new story |
| `SP/help-pages.stories.tsx` | `MenuPlatformAdmin` |
| `AP/settings.stories.tsx`, `AP/reasons.stories.tsx` | `Shown`: help link first in `main`, one more `null` in `aria-current` |
| `AP/session.spec.ts` | New rows only |

Checked and unaffected: the 8c-1 tests of corrected and approved sentences (5.7 and 5.8 touch other sentences); 8c-1 search examples and `SearchFound` (the new article is for the platform admin only, the new paragraph holds none of the words searched); `complaint-texts.spec.ts` (no new key); `tests/e2e/src/admin-categories.spec.ts` (its link names stay unique).

No assertion is removed or loosened.

## 4. E2E budget

**Zero.** The stories render the real panel routes with the real session hooks. The panel's proxy, cookie and return after sign-in are covered by the present `admin-categories.spec.ts`. The loader in the panel build is proved by the build check, a real new tab by the testers. No Playwright planner or generator work.

## 5. Build check (AC-08)

Developer, in a separate copy, recorded in the pipeline report:

1. `pnpm build`, then `pnpm build` again: `admin-panel` and `service-portal` are cache hits. `apps/admin-panel/dist` does not hold `Перевірка збірки 8204.`
2. Add the sentence to `docs/help/uk/panel-first-steps.md` only; `pnpm build`.
3. `admin-panel` and `service-portal` are cache misses and both `dist` hold the sentence. `citizen-web` `dist` holds neither it nor `Перші кроки в панелі адміністратора`.
4. Note the `dist` size of the panel against the base.

## 6. Deliberate breaks

Once, after green: make the change, see the named test fail for that reason, revert, check `git diff`.

| # | Break | Must fail |
|---|---|---|
| 1 | Header link shown whenever `person` is present | `NoAccessOnHelp`; sign-in `NoAccess` |
| 2 | No page link while the cities load or fail | `CitiesLoading` |
| 3 | The reasons page links to `settings` | `reasons.stories.tsx` |
| 4 | Page link without `target="_blank"` | page stories |
| 5 | A result or related link is a plain `<a href>` | `RelatedAndBack` |
| 6 | Return pattern `^/help` without an end | `session.spec.ts` |
| 7 | The article is taken without the role check | `OtherRoleArticle` |
| 8 | A help route outside `Protected` for `staff-access` | `GuestSentFromStaffAccess`, `NoAccessOnHelp` |
| 9 | `panel-first-steps` after `categories` | `articles.spec.ts`, `ListInPanel` |
| 10 | `docs/help` not an input of `admin-panel#build` | help script |

## 7. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:storybook`, `pnpm build`, `pnpm test:e2e`, `pnpm --filter admin-panel test:contract`. Not run: `test:api`, `test:integration` (no service, data or API change; run them if the diff touches `session.ts`, the gateway or a service).

During development: `node --test scripts/help.spec.mjs`, `@msrp/ui` and `admin-panel` unit, Storybook.

## 8. Testers and data

Each tester gets a disposable copy with `db:seed`, its own ports and accounts PL, PA, EX of "Test City" (two-step verification set up), one browser profile per person. Testers run no suites. Never a shared environment.

| Tester | Criteria | Needs in the brief |
|---|---|---|
| `tester-a` (no code) | AC-01, AC-02, AC-04, AC-05, AC-NFR-01 | Addresses; the ten titles in order; the table of 4.3; the queries as text; the unknown city address |
| `tester-b` | AC-03, AC-06, AC-07 | The text of 5.6 and the cells of 5.7 and 5.8; charters 1, 2, 4 and 5 of `risk.md`. For AC-06: a new department, and one removed route so that "Missing route" is visible (W-5) |

AC-08 is not tried by hand. Specialist pass: accessibility only, as narrow as `risk.md` 4. No security or performance pass unless the diff touches session, gateway or service code, or renders HTML from a string.

Gaps, not automated: truth of the article texts (charter 1); a screen reader; the real opening of a new tab; content of the production build (check 5); deep links on a production web server.

## 9. Totals

Unit 4 (AC-05 to AC-08), integration 5 (AC-01 to AC-04, AC-NFR-01), contract, API, E2E, acceptance-only 0. Total 9. Acceptance check: `ui` 8 (`tester-a` 5, `tester-b` 3), `automated` 1. E2E budget 0.

## 10. SPEC-ISSUEs

All settled on 2026-12-27, before the approval: the criteria and the specification have the proposed wording.

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| W-1 | AC-04, spec 4.3 | "Each of the five pages ... when empty": the settings page has no empty state, and an empty list of cities leads to "unknown city", which has no page link. While cities load there is no "All cities" to stand before | "each of the five pages has the link while loading and on a load error; categories, departments, routes and rejection reasons also when their list is empty". In 4.3: "before 'All cities' where that link is shown", and remove "when the list is empty" for cities |
| W-2 | spec 4.2 table | "Unknown" slug, signed out: "Article not found" is true only for a slug of the pattern. `/help/A`, `/help/a--b` or `/help/` lead to the cities list after sign-in; `/help/a/b` is "Page not found" without sign-in | Under the table: "'Unknown' means an address of the form `{slug}`. After sign-in a malformed one opens the cities list; a longer path is 'Page not found'" |
| W-3 | spec 5.6, steps | A city starts with five departments whose routes already exist and whose units have no executors. Step 2 ("give these units") covers only added ones, so following the article can leave complaints with nobody. "Missing route" does not show this | Step 1 en: "In the panel, check **Departments** and add those that are missing. Each has a unit in every district." uk: "У панелі перегляньте **Служби** й додайте ті, яких бракує. Кожна служба має підрозділ у кожному районі." Step 2 en: "In the staff portal, give executors the units of every department that gets complaints, not only of new ones, or ask the portal administrator of the city to do it." uk: "У порталі працівників призначте виконавцям підрозділи всіх служб, які отримують звернення, а не лише нових, або попросіть про це адміністратора порталу міста." |
| W-4 | spec 5.8, `platform-admin-setup` | Now read in the panel: it says a new admin sets up two-step verification "at the first sign-in", but the panel cannot do that (5.6 says so) | Add to 5.8: "at the first sign-in to the staff portal" / "під час першого входу в портал працівників" |
| W-5 | AC-06 | "Missing route" is on screen only when a route is missing, so a tester cannot compare it on a seeded city | "('Two-step verification is needed' need not be produced; 'Missing route' is seen after one route is removed)" |
| W-6 | spec 4.2, AC-01 | "Marked as the current page on `/help`" is in no criterion; a router link without an exact match would also mark it on articles | Add to AC-01: "the link is marked as current on `/help` and not on an article" |
| W-7 | AC-07 | "none of the 'Old' ones where they name ..." is hard to read | "the three places of 5.8 read as 'New' in both languages" (four places with W-4) |
| W-8 | AC-08 | A passing earlier build does not show that a cache existed | "where `pnpm build` has passed and a second run took both builds from the cache ... `pnpm build` does not take `admin-panel` or `service-portal` from the cache" |

Checked with no problem found: the search examples of AC-05; every bold name of 5.6 exists in `packages/i18n` in both languages; the header link on the unknown city page; the settings field shows 14 after Back (the form is filled anew from the server); no existing test reads the words replaced in 5.8.
