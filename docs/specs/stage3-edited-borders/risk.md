# Risk: stage3-edited-borders, slice 12c-3a (2027-01-02)

Basis: `reviews/reconcile.stage3-boundary-publish.md` (P-1 to P-14), both BA reports of 12c-3, `reviews/backlog.stage3-boundary-points.md`, the risk of `stage3-map-publish`, the import code of `geo-service` and the panel code. The spec of this slice was not read. Nothing was run. `GEO` is `services/geo-service/src`, `IMP` is `GEO/map-import`, `AP` is `apps/admin-panel/src`.

**Lane: standard.** No rule of authentication, permissions, personal data or money changes (item 5 enforces the existing one). The migration adds one nullable column and rewrites no row, and the contract only grows. Live data changes only through the existing confirmed update. It turns **critical** if the diff backfills rows, raises `MAP_DATA_VERSION`, or changes which release ID serves tiles or makes a report out of date.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `data-integrity` | `IMP/match-districts.ts` feeds every import, seed and renewal; new column `map_release.data_release_id`; district of objects (P-13) |
| `auth` | A late 409 in `AP/use-boundary-editor.ts` can send one person's work in another's session |
| `external-input` | Names and outlines of OpenStreetMap meet kept districts (unique name, overlaps) |
| `perf` | District assignment over 132,602 objects of Kyiv (`IMP/stage.ts`), if P-13 adds a match |
| `ui` | Names of edited districts on the map update page |
| `public-contract` | New field of `MapReport` in `api.yaml` |

Not marked: `pii`, `money`.

## 2. Required specialist passes

All by reading only.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth | Item 5 only: every `await` in `compare`, `send`, `open`, and the discard of `boundary-page.tsx`; owner checked after each; other tab signing in. Names shown as text |
| performance | yes | perf | Only the district assignment and any second `matchObjects`: plan, `ANALYZE`, job limit of 60 minutes. Skip if `IMP/stage.ts` is unchanged |
| accessibility | yes | ui | The list of names only: a real list with a heading, `uk` and `en`, 360 px, empty case |

## 3. NFR criteria needed

1. After an update in which OpenStreetMap dropped, renamed or redrew an edited district, that district has the same ID, name, outline and version, `city.boundary` covers all of it, and no object inside it and inside the downloaded data is hidden or moved out of it.
2. With a newer release that shows older data (`data_release_id` set), the renewal publishes from the saved data and search answers; with the column empty every case behaves as before.
3. When another person has signed in on the tab, a late answer to a save, "open" or discard causes no further request and no change of the kept work.

## 4. Gaps the criteria and test plan must cover

| # | Severity | Gap, scenario and what a test must show | Lowest layer |
|---|---|---|---|
| G-1 | blocker | **Kept districts must pass for data in the report but not for data in the checks.** The staged row added for a dropped edited district makes `hasDistricts` true (`IMP/count.ts`, `job.ts`, `import-city.ts` `checkDistricts`). An answer whose district shapes cannot be built then publishes only kept districts and hides the rest. `NO_DISTRICTS` must count districts of OpenStreetMap only. Add the row only for `ACTIVE` edited districts, also with `osm_id` null, before `update_id` is set | unit; API |
| G-2 | blocker | **Kept and new district over the same ground (C-1 with P-13).** OpenStreetMap merges edited A into B, or splits A: A stays and lies over them, so every object of A is wholly in two. With "smaller ID wins" A loses objects and ends `DISTRICT_EMPTIED` or moves them. "Stays where it is" needs the live district of the matched object, but `stageCity` assigns districts **before** `matchObjects`, and `titleCity` numbers titles by district: the rule must apply before titles, and give the same result in report and publication (`MAP_CHANGED`). Cases: wholly in both, new object, partly in both, hidden object returning, current district gone | unit (SQL order); API |
| G-3 | blocker | **Wrong reader of the new column.** Only comparisons with a saved mark use `COALESCE(data_release_id, id)`: `readSaved` (command and renewal), `OUTDATED` in `IMP/renewal.ts`, `newestRelease` of `update-queue.ts` for `moveDownloads`. Tiles URL, backup `LIVE_MAP`, staleness of a report, `FACTS` of publication and `decidedOn` keep the newest `id`, or an old report publishes over new borders and tiles are missing. Missing one of the first three: search 503, or the saved download deleted. Say now that the column never points to a release that itself has one (12c-3c copies the resolved value, with `update_id`, `data_date`, `data_version`) | unit; API (release set in the database, then renewal; waiting report `OUT_OF_DATE`) |
| G-4 | major | **Name clash.** Active names are unique per city. OpenStreetMap swaps names with, or gives the kept name to, another district: the report is `READY`, publication fails `INTERNAL`, every time, and names cannot be edited before 12c-4. Detect at preparation or define which name the other district gets | unit; API |
| G-5 | major | **A kept district still blocks or shrinks the city.** (a) Objects are downloaded by the city relation: if OpenStreetMap moved A out of the city, A gets no data, its objects are hidden and `DISTRICT_EMPTIED` stays for ever. (b) If A matches a differently named new district by 50% overlap, that district's larger ground is replaced by A's outline and disappears; its objects are hidden. (c) Merge where B is `DISAPPEARING` and A covers less than it: objects of B hidden, renewal refused (`goneDistricts`). State each behaviour; do not claim that the update never breaks | API; help |
| G-6 | major | **Item 5 cannot lean on `unanswered`.** A 409 is not `mayBeStored`, so `withoutSent` removes the sent mark before `compare`. `compare` then takes `works.read(id)` of whoever is there and may send it. An owner or generation token is needed, checked after the save answer **and** after `reread`, also when the other person has no work yet and before `claim` has run in this tab. Same for `open` (overwrites with `keep(begin(...))`) and for `works.drop` after a late discard (loses the new person's work). The same person signing in again keeps the work and still compares | unit; Storybook |
| G-7 | major | **Names in the report.** Reports stored before the update have no field, and `additionalProperties: false`: make it optional (as `sourceName`), page handles absence; list and `editedDistricts` count the same set; two districts may share an `en` name (key by position). A kept district that OpenStreetMap dropped shows as merely "kept": P-9 names only, say whether the difference is told | contract; Storybook |
| G-8 | minor | **Neighbours still follow OpenStreetMap:** new overlaps are only counted, new gaps not reported, objects in a gap are hidden. P-9 leaves this to the boundaries page: put it in help | read |
| G-9 | minor | **Changed assignment rule and old reports.** A `READY` report made before the update can end `MAP_CHANGED`. Acceptable; do not raise `MAP_DATA_VERSION` for it | read |
| G-10 | minor | **Rollback and restore.** An older version ignores the column and has C-1: no update of a city with edited borders there (`ROLLBACK.md`). Check migration `0008` by its text (nullable, no default, no delete) and the list in `migrations.spec.ts` | unit; read |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Statement order and which query reads which ID; guard on districts of OpenStreetMap; owner token with a late answer |
| API (stand-in, own city, edited mark and release set in the database) | Dropped, renamed, redrawn, merged and split edited district; wholly-in-two; renewal; name clash |
| contract | The optional field |
| Storybook | Names on the page; late 409 after another person |

**Not provable:** time of the assignment on Kyiv, real OpenStreetMap shapes, a migration of a filled old database, restore, rollback. The import specs of `tools/osm-import` are integration tests and are not run: name them so.

## 6. Exploratory charters for the final human review

1. Explore an update after OpenStreetMap merged, split or dropped an edited district to discover moved or hidden buildings that the report does not make understandable.
2. Explore the public map after such an update to discover double borders, holes or names that appear twice.
3. Explore a second and third update with the same data to discover changes that keep coming back.
4. Explore the report of a city with several edited districts, reading only the page, to discover whether an admin understands which borders OpenStreetMap no longer has.
5. Explore two admins on one browser with a slow network, saving, discarding and opening borders, to discover work that appears, vanishes or is saved under the wrong person.
