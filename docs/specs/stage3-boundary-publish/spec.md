# Specification: stage3-boundary-publish (slice 12c-3c)

Stage 3, "The admin publishes a draft; old complaints keep their district" (ADM-04, ADM-10, ADM-11; also ADM-02, ADM-03, DOC-05). Lane: critical. Base: `main` with 12c-3b. Sources: `reviews/reconcile.stage3-boundary-publish.md` (P-1 to P-14), the two `ba-*.stage3-boundary-publish.md`, [risk.md](risk.md) (G-1 to G-15), `reviews/backlog.stage3-edited-borders.md`, `reviews/backlog.stage3-boundary-preview.md`, the specs `stage3-boundary-preview`, `stage3-edited-borders`, `stage3-boundary-drafts`, `stage3-map-publish`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service/src`, `PANEL` is `apps/admin-panel/src`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin publishes a saved draft of district boundaries. Residents see the new borders, new complaints go to the district and unit that the new borders give, and complaints that were already sent stay where they are. The admin publishes exactly what was shown, or nothing.

## 2. Scope

**In scope:** confirming and running a publication; its state and the page; the edited mark; the districts of objects; new map files and a release of borders only; removal of the draft; one log entry; exclusion of other map jobs; backlog items 1, 4 and 5 of 12c-3a; items 1, 4, 8, 9, 13, 14 and 15 of the 12c-3b backlog (O-10); help, texts, documents.

**Out of scope:** undo or cancel of a publication; adding, removing, renaming or hiding a district and "follow OpenStreetMap again" (12c-4); new titles or numbers for moved objects (P-10); a page of the audit log (12e); email or notices; events; object edits (12d).

Released only together with 12c-1 to 12c-3b.

**Build order:** backlog item 1 of 12c-3a (the session fix) is built and tested before the **Publish draft** button exists.

## 3. Decisions

`D-n` is `P-n` of the reconciliation, approved by the owner on 2027-01-02.

| ID | Decision | Here |
|---|---|---|
| D-01 | 12c-3 is 3a, 3b, 3c, released together | 2 |
| D-02 | Objects that would be in no district prevent publishing | 4.2 |
| D-03 | Overlaps and gaps do not prevent; new ones are listed and need a tick. No publishing while the check has not finished | 4.2, 4.3 |
| D-04 | A district may not lose all its buildings | 4.2 |
| D-05 | Preview of numbers, first 100 objects, open complaints | built in 12c-3b |
| D-06 | Open complaints cannot be counted: "Try again" and no "Publish", as for map updates | 4.3 |
| D-07 | No undo. The dialog says so; correct with a new draft | 4.3, 4.7 |
| D-08 | One log entry with changed districts, old and new outlines and numbers | 4.7, 5.3 |
| D-09 | Edited districts keep border and name in later map updates | 4.6 (built in 12c-3a) |
| D-10 | Numbered titles may repeat after a move until the next map update | 4.6 |
| D-11 | Refused while another map job runs; a waiting map report goes out of date | 4.5 |
| D-12 | Any platform admin publishes, also a colleague's draft; no email | 4.1 |
| D-13 | An object goes to the larger share; wholly in both, it stays | built in 12c-3a and 3b |
| D-14 | 12c-2c backlog | done in 12c-3a and 3b |

## 4. Functional behaviour

### 4.1. Who

A platform admin only, checked by `geo-service` and through the gateway, with session and CSRF. Any platform admin may publish a draft that another saved, and may do so for a disabled city or one that is not open; the city keeps its state (O-6). The role is checked at the confirmation. The log takes the person from that session, never from the request body. No email or notice is sent.

### 4.2. What is published, and when it is refused

A confirmation names the draft `version`, the `base`, the `releaseId` of the preview and the number of new overlaps and gaps that the admin saw (`newProblems`, 0 for none). Only exactly that is published. The body can carry no outlines and no other numbers.

**At the confirmation** nothing is counted or drawn. Checked in this order; nothing is stored after a refusal.

| Case | Answer |
|---|---|
| No staff session (guest, resident); another staff role or missing CSRF | 401; 403 |
| Missing, unknown or malformed field | 400 |
| Unknown city | 404 |
| No published map; no draft | 409 `CONFLICT` (`map` or `draft`, `REQUIRED`) |
| Another draft version | 409 `VERSION_CONFLICT` |
| Draft out of date; other `base`; `releaseId` is not the newest release | 409 `CONFLICT` (`draft`, `base` or `releaseId`, `INVALID`) |
| A map update or a publication of borders runs in any city | 409 `CONFLICT` (`mapJob`, `INVALID`) |
| The import process gave no sign for 30 s | 409 `CONFLICT` (`importProcess`, `INVALID`) |
| Database busy | 503 |

Otherwise 202 with the ID of the new publication, which waits for the import process.

**In the job**, after its locks, on the rows of that moment:

| Check | A failure ends as |
|---|---|
| Version, `base` and `releaseId` still the same | `MAP_CHANGED` |
| No object in no district, no district left without buildings (the statement and the refusal function of the preview) | `PREVENTED` |
| The overlap and gap check finishes, and its number of new ones equals `newProblems` | `NOT_CONFIRMED` (a check that cannot finish: `INTERNAL`) |

So the server checks the tick, and no publication goes out with an unfinished check (O-3). The page never offers a draft that fails one of the last two; only a direct request gets there.

### 4.3. The page

**Publish draft** stands in "What publishing would change" (12c-3b) only when all hold: the draft is `CURRENT`; no unsaved changes in this tab (O-5); the changes are counted and are of the shown version, `base` and release; open complaints are counted; overlaps and gaps are checked; nothing prevents publishing; the import process answers; no map job runs; no reading or save is under way. When the only reason is another job or a silent process, a sentence says so. When open complaints are not counted there is the "Try again" of 12c-3b and no button. The server does not ask for the complaint count again (O-4).

The confirmation dialog says: the city; who saved the draft ("you" or "another platform administrator") and when; how many objects change district; open complaints on them, which keep district and unit; that residents see the new borders when it has finished, an open page up to 5 minutes later; that it cannot be cancelled or undone, and that the old borders will not be shown any more. When true, also: the city stays disabled, or stays not open; a map update report that waits goes out of date. With new overlaps or gaps there is a required tick with their number; confirming without it shows an error at the checkbox and sends nothing.

**Lost answer, time limit, other person.** The confirmation is given at most the 30 s of the other tasks of this page. Without an answer the page says so, never "not published", and reads the state. A second press gives no second publication (409). Sign-out or another sign-in closes the dialog and drops the tick, the seen numbers and the pending request; the outcome of a page that was left is said only to the same person.

### 4.4. States, progress, second admin

| State | Shown | Leaves to |
|---|---|---|
| `CONFIRMED` | Waiting to be published | `PUBLISHING`, `FAILED` |
| `PUBLISHING` | Being published; "another map import is running" while it waits for that | `PUBLISHED`, `FAILED` |
| `PUBLISHED` | Published, with the time | a new publication |
| `FAILED` | Not published, with the reason; the draft is kept | a new publication |

It is a background job, because new map files need the import process (Docker, storage key). The page asks for the state while it is `CONFIRMED` or `PUBLISHING`, at the interval of the map update page. There is no percentage and no cancel. The page may be closed. While it runs the page offers no point change, save, discard or publish; unsaved work stays in the tab. At `PUBLISHED` the page reads the draft, the changes and the state again: the new borders, "There is no draft." and "published", never "discarded". The state carries the ID of its publication, so a colleague's later one is not taken for one's own.

A second admin sees the same state, with "by another platform administrator". A second confirmation gets 409. A change of the same city (name, language, enable, disable), a save and a discard get 503 while the job holds the city, as during a map publication. A save or discard between the confirmation and the start of the job is accepted, and the publication then ends `MAP_CHANGED` with the newer draft kept (O-2). A colleague's unsaved work made on the old borders can no longer be saved, by the existing rule.

### 4.5. Other map jobs

- One map job runs on the platform: a map update (preparation or publication) **or** a publication of borders. Each refuses the other with 409, in both directions, also when both are asked at once.
- A change of the map source of the city is refused during a publication of its borders, as during an update.
- The map update page of the same city says that borders are being published and offers neither start nor publish. Pages of other cities name the city.
- A report that waits, in the same city, does not prevent publishing. The new release makes it out of date.
- An import from the terminal holds the staging lock: the publication waits, inside its 60 minutes, and reads the release again after the wait. A terminal import that was decided on the old release stops as it does now.
- A dead publication is judged by its lease and time limits on every read, so it never blocks map updates for good.

### 4.6. What the publication changes

| What | Change |
|---|---|
| Districts in the draft, and only these | New outline, `manually_edited_at` set to now, district version +1. Names unchanged |
| Objects that change district | `district_id` only. IDs, shapes, titles, status and their own edit mark unchanged. Hidden objects are not touched |
| City boundary | The union of the shown districts (ADM-02). A published gap is a hole in the city |
| Map | All files of the city made again under a new release ID; no old file is overwritten |
| Release | New. `update_id`, `data_date`, `data_version` copied from the newest one. `data_release_id` is the **resolved** value: that of the newest release, or its ID when it has none |
| Draft | Removed; its version counts on |
| Saved download and its mark | Not touched |
| Complaints, routes, units, staff | Nothing |

- A complaint already sent keeps district, unit, assignee, deadline, texts and status. A reopened one returns to its old unit (LIF-09). Past statistics do not change. A new complaint takes district and unit from one read of the object: all old or all new. Where no unit handles its category in the new district, it arrives in "Unrouted".
- Two objects of one district may have the same title until the next map update (D-10).
- Later map updates and a renewal for a new data version keep the published border and name (D-09). An outdated map stays marked as outdated, and the saved download stays valid, also after a second publication of borders.
- Residents: old map until the end, then the new one; an open page up to 5 minutes longer. An old link with the old district is corrected as now.

### 4.7. All or nothing, failures, log

The districts, objects, city boundary, release, log entry, draft removal and `PUBLISHED` are one database transaction. Map files are uploaded before its end under the new release ID, which nothing refers to until then. The last statement sets `PUBLISHED` only if the job still holds the publication within its lease and 60 minutes; otherwise everything is undone.

Besides the codes of 4.2:

| Failure | Ends as |
|---|---|
| Not taken within 5 minutes; lease of 60 s lost; import process stopped | `INTERRUPTED` |
| 60 minutes from the confirmation | `TIMED_OUT` |
| No Docker or storage | `PUBLISH_UNAVAILABLE` |
| Anything else | `INTERNAL` |

Before the commit nothing changed for anyone; the draft is kept; containers are removed; uploaded files stay unused. Nothing is retried or continued by itself, also after a restart or a restore. A commit whose answer was lost reads `PUBLISHED`, and neither the state nor the service log then says that it failed. No failure is written to the audit log.

**Log entry** (exactly one for a publication that happened), all read in the job's transaction: who confirmed, city, time, draft version, release before and after; for each changed district its ID, name, old outline and new outline; the numbers of moved objects by pair of districts and type; the number of new overlaps and gaps confirmed. No complaint, object list, email, staff name or complaint figure. It is never changed or deleted. Service logs get codes and IDs only.

**Correction:** draw the old borders again and publish them. The panel shows the old outlines nowhere (a page of the log is 12e, and it does not promise a map). They can be read from the database only, so in practice the admin draws by eye.

### 4.8. Backlog

| Item | Behaviour |
|---|---|
| 12c-3a, 1 | After another tab said "signed-in", only an account read that **started after** that message may end the doubt about whose unsaved work this is. A late answer for the person before changes nothing, and nothing of theirs is sent (save, discard or publish) |
| 12c-3a, 4 | `pnpm map:import <city> --publish --if-missing`: when every layer but that of a kept border is saved and the map service does not answer, the city is updated from the saved data, with a warning that names the district (O-7) |
| 12c-3a, 5 | Tests only: a test that fails when the renewal (`tools/osm-import/src/cli.ts`) stops passing the kept borders |
| 12c-3b, 1 | Open complaints are asked only after the refusals of the changes read |
| 12c-3b, 4 | The page gives the reading of the changes up after 30 s and shows "could not be counted" |
| 12c-3b, 8, 9, 13 | What prevents publishing, or that nothing does, is announced; new overlaps and gaps stand under a heading of their own; focus does not fall to the page body when numbers are dropped |
| 12c-3b, 14, 15 | A discard refused or failed after its page was left is said once by the page that is open then, as a save is; with a test |

## 5. Technical design

No new service, database, dependency, role, event, key or internal contract. `complaint-service`, `catalog-service`, `identity-service` and `analytics-service` are unchanged.

### 5.1. Modules

- `GEO/domain`: states of a border publication (the limits of `map-update.ts`), reusing `changesRefusalOf` and `obstaclesOf`.
- `GEO/application`: use case `BoundaryPublications` (confirm, read). `MapUpdates` and the city change learn of a running border publication.
- `GEO/infrastructure`: its store; `DRAFT_CHANGES` of `boundary-changes.ts` and the problem search of the boundary store used unchanged.
- `GEO/map-import`: the publication job beside `publication.ts`, reusing `takeStaging` (which gets the table to mark as waiting), `buildTiles`, `putTiles`, containers and the supervisor; the queue takes both kinds, one job at a time. It does not use `stageCity`, `mergeCity`, staged rows or the saved download.

### 5.2. Confirmation and job

**Lock order.** The confirmation: **city row `FOR UPDATE`, then the `map-update` lock, then the rows of both job tables** (the order of `postgres-city-store.ts`). Start and confirmation of a map update read the new table under the same lock and take no city row. The job: staging lock (`osm-import`), then the city row, and **no `map-update` lock while it holds that row**; its own state row is written at the end.

**Job**, after staging lock, `BEGIN` and city row:

1. Compare version, `base`, newest release (read now, after any wait).
2. **Compute the changes once**, before any outline or draft row is written: the result of `DRAFT_CHANGES` into a temporary table, with the shown buildings per district. The statement compares the draft with the published outlines; computed later it finds nothing. The overlap and gap check runs here too.
3. Refuse (`PREVENTED`, `NOT_CONFIRMED`). Read the old outlines.
4. From the temporary table only: write `district_id` by object ID in one statement, and take the numbers of the log. Then the districts of the draft, the city boundary, `ANALYZE geo_object`.
5. Draw and upload the tiles.
6. Insert the release and the log entry, delete the draft rows with version +1, set `PUBLISHED` guarded by holder, state, lease and time.

Nothing must succeed after the commit. The connection is named as the supervisor's `endSessions` expects, so a dead job does not keep the city row.

### 5.3. Data: one additive migration (`0009`)

- `osm_import.boundary_publication`: one row per city (ID, state, draft version, `base`, release, `new_problems`, confirmed by and at, holder, lease, waiting, failure, finished, objects not drawn), with a unique index that allows one running row. Across the two job tables the `map-update` lock gives the exclusion. Backups leave `osm_import` out, so no job returns after a restore.
- `boundary_log` (public schema, backed up): `id`, `actor_id`, `city_id`, `created_at`, `old_value`, `new_value`; append-only by the trigger of `geo_audit_log` (O-1). `tools/backup` demands this trigger of backups whose database has the migration. Estimate: up to about 0.4 MB an entry; no list or state route returns it.
- `map_release` needs no change: `data_release_id` exists since 12c-3a.

### 5.4. Contract, permissions, panel

- `api.yaml` 0.28.0 to 0.29.0, only additions: `POST` and `GET /admin/cities/{cityId}/boundary-draft/publication`. `POST` body `{version, base, releaseId, newProblems}`, 202 with the state. `GET` is small, with no outlines: `processAnswers`, `otherJob?` (city ID and name), `reportWaits`, `publication?` (`id`, `state`, `confirmedAt`, `confirmedByMe`, `waitingForImport`, `failureCode?`, `publishedAt?`, `notDrawn?`). Both `no-store`. `CityMapUpdate` gets optional `bordersPublishing`.
- `CITY_ADMIN_ROUTES`, permission matrix, bypass check, consumer and provider tests, the route lists of `tests/perf/speed`.
- After `PUBLISHED` the panel drops the draft, changes, state and map-update readings.

### 5.5. Deployment and going back

Order: migration, both `geo-service` processes, gateway, panel. A new HTTP process with an old import process leaves a confirmation untaken; it is judged `INTERRUPTED` after 5 minutes and nothing changed. A new panel on an old server shows the page without the button. Before going back no publication may run. An older version keeps published borders but knows neither the new table nor, before 12c-3a, `data_release_id`: it must not update or renew a city with edited borders. Lines for this in `ROLLBACK.md` and `BACKUP.md`.

### 5.6. What the allowed tests do not prove

Only unit, contract, API and Storybook tests. **Not proven:** duration and memory for Kyiv, map files included (19 to 57 s is an estimate for a map publication, never measured; a trial took 0.5 to 2.1 s for the assignment alone); statement plans on Kyiv; the real Overpass server with kept borders; a crash at each step on a running system (unit tests with fakes only); true simultaneity; backup and restore of the new log; the migration on a filled old database; going back; the real map picture, real OpenStreetMap shapes and browser caches; a browser journey. Integration tests are not run.

### 5.7. Risk coverage

| Risk | Where | Criteria |
|---|---|---|
| G-1 changes computed after a write, nothing moves | 5.2 step 2 | AC-01, AC-04, AC-07 |
| G-2 something else than what was seen; the tick | 4.2, 4.3 | AC-03, AC-04, AC-09 |
| G-3 two map jobs, or none possible | 4.5, 5.3 | AC-03, AC-06 |
| G-4 lock order | 5.2 | AC-06 |
| G-5 release marks | 4.6 | AC-01, AC-08 |
| G-6 crash, kill, time limit | 4.7, 5.2 | AC-05 |
| G-7 lost answer, double click | 4.3, 4.4 | AC-03, AC-09 |
| G-8 another person's session | 2 (build order), 4.3, 4.8 | AC-10 |
| G-9 numbers of the log; correcting | 4.7 | AC-07, AC-09 (dialog) |
| G-10 complaint during the switch, district without route | 4.6 | AC-02 |
| G-11 limits of a large city | 4.2, 5.2, 5.4 | AC-03, AC-05; Kyiv unproven (5.6) |
| G-12 next map update of an edited city | 4.8; O-7, O-8, O-9 | AC-08, AC-11; real Overpass unproven |
| G-13 deployment and going back | 5.5 | none: documents and unit expiry only, going back is not tested |
| G-14 cached tiles and pages | 4.3, 4.6, 5.4 | AC-01, AC-09 |
| G-15 titles repeat; hairline holes in the city | 4.6 (D-10) | AC-01 |

The three NFR criteria of the risk file are inside AC-03 and AC-06 (confirmation and 60 minutes), AC-05 (all or nothing) and AC-07 (one entry), to stay within 12.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Reliability | All or nothing; residents' reads answer as before while it runs; a save gets 503 within 4 s; ends or reads as failed within 60 minutes | AC-05, AC-06 |
| Security | Platform admin only, server-checked, CSRF; no complaint data or author in answers or log | AC-03, AC-07 |
| Accessibility, languages | WCAG 2.2 AA, no axe A or AA violation, 360 px, keyboard, `en` and `uk` | AC-NFR-01 |
| Performance | The confirmation counts nothing and answers within the gateway's 5 s. No target for the job on Kyiv is claimed (5.6) | AC-03 |

## 7. Open items (choices for the owner)

| ID | Question | Recommendation | Consequence |
|---|---|---|---|
| O-1 | Where is the log entry kept? The decisions (P-8) do not say | A table of its own, `boundary_log`, so the outlines stay apart from the short entries of `geo_audit_log` | The audit page (12e) reads two tables; the backup proof gets one more trigger. The other way: a row of `geo_audit_log` with a new action, no new table and no change in `tools/backup` |
| O-2 | A colleague saves or discards between the confirmation and the start of the job | Accept it; the publication fails as "changed" and nothing is published | The admin confirms again. The other way: refuse save and discard from the confirmation on |
| O-3 | "No district", "emptied district" and the tick are checked by the job, not in the confirmation request, which has no time to count | As written | A direct request that fails them gets 202 and then `FAILED`. The page never offers it |
| O-4 | Does the server refuse when open complaints cannot be counted? | No, only the page offers no "Publish", as P-6 says ("as for map updates") | A direct request can publish while `complaint-service` is down; complaints are not affected |
| O-5 | Publish while this tab has unsaved changes? | No button | Save or undo first |
| O-6 | Publish for a disabled or not yet open city? | Yes; the state of the city does not change | The same as a map publication |
| O-7 | Backlog 4: what if the one missing layer cannot be downloaded? | Update from the saved data and warn | A building that only that layer has would be missing until a later import |
| O-8 | A hand trial on the real map and one timed publication of Kyiv (also items 2, 3 and 5 of the 12c-3b backlog) | Ask for permission after the build, before the release | Outside the allowed test kinds. Without it Kyiv stays unproven |
| O-9 | A large kept border may be too slow for the real Overpass server. Then the city can no longer be updated, and until 12c-4 the panel cannot remove the mark. What can an admin do? The decisions do not say | Before the release, try one large district (with O-8). If it is too slow, send a simplified border drawn slightly outwards, as the 12c-3a backlog says, before releasing | Without permission for the trial the risk is released unknown: such a city keeps its last map and cannot be updated from the panel until a new version fixes the request |
| O-10 | Items 6, 7, 10, 11 and 12 of the 12c-3b backlog do not fit (announcing "Counting", double announcement after a 409, names of lists, the number in "Shown on the map", number format) | Leave them to a later accessibility pass (12j-1). Also item 16 (403 in the approved AC-08 of 12c-3b, the gateway answers 401): accept 401, as AC-03 here says | Small defects of the preview are released as they are |

## 8. New texts of the documents and the interface

Approved together with the criteria and applied by the build. `SLICES.md`: status at acceptance. `PROJECT-SPECIFICATION.md` by `ba-spec-update`.

### 8.1. Requirements

**ADM-04**, at the end:

> Publishing a draft moves each object to the district that the new borders give it, and marks the changed districts as edited. A complaint that was already sent keeps its district and unit; a new one gets the district that its object has when it is sent.

**ADM-10**, "Publishing it is recorded." becomes:

> Publishing it is one entry, with the changed districts, their old and new outlines and the numbers of objects that changed district.

**ADM-11**, at the end:

> Only the draft and the map that the admin saw are published, all at once or not at all. Publishing is also refused while another map job runs. New overlaps and gaps need a tick that says how many there are. A publication cannot be undone; a mistake is corrected with a new draft. Any platform admin may publish a draft, also one that another saved.

**`ARCHITECTURE.md`**: the two tables in "Data"; the two routes in the API table; and after drafts:

> **Publishing a draft.** The import process publishes the draft that was confirmed, from the live tables and without downloading. In one transaction it locks the staging area and the city, checks the draft version, the districts and the release, assigns the objects once by the statement of the preview, writes the objects and districts, draws and uploads all map files and writes a release of borders only, one `boundary_log` entry and `PUBLISHED`, and removes the draft. One map job runs on the platform at a time. No event is published.

### 8.2. Interface texts

| Key (`admin.boundary.publish.*`) | `en` | `uk` |
|---|---|---|
| `action` | Publish draft | Опублікувати чернетку |
| `title` | Publish the district borders? | Опублікувати межі районів? |
| `textMine` | {{city}}: the draft saved by you, {{time}}. | {{city}}: чернетка, яку зберегли ви, {{time}}. |
| `textOther` | {{city}}: the draft saved by another platform administrator, {{time}}. | {{city}}: чернетка, яку зберіг інший адміністратор платформи, {{time}}. |
| `moved` | Objects that change district: {{count}}. | Об’єктів, які змінять район: {{count}}. |
| `complaints` | Open complaints on them: {{count}}. They keep their district and unit. | Відкритих звернень про них: {{count}}. Вони збережуть свій район і підрозділ. |
| `final` | Residents see the new borders when publishing has finished; a page that is already open can take 5 minutes more. Publishing cannot be cancelled or undone, and the old borders will not be shown any more. | Мешканці побачать нові межі, коли публікація завершиться; на вже відкритій сторінці це може тривати ще 5 хвилин. Публікацію не можна скасувати чи відмінити, а старі межі більше не показуватимуться. |
| `disabled` | The city stays disabled. | Місто залишиться вимкненим. |
| `notOpen` | The city stays not open. | Місто залишиться невідкритим. |
| `reportWaits` | The map update report that waits will be out of date. | Звіт про оновлення мапи, що чекає, стане застарілим. |
| `tick` | I know that new overlaps and gaps will be published: {{count}} | Я знаю, що буде опубліковано нові накладання та розриви: {{count}} |
| `tickMissing` | Tick the box to publish. | Поставте позначку, щоб опублікувати. |
| `confirm` | Publish | Опублікувати |
| `refused` | The draft cannot be published now. Check what is shown and try again. | Зараз чернетку не можна опублікувати. Перевірте, що показано, і спробуйте ще раз. |
| `busy` | Nothing was published. Try again later. | Нічого не опубліковано. Спробуйте пізніше. |
| `noAnswer` | No answer came. Check the state on this page. | Відповіді немає. Перевірте стан на цій сторінці. |
| `otherJob` | A map is being updated or published: {{city}}. Publish when it has finished. | Триває оновлення або публікація мапи: {{city}}. Опублікуйте, коли це завершиться. |
| `silent` | The import process does not answer. Ask whoever runs the server. | Процес імпорту не відповідає. Зверніться до того, хто керує сервером. |
| `waiting` | The borders are waiting to be published. | Межі чекають на публікацію. |
| `running` | The borders are being published. Until it has finished, the draft and the city cannot be changed. You may close the page. | Межі публікуються. Доки це триває, чернетку й місто змінити не можна. Сторінку можна закрити. |
| `otherImport` | Another map import is running. Publishing goes on after it. | Триває інший імпорт мапи. Публікація продовжиться після нього. |
| `byMe` | Confirmed by you. | Підтверджено вами. |
| `byOther` | Confirmed by another platform administrator. | Підтверджено іншим адміністратором платформи. |
| `done` | The borders were published: {{time}}. | Межі опубліковано: {{time}}. |
| `failed.MAP_CHANGED` | Not published: the draft or the map has changed. Check the changes and publish again. | Не опубліковано: чернетка або мапа змінилася. Перевірте зміни й опублікуйте ще раз. |
| `failed.PREVENTED` | Not published: an object would be in no district, or a district would have no buildings. | Не опубліковано: якийсь об’єкт не потрапляє в жоден район або в якомусь районі не залишиться будівель. |
| `failed.NOT_CONFIRMED` | Not published: the number of new overlaps and gaps is not the one that was confirmed. Check again. | Не опубліковано: кількість нових накладань і розривів відрізняється від підтвердженої. Перевірте ще раз. |
| `failed.PUBLISH_UNAVAILABLE` | Not published: the map files could not be made. Ask whoever runs the server. | Не опубліковано: не вдалося створити файли мапи. Зверніться до того, хто керує сервером. |
| `failed.TIMED_OUT` | Not published: it took more than an hour. | Не опубліковано: минуло понад годину. |
| `failed.INTERRUPTED`, `failed.INTERNAL` | Not published: publishing stopped. The draft is kept; try again. | Не опубліковано: публікацію перервано. Чернетку збережено, спробуйте ще раз. |

Also: `admin.boundary.changes.newHeading` "New overlaps and gaps" / «Нові накладання та розриви». `admin.mapUpdate.bordersPublishing`: "District borders of this city are being published. Start when it has finished." / «Публікуються межі районів цього міста. Почніть, коли це завершиться.»

### 8.3. Help (DOC-05)

**`district-boundaries`**, new section after "What publishing would change":

> **Publishing**
>
> Save the draft, check what would change and choose **Publish draft**. Only what you saw is published: if the draft or the map has changed, nothing happens. If there are new overlaps or gaps, tick that you know. Publishing may take several minutes and you may close the page. It cannot be cancelled or undone. To correct a mistake, change the borders again and publish; the old borders are no longer shown, so note them before you publish. Any platform administrator can publish a draft, also one that another saved. No email is sent, so tell the units yourself.
>
> Complaints already sent keep their district and unit, and past statistics do not change. New complaints follow the new borders; where no unit handles the category in the new district, they arrive in "Unrouted". A changed district keeps its border and name in later map updates. While a map is updated or published in any city, borders cannot be published.

> **Публікація**
>
> Збережіть чернетку, перевірте, що зміниться, і натисніть **Опублікувати чернетку**. Публікується лише те, що ви бачили: якщо чернетка або мапа змінилася, нічого не відбудеться. Якщо є нові накладання чи розриви, позначте, що ви про них знаєте. Публікація може тривати кілька хвилин, сторінку можна закрити. Її не можна скасувати чи відмінити. Щоб виправити помилку, знову змініть межі й опублікуйте; старі межі більше не показуються, тож занотуйте їх перед публікацією. Будь-який адміністратор платформи може опублікувати чернетку, також збережену іншим. Листи не надсилаються, тож повідомте підрозділи самі.
>
> Уже надіслані звернення зберігають свій район і підрозділ, а минула статистика не змінюється. Нові звернення відповідають новим межам; якщо в новому районі жоден підрозділ не опрацьовує категорію, вони потрапляють у «Нерозподілені». Змінений район зберігає свою межу й назву під час наступних оновлень мапи. Поки в будь-якому місті оновлюють або публікують мапу, опублікувати межі не можна.

**`map-update`**, at the end of "Publishing": "While district borders are published in any city, an update cannot be started or published. Publishing the borders of a city puts its waiting report out of date." / «Поки публікуються межі районів будь-якого міста, оновлення не можна ні почати, ні опублікувати. Після публікації меж міста його звіт, що чекає, стає застарілим.»

**`statistics`** and **`complaints-view`**, one sentence: "A complaint keeps the district it had when it was sent. After district borders change, the object can be in another district." / «Звернення зберігає район, який мало під час надсилання. Після зміни меж районів об’єкт може бути в іншому районі.»

## 9. As built

- **Order of two checks.** The confirmation first reads without a lock whether borders of the city are being published, and answers 409. The check under the locks follows. Otherwise it would wait for the city, which the job holds, and answer 503. So while borders of the same city are published, `mapJob` comes before the checks of the version, `base` and release.
- **A change of the map source** has no such reading. A city with a map has a fixed source, so it gets 409 on `source`, and 503 while the job holds the city. It is refused in both cases.
- **The page looks again by itself.** Every 5 s, not only while the borders of this city are published, but also while another map job runs or the import process is silent. Otherwise "Publish when it has finished" would stay until the page is loaded again.
- **From the press to the lock** the city stays locked until the page has the new state. Otherwise the changes would be counted and read out once more.
- **A save that is refused or fails** makes the page read the state too: borders that a colleague publishes may be the reason.
- **When nobody knows** whether the last statement was stored, because the database went away, the log of the import process says "It is not known whether the map was published". "The map was not published" is written only for a stored failure.
- **The automatic update** of a city with edited borders continues from the saved data, with a warning that names the districts, only when nothing but their buildings could not be downloaded.
- **The reading of the changes** is given up after 30 s, as the other tasks of the page.
- **Not proven:** see 5.6.
