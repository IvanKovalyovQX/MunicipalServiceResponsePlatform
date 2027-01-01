# Specification: stage3-city-language (slice 12a-3)

Stage 3, "The default language of a city; a true text when no city is open" (ADM-01, NFR-01). Base: commit `1388004`. Sources: `reviews/reconcile.stage3-cities.md` (D-2, D-4), `reviews/ba-business.stage3-cities.md` (Q-2), [risk.md](risk.md) (tier critical by the migration rule; gaps G-1 to G-11), `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service`, `CW` is `apps/citizen-web`, `AP` is `apps/admin-panel`, `SP` is `apps/service-portal`, `I18N` is `packages/i18n`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

The platform admin sets the language in which residents first see a city. A person who has not chosen a language reads the pages of that city in it; a person who has chosen keeps their choice. When no city is open, residents read a text that is true.

## 2. Scope

**In scope:** `city.default_language` with its migration; the field in the public and admin answers and in the change; the log; the field in the panel; `CW` opening the public pages of a city in it; separating a chosen language from a shown one; the text with no open city; help of the panel; documents.

**Out of scope:** a default language in `SP`, `AP` or emails; a language for a city from the map import or for new cities (12b-2); help for residents (`CW` has none); the access request form; `internal.yaml`, events, `identity-service` and every service but `GEO`; permissions.

**Release:** 12a-1, 12a-2 and 12a-3 are released together.

## 3. Decisions

| ID | Decision | Here |
|---|---|---|
| S3-3 | A city's "languages" are its default language, `uk` or `en`. Both stay available | 4.1 |
| D-01 (D-2) | `CW` opens in the default language of a city when a person comes to a page of that city and has not chosen a language in this browser. A choice always wins and is never overwritten. The automatic language is not saved as a choice. `SP`, `AP` and emails ignore it. Present cities get `uk`. NFR-01 gets a short addition | 4.2 to 4.5 |
| D-02 (D-4) | When no city is enabled, residents read a true text in place of "This city has no published map yet." | 4.6 |
| D-03 | The platform admin sees and changes the language with the same form, version check, log entry and access rules as name and time zone | 4.1 |

## 4. Functional behavior

### 4.1. The setting

Each city has one default language, `uk` or `en`. Present cities get `uk`, so nothing changes until an admin changes it. It may be changed for a disabled city.

| Rule | Behaviour |
|---|---|
| Who | As 12a-1: only the platform admin reads the admin list and changes; the public list is open |
| Change | Part of `ChangeCity`. A change of the language alone is saved: 200, `version` + 1, one log row, action `updated`. The same value with the same rest saves and logs nothing |
| Absent in the request | The stored value is kept, never reset to `uk` |
| Any other value (`de`, `UK`, empty, `null`, a number) | 400 `VALIDATION_FAILED`, `defaultLanguage` `INVALID`; nothing saved |
| Order of checks | As 12a-1; the language is checked with the shape of the body |
| Confirmation | None (as a changed name) |
| Log | `old_value` and `new_value` become `{name, timezone, enabled, defaultLanguage}`. Rows written before keep their three keys. No page of the log exists (12e), so the log has no new text |
| Map import | Keeps the value; a city it creates gets `uk` |

### 4.2. Chosen and shown language (G-1, G-10)

Today one key, `localStorage['msrp.locale']`, is written on **every** `languageChanged` (`I18N/src/index.ts:38-47`), and the same listener sets `<html lang>` (`index.ts:45`).

- A **choice** is a click on the language switch, also on the language already shown (`packages/ui/src/language-switch.tsx:33` calls `onChange` for it). Only a choice is written to the key and, for a signed-in resident, to the account (`CW/src/site-header.tsx:24-27`).
- A **shown** language that is automatic writes nothing: not to the key, not to `PATCH /me`.
- A stored value that is not `uk` or `en` counts as no choice.

**People who visited before.** A stored `uk` or `en` is always a real choice: the listener is attached after the start (`index.ts:41-43`), it has been so since the file got the key (commit `02fd964`), and the only callers of `changeLanguage` outside stories are the three switches (`CW/src/site-header.tsx:25`, `SP/src/portal-page.tsx:61`, `AP/src/panel-page.tsx:74`). A test fixture that sets the key (`tests/e2e/src/fixtures/browser.ts:27`) is not a person. Nothing is cleared or migrated.

**Account language (NOT-08).** `CW` does not use `me.locale` for the page today (`main.tsx:32`, `session.tsx`), and this stays. It is not a choice in this browser: a signed-in resident without a stored choice sees the default of the city. The account is changed only by a click on the switch.

### 4.3. Registration and Google sign-in (G-2)

Today both send the language shown (`CW/src/account-pages.tsx:71`, `CW/src/sign-in-screen.tsx:36`, `return-path.ts:47-48`), and `identity-service` stores it for emails (`resident-accounts.ts:57-82`, `google-sign-in.ts:47`). **From now they send the choice stored in this browser, else `uk`, never an automatic language** (O-1). So no email differs from today's: without a choice the page was always `uk`. A person who reads an automatic English page and registers without touching the switch gets Ukrainian emails, and the link in the confirmation email opens a page in `uk`. A click on "EN" before or after registration changes that. The access request form of `SP` is not changed.

### 4.4. Pages of a city (G-3)

| Page | Language without a choice |
|---|---|
| `/cities/:cityId`, `/cities/:cityId/districts/:districtId`, with their search, street, object window and report form | Default of the city in the address |
| `/` | Redirects to a city (`CW/src/pages.tsx:11-13`); then as above |
| `/complaints/:id` (public page) | Default of the complaint's `cityId`, once the complaint and the city list are read |
| Sign-in, registration, email and password pages, account, "My complaints" and a complaint of one's own, unknown address, the view of a rejected complaint that one followed (it carries no city) | No city: the language stays as it is shown. After a reload, or on a link opened from an email or another site: the choice, else `uk` |

The city is always that of the page, never of another tab. Going from an `en` city to a `uk` city shows `uk`, and back `en`. A city that is not in the public list (disabled, unknown, without a map) changes nothing.

### 4.5. When the switch happens (G-4)

The list of cities arrives after the first paint. The page is not held back for it.

1. The first paint is in the choice, else `uk`.
2. When the city of the page is known, the stored choice is read **at that moment** (it may have been made in another tab or while loading). With a choice, the page shows the choice; without one, the default of the city.
3. While the list is loading or has failed, nothing switches.
4. The default of a city is taken when the person first comes to it after the page was loaded, and kept until the next load. A later read of the list (after 5 minutes, or when the window gets focus again, `main.tsx:29`) never switches the language. An admin's change reaches a resident at their next load.

**What the person sees and gets.** At most one visible change from `uk` to `en` on a first visit: texts, the names of cities, districts and objects, the sorted lists, the map names and the map's button labels, the document title and the pressed state of the switch. `<html lang>` changes with them. A screen reader gets no extra announcement; it reads the page in the language of `<html lang>`. Focus does not move, typed text and an open window stay, the map keeps its view (`packages/map/src/city-map.tsx:21,44`, `use-map.ts:121-135`). On a move inside the application to a city whose list is already read, the new page's heading is already in the new language when it gets the focus. The report form cannot be open before the switch, because it needs the city (`CW/src/map-page.tsx:171`).

### 4.6. No open city (D-02, G-9)

`GET /api/v1/cities` holds only enabled cities with a published map (`GEO/src/infrastructure/postgres-map-catalog.ts:36-47`). An empty list therefore means: none enabled, or none has a map yet. The text is true for both.

| State of the city list in `CW` | `/` | `/cities/:cityId` and its districts |
|---|---|---|
| Loading | Loading state, as now | The same; nothing says yet that a city or a page is missing |
| Read failed, nothing read before | Error with "Try again"; never "no city" | The same |
| Read, empty | The new text as the page's heading (`h1`) | The same text, instead of "This page does not exist." |
| Read, with cities; the address is not among them | Redirect | "This page does not exist.", as now |
| A city without a published map | It is not in the list; no state of its own | As the row above |

A list that was read before and cannot be read again stays as it was (`packages/ui/src/app/loadable.tsx:29`).

Other public pages with no city, all unchanged: sign-in, registration and account pages work; "My complaints" and an author's complaint work; the public page of a complaint of a disabled city says "This page does not exist."; the header keeps the switch and "Sign in". The access request form of `SP` offers no city in its list and shows no extra text; a request for the platform admin role can still be sent.

### 4.7. Texts

New and changed, both languages together:

| Use | `uk` | `en` |
|---|---|---|
| `state.empty` (changed) | Зараз немає жодного міста, відкритого для звернень. | No city is open for complaints at the moment. |
| Panel: field and column | Основна мова | Default language |
| Panel: hint | Нею відкриваються сторінки міста для тих, хто ще не обрав мову. Кабінети працівників її не використовують. | The pages of the city open in it for people who have not chosen a language. The staff applications do not use it. |
| Panel: values, the same in both (with `lang`) | Українська, English | Українська, English |

The saved message is `admin.saved`, as now.

Help "First steps" (`panel-first-steps.md`): the bullet of "Edit" and one paragraph in "Cities", after the sentence on names and time zone.

| Place | `uk` | `en` |
|---|---|---|
| Bullet | **Редагувати**: назви, часовий пояс та основну мову; | **Edit**: its names, its time zone and its default language; |
| Paragraph | Основна мова міста українська або англійська. Нею сайт для мешканців відкриває сторінки міста тому, хто ще не обрав мову в цьому браузері. Обрана людиною мова завжди важливіша, і обидві мови лишаються доступними. Листи та кабінети працівників основну мову міста не використовують. | The default language of a city is Ukrainian or English. The residents' site opens the pages of the city in it for a person who has not chosen a language in this browser. A person's own choice always wins, and both languages stay available. Emails and the staff applications do not use the default language of a city. |

## 5. Technical design

### 5.1. Owner, modules, order

`GEO` owns cities. No new service, dependency, route, permission, event, setting or connection. Order: contracts, domain tests, `GEO`, `I18N`, `AP`, `CW`.

| Where | Change |
|---|---|
| `packages/contracts` | 5.2 |
| `GEO` write (G-5) | `domain/city-change.ts` (`CityContent`, `isSame`, the new city), `application/city-admin.ts` (`contentOf`), `infrastructure/postgres-city-store.ts` (`COLUMNS`, `UPDATE`), `api/city-requests.ts` (`FIELDS` refuses unknown keys today; optional field). An absent value becomes the stored one before the comparison |
| `GEO` public read (G-7) | `domain/map.ts` `City`, `postgres-map-catalog.ts` `listCities`, `api/cities.controller.ts`. `allCities` and `internal-cities.controller.ts` stay |
| `GEO/drizzle` | 5.3 |
| `I18N` | Saving moves from the `languageChanged` listener to an explicit "choose" function used by the three switches; the listener keeps `<html lang>`; a function reads the stored choice (`uk`, `en` or none). `SP` and `AP` behave as before |
| `CW` | One rule for the public pages of a city (`MapPage`, `ComplaintPage`), which also remembers the default of each city until the next load; `ComplaintPage` reads the city list; registration and Google send the stored choice, else `uk`; `pages.tsx` and `map-page.tsx` for 4.6 |
| `AP` (G-6) | Column in the list; select in `screens/city-form.tsx`; `cities.tsx` sends the language with every change (edit, zone confirmation, disable, enable) |
| `I18N` texts, `docs/help` | 4.7 |

### 5.2. API and contracts

`api.yaml` 0.18.0 to 0.19.0, additions only; `internal.yaml` unchanged. The internal list is not needed: its consumers (`analytics-service`, `identity-service`, `complaint-service`) do not use the language.

| Schema | `defaultLanguage` (`Locale`) |
|---|---|
| `City` (public) | Optional in the schema, always sent |
| `AdminCity` | Optional in the schema, always sent |
| `ChangeCity` | **Optional.** Absent keeps the stored value |

Compatibility:

| Case | Behaviour |
|---|---|
| Older admin panel (an open tab) sends no field | 200; edit, disable and enable work; the language is kept |
| Older panel or `citizen-web` reads an answer with the field | Ignores it |
| `complaint-service`, `identity-service`, `catalog-service` read the public list | Take only their fields; unaffected |
| New `citizen-web`, older `GEO` (no field) | No automatic language |
| New panel, older `GEO` | `GEO` refuses the unknown field: every city change is 400. Hence the order of 5.4 |

Pacts: `citizen-web`, `admin-panel` to `api-gateway`; `api-gateway` to `geo-service` (public list, admin list, change). No new permission matrix row.

### 5.3. Data, import, backup (G-8)

`GEO/drizzle/0003_city_language.sql`, journal `when` 1798329600000 (later than 1798243200000):

```sql
ALTER TABLE city ADD COLUMN default_language text NOT NULL DEFAULT 'uk'
  CHECK (default_language IN ('uk', 'en'));
```

- Nothing is deleted. Present rows get `uk`; a third value is refused by the database.
- The importer (`tools/osm-import/src/publish.ts:97-99`) and the test fixtures name their columns without it, so they get `uk`; on a known city the import sets only `boundary`, so an edited language stays.
- The log table and its trigger do not change. Backups need no new rule, and `since` in `tools/backup/src/domain/databases.ts` does not move. A restored older backup gets `uk` from the migrations after the restore; a backup made after this slice cannot be restored by an older version, as now.
- `migrations.spec.ts` gets a text test of `0003`, as for `0002`.

### 5.4. Update and going back

- **Update:** `pnpm db:migrate`, then `geo-service`, then `api-gateway`, then the panel and `citizen-web`. No new setting. From stage 2 the order of the `README.md` note of 12a-2 holds, with `citizen-web` at its end.
- **Going back:** panel and `citizen-web` first, `geo-service` last. The column stays and the older code ignores it; chosen values return with the next update. `ROLLBACK.md` already does not apply from 12a-1.

### 5.5. Notes for the build

- Stories and specs that expect the shown language to be sent (`sign-in.stories.tsx:36`) set a stored choice; stories clear `msrp.locale` before and after.
- `account-pages.spec.tsx` renders in Node: the stored choice must not be read while the page is drawn there without a browser storage.
- API tests never change the language of a seeded city; an `ownCity()` has a map release and is in the public list, so a changed value is read there too.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Accessibility (NFR-02, NFR-03; WCAG 3.1.1) | `<html lang>` equals the shown language; focus stays; labelled select; `h1` on the empty state; 360 px without sideways scrolling; no axe A or AA violation, no opt-out | AC-NFR-01 |
| Integrity | Safe upgrade; no silent loss of the field | AC-07, AC-09 |

No security or performance target of its own: no new input but a closed value on a guarded route, no new query. The public complaint page now also reads the city list, which it shares with the map.

## 7. Open items

No question blocks. 7.1 needs the human's confirmation with the approval.

### 7.1. Choices made here

| ID | Choice | Reason and the other way |
|---|---|---|
| O-1 | Registration and Google sign-in send the stored choice, else `uk` | "Emails ignore the automatic language" (D-01). Cost: a person reading an automatic English page gets Ukrainian emails. Other way: send the shown language, so the emails match the form but nobody chose them. Replaces "interface language" of `stage1-sign-in` DF-25 for this one case |
| O-2 | The account language does not set the page language | D-2 says "in this browser"; as today |
| O-3 | Public pages of a city are the map pages and `/complaints/:id`; own pages are not | `/complaints/:id` is where shared links lead |
| O-4 | A page with no city keeps the language shown; after a reload it is the choice, else `uk` | The automatic language is not stored anywhere |
| O-5 | No switch on an open page after an admin's change; effective at the next load | A report being written must not change under the person |
| O-6 | The page is not held back for the city list; one visible switch on a first visit | A slow or failed list would block the whole page |
| O-7 | A saved city or district address shows the "no city" text when the list is empty | `/` redirects, so returning residents have such addresses. Complaint pages keep "does not exist" |
| O-8 | `ChangeCity.defaultLanguage` is optional; absent keeps the value | Compatible, so nothing to ask. Required would also be possible, as 12a-1 is not released |
| O-9 | The list of cities in the panel shows the language in a column | "Sees and changes", as for the time zone |
| O-10 | No confirmation for a changed language | Harmless and reversible |
| O-11 | The access request form with no city stays as it is | It says nothing false; D-02 speaks of residents |
| O-12 | The texts of 4.7 and of 9 | Not given by the decisions |

### 7.2. Not proven

Only unit, contract, API and Storybook tests; no integration test, browser journey, look or speed run.

| Point | What is shown | What is not verified |
|---|---|---|
| First paint in `uk`, the switch, reload, another tab, Google round trip | Storybook with mocked answers; unit tests | A real browser |
| What a screen reader says | `<html lang>`, roles, focus | Any real screen reader |
| Language of a real email after registration | The value sent (unit, Storybook) | The email of a running system |
| Upgrade of a filled database, going back | Text and journal of the migration | Both themselves |
| A real import after an edit; restore of an older backup | The import statement (unit) | Both themselves |

## 8. As built

Built as specified. Where it lives:

- The rule and the remembered defaults are in `apps/citizen-web/src/city-language.ts`, used by `map-page.tsx` and `complaint-pages.tsx`; the defaults live in `AppShell` until the next load.
- `packages/i18n` has `storedLocale`, `accountLocale` and `chooseLocale`; only `chooseLocale` stores.
- The routes of `citizen-web` moved from `main.tsx` to `routes.tsx`, and the map components come from `map-parts.ts`, so that stories can walk the real pages.
- A district map that has arrived stays when the list of cities is empty, as the criteria say; the `geo-service` of a disabled city answers 404, so this happens only for data read before.
- The Storybook runner has the parameter `ownLanguage`, and skips a language name in an element with its own `lang`.

## 9. New texts of the requirements and the architecture

To be applied by the build after approval; this specification edits neither file.

### 9.1. `REQUIREMENTS.md`

In ADM-01, after the sentence "The time zone is a region name such as `Europe/Kyiv`.":

> The default language is `uk` or `en`; a present or imported city has `uk`, and both languages stay available whatever it is.

At the end of its second paragraph, "The last enabled city can be disabled." becomes:

> The last enabled city can be disabled. When no city is open, residents are told so.

NFR-01 becomes:

> - **NFR-01.** The interface is in Ukrainian and English, with Ukrainian as the default. Text is not hard-coded. The residents' application shows the public pages of a city in the city's default language to a person who has not chosen a language in this browser; a choice always wins. The automatic language is not a choice: it is not saved and does not set the language of an account or of emails. The staff portal, the admin panel and emails do not use the default language of a city.

### 9.2. `ARCHITECTURE.md`

- `geo-service`, data: "`city`: id, name (uk, en), timezone, default_language (`uk`, `en`), boundary, status, version".
- Admin API table: "| PUT | `/admin/cities/{cityId}` | Change names, time zone and default language, disable, enable |".
- After the sentence on the admin routes of `geo-service`: "The public list of cities gives each city's `defaultLanguage`. `citizen-web` shows the public pages of a city in it when the browser holds no chosen language, and saves nothing. The internal list does not carry it."

Also for the build: the `README.md` upgrade note gets "Present cities get the default language `uk`." and `citizen-web` in its order; `SLICES.md` row 12a-3. `PROJECT-SPECIFICATION.md` follows by `ba-spec-update`.
