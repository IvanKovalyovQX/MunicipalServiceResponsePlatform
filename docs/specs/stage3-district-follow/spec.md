# Specification: stage3-district-follow (slice 12c-4a)

Stage 3, "An edited district follows OpenStreetMap again" (ADM-02, ADM-04, ADM-10; also DOC-05). Lane: critical. Base: `main` at `26d4278`. Sources: `reviews/reconcile.stage3-districts.md` (R-1 to R-6), the "follow" parts of `reviews/ba-business.stage3-districts.md` and `reviews/ba-technical.stage3-districts.md`, [risk.md](risk.md) (G-1 to G-13), [specification](../../PROJECT-SPECIFICATION.md) 2.2, 3.19, 3.20, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service/src`, `IMP` is `GEO/map-import`, `PANEL` is `apps/admin-panel/src`, "OSM" is OpenStreetMap, "edited" means a shown district with `manually_edited_at`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin asks that one district with edited borders follows OSM again. The next map update from the panel shows what that does, and its publication gives the district the border and name of OSM. Until then the admin can take the request back. This also gets a city out of map updates that fail because of an edited district.

## 2. Scope

**In scope:** what "District boundaries" says about edited and waiting districts; asking and taking back; one new address; one nullable column; the panel's map update honouring the request; one report warning; log entries; help, texts, documents.

**Out of scope:** renaming, removing and adding districts and cities without districts (12c-4b to 12c-4e); any change of a border, name or object at the moment of the request; a download or publication started by it; email or events; a page of the audit log (12e); the defects of 12c-3c (12c-3d).

Released together with 12c-1 to 12c-3d.

## 3. Decisions

`D-0n` is `R-n` of the reconciliation. R-7 to R-13 belong to later slices. The owner delegated these choices before seeing them.

| ID | Decision | Here |
|---|---|---|
| D-01 | Following acts at the next map update, not at once: nothing on the map changes. **Departs in how, see below** | 3.1, 4 |
| D-02 | The page names edited neighbours, since a border changed in a pair leaves gaps or overlaps when only one follows | 4.2 |
| D-03 | Refused while a map job runs and while the draft changes this district. A waiting report goes out of date | 4.3, 4.4 |
| D-04 | Not offered for a district without an OSM ID | 4.3 |
| D-05 | One audit entry. No email, no event. **Departs, see below** | 4.7 |
| D-06 | (!) ADM-04 gets a sentence on the way back to OSM | 8.1 |

### 3.1. Design chosen, and what the owner must accept

| | (a) The mark is cleared at once | (b) The mark stays; a new column records the request |
|---|---|---|
| Report made before (G-2) | Must be put out of date | The same |
| Renewal and terminal import from saved data (G-3) | Apply the older saved border and name, without report or log; can hide buildings; can leave search down | Keep the edited border and name. No change to these paths |
| Way back (G-4) | Only by publishing a changed border; name lost | Take the request back until the update is published |
| Gone or taken-over district (G-8), update that then fails (G-7) | Cannot be undone | Take the request back |
| Cost | No migration | One nullable column; the panel's preparation and publication must honour it (5.2) |

**(b) is chosen.** It is not less code, but it is the smaller of the safe ones: with (a), closing G-3 would need the same state to tell saved-data imports to keep the district, and G-4 would stay open.

**Departures for the owner** (needs a clear yes with the criteria):

1. **R-1 "only the mark goes"**: nothing is removed at the request. The mark goes when the update that applies it is published.
2. **A migration**, `ALTER TABLE district ADD COLUMN follow_requested_at timestamptz` in `geo`. Additive; no data is changed or deleted. The reconciliation expected none.
3. **R-5 "one audit entry"**: one for asking, one for taking back, and the publication's own entry names the followed districts.
4. **R-4 widened**: also not offered in a city without a map source, where no panel update can ever apply it (G-13).

## 4. Functional behaviour

### 4.1. The request

A shown district **waits** when `follow_requested_at` is later than `manually_edited_at`. Nothing else is stored. So a later publication of borders that changes the district, which sets a new mark, ends the request by itself.

A waiting district is still edited for everything that residents and staff see, for drafts, their preview and publication, and for every import except the panel's map update.

### 4.2. The page "District boundaries"

In the "Districts" list, each entry of an edited shown district says one of:

| State | Text | Button beside "Show on the map" |
|---|---|---|
| Edited, can follow | `edited` | **Follow OpenStreetMap again** (opens the dialog) |
| Edited, no OSM ID | `edited`, `noOsm` | none |
| Edited, city without a source | `edited`, `noSource` | none |
| Waiting | `waiting` | **Keep the edited border** (no dialog) |

The list works without a map, by keyboard and from 360 px. Each button's accessible name names the district.

A button is absent, with the reason in its place, while a map job runs (`otherJob` of the publication state, or borders of this city): `job`. Only **Follow** is also absent while the saved draft lists the district, also an out-of-date draft (`inDraft`), or this tab has unsaved changes of it (`unsaved`). Both are absent without a text until the publication state has been read, and while a save, discard, confirmation, request or reading is under way. A silent import process does not matter.

**Dialog** "Follow OpenStreetMap again?", **Cancel** and **Follow OpenStreetMap**, no tick: what happens and when (`text`); that other imports keep the edited border and that the request can be taken back until the update is published (`back`); only with edited neighbours, their names (`neighbours`); only when the stored report says that OSM no longer has the district, that, with the date of its data when known (`gone`, `goneUndated`); only when a report with changes waits, `reportWaits`. It keeps what was seen, and closes without sending when another person signs in on the tab.

**Edited neighbours** are the other edited shown districts of the city that are not waiting and whose published border is within 100 m of this one or overlaps it (`ST_DWithin` on geography). The distance is there because a pair can already have a gap between them (G-1). Only published borders are compared.

**Publishing a draft** that lists a waiting district: the publication dialog adds `endsRequest` with its name.

### 4.3. Who, and refusals

Platform admin only, checked by `geo-service` and through the gateway, with session and CSRF. Allowed in a disabled city and one not open.

`PUT /api/v1/admin/cities/{cityId}/districts/{districtId}/follow-osm` with `{ "follow": true | false, "version": <district version as read> }`. Checked in this order; a refusal stores nothing.

| Case | Answer |
|---|---|
| No staff session (guest, resident); another staff role or missing CSRF | 401; 403 |
| Malformed ID; missing, unknown or malformed field | 400 |
| Unknown city | 404 |
| A map update or a publication of borders runs in any city | 409 `CONFLICT` (`mapJob`, `INVALID`) |
| Unknown or hidden district, or one of another city | 404 |
| Another district version | 409 `VERSION_CONFLICT` |
| Not edited; `follow` true on a waiting one; `follow` false on one that does not wait | 409 `CONFLICT` (`district`, `INVALID`) |
| `follow` true: no OSM ID | 409 `CONFLICT` (`osmId`, `REQUIRED`) |
| `follow` true: the city has no map source | 409 `CONFLICT` (`source`, `REQUIRED`) |
| `follow` true: the saved draft lists the district | 409 `CONFLICT` (`draft`, `INVALID`) |
| Database busy, also while an import from the terminal holds the city | 503 |

Otherwise 204. The version names what was seen: after a colleague's publication, request or update it differs, so an old page or dialog changes nothing (G-6). Of two equal requests at once one gets 204, the other 409 `VERSION_CONFLICT`, with one log entry.

### 4.4. What a request changes

In one transaction (G-5), in this order: lock of the city row, the map job locks as in a confirmation, `findRunningJob` (a dead job does not refuse), the district, the draft, then:

1. `follow_requested_at` is set to now, or emptied; `version` grows by 1. Mark, name, border, objects, releases and files stay.
2. A `READY` report of this city, also an "up to date" one, goes out of date (G-2). It is not shown as cancelled and stays readable; publishing it gets 409. No other city is touched.
3. One log entry.

As a publication of borders holds the city row, the job state is first read without a lock, as `BoundaryPublications.confirm` does, so that the answer is 409 and not 503.

Drafts: `base` (IDs, names, outlines) and the draft `version` do not change. A `CURRENT` draft stays current and a colleague's unsaved work is kept.

### 4.5. When it takes effect, path by path

| Path | A waiting district |
|---|---|
| Map update **prepared in the panel** after the request, its report confirmed and published | Treated as never edited; the publication removes mark and request |
| A report prepared before the request, or before it was taken back | Out of date |
| `pnpm map:import <city> --publish`, with or without `--refresh` or `--if-missing`; first download; seed | Kept with its edited border and name; still waits |
| `pnpm map:import --panel-cities` | The same |
| Publication of borders | Kept as now. If it changes this district, the new mark ends the request |
| Update that fails, is cancelled or expires | Still waits |

### 4.6. The panel's map update

**Preparation** treats a waiting district as not edited: no request for the buildings inside its border (`keptBordersOf`), matching also by overlap, OSM's name and border staged, no "kept" preference in the assignment, marks in the report as for any district.

**Report (G-1).** For each waiting district a warning `FOLLOWS_OSM` with its name: "District X follows OpenStreetMap again. Objects that will be hidden in the city: N." N is all objects the update hides, not only those caused by the district (O-1). It uses the existing tick "I have checked these changes", which the server already requires for a report with warnings; no new confirmation. A report with a waiting district is never "up to date", also when OSM has the same border and name, so that the request can be published. Such a district is not in "Districts kept as edited" and its list.

**Publication** first removes mark and request of the waiting districts, then merges as now, in the same transaction. A failure leaves both.

| The district in the new data | Result |
|---|---|
| Same OSM ID, also renamed | Takes OSM's border and name; ID, units, routes, staff stay |
| Gone from OSM | Another OSM district with the same Ukrainian name or at least 50% shared area takes its ID, units, routes and complaints. Without one it disappears: the warning, tick and open-complaint count that exist; units inactive; houses outside other districts hidden (G-8) |
| Its name given by OSM to another district | No failure: matched by OSM ID |
| Its OSM name is that of **another** edited district | `DISTRICT_NAME_TAKEN` for that one: ask for it too, or take the request back |
| In OSM without any building | `DISTRICT_EMPTIED`: take the request back (G-7) |
| Beside a district that keeps its edited border | Objects in the gap are hidden, not deleted; objects wholly in both stay where they are (G-1) |

**Dead ends of 12c-3.** *Too slow border*: ends, the request for it is not made. *Name taken*: ends when the district named in the failure follows. *No building*: ends only when OSM no longer has the district; one that OSM has without buildings is refused before and after.

### 4.7. Log and the panel's task

**Log (ADM-10).** `geo_audit_log`, `entity_type` `CITY`, `entity_id` the city, actor from the session (G-9):

- `DISTRICT_FOLLOW_REQUESTED` and `DISTRICT_FOLLOW_WITHDRAWN`: old and new value `{districtId, name, manuallyEditedAt, followRequestedAt}`.
- `MAP_PUBLISHED`: its new value gets `followedDistricts: [{districtId, name, manuallyEditedAt}]` when there are any.

No outline, account name, email or complaint. The table fits; the migration is only for `district`.

**Task.** Asking or taking back is one task of the city, as publishing: locked meanwhile, limit 30 s, nothing sent again by itself. Each end reads the draft and publication state again.

| End | Text |
|---|---|
| 204 | `done` or `withdrawn` |
| 409 | `refused` |
| 503 | `busy` |
| No answer in 30 s, network failure, other 5xx | `noAnswer` |
| Other refusal | Its problem text |

A page that was left sends nothing more; the next page of the city says the end once, to its owner only.

## 5. Technical design

No new service, dependency or module boundary.

### 5.1. Contract (public 0.29.0 to 0.30.0)

- The `PUT` above with schema `FollowDistrict` (`follow`, `version`, both required, nothing else); 204, 400, 401, 403, 404, 409, 502, 503.
- `PublishedDistrict` of `BoundaryDraft` gets an optional `edited`: `{ version, canFollow, neighbourIds, followRequestedAt?, osmGone?: { dataDate? } }`. `canFollow` is false without an OSM ID or a city source. `osmGone` comes from the stored report of the city: a district with `edited.isGone` and the same Ukrainian name.
- The map update report's district gets an optional `follows: true`; the warning kind gets `FOLLOWS_OSM`.
- Internal contracts and events: no change. All are additions; an older panel has no text for the new warning kind, so the panel is released with the server.

### 5.2. `geo-service`

- Migration `0010`.
- `isKept(alias, isPanelUpdate)` in `infrastructure/district-assignment.ts`: for the panel's update it also excludes waiting districts. Used by `keptBordersOf` (`job.ts` true; `readKeptBorders` for the command false), `keepDistricts` (all its statements), the overlap step of `match-districts.ts`, the assignment in `stage.ts` and the "edited" fact in `count.ts`. With false every statement behaves as now.
- `domain/map-report.ts`: `follows`, the warning, not up to date.
- `map-import/publication.ts`: remove mark and request before `mergeCity`; add `followedDistricts` to the entry.
- `boundary-publication.ts` does not change: its new mark ends a request.
- The action: route and reading in `api/`, use case in `application/`, refusal order in `domain/`, statements in `infrastructure/`; `Clock` for the time. The draft read adds `edited` in a query of its own of the same moment.

### 5.3. Gateway, panel, documents

Gateway: one route in `CITY_ADMIN_ROUTES`. Panel: `screens/boundary-lists.tsx`, a dialog on `ConfirmDialog`, a task in `boundary-tasks.ts`, the line in the publication dialog, the warning in the map report, stories. Permission matrix and gateway bypass list: the new operation, platform admin only. Speed lists: no change, they hold reads and none is added. Documents: `REQUIREMENTS.md` (8.1), `ARCHITECTURE.md` (district fields, API table), `ROLLBACK.md`, help (8.3).

### 5.4. Backups, going back, deployment

- The column is in `district`, which backups keep. A restore to before a request loses it and the district stays edited. The report, and so the "no longer has it" sentence, is not in backups.
- Going back (G-12): an older version ignores the column and keeps the edited border: safe. A request that stays in the column applies after going forward, unless the district's borders were published meanwhile. The line of `ROLLBACK.md` about versions before 12c-3a stays.
- Order: migration, both `geo-service` processes, gateway, admin panel. An older import process ignores requests; a report it prepares does not name them and removes none: publishing it while a district waits fails with `MAP_CHANGED`, and the next report names the district.

## 6. Non-functional requirements

| Need | Target |
|---|---|
| Security | Role and CSRF on the server, gateway and direct; district of the city in the path; actor from the session; no credential or outline in logs |
| Integrity | A request or its withdrawal changes nothing that residents or staff see, writes exactly one entry in its transaction, and no report made before it can be published |
| Performance | The request counts nothing and answers within 5 s |
| Accessibility, language | WCAG 2.2 AA, no axe A or AA violation, 360 px without sideways scrolling, keyboard; `uk` and `en` |

### 6.1. Risks and where they are covered

| Risk | Spec | Criteria |
|---|---|---|
| G-1 blocker | 4.2, 4.6 | AC-05, AC-09, AC-11 |
| G-2 blocker | 4.4 | AC-04 |
| G-3 | 3.1, 4.5 | AC-07 |
| G-4 | 3.1, 4.2 | AC-08 |
| G-5, G-6 | 4.3, 4.4 | AC-03 |
| G-7, G-8 | 4.6 | AC-06 |
| G-9 | 4.7 | AC-10 |
| G-10 to G-13 (minor) | 4.2, 4.5, 5.4 | AC-03, AC-08, AC-09 |

## 7. Not proven and open points

**Not proven** by the unit, contract, API and Storybook tests, and not run: what real OSM holds for an edited district and how large gaps will be; the real Overpass server with a too slow border; the size of Kyiv; true simultaneity; a renewal of a real deployment at a version upgrade; the real map and browser caches; going back, backup and restore.

**Known limits:** "no longer has it" rests on the stored report, which can be old (hence the date) or absent. A waiting district waits until somebody updates the map in the panel. An object wholly in two districts does not move.

**Open points** (none blocks the build if the recommendations are accepted):

| # | Question | Recommendation |
|---|---|---|
| O-1 | Count the objects hidden because of following, or all hidden? | All: counting "because of" needs a second staging |
| O-2 | A draft saved after the request and published ends the request | Accept; the dialog says it, and the admin can ask again |
| O-3 | Should a terminal import with fresh data honour the request? | No: only a reviewed update |
| O-4 | Is 100 m the right neighbour distance? | Yes, as for joining points; naming one district too many does no harm |
| O-5 | Disabled and not-open cities | Allow, as for publishing borders |

## 8. Texts for the owner's approval

### 8.1. Requirements

**ADM-04**, added after "...says what OpenStreetMap has differently.":

> A platform admin can ask that such a district follows OpenStreetMap again, unless it has no OpenStreetMap ID, its city has no map source, a map is being updated or published, or a draft changes the district. This changes nothing on the map, and the admin can take the request back. The next map update from the admin panel treats the district as one that was never edited; its report names it, and publishing needs the extra confirmation. Until then, and in every other import and a map made again from saved data, it keeps its border and name. Publishing a new border of the district ends the request.

**ADM-10**, added at the end:

> Asking that an edited district follows OpenStreetMap again, and taking that back, are one entry each, with the district. The entry of the map publication that applies it names the district and the time when it had been marked as edited.

No other requirement changes.

### 8.2. Interface texts

`admin.boundary.follow.*`:

| Key | en | uk |
|---|---|---|
| `edited` | Edited: map updates keep this border and name. | Змінений вручну: оновлення мапи зберігають цю межу та назву. |
| `noOsm` | It has no link to OpenStreetMap, so it cannot follow it again. | Він не пов’язаний з OpenStreetMap, тому не може знову брати з нього межу. |
| `noSource` | The map of this city cannot be updated from the panel, so the district cannot follow OpenStreetMap again here. | Мапу цього міста не можна оновити з панелі, тому тут район не може знову брати межу з OpenStreetMap. |
| `waiting` | Waits to follow OpenStreetMap: the next map update from the panel changes it. | Чекає, щоб знову брати межу з OpenStreetMap: наступне оновлення мапи з панелі змінить його. |
| `action` | Follow OpenStreetMap again | Знову брати межу з OpenStreetMap |
| `withdraw` | Keep the edited border | Залишити змінену межу |
| `inDraft` | The draft changes this district. Publish or discard the draft first. | Чернетка змінює цей район. Спочатку опублікуйте або відкиньте чернетку. |
| `unsaved` | Your unsaved changes include this district. Save or undo them first. | Ваші незбережені зміни стосуються цього району. Спочатку збережіть або скасуйте їх. |
| `job` | A map is being updated or published. Try when it has finished. | Триває оновлення або публікація мапи. Спробуйте, коли це завершиться. |
| `title` | Follow OpenStreetMap again? | Знову брати межу з OpenStreetMap? |
| `text` | {{district}}: nothing changes now. Start a map update of the city: its report shows what will change, and publishing it takes the border and name from OpenStreetMap. | {{district}}: зараз нічого не зміниться. Запустіть оновлення мапи міста: звіт покаже, що зміниться, а після його публікації межу та назву буде взято з OpenStreetMap. |
| `back` | Until that publication you can take this back. Renewals from saved data keep the edited border. After it, the edited border is not shown any more. | До цієї публікації це можна скасувати. Оновлення зі збережених даних залишають змінену межу. Після публікації змінена межа більше не показуватиметься. |
| `neighbours` | Districts beside it are edited too: {{districts}}. They stay as they are, so buildings between them can be hidden from the map, and borders can overlap. | Сусідні райони також змінені вручну: {{districts}}. Вони залишаться такими, тому будівлі між ними можуть зникнути з мапи, а межі — накластися. |
| `gone` | The last map update report says that OpenStreetMap no longer has this district (data of {{date}}). It can disappear, and its units become inactive. | За останнім звітом про оновлення мапи цього району більше немає в OpenStreetMap (дані за {{date}}). Він може зникнути, а його підрозділи стануть неактивними. |
| `goneUndated` | The last map update report says that OpenStreetMap no longer has this district. It can disappear, and its units become inactive. | За останнім звітом про оновлення мапи цього району більше немає в OpenStreetMap. Він може зникнути, а його підрозділи стануть неактивними. |
| `reportWaits` | The map update report that waits will be out of date. | Звіт про оновлення мапи, що чекає, стане застарілим. |
| `endsRequest` | These districts wait to follow OpenStreetMap: {{districts}}. Publishing ends that. | Ці райони чекають, щоб знову брати межу з OpenStreetMap: {{districts}}. Публікація це скасує. |
| `confirm` | Follow OpenStreetMap | Брати межу з OpenStreetMap |
| `done` | {{district}} waits to follow OpenStreetMap. Nothing on the map has changed: start a map update to apply it. | {{district}}: район чекає, щоб знову брати межу з OpenStreetMap. На мапі нічого не змінилося: запустіть оновлення мапи. |
| `withdrawn` | {{district}} keeps its edited border and name. | {{district}}: район зберігає змінені межу та назву. |
| `refused` | Nothing was changed. Check what is shown and try again. | Нічого не змінено. Перевірте, що показано, і спробуйте ще раз. |
| `busy` | Nothing was changed. Try again later. | Нічого не змінено. Спробуйте пізніше. |
| `noAnswer` | No answer came. Check the district on this page. | Відповіді немає. Перевірте район на цій сторінці. |

`admin.mapUpdate.warnings.followsOsm`:

- en: "District {{district}} follows OpenStreetMap again. Objects that will be hidden in the city: {{count}}."
- uk: "Район {{district}} знову братиме межу з OpenStreetMap. Об’єктів, які буде приховано в місті: {{count}}."

**Cancel** is `common.cancel`.

### 8.3. Help

**District boundaries**, new section after "Publishing":

> ## Following OpenStreetMap again
>
> A district marked "Edited" keeps its border and name in map updates. To give them back to OpenStreetMap, choose **Follow OpenStreetMap again** under "Districts" and confirm. Nothing changes on the map. Then start a map update of the city: its report names the district and says how many objects will be hidden, and you tick that you have checked this. The district changes when you publish. Until then choose **Keep the edited border** to take it back. Renewals from saved data and imports on the server keep the edited border.
>
> If a district beside it is also edited and does not follow, buildings between them can be hidden and borders can overlap. Ask for both when they were changed together. If OpenStreetMap no longer has the district, it can disappear and its units become inactive, or another district can take its place. If the update fails because the district has no buildings or a name is taken, take the request back or let the other district follow too.
>
> After publishing you cannot go back: to get a border again, change it and publish. The old name does not return. The button is not there while the draft changes the district, while a map is updated or published, for a district without a link to OpenStreetMap, or for a city whose map cannot be updated from the panel. Publishing a draft that changes a waiting district ends the request.

> ## Знову брати межу з OpenStreetMap
>
> Район з позначкою «Змінений вручну» зберігає межу та назву під час оновлень мапи. Щоб знову брати їх з OpenStreetMap, виберіть **Знову брати межу з OpenStreetMap** у розділі «Райони» та підтвердьте. На мапі нічого не змінюється. Потім запустіть оновлення мапи міста: звіт називає район і показує, скільки об’єктів буде приховано, а ви позначаєте, що перевірили це. Район зміниться після публікації. До того можна вибрати **Залишити змінену межу**. Оновлення зі збережених даних та імпорт на сервері залишають змінену межу.
>
> Якщо сусідній район теж змінений вручну й не бере межу з OpenStreetMap, будівлі між ними можуть зникнути з мапи, а межі — накластися. Якщо їх змінювали разом, зробіть це для обох. Якщо району більше немає в OpenStreetMap, він може зникнути, а його підрозділи стануть неактивними, або його місце займе інший район. Якщо оновлення не вдається, бо в районі немає будівель або назву зайнято, скасуйте запит або зробіть те саме для іншого району.
>
> Після публікації повернутися не можна: щоб знову мати межу, змініть її та опублікуйте. Стара назва не повернеться. Кнопки немає, поки чернетка змінює район, поки оновлюється чи публікується мапа, у району без зв’язку з OpenStreetMap і в міста, мапу якого не можна оновити з панелі. Публікація чернетки, яка змінює район, що чекає, скасовує запит.

Changed sentences: District boundaries, "A changed district keeps its border and name in later map updates." gets ", until you let it follow OpenStreetMap again." (uk: ", доки ви не дозволите йому знову брати межу з OpenStreetMap."). Updating the map, "Districts with edited borders", gets at the end: "To let a district follow OpenStreetMap again, use **District boundaries**; the next report then names it." (uk: "Щоб район знову брав межу з OpenStreetMap, скористайтеся сторінкою **Межі районів**; наступний звіт назве його.")

## 9. As built

- Contract 0.30.0, migration 0010 (one column without a default, nothing deleted). The page, the texts and the rules are those of chapters 4 and 8.
- **Name in `FOLLOWS_OSM`.** 4.6 does not say which name the warning has when OpenStreetMap also renames the district. It is the name that the district has now, by which the admin chose it.
- **AC-08, "a map update is published".** A district that keeps its border gives a report that is up to date when nothing else differs, and such a report cannot be published. The tests add a house to the data, so that there is something to publish.
- **Time of a request.** When the clock of the service is behind the mark, the request is stored 1 ms after the mark, so that it counts as later.
- **A request and a publication that runs.** The jobs are read first without a lock, because the publication holds the city: the answer is 409 at once and not 503 after a wait.
- The stand-in for Overpass can answer for one kept border apart from the others, for tests only.
