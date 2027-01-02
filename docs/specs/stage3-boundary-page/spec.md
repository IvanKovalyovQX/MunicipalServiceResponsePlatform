# Specification: stage3-boundary-page (slice 12c-2a)

Stage 3, "The admin sees the borders, the draft, overlaps and gaps on the map, and discards a draft" (ADM-02, ADM-03, ADM-11, NFR-03). Base: `main` at `cf57814` with the updated `SLICES.md`. Sources: `reviews/reconcile.stage3-boundary-editor.md` (decisions E-1 to E-14 and the Kyiv timing; they win over both analyses), `reviews/ba-business.stage3-boundary-editor.md`, `reviews/ba-technical.stage3-boundary-editor.md`, `docs/specs/stage3-boundary-drafts/spec.md` (12c-1), `reviews/backlog.stage3-boundary-drafts.md`, `REQUIREMENTS.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: standard.

`GEO` is `services/geo-service/src`, `PANEL` is `apps/admin-panel/src`. "Published outlines", "draft", `state` and `problems` are as in 12c-1. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin can open one page of a city and see its district borders over the streets and buildings, the changes that a draft holds, and where districts overlap or leave a place without a district, and can throw a draft away. Today nobody can see these faults: 12c-1 has only a server.

## 2. Scope

**In scope:** the page and the link to it; published and draft outlines over our own map; overlaps and gaps on the map and as a list; the states of the page; discarding a draft; added map file addresses in the draft answer; `uk` and `en` texts; one help article; backlog items 1 to 4 of 12c-1.

**Out of scope:** moving points, undo, saving a changed draft, unsaved work, warnings on leaving (12c-2b, with backlog item 5); adding, removing and joining points (12c-2c); publishing (12c-3); adding, renaming and removing districts (12c-4). Nothing is built for them: no point layer, no editing model, no store for unsaved work. No new service, database, migration, dependency outside the repository, setting or event.

## 3. Decisions

"go with your recommendations for 12c-2 and time the Kyiv check", 2027-01-02.

| ID | Decision (`E-n` of the reconciliation) | Here |
|---|---|---|
| D-01 | (E-1) Three slices: 12c-2a see, 12c-2b move and save, 12c-2c add, remove, join. Released with 12c-1 and 12c-3 | 2 |
| D-02 | (E-2) No new drawing library; MapLibre only | 5.2 |
| D-03 | (E-3) Streets and buildings of our own map behind the lines, also in disabled and not open cities. The draft answer gets the addresses of the map files (added contract fields) | 4.3, 5.1 |
| D-04 | (E-4) A shared point always moves for all its districts | 12c-2b |
| D-05 | (E-5) Without dragging: choose district, border part, point; move by buttons of 1, 10, 100 m, coordinates, or a click | 12c-2b |
| D-06 | (E-6) Unsaved work stays in the open tab for the same person, also through a new sign-in; warning on leaving | 12c-2b |
| D-07 | (E-7) A colleague saved first: open theirs or replace it with mine, each confirmed; a lost answer is compared before it is called a conflict | 4.7 for discarding; the rest 12c-2b |
| D-08 | (E-8) Problems are as of the last save, and the page says so; "not checked" is never "none" | 4.5 |
| D-09 | (E-9) Undo step by step; no redo, no reset of one district | 12c-2b; no reset button here either |
| D-10 | (E-10) Full editing at 360 px | 4.9; editing in 12c-2b |
| D-11 | (E-11) A fixed sentence that strips outside the city get no objects; a new help article "District boundaries" | 4.10, O-2 |
| D-12 | (E-12) Backlog items 1 to 4 of 12c-1 here, item 4 closes OP-45; item 5 by D-06 | 5.3 |
| D-13 | (E-13) One timing on the local Kyiv before 12c-2b: done, at most 246 ms of a 2,000 ms limit | 6 |
| D-14 | (E-14) A point put onto another one is refused in 12c-2b; joining is 12c-2c | 12c-2b |

E-15 (a hand trial on a real map) is asked after 12c-3.

## 4. Functional behaviour

### 4.1. Getting there

- Address `/cities/{cityId}/district-boundaries`. Title "District boundaries: {city}", name in the interface language.
- In the list of cities, each city with a published map (`hasMap` true) has a link "District boundaries" beside "Map update": open, disabled and not open yet alike. A city without a map, or an answer without `hasMap`, has none.
- The address of a city without a map shows "This city has no published map yet." and a link to its map update. An unknown city shows the panel's "unknown city" page.
- Only `PLATFORM_ADMIN`: other staff see the panel's "No access" page; without a session the sign-in opens and returns to this address.
- The page links to the help article (4.10).

### 4.2. What the page shows

From top to bottom at 360 px; at wide screens the map and the column of text stand side by side:

1. One sentence: "The edge of the city is the outer edge of its districts. Residents and staff do not see a draft."
2. The draft line: no draft, or when it was saved (city time zone) and whether by you or by another platform administrator, and the names of the changed districts. No account ID or name of a person.
3. "Discard draft", only when there is a draft.
4. The map with a legend: published border a solid line, draft border a dashed line, overlap and gap two different fills with different line patterns. No meaning is carried by colour alone.
5. "Districts": every shown district with "Show on the map" and, when the draft changes it, the words "changed in the draft".
6. "Overlaps and gaps" (4.5).

The published outline of a changed district stays visible under its draft outline. District names are written on the map. "Show on the map" of a district frames its published and draft outline. The map first frames all outlines. It can be panned and zoomed by pointer and keyboard as the other maps; a click on it changes nothing.

### 4.3. The background

Streets, buildings and other areas of every shown district, from the district map files of the newest release of the city, drawn faintly under the borders. The city's own map file is not loaded: it holds only published district shapes and names, which the answer already gives. Objects cannot be clicked. Outside the city there is nothing.

If the map files cannot be opened, the outlines, lists and discarding stay, with "Streets and buildings could not be loaded." The map is not replaced by this message.

### 4.4. States of the page

| State | Shown |
|---|---|
| Reading | The panel's loading text |
| Reading failed (network, 502, 503) | The problem text and "Try again". No earlier answer is shown |
| No published map (409 on `map`) | 4.1 |
| `NONE` | "There is no draft." Published outlines, problems of the published map, no discard button |
| `CURRENT` | The draft line, both outlines, problems of the map with the draft |
| `OUT_OF_DATE` | "The districts have changed since this draft was saved. It can be viewed and discarded, not saved." The new published outlines and the draft as saved. A changed district that is not shown any more is named with "no longer on the map"; its draft outline is drawn. "Overlaps and gaps are not checked for an out-of-date draft." Only discarding is offered |
| The map cannot be created (for example no WebGL) | "This browser cannot show the map." instead of the map; the draft line, both lists without their "Show on the map" buttons, and discarding stay |

The page reads again when it is opened and after a discard. It does not poll.

### 4.5. Overlaps and gaps

- Above the list, what was checked: "Checked: the published map." without a draft, "Checked: the map with the saved draft." with one.
- One entry per item, in the order of the answer: "Overlap" or "Gap", the district names, the area in m² (locale grouping), "already on the published map" when `published`, and "Show on the map".
- "Show on the map" frames the place, highlights its outline, removes the highlight of the earlier one, and announces "Shown on the map: {kind}, {districts}". Focus stays on the button.
- `total` 0: "No overlaps or gaps."
- `total` above the number of items: "The {shown} largest of {total} are shown."
- `problems` absent: "Overlaps and gaps were not checked." and "Check again" (reads again), or for `OUT_OF_DATE` the sentence of 4.4 without a button. Never the "none" text.

### 4.6. Discarding

- "Discard draft" opens a confirmation. The text names the city and says whose draft it is ("you saved" or "another platform administrator saved") and when; it cannot be undone.
- "Cancel" or closing sends nothing.
- Confirming sends `PUT` with the `version` and `base` of the shown answer and `districts: []`, once. While it runs the dialog cannot be closed.
- On success the page reads the draft again, says "The draft was discarded." and shows the published outlines and their problems. The answer of the `PUT` has no problems and is not shown as the state of the page.
- Focus goes to the page heading, because the button is gone.

### 4.7. Conflicts and failures of a discard

| Answer | The page |
|---|---|
| 409 `VERSION_CONFLICT`, and the new reading has no draft | Closes the dialog: "There is no draft any more: it was discarded." (a colleague, another tab, or a first try whose answer was lost) |
| 409 `VERSION_CONFLICT`, and there is a draft | Closes the dialog, shows the new draft: "The draft has changed in the meantime. Nothing was discarded." A new discard needs a new confirmation |
| 503, 502, network, other | The dialog stays with the problem text; the draft is unchanged; confirming again is possible |
| 401 | As on every page of the panel. Nothing is unsaved on this page |

### 4.8. Two admins

The page shows the draft of the moment of reading. A change made later by a colleague is seen at the next reading, or when a discard is refused (4.7).

### 4.9. Small screens and access

From 360 px without horizontal scrolling of the page; long district names wrap. Every action on the page (both kinds of "Show on the map", "Check again", discarding, the map's zoom buttons) works by keyboard and has a name for screen readers; the lists say everything that the map shows. WCAG 2.2 AA (NFR-03). `uk` and `en` together.

### 4.10. Help

New article `district-boundaries` for `PLATFORM_ADMIN`, after `map-update` in the order of articles, linked from the page; `map-update` gets one sentence and names it in `see`. It describes only what this slice does; 12c-2b and 12c-3 extend it. Texts in 9.3. The sentence of D-11 about strips outside the city belongs to editing and comes with 12c-2b (O-2).

### 4.11. Interface texts (`admin.boundary.*`)

| Key | `en` | `uk` |
|---|---|---|
| `link` | District boundaries | Межі районів |
| `title` | District boundaries: {{city}} | Межі районів: {{city}} |
| `intro` | The edge of the city is the outer edge of its districts. Residents and staff do not see a draft. | Межа міста — це зовнішній край його районів. Мешканці та працівники не бачать чернетку. |
| `noMap` | This city has no published map yet. | У цього міста ще немає опублікованої мапи. |
| `noDraft` | There is no draft. | Чернетки немає. |
| `savedByMe` | Draft saved: {{time}}, by you | Чернетку збережено: {{time}}, вами |
| `savedByOther` | Draft saved: {{time}}, by another platform administrator | Чернетку збережено: {{time}}, іншим адміністратором платформи |
| `changed` | Changed districts: {{districts}} | Змінені райони: {{districts}} |
| `outOfDate` | The districts have changed since this draft was saved. It can be viewed and discarded, not saved. | Після збереження цієї чернетки райони змінилися. Її можна переглянути й відкинути, але не зберегти. |
| `mapTitle` | Map of district boundaries | Мапа меж районів |
| `legend.published` | Published border: solid line | Опублікована межа: суцільна лінія |
| `legend.draft` | Draft border: dashed line | Межа чернетки: пунктирна лінія |
| `legend.overlap` | Overlap | Накладання |
| `legend.gap` | Gap | Розрив |
| `noBackground` | Streets and buildings could not be loaded. | Не вдалося завантажити вулиці та будівлі. |
| `noCanvas` | This browser cannot show the map. | Цей браузер не може показати мапу. |
| `districts` | Districts | Райони |
| `inDraft` | changed in the draft | змінений у чернетці |
| `removed` | no longer on the map | більше немає на мапі |
| `show` | Show on the map | Показати на мапі |
| `shown` | Shown on the map: {{what}} | Показано на мапі: {{what}} |
| `problems.title` | Overlaps and gaps | Накладання та розриви |
| `problems.ofPublished` | Checked: the published map. | Перевірено: опубліковану мапу. |
| `problems.ofDraft` | Checked: the map with the saved draft. | Перевірено: мапу зі збереженою чернеткою. |
| `problems.overlap` | Overlap | Накладання |
| `problems.gap` | Gap | Розрив |
| `problems.area` | {{area}} m² | {{area}} м² |
| `problems.published` | already on the published map | уже є на опублікованій мапі |
| `problems.none` | No overlaps or gaps. | Накладань і розривів немає. |
| `problems.largest` | The {{shown}} largest of {{total}} are shown. | Показано найбільші: {{shown}} з {{total}}. |
| `problems.unchecked` | Overlaps and gaps were not checked. | Накладання та розриви не перевірено. |
| `problems.uncheckedOld` | Overlaps and gaps are not checked for an out-of-date draft. | Для застарілої чернетки накладання та розриви не перевіряються. |
| `problems.again` | Check again | Перевірити ще раз |
| `discard.action` | Discard draft | Відкинути чернетку |
| `discard.title` | Discard the draft? | Відкинути чернетку? |
| `discard.textMine` | {{city}}: the draft that you saved ({{time}}) will be discarded. This cannot be undone. | {{city}}: чернетку, яку ви зберегли ({{time}}), буде відкинуто. Це не можна скасувати. |
| `discard.textOther` | {{city}}: the draft that another platform administrator saved ({{time}}) will be discarded. This cannot be undone. | {{city}}: чернетку, яку зберіг інший адміністратор платформи ({{time}}), буде відкинуто. Це не можна скасувати. |
| `discard.done` | The draft was discarded. | Чернетку відкинуто. |
| `discard.gone` | There is no draft any more: it was discarded. | Чернетки вже немає: її відкинуто. |
| `discard.changed` | The draft has changed in the meantime. Nothing was discarded. | Чернетка тим часом змінилася. Нічого не відкинуто. |

Loading, "Try again", "Cancel", problem texts, unknown city and "No access" are the present ones. The map's zoom buttons use `map.zoomIn` and `map.zoomOut`.

## 5. Technical design

### 5.1. Contract

`api.yaml` 0.25.0 to 0.26.0, additive. `BoundaryDraft.districts` items become `PublishedDistrict`: the fields of `OutlinedDistrict` and `tilesUrl` (`format: uri`, "PMTiles archive with the `buildings`, `streets` and `areas` layers. Always sent; optional for an older service"). `draft.districts` and the request are unchanged. `GEO` takes the newest release of the city in the same statement as the outlines and builds the address as the public district list does; the fingerprint and draft comparison ignore it. Answers of both `GET` and `PUT` carry it. Nothing else of `api.yaml` or `internal.yaml` changes. A page that meets an answer without `tilesUrl` shows no background and the text of 4.3.

### 5.2. Modules

| Where | Change |
|---|---|
| `packages/contracts` | 5.1, first; types generated |
| `GEO/domain`, `application`, `infrastructure`, `api` of the boundary draft | Release ID in the facts, `tilesUrl` in the answer |
| `packages/map` | A read-only `BoundaryMap` beside `CityMap` and `DistrictMap`: district tiles as background, published, draft and problem outlines as GeoJSON sources, a highlight, framing. Layers and features are built by pure functions. `useMap` keeps its behaviour for the present maps; a failed background must not call the "map cannot be opened" path of the new one |
| `packages/map/src/colours.ts` | Colours of the draft line, overlap and gap |
| `PANEL` | The page and its blocks, the route, `toPanelPath`, the link in the city list (`EntryList` takes more than one page link), two client methods (read, discard). The map component is given to the page, so stories use a stand-in |
| `apps/admin-panel` build | `@msrp/map` dependency, `worker: { format: 'es' }` and the `map` chunk group as in `service-portal` |
| `packages/i18n` | 4.11 |
| `packages/ui/src/help`, `docs/help` | 4.10 |

`@msrp/map` is imported only by a dynamic `import()` (and `import type`), as `LazyMap` of `service-portal`; a failed load counts as "cannot be created". MapLibre needs the panel's origin to be allowed to read the map bucket, in every environment.

Data ownership, boundaries and dependency direction do not change: the panel reads only the gateway and the public map bucket.

### 5.3. Backlog of 12c-1

| # | Change |
|---|---|
| 1 | The problem query counts all found places and returns the 100 largest (area, then kind, then district IDs); district IDs and the `published` mark are computed for those only. The answer is unchanged |
| 2 | An API test: two districts that already overlap on the published map give `published: true` |
| 3 | `GEO/api/large-body.ts` matches the path as the router does (any letter case, an optional trailing slash): such a `PUT` is checked for token, assertion and role before its body is read. The gateway is unchanged: it gives its larger limit to no other spelling than today |
| 4 | Database error `53200` and errors of class 54 in the shape statements become 503, as `XX000`. Closes OP-45 |

Items 5 (12c-2b) and 6 to 11 are not in this slice.

### 5.4. Compatibility and going back

No migration, no setting. Update `geo-service` before the panel. The older panel ignores `tilesUrl`. Going back removes the page; drafts stay. Released together with 12c-1, 12c-2b, 12c-2c and 12c-3 (D-01).

### 5.5. Tests

Unit, contract, API and Storybook only.

- **Unit:** layers and features of the map (solid, dashed, highlight, sources from `tilesUrl`), the state texts' choice, the discard request and the handling of 4.7, `toPanelPath`, no static import of `@msrp/map` in the panel, answer with `tilesUrl`, the SQL cap, error codes, the path pattern, the articles.
- **Contract:** panel to gateway for reading and discarding; gateway and `geo-service` with `tilesUrl`.
- **API:** `tilesUrl` for an open, a disabled and a not open city, and that it can be downloaded; backlog 2 and 3.
- **Storybook:** the page with a stand-in map in every state of 4.4 and 4.5, keyboard, axe, 360 px, both languages; one or two stories of `BoundaryMap` with the real canvas and no map files.

The pictures of `test:look` are not updated, although the city list gets a link.

**Not proven by these tests:** how the real map looks and draws (lines, fills, background on real files, speed on Kyiv), touch, Safari, real screen readers.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Accessibility, layout | WCAG 2.2 AA: no axe A or AA violation, all actions by keyboard, no horizontal scroll at 360 px | AC-NFR-01 |
| Performance | The map code is not loaded by other pages of the panel. Server check of Kyiv: at most 246 ms on an idle local machine (D-13); load is measured in 12j-1 | AC-NFR-02 |
| Security, reliability | No body of a draft save is read without a platform admin, in any spelling of the address; database limits give 503, not 500 | AC-NFR-03 |

## 7. Open items: choices for the human

Approving the criteria accepts the recommendations unless you say otherwise.

| ID | Choice | Recommendation |
|---|---|---|
| O-1 | E-3 says "the addresses of the map files". Only the district files are added; the city file holds no streets or buildings | Districts only. The page draws the districts from the outlines of the answer |
| O-2 | The fixed sentence about strips outside the city (E-11) speaks of moving the edge, which this page cannot do | Add it in 12c-2b with editing. All are released together, so no user misses it |
| O-3 | The article must exist for DOC-05 but editing and publishing do not | The short text of 9.3 now, and one sentence in "Updating the map of a city". It promises neither editing nor publishing |
| O-4 | Backlog 4 names `53200` and `54000`; OP-45 says "a program limit" | Treat all of class 54 (also "statement too complex") as 503 |

## 8. As built

- The page is `boundary-page.tsx` with `screens/boundary-view.tsx` and `screens/boundary-lists.tsx` in `apps/admin-panel/src`. The map is `BoundaryMap` in `packages/map`, loaded only by this page.
- Streets, areas and buildings are drawn from zoom 12. Further out the files of a whole large city would load. The first view of a large city therefore shows borders and names only, and the page does not say why.
- `53200` and class 54 of PostgreSQL give 503 for every statement of a read or a save, as AC-NFR-03 asks; 5.3 named fewer. `XX000` does so only for the statements that compute shapes.
- Problems of the same size are cut at 100 in a stable order: kind, districts, shape.
- "Shown on the map" follows a change of the language. After "Check again" the focus goes to the heading of the list when the button is gone, and to the title of the page when the reading failed.

**Not proven** by the allowed tests: how the real map looks over real files and when only some of them load; that the storage for map files allows the panel's address (CORS); the time of the check for Kyiv with the count added; touch, Safari and screen readers. Integration tests, the look run and speed runs were not run, and the saved pictures of the help pages and the city list are out of date.

## 9. New texts of the documents

Applied by the build after approval. `REQUIREMENTS.md`, `TESTING.md`, `ROLLBACK.md`, `BACKUP.md` and `SLICES.md` do not change: ADM-02, ADM-03 and ADM-11 already cover the behaviour. `PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`, which closes OP-45.

### 9.1. `ARCHITECTURE.md`, paragraph "Boundary drafts", at the end

> The draft answer gives each shown district the address of its map file in the newest release, for every city with a map, also a disabled or not open one. The admin panel draws borders over these files with MapLibre; it loads the map code only on this page.

### 9.2. `ARCHITECTURE.md`, table of city routes

The row of `/admin/cities/{cityId}/boundary-draft` becomes:

> | GET, PUT | `/admin/cities/{cityId}/boundary-draft` | Read the published outlines with the addresses of the district map files, the draft, overlaps and gaps; save or discard the draft |

### 9.3. Help

`docs/help/en/district-boundaries.md`:

```markdown
---
slug: district-boundaries
title: District boundaries
roles: [PLATFORM_ADMIN]
see: [map-update]
---

# District boundaries

On **Cities** choose **District boundaries** beside a city with a published map, also a disabled city or one that is not open yet.

The page shows the published borders as solid lines and the borders of a draft as dashed lines, over the streets and buildings of the map. Outside the city the map is empty. The edge of the city is the outer edge of its districts.

A draft holds changed borders apart from the map. Residents and staff do not see it. A city has one draft, shared by all platform administrators.

## Overlaps and gaps

An overlap is a place in two districts. A gap is a place in no district that the published map covers, or that districts enclose. Places under 100 m² are not listed, and other cities are not compared. The list checks the saved draft, or the published map when there is no draft. It marks what is already on the published map. A gap can be correct, for example a place inside the city that does not belong to it.

Choose **Show on the map** beside an entry. Of more than 100 entries the 100 largest are shown. "Not checked" does not mean that there are none: choose **Check again**.

## Discarding a draft

**Discard draft** removes the draft after a confirmation, also one that another administrator saved. It cannot be undone.

## An out-of-date draft

When a district has been added, hidden, renamed or given another border since the draft was saved, the draft can be viewed and discarded, not saved. Overlaps and gaps are then not checked.
```

`docs/help/uk/district-boundaries.md`:

```markdown
---
slug: district-boundaries
title: Межі районів
roles: [PLATFORM_ADMIN]
see: [map-update]
---

# Межі районів

На сторінці **Міста** виберіть **Межі районів** біля міста з опублікованою мапою, також вимкненого або ще не відкритого.

Сторінка показує опубліковані межі суцільними лініями, а межі чернетки пунктирними, поверх вулиць і будівель мапи. За містом мапа порожня. Межа міста — це зовнішній край його районів.

Чернетка зберігає змінені межі окремо від мапи. Мешканці та працівники її не бачать. Місто має одну чернетку, спільну для всіх адміністраторів платформи.

## Накладання та розриви

Накладання — це місце у двох районах. Розрив — це місце без району, яке охоплює опублікована мапа або яке оточують райони. Місця, менші за 100 м², не показуються, а інші міста не порівнюються. Список перевіряє збережену чернетку, а без чернетки — опубліковану мапу. У ньому позначено те, що вже є на опублікованій мапі. Розрив може бути правильним, наприклад місце всередині міста, яке йому не належить.

Виберіть **Показати на мапі** біля запису. Якщо записів понад 100, показано 100 найбільших. «Не перевірено» не означає, що їх немає: виберіть **Перевірити ще раз**.

## Відкидання чернетки

**Відкинути чернетку** видаляє чернетку після підтвердження, також збережену іншим адміністратором. Це не можна скасувати.

## Застаріла чернетка

Якщо після збереження чернетки район додали, сховали, перейменували або змінили його межу, чернетку можна переглянути й відкинути, але не зберегти. Накладання та розриви тоді не перевіряються.
```

`docs/help/en/map-update.md`, at the end of "After publishing" (and `district-boundaries` added to its `see`):

> If the publication adds, hides, renames or redraws a district, a draft of district boundaries goes out of date: it can then only be viewed and discarded.

`docs/help/uk/map-update.md`, the same place:

> Якщо публікація додає, ховає, перейменовує район або змінює його межу, чернетка меж районів стає застарілою: її можна лише переглянути й відкинути.
