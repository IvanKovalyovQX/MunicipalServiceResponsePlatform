# Risk: stage3-new-city, slice 12b-2a (2027-01-01)

Basis: `reviews/reconcile.stage3-new-city.md` (D-1 to D-9), both BA reports, the code with 12b-1b in the working tree. The spec was not read. Nothing was run. `GEO` is `services/geo-service/src`.

**Lane: critical.** The slice adds an admin write, a migration, a new state of a city, and the first publication of a map, which cannot be taken back and is followed by opening to residents. Keep both gates separate.

**Checked, no problem found:** a city without a boundary in the readers. The public list and districts join `map_release`, and a release is written only in the transaction that sets the boundary (`GEO/infrastructure/postgres-map-catalog.ts:31-68`, `map-import/publish.ts`, `publication.ts`). Search and objects demand an active city with a release. The internal list reads no boundary and gives `published: false`, so `complaint-service` and `identity-service` treat the city as closed. Statistics accept an unknown structure (`analytics-service` `city-structure.ts`), the staff filters an unknown city (`catalog.filters` 404 gives empty lists). The backup map check joins releases. The remaining readers are in G-4, G-5 and G-13.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | New `POST /admin/cities` and change of the source, platform admin only, through the gateway with CSRF |
| `data-integrity` | `city.boundary` becomes nullable, new state (D-2), source against running update and report (D-4), first publication without undo (D-6) |
| `external-input` | Link or number and district level typed by an admin (D-3); a name from OpenStreetMap shown in the report |
| `ui` | Form, "Not open yet", source, first report with tick, first opening with confirmation, new texts |
| `public-contract` | New route, new fields of `AdminCity` (also read by the staff portal, `apps/service-portal/src/api.ts:69`), new warning kind, new 409 on enable, `internal.yaml` if touched |

Not marked: `pii`, `money` (none). `perf`: no new hot path; the first publication runs the code of 12b-1b, only with every row new.

## 2. Specialist passes (by reading only)

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** | `auth`, `external-input` | Access and CSRF of the new writes; nothing typed by an admin is ever fetched; bounds of both numbers; the OpenStreetMap name as plain text, not in logs; state rules enforced by the server, not only the page |
| performance | no | none | State "not measured for a new large city" on the release page (`EXISTS` on `map_release` in the admin list is a small query) |
| accessibility | **yes** | `ui` | Form errors, unavailable "Open" with a readable reason, tick and dialogs, focus, state not by colour alone, 360 px, both languages |

## 3. NFR criteria needed

1. A refused or failed create, source change or opening leaves `city` and the log unchanged; each accepted one writes exactly one entry in the same transaction, with the source for create and change (ADM-10, D-4).
2. With the source change, start of an update, confirmation, publication and opening interleaved in any order, no map of one source is ever stored, shown as a report or published under another, and no city without a map is open.
3. New pages and dialogs: `uk` and `en`, keyboard, 360 px, no axe A or AA violation.

## 4. Gaps the criteria must cover

| # | Severity | Gap | Evidence |
|---|---|---|---|
| G-1 | blocker | **Source change against a starting job.** The job reads the source without a lock when it starts. A change that only looks for a running update can commit after `start` and after the job has read the old source, and the report of the old area is then stored as current. The change must hold the row of the city, then the same lock as `start`, `cancel` and `confirm` (`map-update`, then the update rows), and look after that. This order matches the publication job. A dead or timed-out update is saved as failed first, as `start` does, or it may still finish | `map-import/job.ts:38-46`, `infrastructure/postgres-map-update-store.ts` `inCity`, `application/map-update.ts` `refuseRunning`, `api` change takes only the city row and `city-admin` |
| G-2 | blocker | **What a source change leaves behind.** State the rule per update state. D-4 refuses while it runs or a report waits. After expired, out of date, cancelled, failed or failed publication, the old report, its district list and its OpenStreetMap name must not stay on the page or be confirmable: delete the update and its staged rows in the same transaction. Define "waits" as the computed state, not the stored `READY` | `domain/map-update.ts` `stateOf`, `publication.ts` `FACTS` |
| G-3 | major | **"Opened once" must be stored and survive.** Backfill every existing city, disabled ones too, as opened. An edit of the name must not turn "not open yet" into "disabled" (`save` writes only two statuses). A city that is `ACTIVE` counts as opened however it became so: the import command and the seed insert `ACTIVE`, as do `own-city.ts`, `catalog-sync.spec.ts` and the backup test data. Older code that opens or disables a city does not set the mark. "Source fixed" must follow from this mark, not from `status` or from having a map | `postgres-city-store.ts` `save`, `publish.ts` `mergeCity`, `tests/api/src/fixtures/own-city.ts:33` |
| G-4 | major | **Opening rule.** Refuse only the change from closed to open without a release, on the server; an edit of an enabled or disabled city without a map must stay possible (such a state can exist today). Read "has a map" in a statement after the lock of the city, because a publication may just have committed; the same for "source fixed". Publication must leave a new city closed. The page needs `hasMap` and the state in `AdminCity`, optional for an older service; an older panel shows "Disabled" with "Enable" and must get a readable refusal | `domain/city-change.ts`, `publication.ts`, `packages/contracts` |
| G-5 | major | **First minutes after opening.** `catalog-service` and `complaint-service` learn of the city separately, each up to 60 s. Before the catalog: no categories or limits, upload and submission fail (503 for the submission, not a misrouted or half-saved complaint: state it). With the catalog ready and `complaint-service` not yet synced, a complaint **is accepted**, but its public page and the complaints of the object answer "not found" and its emails see an unpublished city. Decide: accept and say so in the dialog and help, or refuse submission until the city is known. The criterion "the first complaint is accepted" needs this bound | `complaint-service` `submissions.ts` `check` (uses the live list), `postgres-complaint-store.ts:26,100`, `postgres-email-store.ts:16`, `.env.example:51,75` |
| G-6 | major | **Source as input.** Accept a number, or a relation link of openstreetmap.org reduced to its number on both sides; never request the typed address. Whole number with a fixed maximum (`3600000000 + id` stays safe), level 1 to 11 (an integer column, a huge value must be 400, not 500). Name the refused field. Node and way links are refused. Uniqueness among all cities, disabled and not open too, checked under `city-admin` for create and change; the change must not refuse the city's own source. A change carries the city version, so two admins do not overwrite each other | `drizzle/0004_map_update.sql`, `map-import/overpass.ts` `areaOf` |
| G-7 | major | **OpenStreetMap name (D-3) is new outside data.** It needs one more query of the relation itself: same limits and no redirects; a relation answered with tags only has no `members` or geometry, which the present value check expects; text at most 255 characters, no control or direction characters, never logged; no relation or no name has a defined result; the name belongs to the report, so an older report without it still reads. The stand-in must answer like the real service or the tests prove nothing | `map-import/source-check.ts` `isUsable`, `download.ts`, `tools/overpass-double` |
| G-8 | major | **A first map that must not be publishable.** No objects at all is stored as `READY` and read at once as "out of date", again and again: end it as a failure. The tick for a first map is a warning of the domain, checked again by `confirm`, so a direct call or an older panel without it is refused. Say what the report shows when a district has no buildings: `DISTRICT_EMPTIED` covers only live ones | `publication.ts` `isStaged`, `count.ts` `emptied`, `domain/map-report.ts` `warningsOf` |
| G-9 | major | **Migration and going back.** Drop `NOT NULL`, add the mark, delete nothing; check by text on filled rows. Consider a check "open implies boundary", which the fixtures above satisfy. State update order (migration, `geo-service` with its import process, gateway, panel) and that older code shows a new city as disabled, allows enabling it without a map, cannot enter its source, and that `NOT NULL` cannot come back while such a city exists | `drizzle/0000_geo_foundation.sql`, `docs/app-core/ROLLBACK.md` section 2 |
| G-10 | minor | **Backup and restore.** A backup now holds cities without boundary, with the mark; the staged report is left out, so a restored new city has no report. A restore made before opening loses the city. No integration test may be run: list as not run | `tools/backup` `UNSAVED_SCHEMA`, `LIVE_MAP` |
| G-11 | minor | **First publication on an installation without the tiles bucket** ends with `PUBLISH_UNAVAILABLE`: operator step. A wrong but large relation holds the only update place of the platform for up to 60 minutes: help says to cancel | `map-import/tiles.ts` `uploadTiles`, `domain/map-update.ts` |
| G-12 | minor | **Import command beside panel cities.** It checks neither name nor source, and `saveSource` can give a second city the same relation; "Kyiv" added in the panel before `env:start` on a new installation gives two. D-3 covers the panel; record the rest in the backlog or in operator steps. Until 12b-2d a new `MAP_DATA_VERSION` stops the search of the new city (D-8: exception in ADM-01) | `map-import/import-city.ts` `saveSource`, `import-state.ts` |
| G-13 | minor | **Where the new city shows before opening:** platform admin's filter, statistics and staff lists, as "disabled" and with nothing in them, although D-2 tells the two states apart. Accept or add to the slice. Also: `/` of the residents' site opens the first city by ID when `VITE_DEFAULT_CITY_ID` is unset, so a new random ID can become the front page: "Before launch" | `geo-directory.ts`, `apps/citizen-web/src/pages.tsx:8` |
| G-14 | minor | **Texts for a city nobody sees** ("residents will see the new map at once", "the old map", "units have no executors") are wrong for a first map; the opening dialog says that staff and catalog come only afterwards. `POST` twice gives one city (name check under the lock) | `apps/admin-panel` map update, D-1 |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Opening and source rules for each state, input bounds, link reading, first-map warning, order of locks and statements with a fake client, name value check |
| contract | New route, `AdminCity` fields for both panels, warning kind |
| API (stand-in, own city, serial) | Create to first complaint; 401, 403, CSRF, bypass; absent from public lists and present in internal; source change refused per state; enable refused without map; log entries |
| Storybook | Form, states, tick, confirmation, errors, both languages |

Test cities cannot be deleted: random name and relation per run, disable at the end, wait for both synchronisations without fixed sleeps. Races of G-1 and G-4 need a held lock in an API test or a fake-client unit test.

**Not provable:** real OpenStreetMap data and names, a large new city, migration on real data, going back, restore.

## 6. Exploratory charters for the final human review

1. Explore adding a city using only the help, with a real boundary link, a region, a way link and a wrong level, to discover where an admin cannot tell what went wrong or publishes the wrong area.
2. Explore two browser tabs of two admins changing the source, starting, cancelling, publishing and opening the same city to discover an old report under a new source or a misleading button.
3. Explore the residents' site and the complaint form in the first three minutes after opening to discover errors without explanation, a lost draft or photos, and a sent complaint that cannot be seen.
4. Explore the staff portal and statistics as platform admin before and just after opening to discover a city shown as broken or a first complaint that nobody notices (no staff yet).
