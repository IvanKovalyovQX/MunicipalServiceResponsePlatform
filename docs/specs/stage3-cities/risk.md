# Risk: stage3-cities, slice 12a-1 only (2027-01-01)

Basis: `reviews/reconcile.stage3-cities.md`, `REQUIREMENTS.md`, the code. `spec.md` did not exist. Nothing was run except two read-only `node -e` probes of `Intl` (Node 26.4.0).

**Tier: critical** (raised from standard). The slice adds new permissions, gives `geo-service` its first authenticated write, and migrates the `geo` database. The repository instructions put permission changes and data migrations in the critical lane. Keep both gates separate.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | `geo-service` has no guard at all today (`geo-service/src/app.ts`); it now needs a service token, an assertion for audience `geo-service` and the platform admin role, with public reads left open. The gateway's geo upstream is read-only (`geo.controller.ts`, `ReadUpstream`) and gets writes |
| `data-integrity` | New migration (version, log, append-only trigger), concurrent admins (D-7), import running beside an edit (C-2), name uniqueness (D-8), backup proof (C-1) |
| `external-input` | Names and time zone are free input (D-8, D-9); names are shown to the public and to staff |
| `ui` | Admin list with disabled cities, edit form, two confirmations (D-6, D-10) |
| `public-contract` | New admin API and OpenAPI. The public `GET /cities` and `GET /cities/{id}/districts` must not change; `complaint`, `catalog`, `identity` and `analytics` services depend on them |

Not marked: `pii` (the log holds the admin's ID only), `money`, `perf` (a few cities, no hot path or large query added).

## 2. Specialist passes

Owner's rule: unit, contract, API and Storybook tests only. Each pass is a reading of the code and of those tests. No browser, attack run or load run.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | Guard on every new route before any read; role and audience; default refusal for a route without a rule; public reads still open and leaking no status or version; explicit gateway route list and ID parsing; CSRF; token and key configuration of `geo-service`; unknown body fields; parameterised SQL; log without names of people, emails or tokens |
| performance | no | none | The time limits of C-2 are a code review item and a criterion below |
| accessibility | yes | ui | Labels, errors tied to fields, focus into and back from the confirmation, disabled state not shown by colour alone, long names at 360 px, Storybook a11y with no opt-out |

## 3. NFR criteria needed

1. **Access.** Each new admin operation answers 401 without a session, 403 to every other staff role and to a resident session refused as today's admin routes do, and 403 `CSRF_REJECTED` for a write without the header or an allowed origin; nothing changes and no log row is written. Public city and district reads answer without a session, with the same fields as before. (API test and permission matrix.)
2. **Bounded write.** A write that cannot get a connection or a lock answers 503 before the gateway's 5 s and is never saved afterwards. The limit counts pool wait plus every statement plus commit, not each alone (`openLimitedPool` today allows twice its limit).
3. **Accessible editing.** Edit, confirm, cancel, field errors and the 409 state work by keyboard with correct focus and announced messages, at 360 px, in `uk` and `en`, with stories passing the a11y check.

## 4. Gaps that need a criterion or a specification decision

| ID | Severity | Gap |
|---|---|---|
| G-1 | major | **Time zone list.** `Intl.supportedValuesOf('timeZone')` on Node 26.4.0 has 418 names, includes `Europe/Kiev`, not `Europe/Kyiv`, and no `UTC`. A list or validator built on it refuses the present value, against D-9. `Intl.DateTimeFormat` accepts `+02:00`, `EET`, `US/Eastern` and `europe/kyiv`, so it is not a validator either. Name the source of the list, one for server and panel. Criterion: `Europe/Kyiv` is accepted and offered; `Europe/Kiev`, offsets, abbreviations and wrong case are refused; an unchanged stored value never blocks a save |
| G-2 | major | **Unique names against existing data.** `tests/api/src/fixtures/own-city.ts` inserts every own city with the same names ('Власне місто' / 'Own City') and leaves them disabled. A unique index (D-8) breaks these tests on the second city, and its migration fails on any filled database, also a restored one. Decide: check in the write under a lock, or an index with a stated treatment of duplicates. Also state whether case counts, and that two simultaneous renames to one name cannot both succeed |
| G-3 | major | **Change and log as one.** Criterion: one log row per saved change with old and new values, none for a refused, stale or unchanged save; UPDATE, DELETE and TRUNCATE of the log are refused. State the answer to a save that changes nothing |
| G-4 | major | **Older backups (C-1).** Criterion: `check` of a backup without the new geo migration passes without the trigger; with it, a missing or disabled trigger fails. Also name the truncate trigger if there is a separate one |
| G-5 | major | **When a change takes effect.** Disabling hides the map and refuses submissions at once, but `complaint-service` and `catalog-service` learn it after up to 60 s, and not while `geo-service` cannot be reached; a new zone reaches statistics after up to 5 min and staff names after up to 5 min (`city-zones.ts`, `geo-directory.ts`). State these times, so the confirmation text does not say "immediately" |
| G-6 | minor | **Zone or name of a disabled city.** `savePublishedCities` updates only published cities, and `CityZones` keeps the last zone for ever. After a zone change while disabled, staff date filters (`staff-reads.ts`, `daysOf`) and statistics use the old zone until the city is enabled. 12a-2 names analytics and the portal, not `complaint-service`. Accept it or assign it |
| G-7 | minor | **Day limit (CMP-10).** A zone change moves the borders of the present day, so a resident can get up to a second day's allowance once. Accept it in the specification |
| G-8 | minor | **Version and import.** The import writes only `boundary` of an existing city (`publish.ts`). Say that the version covers name, zone and status only, so an import causes no false 409, and that an import keeps the three |

## 5. What stays unproven with the allowed tests

- A write during a running import. `mergeCity` holds the city row for the whole merge, so edit and disable should answer 503; no test shows it, nor that nothing is saved late.
- An import after an edit keeps name, zone and status.
- The migration on a filled database, going back to the old version with the new columns present, and a real restore of an older or newer backup. A unit test proves only which triggers are demanded.
- Rollback of the change when the log insert fails (only by reading the code).
- Whether every resident's browser knows the chosen zone; an unknown one makes date formatting throw.
- The panel as a whole in a real browser: focus, 360 px, screen reader. Storybook covers components with mocked answers.
- The deployed configuration of the `geo-service` token and key outside the test stack.

The first three are already listed for trial in 12j-1; the others should be on the release page as not proven. API tests that disable or rename must use their own city (`ownCity`), never a seeded one.

## 6. Exploratory charters for the final human review

1. Explore the zone list with Kyiv, a zone west of UTC and one near the date line to discover wrong dates in the portal, the day limit and statistics.
2. Explore disable and enable with a city that has open, closed and waiting complaints to discover what residents, staff and emails say during the first minute and after it.
3. Explore two admin windows on one city, with one session ending mid-edit, to discover lost or misleading changes.
4. Explore renaming with 80-character names, apostrophes, look-alike Latin and Cyrillic letters and the name of a disabled city to discover confusing or broken lists.
5. Explore the six city pages of a disabled city by saved address to discover "does not exist" texts or a way to change its catalog.
