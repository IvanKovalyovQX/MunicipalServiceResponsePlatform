# Specification: stage3-edited-borders (slice 12c-3a)

Stage 3, "Edited borders survive later map updates and new data versions" (ADM-02, ADM-04, ADM-10). Base: `main` with 12c-2c. Sources: `reviews/reconcile.stage3-boundary-publish.md` (P-1 to P-14), `reviews/ba-technical.stage3-boundary-publish.md` (C-1 to C-3), `reviews/ba-business.stage3-boundary-publish.md` (C1 to C4), [risk.md](risk.md) (G-1 to G-10, lane standard), `reviews/backlog.stage3-boundary-points.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service/src`, `IMP` is `GEO/map-import`, `PANEL` is `apps/admin-panel/src`. A **kept district** is a shown district with `manually_edited_at` set; its **kept border** and name are the live ones. "OpenStreetMap" means the data of the import that runs. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin who corrects a district border can rely on it: a later map update or a new application version does not bring back the OpenStreetMap border, does not take houses away from the district, and does not stop working because of it. The report says what OpenStreetMap now has differently.

## 2. Scope

**In scope:** kept districts in every import (command, update from the panel, renewal from saved data) and the seed, which uses the same steps; their names in the report; the rule for an object that lies in two districts; `map_release.data_release_id` and its readers; backlog item 1 of 12c-2c; texts, help, documents.

**Out of scope:** preview of a draft (12c-3b); publishing it (12c-3c: job, log entry, `manually_edited_at`, writing `data_release_id`); backlog items 2 to 5, 7 and 10 (12c-3b); following OpenStreetMap again for a kept district, renaming, removing or hiding one (12c-4); gaps in the report; edited map objects (12d).

Nothing in the product sets the edited mark yet. Tests set it in the data. 12c-3a is released only together with 12c-1 to 12c-2c, 12c-3b and 12c-3c.

## 3. Decisions

| ID | Decision (`P-n`, 2027-01-02) | Here |
|---|---|---|
| D-01 | 12c-3 is 3a, 3b, 3c, released together. 3a works although the panel cannot set the mark (P-1) | 2 |
| D-02 | A kept district keeps its border and name in later map updates, also when OpenStreetMap drops, renames or changes it. The report names the kept districts, and which of them OpenStreetMap no longer has or has otherwise. New gaps are not listed there (P-9) | 4.1, 4.5 |
| D-03 | An object in two districts goes to the larger share; wholly in both, it stays where it is, also in map updates (P-13) | 4.3 |
| D-04 | A district may not lose all its buildings (P-4, as map updates do now) | 4.4 |
| D-05 | Backlog item 1 of 12c-2c belongs here (P-14) | 4.7 |
| D-06 | One map job at a time; a waiting report goes out of date (P-11, 12c-3c) | not built here |

P-2, P-3, P-7, P-8, P-10 and P-12 concern 3b and 3c only.

## 4. Functional behaviour

### 4.1. A kept district in an import

- It keeps its ID, name (both languages), border, status, version and OSM ID. Its units, routes and staff are untouched, because the district stays shown.
- It is part of the city boundary, is not marked as disappearing, is not among the districts whose units become inactive, and gives no warning of its own.
- A district of OpenStreetMap is matched to it by OSM ID, then by Ukrainian name, and **not** by overlap alone (O-2). One that matches takes the kept name and border. Without a match the district is kept as it is.
- A match is found anew at each import. Of two districts of OpenStreetMap that could be it, the one with its OSM ID wins; the other is a district of its own.
- The mark on a hidden district changes nothing; 12c-4 decides about such districts.

**An answer without usable districts** stays refused. Kept districts do not count: when no district of OpenStreetMap can be built, an update fails with `NO_DISTRICTS`, the command and the renewal publish nothing ("The data has no districts"), also when the city has kept districts.

**Name already in use (O-3).** Shown districts of a city have different Ukrainian names. When OpenStreetMap gives the name of a kept district to another district, the import publishes nothing: an update ends `FAILED` with the new code `DISTRICT_NAME_TAKEN` and the kept districts concerned, before any report; the command and the renewal fail with the same sentence and the names.

### 4.2. Data of a kept district (O-1)

Buildings are downloaded district by district of OpenStreetMap, so a dropped or shrunk district would lose them. For every kept district the import also asks for the buildings inside its kept border that lie in the city's boundary of OpenStreetMap. Buildings received twice count once. The answer is saved with the other layers. A city without kept districts sends exactly the requests of today. Streets and areas come from the city's boundary, as now.

A renewal uses that saved layer when it is there. Saved data without it (saved before the district was edited) is still used.

### 4.3. Which district an object gets (D-03, O-4)

1. The district with the largest share of the object's area.
2. When two or more have that share (in practice the object lies wholly in each): the district that the matched live object has now, if it is among them, also for a hidden object that returns.
3. Otherwise (a new object, or its district is not among them): a kept district before one that is not; then the smaller ID, as now.
4. In no district: left out, and a live object is hidden, as now.

The rule is applied before titles are made, so numbering and search follow the final district. The report and its publication give the same result. Rules 1 to 4 hold in every city; without kept districts only rule 2 is new.

### 4.4. The three ways an import runs

| | Command `map:import` | Update from the panel | Renewal from saved data |
|---|---|---|---|
| Kept rules 4.1 to 4.3 | yes | yes, in preparation | yes |
| District left without buildings | not checked, as now | `DISTRICT_EMPTIED` | city not renewed, as now |
| Name taken | fails, nothing published | `DISTRICT_NAME_TAKEN` | city not renewed |
| Report | the console also lists the kept districts with "same", "different" or "not in OpenStreetMap" | 4.5 | console, as the command |
| Log entry | none, as now | `MAP_PUBLISHED`, unchanged | none, as now |

- **Emptied.** A kept district that has buildings now and would have none stops the update and the renewal, like any district. This happens when OpenStreetMap has no buildings there, or when the district now lies outside the city's boundary of OpenStreetMap (O-5).
- **Neighbours** still follow OpenStreetMap. Where a neighbour moves away from a kept border, a gap appears: objects in it are left out or hidden, as for any gap today. The report counts them as hidden and warns over 10%, and does not name the gap. An edit makes such gaps and overlaps more likely. A neighbour that disappears can still leave objects hidden outside the kept border.
- **Audit.** The entry of a publication holds the names before and after as now; a kept district is in both. ADM-10 does not change.

### 4.5. The report

- Each shown kept district carries, in the district list: whether OpenStreetMap still has it; its OpenStreetMap name when that differs in either language; and whether its OpenStreetMap border covers another area. It has no change marks, and these facts do not make a report "not up to date".
- The count "Districts kept as edited" and the list are the same districts. Two districts may share an English name.
- The page shows the list under the count, in every state that shows the report, also "up to date" and after publication. One line per district and fact. With no kept district only the count (0) is shown, as now. A report stored before this version has no such facts and shows the count only.
- Numbers of added, changed, hidden and returned objects follow from the kept border; nothing is counted specially. An edge district that OpenStreetMap no longer has is never counted as gone.

### 4.6. The release and its saved data

A release of borders only (written by 12c-3c) has no data of its own. `map_release.data_release_id` names the release whose data it shows; empty means its own.

- **Only** the comparisons with the mark of a saved download use it, as `data_release_id`, else `id`: reading saved data (command and renewal) and moving the download of an update.
- Everything else uses the newest release's own `id`: tiles, backup, a waiting report going out of date, publication, and the command's check that nothing was published while it waited.
- It never points to a release that has it set itself: 12c-3c copies the resolved value, with `update_id`, `data_date` and `data_version` of the release before. So an outdated map stays marked as outdated.
- A release made by an import leaves it empty.

### 4.7. Work of another person on the same tab (D-05)

When a save, "Open the saved draft" or a discard answers late and meanwhile somebody else has signed in on the tab, nothing more happens: no reading, no save, no change or removal of any kept work, no message. This holds after the answer and after each later reading, also when the other person has no work yet, and from the moment the tab hears from another tab that somebody signed in until it knows who. The same person signing in again keeps the work, which is compared as now.

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `IMP/match-districts.ts` | Overlap matching leaves out kept districts. After matching, and only when at least one district of OpenStreetMap was staged, a staged row for each kept district without a match (also with no OSM ID). It returns, for each kept district, what OpenStreetMap has, taken before the live name and border are written over it. It refuses a name used twice |
| `IMP/stage.ts` | Match live objects (`matchObjects`) before districts are assigned, so the tie rule has the present district; `ANALYZE` as needed. The added rows get `update_id` with the others |
| `IMP/overpass.ts`, `download.ts`, `command.ts`, `job.ts`, `renewal.ts` | Kept borders are read before the download; one layer per kept district, named by district ID; optional when saved data is read. The limits of a download are unchanged |
| `IMP/count.ts`, `GEO/domain/map-report.ts` | Facts of 4.5 on the district rows |
| `IMP/command.ts`, `renewal.ts`, `update-queue.ts`, `import-city.ts` | 4.6 |
| `PANEL/screens/map-report.tsx` | The list; a real list under the heading of the districts |
| `PANEL/use-boundary-editor.ts`, `boundary-page.tsx`, `boundary-work.ts`, `session.ts` | An owner token of the kept works, checked after every `await` |

Data ownership and module boundaries do not change; `geo-service` only.

### 5.2. Data, contract, configuration

- **Migration** `0008`, additive: `map_release.data_release_id uuid`, nullable, no default, no backfill. Older releases read as their own data. No new table for the kept facts.
- **`api.yaml`** (minor version up): an optional object `edited` on a district of `MapReport` (`isGone`, `otherName?`, `otherBoundary`), and the failure code `DISTRICT_NAME_TAKEN`. Nothing is removed. Types are generated; consumer and provider tests follow.
- No change of `internal.yaml`, events, permissions, settings or keys. `MAP_DATA_VERSION` does not grow. No new dependency.

### 5.3. Compatibility

- A city without kept districts: same requests, same report, same map, except rule 2 of 4.3.
- A report prepared before the upgrade can end `MAP_CHANGED` because of rule 2; a new update helps.
- **Restore:** the column is in backups; after an older backup it is added empty.
- **Going back:** the older version ignores the column. It must not update the map of a city with edited borders (it hides their houses), and it does not trust the saved data after a release of borders.

### 5.4. Testing limits

Unit tests cannot run the matching SQL; API tests with the stand-in server prove it, with the mark and releases written into the database as 12c-3c will write them. The stand-in answers the request of 4.2 by the city's relation. Not proven: that the real Overpass server answers that request as expected, time and size for Kyiv, real OpenStreetMap shapes, migration of a filled database, restore, going back. The integration tests of the import are not run.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Compatibility | Migration only adds a nullable column; cities without kept districts behave as in 4.3 rule 2 and otherwise as before | AC-07, AC-NFR-01 |
| Security | No request and no change of kept work for another person | AC-08 |
| Accessibility, languages | WCAG 2.2 AA, no axe A or AA violation, 360 px, `en` and `uk` | AC-NFR-02 |
| Performance | No number is set: the second matching of Kyiv's objects stays within the 60 minutes of a job. Reviewed by reading | none |

## 7. Choices for the owner

**Approved by the owner on 2027-01-02 ("фззкщму", "approve" in the other keyboard layout): all recommendations O-1 to O-5.** Approval also permits the new sentences of `REQUIREMENTS.md` and `ARCHITECTURE.md` (section 8). No other permission is needed: one additive migration, a contract that only grows.

| ID | Question | Recommendation | Reason | Consequence |
|---|---|---|---|---|
| O-1 | How does a kept district get its buildings when OpenStreetMap drops or shrinks it? | Also ask for the buildings inside each kept border, within the city's boundary (4.2) | Without this the update ends `DISTRICT_EMPTIED` or hides houses, and D-02 is not met | One more request and saved file for each kept district; a large city with many can reach the download limit of 256 MiB. Land outside the city's boundary stays without objects |
| O-2 | May a kept district be matched by overlap alone, as other districts are? | No: by OSM ID or name only | After a merge into a larger district with a new ID and name, overlap matching would replace the larger one with the kept border: it would not appear and its other houses would be hidden | When OpenStreetMap recreates a district with a new ID and a new name, a second district appears over the same ground, marked new, with no buildings; objects stay. It cannot be removed before 12c-4 |
| O-3 | OpenStreetMap gives a kept district's name to another district? | Refuse the update or import with the names, before the report | Today the report would be ready and publication would fail each time with "could not be processed". A made-up name would be shown to residents | That city's map cannot be updated or renewed until OpenStreetMap changes or 12c-4 brings renaming. Alternative: the other district keeps its present name, and only a new one stops the update |
| O-4 | Where does a new object go that lies wholly in a kept district and another? | To the kept one | An admin drew that border; the smaller ID is chance | P-13 speaks only of objects that are somewhere already; this completes it |
| O-5 | A kept district that no longer gets any building (moved out of the city in OpenStreetMap, or emptied there)? | Keep the present rule: the update fails, the map stays | D-04; hiding all its houses would lose them for residents | That city cannot be updated until OpenStreetMap changes or 12c-4 removes or redraws districts |

## 8. New texts of the documents and the interface

Applied by the build after approval. `SLICES.md`: Status at acceptance only. `PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`.

### 8.1. `REQUIREMENTS.md`

**ADM-02**, at the end:

> An object that lies in two districts belongs to the one with the larger share of it; one that lies wholly in both stays where it is.

**ADM-04**, at the end:

> A district whose borders an admin has edited keeps its border and name in later map updates, also when OpenStreetMap changes, renames or drops it. The report of a map update names these districts and says what OpenStreetMap has differently.

### 8.2. `ARCHITECTURE.md`

The `map_release` line gets `data_release_id?` and: "a release that only changes borders names here the release whose data it shows; only the marks of saved downloads are compared with it".

"City import", step 6 becomes: "Assign each object to the district that contains the largest share of its area; of equal ones, to the district it is in now."

"Repeated import", replace "The import does not overwrite manual edits by an admin." with:

> - The import does not overwrite manual edits by an admin. A district with edited borders keeps its name and border, is matched by OSM ID or name only, and stays when OpenStreetMap drops it; the buildings inside its border are asked for too. An import whose data gives its name to another district publishes nothing.

### 8.3. `ROLLBACK.md`, section 6

> - A version older than slice 12c-3 must not update the map of a city whose district borders were edited: it hides the buildings of a district that OpenStreetMap no longer has.

### 8.4. Interface texts

| Key | `en` | `uk` |
|---|---|---|
| `admin.mapUpdate.edited.same` | {{district}}: OpenStreetMap has the same name and border. | {{district}}: в OpenStreetMap та сама назва й межа. |
| `admin.mapUpdate.edited.gone` | {{district}}: OpenStreetMap no longer has this district. | {{district}}: в OpenStreetMap цього району вже немає. |
| `admin.mapUpdate.edited.otherName` | {{district}}: in OpenStreetMap it is named {{name}}. | {{district}}: в OpenStreetMap він називається {{name}}. |
| `admin.mapUpdate.edited.otherBoundary` | {{district}}: in OpenStreetMap its border is different. | {{district}}: в OpenStreetMap його межа інша. |
| failure `DISTRICT_NAME_TAKEN` | OpenStreetMap gives the name of a district with edited borders to another district: {{districts}}. | OpenStreetMap дає назву району зі зміненими вручну межами іншому району: {{districts}}. |

`{{name}}` is "uk / en", as for a renamed district.

### 8.5. Help, article `map-update`, new section after "The report" (DOC-05)

> **Districts with edited borders**
>
> A district whose borders were edited keeps its border and name in every map update and after a new version. The report names these districts and says when OpenStreetMap no longer has one, or has another name or border for it. Other districts still follow OpenStreetMap, so gaps and overlaps can appear beside an edited border: objects in a gap are hidden, and the report counts them but does not name the gap. Check **District boundaries** after publishing. If OpenStreetMap replaces such a district with one of a new name, both appear. An update fails if OpenStreetMap gives the name of such a district to another one, or if the district would have no buildings left.

> **Райони зі зміненими вручну межами**
>
> Район, межі якого змінено вручну, зберігає свою межу й назву під час кожного оновлення мапи та після нової версії. Звіт називає такі райони й повідомляє, коли в OpenStreetMap такого району вже немає або в нього інша назва чи межа. Інші райони далі відповідають OpenStreetMap, тому біля зміненої межі можуть з’явитися розриви й накладання: об’єкти в розриві буде сховано, а звіт рахує їх, але не називає розрив. Після публікації перевірте **Межі районів**. Якщо OpenStreetMap замінює такий район районом з новою назвою, з’являться обидва. Оновлення завершиться помилкою, якщо OpenStreetMap дає назву такого району іншому або якщо в районі не залишиться будівель.

## 9. As built

- **A district without objects gets an archive.** The tile tool refuses data without any geometry, so a publication with such a district ended `PUBLISH_UNAVAILABLE` after a good report. This was so before, and the kept district of AC-03 makes it usual: it keeps every object, and the new district over the same ground gets none. Its archive now holds one point in a layer `empty` that no map draws.
- `update_id` is written inside `stageCity`, before live objects are found; they are found before districts are assigned.
- Kept borders are read by a query of their own for the command and the renewal, and with the city for an update from the panel.
- The list in the report takes the sentence with the count as its name.
- **Not proven:** that the real Overpass server answers `poly` together with `area` for relations as expected. Its documentation describes each part, and no test may ask it.
- A section of a street that lies exactly on the edge of two overlapping districts can go to either of them; AC-03 is about buildings.
