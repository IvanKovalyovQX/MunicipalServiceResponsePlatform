# Test plan: stage3-city-language (slice 12a-3)

Base `1388004`. Inputs: `spec.md`, `acceptance-criteria.md` (11, not locked yet), `risk.md`. Layers: unit, contract, API, Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`: helpers only stay type-correct), no browser journey, no `test:look`, no speed run, no browser tester, no CI. E2E budget 0. No suite was run for this plan.

Short paths: `GEO` = `services/geo-service`, `GW` = `services/api-gateway`, `CW` = `apps/citizen-web/src`, `AP` = `apps/admin-panel/src`, `SP` = `apps/service-portal/src`, `I18N` = `packages/i18n/src`, `CT` = `packages/contracts`, `API` = `tests/api/src`, `SB` = `packages/ui/.storybook`. New titles start with `stage3-city-language AC-NN` and the requirement IDs. Names marked "new" are proposals.

Read section 8 before locking the criteria.

## 1. Layer map

Where a row names several layers, they prove different behaviours of the criterion.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Language follows the city of the page | storybook | Routes, redirect and state kept between pages | new `CW/city-language.stories.tsx` | automated |
| AC-02 | Choice against automatic language | unit; storybook | Storage rule is pure; `PATCH /me` and the switches are page behaviour | new `I18N/browser-locale.spec.ts`; new `CW/city-language-choice.stories.tsx`; `AP/header.stories.tsx`, `SP/header.stories.tsx` | automated |
| AC-03 | Registration and Google send the choice, else `uk` | storybook; unit | The sent value and the link on the page; the fallback is pure | `CW/city-language-choice.stories.tsx`, `CW/sign-in.stories.tsx`; `I18N/browser-locale.spec.ts`, `CW/account-pages.spec.tsx` | automated |
| AC-04 | When the switch happens, and what stays | storybook; unit | Order of answers, focus and typed text are page behaviour | new `CW/city-language-arrival.stories.tsx`; new `CW/city-language.spec.ts` (rule only) | automated |
| AC-05 | Text with no open city, in each state of the list | storybook; unit | Page states; the old text is gone from the texts | new `CW/no-city.stories.tsx`, `CW/map-screen.stories.tsx`; `I18N/complaint-texts.spec.ts` | automated |
| AC-06 | The field in public, admin and internal answers | api; contract; unit | Real columns and access; shape between pairs; mapping of `en` | `API/admin-cities.spec.ts`; `citizen-web`, `admin-panel`, `GW` pacts and `GEO` provider; new `GEO/src/api/cities.controller.spec.ts` | automated |
| AC-07 | Change, refusals, version, log | api; unit | Stored rows need the database; rules are pure | `API/admin-cities.spec.ts`; `GEO` `city-change.spec.ts`, `city-requests.spec.ts`, `city-admin.spec.ts` | automated |
| AC-08 | Column, select and requests of the panel | storybook | Page behaviour | `AP/cities.stories.tsx`, `AP/city-dialogs.stories.tsx` | automated |
| AC-09 | Migration, import keeps the value, backup rule | unit; api | Text of files and statements; a migrated database | `GEO/src/infrastructure/migrations.spec.ts`; `tools/osm-import/src/publish.spec.ts`; `tools/backup/src/domain/databases.spec.ts`; `API/admin-cities.spec.ts` (the AC-06 test) | automated |
| AC-10 | Help article | unit | Files | `scripts/help.spec.mjs` | automated |
| AC-NFR-01 | axe, widths, keyboard, `<html lang>`, focus | storybook | They run there | parameters and asserts on the stories of AC-01, AC-04, AC-05, AC-08 | automated |

**Placement rules applied:** rules in unit; shape between consumer and provider in contract; stored state and access in API; page behaviour in Storybook. No check is planned twice.

**Permission matrix and speed reads.** No new operation, route or public read. `API/permissions/matrix.ts` and `tests/perf/speed/reads.ts` **do not change**.

## 2. Seams the build must give

Without these the Storybook criteria cannot be proven.

| Seam | Why |
|---|---|
| `I18N` exports `storedLocale()` (`uk`, `en` or undefined; safe where there is no storage), `accountLocale()` (choice, else `uk`) and `chooseLocale(i18n, locale)`, which **writes before** `changeLanguage` | Unit tests; the Google link reads the choice while it is drawn again |
| `CW/routes.tsx` (new): the route table of `main.tsx`, used by `main.tsx` and the stories | Stories must walk the real routes, `AppShell` included |
| The remembered defaults (spec 4.5, rule 4) live in the state of a component under the application root, **not in a module variable** | "Loads anew" is a new mount; a module variable would leak between stories |
| A context that gives `CityMap` and `DistrictMap` to `MapPage`, real by default | Stories use a stand-in that shows the labels and the locale it got. The real map has no tiles there and would replace itself with the error message |

**Story harness** (new `CW/site-story-kit.tsx`). Own `startBrowserI18n()`, query client and memory router per mount; spies on `api` (`listCities`, `listDistricts`, `getObject`, `listStreetSegments`, `listNearby`, `searchObjects`, `getComplaint`, `getMe`, `listProviders`, `saveLocale`, `register`) and no real request. `msrp.locale` is removed in `beforeEach` and after each story. On mount the kit sets `<html lang>` in an effect (the Storybook decorator sets it from its own language after the first draw), and restores it on unmount. Delayed answers are `Promise.withResolvers`, never a wait.

**Changes of the test runner** (`SB/test-runner.ts`, review them as test code):

1. New parameter `ownLanguage` for stories whose language the product decides. Without it the run fails: the runner waits for its own language. For such a story it does not switch; it takes `<html lang>` as the language, runs the same check for texts of the other language, and axe and overflow at 360 and 1280 px. The story itself asserts the language it expects.
2. The check of the other language refuses the value "Українська" in the English panel (spec 4.7). Skip only an element with its own `lang` whose whole text is "Українська" or "English". Nothing else is exempt.

## 3. Titles and content

### Unit

| File | Title (after `stage3-city-language `) | Content |
|---|---|---|
| new `I18N/browser-locale.spec.ts` | `AC-02 NFR-01: only a choice is stored` | Stubbed storage and document: `changeLanguage` writes nothing and sets `lang`; `chooseLocale` writes, also the language shown; storage is written before the event |
| | `AC-02 NFR-01: a stored value that is not a language is no choice` | `de`, `UK`, empty, nothing |
| | `AC-03 NOT-08: an account gets the choice, else Ukrainian` | Shown `en` with no choice gives `uk`; stored `en`, `uk`; no storage at all |
| `CW/account-pages.spec.tsx` | `AC-03 AUTH-01: the sign-in page is drawn without a browser storage` | Providers put into the query data so that the Google link is drawn: `locale=uk` |
| new `CW/city-language.spec.ts` | `AC-04 NFR-01: the default of a city is taken once` | The pure rule: choice wins; no list, no city, no field: nothing changes; a later value is ignored |
| `I18N/complaint-texts.spec.ts` | `AC-05 AC-08 NFR-01: the new texts` (new entry) | Rows of spec 4.7 against `state.empty` and new keys `admin.cityLanguage.*`. Not under `admin.cityEdit`: the `stage3-cities` entry compares that group exactly. The old sentence is in no locale |
| `GEO/src/domain/city-change.spec.ts` | `AC-07 ADM-10: a language alone is a change` | `updated`, version + 1; same value is `same`; disable and enable keep `en` |
| `GEO/src/api/city-requests.spec.ts` | `AC-07 ADM-01: the language is uk, en or absent` | `de`, `UK`, empty, `null`, 5 give `defaultLanguage INVALID`, together with other wrong fields; absent is not an error and not `uk` |
| `GEO/src/application/city-admin.spec.ts` | `AC-07 ADM-10: an absent language keeps the stored one` | Stored `en`: kept, logged as `en` on both sides; stale version saves and logs nothing |
| new `GEO/src/api/cities.controller.spec.ts` | `AC-06 ADM-01: the public list gives the language of each city` | One `en`, one `uk` |
| `GEO` `migrations.spec.ts` | `AC-09 NFR-07: 0003 only adds the language` | One statement, exact text of spec 5.3; `when` of `0002` unchanged and `0003` later (the present journal test) |
| `tools/osm-import/src/publish.spec.ts` | `AC-09 ADM-01: an import keeps the language of a city` | Insert does not name `default_language`; conflict sets only `boundary` |
| `tools/backup` `databases.spec.ts` | `AC-09 NFR-07: the language adds no trigger rule` | Demanded triggers are equal with and without `0003` |
| `scripts/help.spec.mjs` | `AC-10 DOC-03 DOC-05: the first steps article explains the default language` | Bullet and paragraph of spec 4.7, read from the spec table, in section "Міста" / "Cities"; the old bullet is gone. Article lists: present `articles.spec.ts`, unchanged |

### Contract

| Pact | Change |
|---|---|
| `citizen-web` to `api-gateway` | `lists cities`: `defaultLanguage` |
| `admin-panel` to `api-gateway` | Admin list and answer carry it; the change sends it. Title `AC-06 AC-08 ADM-01: the language of a city` |
| `GW` to `geo-service` | Public list, admin list, change |
| Providers | `GEO` `provider.spec.ts` (catalog and stored city get the field); `GW` `provider.spec.ts` (`cities`, `adminCity`) |

`CT`: `api.yaml` 0.19.0. `internal.yaml` and the other consumers do not change.

### Storybook

Each story runs in both runs of the runner.

| File | Story | What it asserts |
|---|---|---|
| `city-language.stories.tsx` | `FollowsTheCity` (AC-01) | The whole walk of AC-01 by links: `/`, district, street, object, complaint, Alpha, Beta, unknown city, "Sign in", "My complaints"; `lang` and one text after each step |
| | `SignInLoadedAnew` (AC-01) | `uk` |
| `city-language-choice.stories.tsx` | `NothingSavedOnItsOwn` (AC-02) | Account `uk`: page `en`, no key, no `saveLocale` |
| | `ClickOnShownLanguage`, `ClickOnOtherThenReload` (AC-02) | Key and `saveLocale` with that value; after a new mount Beta stays `uk` |
| | `StoredUk`, `StoredEn` (AC-02, AC-NFR-01) | Alpha, Beta, complaint page in the choice |
| | `StoredByAnotherTab`, `StoredRubbish` (AC-02) | Key set before the list is answered; `de` gives `en` |
| | `RegisterWithNoChoice`, `RegisterWithEn`, `RegisterWithUk` (AC-03) | Page language kept; `register` gets `uk`, `en`, `uk`; Google `href` the same |
| | `GoogleAfterClickOnShownEn` (AC-03) | On the sign-in page: click the pressed "EN", the `href` becomes `locale=en` |
| `city-language-arrival.stories.tsx` | `ListArrivesWhileTyping` (AC-04, AC-NFR-01) | Before: `uk`. After: texts, district name, map labels on the stand-in, `document.title`, pressed switch, `lang` are `en`; same input node, value and focus. Run at 360 and 1280 |
| | `LaterReadSwitchesNothing` (AC-04) | List invalidated with Beta `uk`; Alpha and back: `en`; new mount: `uk` |
| | `ListLoading`, `ListFailed` (AC-04) | District map stays, `uk` |
| `no-city.stories.tsx` | `Loading`, `Failed`, `Empty`, `OtherCities` × `/`, city, district (AC-05) | Neither of the two texts while loading or failed; "Try again"; empty: the sentence is the only `h1`, also when the districts answer 404 first; other cities: redirect from `/`, "This page does not exist." |
| | `LoadingWhileDistrictsAre404` (AC-05) | Loading state, not "does not exist" |
| | `EmptyAfterAMove` (AC-NFR-01) | From sign-in to `/` by the header link: focus on the `h1`. `navigator.userActivation` overridden as in `AP/city-tabs.stories.tsx` |
| `AP/cities.stories.tsx` | `Several` (AC-08) | Column "Default language", value per city with its `lang` |
| `AP/city-dialogs.stories.tsx` | `LanguageChanged`, `LanguageAndZone`, `LanguageKept` (disable, enable), `LanguageStale`, `LanguageBusy` (AC-08, AC-NFR-01) | Label, hint, present value; chosen by keyboard reach (Tab) and `selectOptions`; no confirmation; `admin.saved`; exact body each time; 409 `VERSION_CONFLICT` and 503 as for names |
| `AP`, `SP` `header.stories.tsx` | `SwitchSavesTheChoice` (AC-02) | Click the other language and back; the key follows each click. Back is needed, or the runner's language check fails |

## 4. API tests

In `API/admin-cities.spec.ts` (project `catalog-sync`, own cities only, from `newCity()`, closed in `afterAll`). Seeded cities (`CITY_A`, `CITY_B` of `fixtures/people.ts`) are only read. `ownCity()` is **not changed**: its insert names no language, which is what AC-06 and AC-09 need. It adds a `map_release` row, so the city **is** in the public list.

| Title | Content |
|---|---|
| `stage3-city-language AC-06 AC-09 ADM-01 ROLE-02: every read of a city but the internal one gives its language` | Public and admin lists: `uk` for seeded and own city, `expectSchema`; `askAllCities()` has no such key; guest reads the public list |
| `stage3-city-language AC-07 ADM-01 ADM-10: the language is changed, checked and logged like the name` | `en`: 200, version + 1, one row `updated` with `uk` / `en`; **public list says `en`**; same again: no row; disable and enable with bodies without the field: `en` kept and in both rows; `de`, `UK`, `''`, `null`: 400; stale: 409; version, value and row count unchanged after each refusal |

Access: the present `stage3-cities AC-01` test sends `defaultLanguage: 'en'` in `wanted`, so each refused caller tries to change it; `seen(id)` stays equal.

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `API/admin-cities.spec.ts` AC-02, AC-09 | `toEqual` objects and log states get `defaultLanguage` | Replaced by the criteria; still exact |
| `GEO` `city-change.spec.ts`, `city-admin.spec.ts` | The known city and the log states get the field | Same |
| `GEO` `provider.spec.ts`, `GW` stubs, three consumer pacts | Section 3 | Additive |
| `AP/cities.stories.tsx` `Several`; `city-dialogs.stories.tsx` `bodyOf` | One more column header; the body carries the language | Replaces `stage3-cities` AC-02; still exact |
| `AP/story-kit.tsx`, `cities-story-kit.tsx` | `adminCityA`, `adminCityB`, `fairTown` get a language | Data |
| `CW/sign-in.stories.tsx` `WithGoogle` | Sets the stored choice to the story's language before it | Spec 4.3; the link is still compared exactly |
| `CW/map-screen.stories.tsx` `NoCity`, `NoCityOnPhone` | The message is the `h1` | Replaces the `stage1-look-map` states criterion |
| `CW/complaint-wiring.stories.tsx` | `listCities` is spied | The page now reads the list; no assert changes |
| `GEO/test/integration`, `tools` harnesses | Only if types demand it. **Type-checked only** | Unrun tests |

The present texts entry and help tests of `stage3-cities` and `stage1-help-admin` should stay green unedited (new keys outside `admin.cityEdit`, new paragraph inside the "Cities" section). Any other red test is a finding, not an edit.

## 6. Build order

| Step | Work | Parallel |
|---|---|---|
| 1 | `CT`: `api.yaml` 0.19.0, generated types | First, alone |
| 2A | `GEO`: domain and migration tests, migration and journal, write, public read | 2A, 2B, 2D run together |
| 2B | `I18N`: storage spec, three functions, texts; the three switches use `chooseLocale` | |
| 2D | Help and its test, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `README.md` upgrade note, `SLICES.md`; import and backup specs | |
| 3A | `AP`: stories, column, select, body; panel pact | After 1 and 2B; 3A beside 3B |
| 3B | `CW`: runner parameter, seams, story kit, stories red, then the rule, registration, no-city pages; pact | One owner for `SB` |
| 4 | `GW` stubs and pacts, provider verifications | After 2A, 3A, 3B |
| 5 | API tests | After 4; one run at a time |
| 6 | Full gate | Last |

## 7. Commands

Mains power, `caffeinate -u -i -s`, `pnpm infra:up` once, `pnpm dev` stopped before any API run. Never two API runs or two Storybook builds at once.

Independent parts at the same time, each with its own exit status:

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm turbo run test:unit --filter=geo-service --filter=@msrp/i18n --filter=citizen-web \
  --filter=admin-panel --filter=service-portal --filter=@msrp/ui --filter=osm-import --filter=backup & a=$!
node --test scripts/*.spec.mjs & b=$!
pnpm test:contract & c=$!          # turbo runs consumers before providers; pacts/ is not committed
wait $a; ra=$?; wait $b; rb=$?; wait $c; rc=$?; echo "unit $ra scripts $rb contract $rc"
```

While building (one Storybook run, beside unit or contract, not beside the API):

```bash
pnpm test:storybook city-language   # also: no-city, map-screen, sign-in, complaint-wiring, cities, city-dialogs, header
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup admin-cities disabled-city
```

Before the review (critical lane), once:

```bash
pnpm lint && pnpm typecheck          # may run beside pnpm test:unit
pnpm test:unit
pnpm test:contract & c=$!; pnpm test:storybook & s=$!; wait $c; rc=$?; wait $s; echo "contract $rc storybook $?"
pnpm test:api                        # alone
```

A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Deliberate breaks** (each once by hand, seen red, reverted):

| AC | Break | Must turn red |
|---|---|---|
| AC-01 | A page with no city sets `uk` | `FollowsTheCity` |
| AC-02 | The `languageChanged` listener writes the key again | unit; `NothingSavedOnItsOwn` |
| AC-02 | The choice is read when the application starts, not at the switch | `StoredByAnotherTab` |
| AC-03 | Registration sends the shown language | `RegisterWithNoChoice` |
| AC-04 | The default is taken from every new read of the list | `LaterReadSwitchesNothing` |
| AC-05 | District page answers 404 before the city list | `LoadingWhileDistrictsAre404` |
| AC-07 | `isSame` ignores the language | domain test; API AC-07 |
| AC-07 | The request reader turns an absent value into `uk` | unit; API AC-07 (disable) |
| AC-06 | `listCities` does not select the column | API AC-07 (public list says `en`) |
| AC-08 | "Disable" sends `uk` | `LanguageKept` |
| AC-09 | The import names the column and sets it on conflict | `publish.spec.ts` |
| AC-NFR-01 | `<html lang>` is not set on a change | `ListArrivesWhileTyping` |
| Harness | A Ukrainian word written in the code of a Beta page | the `ownLanguage` check |

**Regression scope:** city admin and disabled-city API tests, catalog and analytics reads of the public list (contract), staff sign-in header, registration and sign-in stories, complaint page wiring, map screen stories, import, backup trigger rule, help, i18n texts, and every story (the runner changes).

**Specialist pass** (`risk.md` section 2): accessibility, by reading code and tests: `<html lang>`, pressed state, focus on a switch, labelled select, `h1` of the empty state, no axe opt-out, the two runner changes.

## 8. Criteria and texts to settle, and what stays unproven

**Correct before locking** (criteria not edited):

1. **AC-05 against AC-04, district address.** AC-04 keeps the district map, in `uk`, when the districts have arrived and the city list is loading or has failed (today's behaviour). AC-05 says a district address then shows the loading state, or the error with "Try again". Proposed reading, used above: AC-05 holds for a district address while the districts are not there (loading, failed or 404); AC-04 holds when they are.
2. **Spec 5.5, 7.2 and `risk.md` section 5 are wrong:** "an `ownCity()` has no map and is not in the public list". It inserts a `map_release` row and present tests read it there. So the public list with a changed value **is** proven by API; delete that row of 7.2.
3. **AC-08 "a 409 or 503 behaves as for the names".** A name has two 409 answers (`VERSION_CONFLICT` and `REUSED`); a language cannot be reused. Read as `VERSION_CONFLICT`.
4. **AC-05, saved object link.** For `/cities/{id}/districts/{d}?object=...` with an empty list nothing says whether the object window opens over the new text; today it is drawn whenever the address has both. Proposed: no window.
5. **AC-NFR-01 "the map pages of Beta before and after the switch, in `uk` and `en`".** With no choice, "before" is only `uk` and "after" only `en`. Read as: those two, plus Beta with each stored choice.

No other conflict with locked criteria was found beyond the ones the criteria name. `stage3-cities` AC-11 and its approved texts stay true. Only the criteria that touch these files were read.

**Cannot be proven with the allowed tests:**

- AC-04 "map button labels" and names on the map: the stories prove what `MapPage` gives the map. The relabelling inside MapLibre and the district names drawn on the canvas are not run.
- AC-01, AC-02 "loads": a new mount, not a browser reload. Another tab is a write to storage.
- AC-03: the Google round trip and the language of a real email.
- AC-09: upgrade of a filled database, a real import after an edit, restore of an older backup, going back.
- AC-NFR-01: synthetic keys do not move a native select (reached by Tab, visible focus); no screen reader; the focus override stands in for a real user gesture.
- The first paint in `uk` as a person sees it; all of spec 7.2 except the public list.

## 9. Test data and environment

Local test stack only (`*_api` databases, migrated by `prepare:stack`). No new setting, token or role: platform admin, staff and resident as today. No credentials in code.

## 10. Counts

- Primary layer per criterion (11): storybook 7 (AC-01 to AC-05, AC-08, AC-NFR-01), api 2 (AC-06, AC-07), unit 2 (AC-09, AC-10); contract, e2e, acceptance-only and integration 0 as primary.
- Acceptance check: `ui` 0, `automated` 11 (owner's rule: no browser testers).
- New files: 4 story files and 1 story kit, 3 unit specs; 3 pacts extended.
- **E2E budget: 0.** Nothing for the Playwright agents.
