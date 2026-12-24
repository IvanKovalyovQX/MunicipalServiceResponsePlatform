# Code review: stage1-map-objects

**Current verdict: PASS** (round 3, at the end of this file). The texts of rounds 1 and 2 follow unchanged.

# Round 1

**Verdict: CHANGES REQUESTED** (1 blocker, 0 major, 7 minor)

The blocker is a missing test for a P1 criterion, not wrong behaviour: reading the code, the highlight should work. No data-loss path, security defect or invariant violation was found in the parts reviewed.

## Scope

- Target: the whole uncommitted working tree on `main`, without `.claude/`, `.env`, `pacts/`.
- Read in full: geo-service source, migration and integration tests; gateway route; `tools/osm-import` source and new tests; `packages/map`; `packages/ui/src/objects` and `dialog.tsx`; citizen-web map page, object window and address code; new API and E2E tests.
- Skimmed: contracts and pacts, architecture and requirements changes, Dockerfile.
- **NOT REVIEWED:** `tests/perf/*`, i18n texts, `kyiv-podil.json`, `release-1.sql`, generated types, `README.md`, `pnpm-lock.yaml`.

## Findings

### CR-01, blocker: no automated test proves that a selected object is highlighted (P1)

- **Where:** `packages/map/src/district-map.tsx:56-67`; `tests/e2e/src/map-object.spec.ts:32` and `:69`
- **Criteria:** AC-01 ("highlights that object only"), AC-10 ("with house 4 highlighted"), AC-12, AC-21. The plan gives AC-01, AC-10 and AC-12 to E2E-4, "highlight and window".
- **Defect:** E2E-4 checks the window, the address and the text, never the highlight. The unit tests check the two ends separately: which IDs are selected (`selection.spec.ts`) and that the style reads `selected` (`style.spec.ts:27`). Nothing checks the code between them, which writes the feature state. A search of `tests/`, `packages/map/src` and `apps/citizen-web/src` finds no test that reads feature state or compares a screenshot.
- **Failure scenario:** `setFeatureState` is removed, `promoteId` is lost, or a source layer is renamed on one side. No object is ever outlined, and no existing test asserts otherwise.
- **Confidence:** high about the gap. No defect in the highlight itself was seen.
- **Suggestion:** move the effect into a function that takes the map, and unit test it with a fake map: exactly the selected IDs get `selected: true`, and earlier state is removed. Add one check on the real canvas to E2E-4, for example the outline colour at the edge of house 4 before and after selection.

### CR-02, minor: searches can take longer than the gateway waits, and object reads share their connections

- **Where:** `services/geo-service/src/infrastructure/postgres-object-catalog.ts:129-168`; `pools.ts:12-15`; `main.ts:13-17`; `docs/app-core/ARCHITECTURE.md:221`
- **Defect:** one search takes a connection twice (release, then results). Each can wait 2 s for a connection, and each statement can run 2 s. The comment "at most twice the limit" is therefore wrong. `getObject`, `listNearby` and `listSegments` use the same pool, although the architecture text says slow searches do not take connections from the map.
- **Evidence:** measured with the same pool settings and `pg_sleep` in place of the search. At 8 slow searches per second, 16 of 64 took over 5 s (longest 5.4 s). With 20 at once, a simple object read waited 1.93 s of its 2 s limit. No object read failed in these runs.
- **Failure scenario:** the database is slow or locked under steady search traffic. The gateway gives up at 5 s and answers 502, not the specified 503, and clicking a building waits behind searches. A read that waits over 2 s would fail as 502.
- **Confidence:** high about the timing; medium about the impact, because Kyiv searches are reported at p95 98 ms. AC-NFR-10 itself (20 searches) stays inside 5 s.
- **Suggestion:** use one connection for both search statements, or one time budget. Give object reads the map pool or their own. Correct the comment.

### CR-03, minor: Back from sign-in shows the whole district instead of the object

- **Where:** `apps/citizen-web/src/map-page.tsx:163-174` and `:187`
- **Defect:** `clickedIn` stops the map from moving to a clicked object because it is "in sight already". The mark stays in the history entry, but the map does not survive leaving the page.
- **Failure scenario:** a guest clicks a building in Podilskyi, chooses "Sign in", then presses Back. The address and `clickedIn` are restored in the same page load, so `view` is null. The new map opens at the whole district, and the building is a speck. Spec 4.1 says the state is kept.
- **Confidence:** high, from the code; not run in a browser.
- **Suggestion:** tie the mark to the mounted map, for example with an ID created in `DistrictView`, instead of the page load.

### CR-04, minor: an object link in capital letters opens without a highlight

- **Where:** `apps/citizen-web/src/map-page.tsx:183`; `map-location.ts` (`isObjectId`)
- **Defect:** `isObjectId` accepts capitals, and a unit test confirms it. The raw value from the address becomes the feature ID, while tile IDs are lower case.
- **Failure scenario:** `?object=5D1F...` opens the right window and moves the map, but nothing is outlined.
- **Confidence:** high, from the code.
- **Suggestion:** lower-case the value when it is read from the address.

### CR-05, minor: combined house numbers get a wrong exact-match key

- **Where:** `services/geo-service/src/domain/search-text.ts:80`; used in `tools/osm-import/src/domain/titles.ts`
- **Defect:** `houseNumberKey` joins all parts. `5/1;5` becomes `5/15`, and `2-А;2` becomes `2а2`.
- **Failure scenario:** "Севастопольська площа 5" does not rank the building "5/1;5" as an exact number, while the number 5/15 would. The building is still found, only lower.
- **Evidence:** the function was run on these values. 23 active Kyiv buildings have a comma or semicolon in the number; some of them, such as "12, к3", are handled correctly.
- **Confidence:** high.
- **Suggestion:** split on `;` before building the keys, and store one key per number.

### CR-06, minor: the test for AC-28 (P1) does not prove the order of equal numbers

- **Where:** `tests/api/src/search.spec.ts:97-111`
- **Defect:** the criterion requires house 1 in W, then house 1 in E. The test sorts the first two results before comparing, so the reverse order also passes.
- **Confidence:** high. The query does order by district name, so the behaviour looks right.
- **Suggestion:** compare the three results in order, without `toSorted()`.

### CR-07, minor: the test for AC-45 does not check the exit status

- **Where:** `tools/osm-import/test/upgrade.spec.ts:100`
- **Defect:** the criterion and the plan require a non-zero exit of `map:import`. The test calls `importCity` directly, so `cli.ts` is not covered.
- **Failure scenario:** somebody catches the error in `cli.ts`. A failed import then exits with 0, and the test stays green.
- **Confidence:** high.
- **Suggestion:** start `src/cli.ts` as a process, as the test for a failed first import does with `seed.ts`.

### CR-08, minor: AC-NFR-06 has no test at its planned layer

- **Where:** `packages/ui/src/objects/object-search.stories.tsx`, `object-window.stories.tsx`
- **Defect:** the plan assigns the language switch with results and a window open to Storybook. The stories run in each language separately; none switches while results are shown.
- **Failure scenario:** a change makes the switch reset the search or ask again, and nothing fails.
- **Confidence:** high.
- **Suggestion:** one story that switches the language with results open, and checks the new titles and that `search` was called once.

## AC to test traceability

"Can fail" means: does the test fail if the behaviour breaks? Storybook, API, E2E and integration tests were read, not run.

| AC | Planned layer | Test found | Can fail? |
|---|---|---|---|
| AC-01 (P1) | e2e | `map-object.spec.ts:32`; API `objects.spec.ts:11` | Window yes; **highlight no (CR-01)** |
| AC-02 (P1) | unit | `pick-object.spec.ts:16`; E2E house 7 in the park | Yes |
| AC-03 (P1) | unit | `pick-object.spec.ts:24`; `style.spec.ts:42` | Yes |
| AC-04 (P1) | acceptance | `tiles.spec.ts:58` (zoom 8) | Split part only |
| AC-05 (P1) | unit | `pick-object.spec.ts:29` | Yes |
| AC-06 | acceptance | none, as planned | n/a |
| AC-07 | unit | `selection.spec.ts:9,17`; `pick-object.spec.ts:35` | Yes |
| AC-08 (P1) | acceptance | `style.spec.ts:27` (width, contrast) | Split part only |
| AC-09 (P1) | storybook | `object-window.stories.tsx:59,84` | Yes; the area story has no assertions |
| AC-10 (P1) | e2e | `map-object.spec.ts:69`; `map-location.spec.ts:21` | Window and address yes; **highlight no (CR-01)** |
| AC-11 (P1) | e2e | `map-object.spec.ts:69` | Yes |
| AC-12 (P1) | e2e | `map-object.spec.ts:101`; `return-path.spec.ts` | Return and window yes; **highlight no (CR-01)** |
| AC-13 | storybook | `object-window.stories.tsx:98,107` | Yes |
| AC-14 (P1) | integration | geo `objects.spec.ts:15,30`; stories `:116,126`; `map-location.spec.ts:39` | Yes |
| AC-15 | unit | `map-location.spec.ts:43` | Path yes; "replace, not push" no |
| AC-16 (P1) | integration | geo `objects.spec.ts:54` | Yes |
| AC-17 (P1) | integration | `names.spec.ts:41`; `labels.spec.ts:15` | Yes |
| AC-18 (P1) | integration | `names.spec.ts:70`; `labels.spec.ts:24,34` | Yes |
| AC-19 | unit | `labels.spec.ts:51`; `names.spec.ts:86` | Yes |
| AC-20 (P1) | unit | `transliterate.spec.ts:25,36`; `names.spec.ts:104` | Yes |
| AC-21 (P1) | api | `search.spec.ts:15`; opening in `keyboard-object.spec.ts:24` | Result yes; **highlight and fit no (CR-01)** |
| AC-22 (P1) | api | `search.spec.ts:15`; `search-text.spec.ts:34,60` | Yes |
| AC-23 (P1) | api | `search.spec.ts:35` | Yes |
| AC-24 | api | `search.spec.ts:54` | Yes |
| AC-25 | api | `search.spec.ts:60`; `object-search.stories.tsx:112` | Yes |
| AC-26 | unit | `search-text.spec.ts:39,45` | Yes |
| AC-27 (P1) | api | `search.spec.ts:65`; `object-search.stories.tsx:71` | Yes |
| AC-28 (P1) | api | `search.spec.ts:97` | Partly (CR-06) |
| AC-29 (P1) | api | `search.spec.ts:113`; `lists.stories.tsx:21`; `map-location.spec.ts:65`; `selection.spec.ts:21` | Yes; highlight on the map at acceptance, as planned |
| AC-30 | unit | `map-location.spec.ts:65`; `search.spec.ts:128` | Yes |
| AC-31 | unit | `search-text.spec.ts:77,83`; `object-search.stories.tsx:94` | Yes |
| AC-32 | storybook | `object-search.stories.tsx:49,121,146,158` | Yes |
| AC-33 | api | `search.spec.ts:134` | Yes |
| AC-34 (P1) | e2e | `keyboard-object.spec.ts:24` | Yes |
| AC-35 (P1) | api | API `objects.spec.ts:22`; geo `objects.spec.ts:80` | Yes; full order only in the integration test |
| AC-36 | integration | geo `objects.spec.ts:73`; `object-window.stories.tsx:135,144` | Yes |
| AC-37 | e2e | `map-object.spec.ts:69` | Yes |
| AC-38 | acceptance | `map-error.spec.ts:8` (rule only) | Split part only |
| AC-39 (P1) | storybook | `lists.stories.tsx:68` | Yes |
| AC-40 | storybook | `lists.stories.tsx:85` | Yes |
| AC-41 | storybook | `map-screen.stories.tsx:78` | Yes |
| AC-42 (P1) | integration | `upgrade.spec.ts:55` | Yes; "every object stays ACTIVE" only on Kyiv |
| AC-43 | integration | `upgrade.spec.ts:75` | Yes |
| AC-44 (P1) | integration | `upgrade.spec.ts:87`; `old-data.spec.ts:20` | Yes |
| AC-45 | integration | `upgrade.spec.ts:100` | Partly (CR-07) |
| AC-46 (P1) | integration | `districts.spec.ts:41,49` | Yes |
| AC-47 | integration | `districts.spec.ts:58` | Yes |
| AC-48 | integration | `districts.spec.ts:69` | Yes |
| AC-49 (P1) | api | `map.spec.ts:23,32` (unchanged) | Tiles and cities yes; rest at acceptance |
| AC-50 | integration | `tiles.spec.ts:47`; `tile-check.spec.ts` | Yes |
| AC-NFR-01 (P1) | acceptance | `tests/perf/map-reads.mjs` | Not reviewed |
| AC-NFR-02 (P1) | acceptance | `tests/perf/map-open.mjs` | Not reviewed |
| AC-NFR-03 (P1) | storybook | `object-window.stories.tsx:154`, runner overflow check per plan | Runner not reviewed |
| AC-NFR-04 (P1) | acceptance | axe on stories per plan | Runner not reviewed |
| AC-NFR-05 (P1) | acceptance | `search.spec.ts:152`; `search-text.spec.ts:97` | Split part only |
| AC-NFR-06 | storybook | **none for the switch (CR-08)** | No |
| AC-NFR-07 (P1) | api | `search-input.spec.ts:23,38,43`; `search-text.spec.ts:87` | Yes |
| AC-NFR-08 (P1) | api | `search-input.spec.ts:57`; geo `objects.spec.ts:109`; `object-window.stories.tsx:154` | Yes |
| AC-NFR-09 (P1) | integration | `search-outage.spec.ts:46,75`; `log-scan.spec.ts:8` | Yes; PostgreSQL log in the security pass |
| AC-NFR-10 (P1) | integration | `search-outage.spec.ts:46` | Yes |
| AC-NFR-11 | acceptance | none, as planned | n/a |
| AC-NFR-12 | unit | `map-error.spec.ts:5-7` | Yes |

**Pyramid and integrity:** two new E2E journeys, within the approved budget. In the changed specs that were read, no assertion was weakened and no skip or retry was added. `clickMiddle` in E2E-4 repeats a click until tiles have loaded; it is bounded and documented. Some test files have other names than planned, which is harmless.

## Checked without a finding

- **Migration 0001:** deletes no row or column. The unique district name index becomes limited to active rows, as specified.
- **Import:** merge, tiles, upload and release share one transaction, so a failure leaves the live map. Districts are joined by ID everywhere.
- **Live `geo` database (SELECT only):** Kyiv has 132,602 active and no hidden objects, all with a title and search data. All 12 districts have an OSM ID, and no source row is orphaned.
- **Security:** bound parameters throughout; query words are reduced to letters, digits and `/`; cursors are tied to their query; only the four intended routes are forwarded; public fields are listed one by one; search errors are logged without the query.
- **History:** a second Escape cannot go back twice, and a corrected address replaces the wrong one.

## Checks run

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-map-objects` | exit 0, criteria intact |
| `test:unit`: geo-service, osm-import, @msrp/map, citizen-web, api-gateway | exit 0 each; 142, 23, 21, 61 and 96 tests |
| Connection pool measurement for CR-02 (`SELECT 1`, `pg_sleep`, one ID read) on the local database | see CR-02 |

**Not run:** lint, type check, contract, integration, API, E2E, Storybook, performance scripts and the image build. The results in `reviews/pipeline.stage1-map-objects.md` were not verified.

One review command was refused by the guard because it named the locked criteria file next to a write. It changed nothing. The measurement was run again without that file.

## Result

**CHANGES REQUESTED.** Blockers: 1 (CR-01). No defect class recurs from an earlier round, so there is no SKILL-IMPROVEMENT entry.

---

# Round 2

**Verdict: PASS** (0 blockers, 0 major, 1 new minor)

All eight findings of round 1 are fixed. This is based on the code, the unit tests, and the search run against the local Kyiv data. The changed integration, API, E2E and Storybook tests were read but not run, so their green results in the pipeline log remain the developer's claim.

## Status of the round 1 findings

| ID | Status | Verified in |
|---|---|---|
| CR-01 (blocker) | Fixed | `district-map.tsx` calls `packages/map/src/highlight.ts`. `highlight.spec.ts` fails if the state is not set, not cleared, or set for other IDs. E2E-4 reads the outline from the drawn map: width 0 before any choice, over 60 px after opening by link, by click and after sign-in |
| CR-02 | Fixed | The search is one statement on its own pool, and objects use another one (`main.ts`, and the same in `harness.ts`). By the two limits, a search now takes about 4 s at most, below the 5 s of the gateway. `search-outage.spec.ts` has a case for a steady flow of searches and one for an object read while all search connections are held; both can fail. The comment and `ARCHITECTURE.md` are correct |
| CR-03 | Fixed | `map-page.tsx`: the mark belongs to the mounted `DistrictView`, so a new map moves to the object. E2E-4 covers Back from sign-in |
| CR-04 | Fixed | `idFrom` in `map-location.ts` lower-cases both IDs before the page uses them; `map-location.spec.ts` |
| CR-05 | Fixed | `houseNumberKeys` splits on `;`; `search-text.spec.ts`. In the local Kyiv data `5/1;5` has the keys `5/1` and `5`, and "Севастопольська площа 5" ranks that building second, after number 5 itself |
| CR-06 | Fixed | `search.spec.ts` compares the three results in exact order |
| CR-07 | Fixed | `upgrade.spec.ts` runs `src/cli.ts` as a process with storage closed. It expects exit code 1, `ECONNREFUSED`, and unchanged objects and releases |
| CR-08 | Fixed | `LanguageSwitched` in both story files. The search story also checks that `search` was called once |

## New finding

### CR-09, minor: the E2E check for a whole street passes with one section highlighted

- **Where:** `tests/e2e/src/map-object.spec.ts`, after opening `?street=`; tag in `packages/map/src/highlight.spec.ts`
- **Defect:** the comment says that the sections "are highlighted together", but the check needs only more than 60 px of outline. One section of вулиця Центральна is far wider than that at this zoom. Both places also name AC-21, while the street view is AC-29.
- **Failure scenario:** `DistrictView` passes only the first section to the map, and the E2E check stays green. The unit tests cover selecting and highlighting several IDs, but not what the page passes.
- **Confidence:** high, from the code; not run.
- **Suggestion:** require a width that only both sections together can reach, and correct the tag to AC-29.

## Changed code checked without a finding

- **One-statement search:** run through the real class on Kyiv, read-only. Results, paging, an empty result, an offset past the end and an unknown city (null, which the API answers with 404) behaved as expected. The slowest query was "про", 233 ms in a single run.
- **Connections:** three pools allow up to 30 connections per geo-service process. That matters only if several instances share one database.
- **`OSM_CITIES_DIR`:** optional. The city name is still limited to letters and hyphens, and the normal path is unchanged.
- **Clean-up in the upgrade test:** it removes only its own temporary folder and `.cache/osm/upgrade-test`. The Kyiv download folder is still in place, and neither test folder was left behind.
- **Test integrity:** no assertion was weakened and no skip or retry was added. The 30 s limit in `upgrade.spec.ts` is for tests that run whole imports.

## Traceability changes

- AC-01, AC-10 and AC-12: the highlight is now proven by `highlight.spec.ts` and `map-object.spec.ts`.
- AC-21: opening from a search result is still checked without the highlight. The same code is proven for links and clicks, so this is no longer a gap that matters.
- AC-28, AC-45 and AC-NFR-06: "can fail" is now yes.
- All other rows stay as in round 1.

## Checks run in round 2

| Check | Result |
|---|---|
| `test:unit`: geo-service, osm-import, @msrp/map, citizen-web | exit 0 each; 146, 23, 24 and 62 tests |
| `tsc --noEmit`: geo-service, osm-import, map, ui, citizen-web, e2e tests, api tests | exit 0 each |
| ESLint on the changed parts, without `tests/api` | exit 0 |
| Search through `PostgresObjectCatalog` on the local `geo` database, in read-only mode | as described above |
| `guard.mjs verify stage1-map-objects` | exit 0, criteria intact |

**Not run:** integration, API, E2E, Storybook, contract and performance checks, and the build. The parts marked NOT REVIEWED in round 1 are still not reviewed.

The guard refused one attempt to append this section with a shell command, because this agent may write only through the Write tool. The file was then written with that tool.

## Result

**PASS.** Blockers: 0. CR-09 can be fixed without another review round. No SKILL-IMPROVEMENT entry.

---

# Round 3

**Verdict: PASS** (0 blockers, 0 major, 3 new minor)

Scope: only the changes made after round 2 for the findings of the acceptance testers. The findings come from reading the code. No browser was used, so the scroll positions in CR-10 and CR-11 are derived, not observed.

**CR-09: fixed.** E2E-4 now requires an outline wider than 80% of the map, which one section cannot reach, and both tags name AC-29.

## New findings

### CR-10, minor: on a wide screen, the panel stays scrolled when a new page opens

- **Where:** `packages/ui/src/page.tsx`, `useHeadingFocus`; `apps/citizen-web/src/map-screen.module.css:41`
- **Defect:** the heading is now focused with `preventScroll`, and `scrollTo(0, 0)` moves only the window. From 768 px the window does not scroll; the panel does. The panel stays mounted between city and district, so it keeps its position. Before this change, focusing the heading scrolled the panel to it.
- **Failure scenario:** at 1280 × 800 a user searches on the city page, scrolls below the results and clicks a district with the mouse. The district opens, but its name and "back to the city map" are above the visible part of the panel. Keyboard users are not affected, because `revealFocus` scrolls for them.
- **Limits:** it needs a panel that is still long after the change, usually because results are shown.
- **Confidence:** high about the cause; medium about how often it is noticed.
- **Suggestion:** also scroll the heading's own scroll container to its top, and check it with the mouse at 1280 px.

### CR-11, minor: on a low phone screen, choosing a street can still move the map out of sight

- **Where:** `packages/ui/src/objects/street-sections.tsx`, focus effect in `Sections` (not changed); interaction with `apps/citizen-web/src/map-screen.tsx`
- **Defect:** the page scrolls to the map when the street is chosen. The sections load later, and their heading then takes the focus without `preventScroll`. If that heading is below the screen, the browser scrolls to it and away from the map. This is the same symptom as D-02.
- **Failure scenario:** a touch user on a visible screen lower than roughly 530 to 620 px, such as a small phone with browser bars or a phone held sideways, chooses "вулиця Центральна" for the first time. The map appears and then moves up when the sections arrive.
- **Why the test is green:** the street part of the phone test runs at 360 × 640, where the heading probably fits. Only the last part, about a single object, uses a height of 480.
- **Confidence:** high about the cause; medium about the height, which is estimated from the styles.
- **Suggestion:** focus that heading with `preventScroll` and then call `revealFocus()`, as the other places do. Run the street part at the lower height too.

### CR-12, minor: the browser tests have grown beyond the approved plan

- **Where:** `tests/e2e/src/map-object.spec.ts`, "on a phone, what was chosen in a list is in sight"; `tests/e2e/src/keyboard-object.spec.ts`, three screen sizes; comment in `tests/e2e/playwright.config.ts`
- **Defect:** the approved plan allows two new journeys and leaves the phone view of AC-08 and the visual part of AC-49 to acceptance. The phone test is a further journey, and E2E-5 now runs three times. The configuration still says "Five journeys only".
- **Assessment:** the tests are useful. Scroll position and focus in a real page cannot be proven at a lower layer. This is a deviation to be accepted, not a reason to delete them.
- **Confidence:** high.
- **Suggestion:** have the human accept it at sign-off, and update the comment.

## Changed code checked without a finding

- **Shared `Dialog`, effect after every render:** it moves the focus only when the title changed or the last focused control has left the page, and never away from a control that is still there. After it moves the focus, the heading is the last focused element, so it does not repeat.
- **Staff portal dialogs:** block, change role, reject and the session warning keep their titles and use `pending` buttons that stay in place. Typing, choosing a role and the minute counter therefore do not move the focus.
- **`useHeadingFocus` in the staff portal:** there is no inner scroll container, so a new page starts at its top.
- **`history.scrollRestoration`:** the setting belongs to each history entry. Leaving the map sets the new entry back to `auto`, while the map entry stays `manual`, so Back to the map does not jump to an old position.
- **Search states:** a new search clears old results and the button. A retry keeps the button, and its label and focus are right after a failure, a further page, a last page and an empty result.
- **Status regions:** they stay in the page while empty, positioned outside the layout instead of `display: none`.
- **Page titles:** they name the object, else the street, district or city, and fall back when an object is not found. They hold no search text.
- **Order of effects on closing a window:** the focus is settled first, then the page scrolls to the map, then keyboard users get the focused element in view.
- **Test integrity:** no assertion was weakened and no skip or retry was added. `FocusAfterChoice`, `RetrySucceeds` and `NextPageFailed` can fail if the focus is lost.

## Checks run in round 3

| Check | Result |
|---|---|
| `test:unit`: @msrp/map, citizen-web, service-portal | exit 0 each; 24, 62 and 39 tests |
| `tsc --noEmit`: ui, map, citizen-web, service-portal, e2e tests | exit 0 each |
| ESLint on `packages/ui`, `packages/map`, `citizen-web` and the e2e tests | exit 0 |
| `guard.mjs verify stage1-map-objects` | exit 0, criteria intact |

**Not run:** Storybook, E2E and all other suites, and the build. Their results in the pipeline log were not verified. The reports of the acceptance testers were not opened; the intent was taken from the request and the pipeline log.

## Result

**PASS.** Blockers: 0. CR-10 and CR-11 are small and worth fixing before the testers repeat the phone and desktop checks. CR-12 needs a decision by the human. No SKILL-IMPROVEMENT entry.
