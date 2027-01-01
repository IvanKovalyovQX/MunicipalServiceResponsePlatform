# Risk: stage3-city-language, slice 12a-3 (2027-01-01)

Basis: D-2 and D-4 of `reviews/reconcile.stage3-cities.md`, the slice description, targeted code reading. `spec.md` did not exist. Nothing was run.

**Tier: critical, by the migration rule only.** The slice adds a column to `geo` and fills it for present cities, and the repository instructions put data migrations in the critical lane. No role, permission, route or personal-data rule changes, and the migration only adds. Keep both gates separate. The main risk is behaviour: the chosen and the automatic language get mixed up.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `data-integrity` | New migration after `0002_city_admin` in `geo-service/drizzle`; the new field joins the versioned write and the audit log (`city-change.ts`, `city-admin.ts`) |
| `external-input` | A closed value `uk`/`en` from the admin (`city-requests.ts`) and a stored browser value (`msrp.locale`). No free text |
| `ui` | Form field in the panel; `citizen-web` changes language on arrival; new empty state |
| `public-contract` | `City`, `AdminCity`, `ChangeCity` in `api.yaml` (all `additionalProperties: false`) |

Not marked: `auth` (same guarded route and role), `pii`, `money`, `perf` (one more column of lists already read).

## 2. Specialist passes

Owner's rule: unit, contract, API and Storybook tests only. Each pass is a reading of code and tests.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | no | none | The only new input is an enum on an existing guarded admin route. Validation, the database check and an unknown stored value are code review items |
| performance | no | none | No new request, query or list |
| accessibility | yes | ui | `<html lang>` follows the shown language (WCAG 3.1.1), also when it changes after the first paint; pressed state of the switch; focus stays when the language changes on navigation; labelled select in the dialog at 360 px; empty state has a heading; Storybook a11y with no opt-out |

## 3. NFR criteria needed

1. **Choice wins.** With a stored `uk` or `en`, no city changes the language. An automatic language writes nothing to `msrp.locale` and calls no `PATCH /me`.
2. **Language of the page.** Whatever language is shown, `<html lang>`, the document title, the switch and the map labels agree, and focus does not move because of the change.
3. **Safe upgrade.** After the migration every present city has `uk`; an insert without the column (map import, `ownCity()`) succeeds with `uk`; any third value is refused.

## 4. Gaps that need a criterion or a specification decision

| ID | Severity | Gap | Where |
|---|---|---|---|
| G-1 | major | **Any language change is saved as a choice.** The `languageChanged` listener writes `msrp.locale` for every change, and it is also what sets `<html lang>`. Calling `changeLanguage` for the city breaks D-2; bypassing the listener leaves `lang` wrong. Separate "chosen" from "shown". Clicking the already pressed button must still count as a choice (`LanguageSwitch` calls `onChange` for it). `admin-panel` and `service-portal` use the same function and must not change | `packages/i18n/src/index.ts:41-48`, `apps/citizen-web/src/site-header.tsx:24-27` |
| G-2 | major | **Registration turns the automatic language into the account's.** Email and Google sign-up send the shown language, which is stored and used for emails. A resident of an `en` city who chose nothing would get English emails, against "emails ignore it" and NOT-08. Decide: send the shown language and say so, or send only a choice, else `uk` | `account-pages.tsx:71`, `sign-in-screen.tsx:36`, `return-path.ts:47-48`, `identity-service/src/application/google-sign-in.ts:47` |
| G-3 | major | **Which pages are "pages of that city", and what happens after leaving.** Only `/cities/...` loads the city. Decide: does the language stay on sign-in, register, account and complaint pages; after a reload or an emailed link there (today `uk`); on `/complaints/:id`, which has `cityId`; when going from an `en` city to a `uk` city or to an unknown or disabled one. Also that a signed-in resident's account language does not count as a choice in a new browser | `main.tsx:36-64`, `map-page.tsx:72` |
| G-4 | major | **When it is applied.** The city list arrives after the first paint, so the page starts in `uk` and switches; `/` redirects first. The list is read again after 5 min, also on window focus: decide whether an admin's change switches an open page (a report being written) or only the next arrival. A choice made meanwhile, also in another tab, must be read at the moment of applying. No switch while the list is loading or has failed | `main.tsx:29`, `pages.tsx:10-13`, `map-data.tsx:10-13`, `index.ts:42` |
| G-5 | major | **The field can be lost silently on write.** `isSame` ignores unknown fields, so a change of language alone would answer 200 and save nothing; the log content, the read columns and the UPDATE omit it; the request reader refuses the new key | `city-change.ts:9-14,32-35`, `city-admin.ts:41-43`, `postgres-city-store.ts:9,53-58`, `city-requests.ts:5,55-56` |
| G-6 | major | **Disable, enable and the zone confirmation must carry the language.** The panel builds the whole body from named fields. Decide that `ChangeCity.defaultLanguage` is required (12a-1 is not released yet). If optional, state that absent keeps the stored value, never `uk` | `cities.tsx:71-79`, `city-form.tsx:16,41,45`, `api.yaml` `ChangeCity` |
| G-7 | major | **Public field.** The public list needs the field through domain type, SQL, mapping and controller, and `City` in the contract. The internal city list and its consumers stay as they are; say so | `geo-service/src/domain/map.ts:7-13`, `postgres-map-catalog.ts:36-47`, `cities.controller.ts:23-29` |
| G-8 | major | **Migration form.** `NOT NULL DEFAULT 'uk'` with a check for the two values: the import and test fixtures insert named columns without it. Journal `when` later than `1798243200000`; a text test as for `0002`. Backups need no new trigger rule, and `since` must not move; an older backup restored gets `uk` | `tools/osm-import/src/publish.ts:97`, `tests/api/src/fixtures/own-city.ts:33`, `geo-service/drizzle/meta/_journal.json`, `tools/backup/src/domain/databases.ts:62` |
| G-9 | major | **Text with no city.** Today: "This city has no published map yet", false when none is enabled. The same empty list also means enabled cities without a map, so the text must be true for both, in `uk` and `en`, with a heading. Decide what a saved `/cities/:id` link shows then: today "This page does not exist" | `pages.tsx:12-14`, `packages/i18n/src/locales/en.ts:34-35`, `map-data.tsx:73-75` |
| G-10 | minor | **Stored value that is not a language.** `toLocale` turns it into `uk`; it should count as no choice | `index.ts:28-30,42` |
| G-11 | minor | **Documents.** NFR-01 addition (D-2), help `panel-first-steps.md` in both languages, README upgrade note. An import must keep an edited language | `REQUIREMENTS.md:235`, `docs/help/{uk,en}`, `publish.ts:99` |

## 5. What stays unproven with the allowed tests

- The first paint in `uk` and the switch in a real browser, reload, the Google round trip and screen reader announcements: Storybook mocks the answers.
- The migration of a filled database and the upgrade order.
- That an import keeps the language, unless a unit test on the statement text is enough.

These go on the release page as not proven. An `ownCity()` has a map release and is in the public list; no test may change the language of a seeded city that other tests read. Stories must clear `msrp.locale`.

## 6. Exploratory charters for the final human review

1. Explore a first visit to an `en` city in a clean browser with sign-up, emailed link and sign-in to discover pages that fall back to `uk` or an account with a language nobody chose.
2. Explore moving between an `uk` and an `en` city, back and forward, with an open report and a search to discover lost input, moved focus or mixed languages.
3. Explore choosing a language in one tab while another is loading to discover a choice that gets overridden.
4. Explore an admin changing the language while a resident has the city open to discover an unexpected switch.
5. Explore disabling all cities with saved addresses of a city, district and complaint to discover false or empty texts.
