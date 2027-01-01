# Acceptance criteria: stage3-new-city-versions (slice 12b-2d)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-" (D-01 to D-09 are D-1 to D-9 of the reconciliation), "O-" and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run.

## What replaces earlier criteria

The locked files of earlier slices are not edited.

- **`stage3-map-publish`**, where a report without changes cannot be published: this now holds only while the published map is current (AC-06).
- **`stage3-new-city` `spec.md` 5.4**, where a publication of a panel city saves no data: it does (AC-01).

## Test conditions

**Panel cities** are added through the API by the test and their maps published from the stand-in source: **O** open, **W** waiting (not opened), **D** opened and then disabled. **N** is a panel city without a map. **K** is a city of a city file with a download name. **PL** is a platform admin. **Outdated** means the newest release of the city has `data_version = 1`, set by SQL. "Renewal" is `pnpm map:import --panel-cities`, the real command. "Saved folder" is `.cache/osm/city-<cityId>`. Message texts are those of `spec.md` 4.2 and 4.6; `{City}` is the English name.

## Criteria

**AC-01** (P1) ← D-02, ADM-01
- Given cities O, W and D
- When PL publishes the first map of each, and later publishes changed data for O
- Then within 30 s the saved folder of each holds the layers of its last publication only, and `release.json` with its city ID and newest release ID; `osm_download_name` stays empty; no "No map data was saved" is logged; the folder of K is `.cache/osm/<name>` as before.
- Observed by: API; unit.

**AC-02** (P1) ← D-01, D-03, D-08, ADM-01, ADM-10
- Given O, W and D outdated, with their saved folders, districts, objects, a catalog, and an executor in W
- When the renewal runs
- Then it ends with status 0; each city has a new release of the current version with the same `update_id` and data date, and the mark names it; search in O answers 200 with the house found before (503 before the run); district and object IDs and statuses, the city's names, time zone, language, enabled and waiting state, its departments, routes, settings and the executor's units are unchanged; the source gets no request; the audit log of each city gets no entry. Made outdated once more, the cities are renewed once more in the same way.
- Observed by: API; unit.

**AC-03** (P2) ← D-01, D-03
- Given city N, a panel city with a current map, and an outdated K
- When the renewal runs
- Then none of them gets a release, none is named in a warning, and N still has no map; with no panel city outdated the output is `No map of a city added in the panel needs an update.` and the status 0. `--panel-cities` with a city name or another flag prints the usage and ends with status 1, publishing nothing.
- Observed by: API; unit.

**AC-04** (P1) ← D-02, D-04, ADM-01
- Given an outdated O, and in turn: no saved folder, no `release.json`, a mark naming another release, a missing layer (also a layer the present download never had), an unreadable layer
- When the renewal runs
- Then each case prints `WARNING: {City} was not updated. The data of its map is not saved here, or is not enough for this version. Search in this city does not work until a platform admin updates its map in the admin panel ("Map update").`, ends with status 0, sends no request to the source and makes no release; the map, districts and object windows answer as before and search stays 503.
- Observed by: API; unit.

**AC-05** (P2) ← D-03
- Given two outdated panel cities, of which the first fails (its saved `districts.json` holds no element; in turn a live district would be gone or without objects (O-7), its connection is lost, tiles or storage are unavailable)
- When the renewal runs
- Then the first gets `WARNING: {City} was not updated (…)` with "Repeat with pnpm map:import --panel-cities" and keeps its map, the second is renewed, the output ends with how many were renewed and how many were not, and the status is 0. A city that was renewed by somebody else meanwhile gets no warning. The script `env:start` runs `pnpm map:import --panel-cities` after the Kyiv import and before `pnpm dev`, joined with `&&`.
- Observed by: unit; API (the data without districts).

**AC-06** (P2) ← D-05, ADM-01, ADM-10
- Given O, and fresh data equal to its published map
- When PL runs an update while O is current, and again while O is outdated
- Then while current the report has `upToDate: true` and publishing it answers 409; while outdated it has `upToDate: false` with all change figures 0, publishing answers 200 and ends `PUBLISHED`, search answers 200, the saved folder names the new release and one `MAP_PUBLISHED` entry names PL. The page offers "Publish map" for the second report and not for the first. The same holds for K.
- Observed by: API (O); unit (the rule, K); Storybook (the buttons).

**AC-07** (P2) ← D-07, ADM-01
- Given city C added in the panel with relation R, and a city file with relation R whose city has no map
- When a person runs `pnpm map:import <name>` with `--publish` and without it; and separately a city that has a map shares R with another city and is imported again
- Then the first two end with status 1 and `{City} was not imported: another city has the same boundary, {C} ({id of C}). Manage that city in the admin panel; if residents must see it first, set VITE_DEFAULT_CITY_ID to its ID.`, with no request to the source and no city, district, object or release added; the city with a map is imported as before.
- Observed by: API; unit.

**AC-08** (P2) ← D-03, D-07
- Given the situation of AC-07 run with `--if-missing --publish`, and a second case where C is added after the first check and before the publication commits
- When the command runs
- Then in both the output is that text beginning `WARNING: `, the status is 0 and nothing is published; in the second the check is repeated after the `city-admin` lock is taken, and the lock is held until the transaction ends.
- Observed by: API (first case); unit (second case).

**AC-09** (P3) ← D-06, ADM-01
- Given the "Map update" page in `uk` and `en` for an outdated city with a source (open, waiting, disabled), an outdated city without a source, and a current city
- When PL opens it, and again after the city was renewed
- Then only the first shows the notice `admin.mapUpdate.outdated` of `spec.md` 4.5, word for word; the server gives `mapOutdated: true` for an outdated city and omits the field otherwise; after the renewal the notice is gone.
- Observed by: Storybook (the page); API and contract (the field).

**AC-10** (P3) ← D-02, D-09, DOC-03, DOC-05, NFR-01
- Given the help article `map-update` in `uk` and `en`
- When it is read
- Then it holds the section of `spec.md` 4.9 in both languages word for word, before the section about cancelling, its names in bold are interface texts, and the earlier text of the article is unchanged.
- Observed by: unit (help checks).

## Non-functional

**AC-NFR-01** (P2) ← NFR-02, NFR-03
- Given the "Map update" page with the notice and, separately, with a report without changes that can be published, for a city name of 80 characters, in `uk` and `en`
- When shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then Storybook reports no A or AA violation without an opt-out, nothing needs sideways scrolling, and "Publish map" is reached by keyboard.
- Observed by: Storybook.
