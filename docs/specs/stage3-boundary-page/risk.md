# Risk: stage3-boundary-page, slice 12c-2a (2027-01-02)

Basis: `reviews/reconcile.stage3-boundary-editor.md` (E-1 to E-15), both BA reports, `docs/specs/stage3-boundary-drafts/spec.md`, the backlog of 12c-1, the code. The spec of this slice was not read. Nothing was run. `GEO` is `services/geo-service/src`, `GW` is `services/api-gateway/src`, `AP` is `apps/admin-panel/src`.

**Lane: standard.** No rule of authentication, permissions, personal data or money changes, there is no migration, and the contract change only adds. Backlog 3 touches which requests get a session check before their body is read: it must only make the two services agree, not change who may call. A change of roles or routes, or a removed or retyped field, makes it critical.

**Needs the human before approval:** nothing new. No allowed test proves the real map (drawing, streets behind the lines, "Show on the map"). E-15 is asked after 12c-3; until then this is unproven and the release page says so.

**Checked, no problem found:** the draft route allows platform admins only and is `no-store` (`GEO/api/boundary-draft.controller.ts`); the map files are public to read already (`GEO/map-import/tiles.ts`); the fingerprint takes only ID, name and outline (`GEO/domain/outline.ts`); the gateway forwards the path as received (`GW/pass-on.ts`); a failed check on a read still returns the draft (`GEO/infrastructure/postgres-boundary-store.ts`). The Kyiv timing (E-13) leaves the limit of 2 s far away on an idle machine.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | New platform-admin page; backlog 3 changes the path test in front of the session check (`GEO/api/large-body.ts`, `GW/large-body.ts`) |
| `external-input` | Backlog 3 and 4: bodies and shapes from the client; district names from map data drawn on the page |
| `data-integrity` | Discard removes the shared draft for good (ADM-11) |
| `perf` | Map code in the panel; background files of every district; about 4,400 places in Kyiv; backlog 1 changes the problems query |
| `ui` | New page and map (E-1 to E-3, E-8) |
| `public-contract` | Added fields of `BoundaryDraft` (E-3), a closed schema in `packages/contracts/openapi/api.yaml` |

Not marked: `money`, `pii` (the answer says only `savedByMe`).

## 2. Required specialist passes

All by reading only.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | One path test in both services for case and trailing slash, no larger limit without a session; `53200` and `54000` give 503 with nothing saved; names never set as HTML; map addresses only from the server's own base and IDs; disabled and new cities stay out of public answers |
| performance | yes | perf | Map code only in a lazy chunk; when and how many map files load; sources updated and not rebuilt; count and limit of problems in SQL; no added statement per district; the residents' maps unchanged |
| accessibility | yes | ui | Everything of the map also as text; keyboard through list, "Show on the map" and dialog; focus after discard; announcements; difference not by colour alone; 360 px; both languages |

## 3. NFR criteria needed

1. No other page of the panel loads the map code, and the maps of the other two applications behave as before.
2. State, changed districts and problems (kind, districts, area, already published) are complete without the map, with the keyboard alone, at 360 px, in `uk` and `en`; published, draft, overlap and gap differ by more than colour.
3. Nothing that was not checked or not loaded is shown as "none": problems, background and draft each say so, and discard still works when the map does not.

## 4. Gaps the criteria and test plan must cover

| # | Severity | Gap, scenario and what a test must show | Lowest layer | Evidence |
|---|---|---|---|---|
| G-1 | blocker | **"Not checked" read as "none", or the reverse.** The answer to a discard has no `problems`: the page must read again, and if that fails say "not checked", not keep the old list. Also: out of date (no retry that can never work), a timed-out check (retry), `total` 0, `total` above the items given. Without a draft the problems are those of the published map | Storybook; unit | `GEO/application/boundary-draft.ts` (`isDiscard ? null`), E-8 |
| G-2 | blocker | **Discard of work the admin has not seen.** A colleague saves after the page opened: the discard gets `VERSION_CONFLICT`, the page reads again and asks anew, never repeats by itself with the new version. A lost answer: the repeat is refused, and a draft that is already gone counts as discarded. The dialog says whose draft and from when. Two clicks send one request. 503 and an ended session say that the draft is still there | Storybook; API (conflict) | ADM-11, E-7 |
| G-3 | major | **Wrong lines in the wrong place.** Current: the draft replaces only its districts, the published line of each stays visible. Out of date: the new published outlines and the old draft are told apart, a hidden district in the draft is still named and drawn, a new one shows as published. A draft that reaches beyond the city is inside the first view. Holes and several parts stay | unit (data for the map); Storybook | `BoundaryDraft.state`, spec 12c-1 |
| G-4 | major | **Cap in SQL (backlog 1).** `total` counts all places of 100 m² or more, not the rows returned; none found gives `total` 0 and not "not checked"; the limit follows area, kind, district IDs, so ties do not change between reads; `published` unchanged | unit (SQL, mapping); API | `problemsOf` counts `found.length` today |
| G-5 | major | **Map addresses.** Shown districts only (a hidden one has no file), from the latest release and read with the districts in one statement, or a publication between gives addresses that do not exist. The release ID stays out of the fingerprint, or a houses-only update makes every draft out of date. Not added to `OutlinedDistrict`, which `draft.districts` shares. Present for disabled and not open cities; the public lists still leave those out. The gateway passes the fields; panel pacts are added for read and discard | unit; API; contract | `GEO/infrastructure/postgres-map-catalog.ts`, E-3 |
| G-6 | major | **Map fails.** No WebGL, the map chunk does not load, one district file of ten is missing, or all are: outlines where possible, the lists and discard always, and a message about the missing background. `preventsOpening` replaces the whole map if the first error comes before anything opened, and says nothing after | unit; Storybook (stand-in map) | `packages/map/src/map-error.ts`, `use-map.ts` |
| G-7 | major | **Map rebuilt.** `useMap` makes a new map when `style` or `bbox` is a new object: a reread, discard or language change must not lose the view. Each district file needs its own source and layer IDs. Background layers start at a stated zoom, so a city view does not load every file | unit; Storybook | `use-map.ts`, `style.ts` |
| G-8 | major | **Panel gets heavy.** Any static import of `@msrp/map` (the index exports all maps) pulls MapLibre into every page. The panel also needs `worker: { format: 'es' }` and the chunk group. Stories cannot see either: run the panel build and read the chunk list | build; read | `apps/service-portal/vite.config.ts`, `apps/admin-panel/vite.config.ts` |
| G-9 | major | **Backlog 3.** For `/boundary-draft/` and other letter case, in both services: without a session 401 before the body is read; with one, the larger limit; with a query the same; every other address keeps its limit | unit (both apps); API | `GEO/api/large-body.ts`, `GW/large-body.ts` |
| G-10 | minor | **Backlog 4 and 2.** `53200`, `54000` and `XX000` give 503, other database errors still do not. The already published overlap is one the published map of the test city really has, marked `published`; an enlarged one is not | unit (fake client); API | backlog 2, 4 |
| G-11 | minor | **Ways in.** `toPanelPath` knows the new address, or sign-in returns to the city list. Other staff see "No access", an unknown city its page, a city without a map (`map`, `REQUIRED`) its own text with a link to "Map update", any other failure a retry. Old draft data is not shown after a failed read | unit; Storybook | `AP/paths.ts`, `AP/map-update.tsx` |
| G-12 | minor | **Show on the map.** A long thin gap of 100 m² must still be visible (line width in pixels). Items have no ID, so a reread can move the selection to another problem. The button also brings the map into view at 360 px, or is absent without a map | unit; Storybook | `BoundaryProblem` |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Data and layers given to the map, SQL cap and error codes, path test and limits, return path |
| contract | Panel to gateway and gateway to `geo-service` with the added fields |
| API | Map addresses for open, disabled and new cities, shown districts only; cap and `total`; published overlap; path variants |
| Storybook | Page states, discard and its conflicts, lists, keyboard, axe, 360 px, both languages, with a stand-in map |

**Not provable:** that streets appear behind the lines, that the files open from the panel's address (production needs CORS on the map bucket), drawing speed on Kyiv, the look, a real screen reader, true races. Integration, browser, look and speed runs are not done.

## 6. Exploratory charters for the final human review

1. Explore Kyiv from the whole city down to one street, with a draft of moved borders, to discover missing streets, slow drawing, or published and draft lines that cannot be told apart.
2. Explore "Show on the map" for the largest and the thinnest problems, on a phone-wide window, to discover places that are off screen or invisible.
3. Explore a disabled and a not yet opened city to discover a blank background or a page that cannot be reached.
4. Explore discard in two admin sessions, with a save and a map update between, to discover lost work or a list that describes the draft that is gone.
5. Explore the page with the keyboard and a screen reader, without looking at the map, to discover facts that only the picture gives.
