# BA technical review: stage1-map-objects

Date: 2026-12-24. Lens: code and architecture. Scope: MAP-03 to MAP-07. Complaints, catalog and media are later steps.

**Verdict: MINOR QUESTIONS (not GO yet).** Nothing makes the step infeasible, and no new service, npm package or database extension is needed with the recommended options. Six decisions in section 7 change the stored data or the public contract, so they come before the specification.

**Tier: critical.** The step adds public API operations and a schema change with a data refresh. `delivery-pipeline` puts both labels in the critical lane. The real risk is moderate: every change can be additive, and no personal data or permission changes are involved.

## 1. Inputs reviewed

- `REQUIREMENTS.md` (MAP, CMP-01, AUTH-05, HIS-01, NFR), `ARCHITECTURE.md` sections 5, 6, 8, 13, `TESTING.md`, `app.md`, stages in `docs/app-core/README.md`.
- Code: `services/geo-service`, `tools/osm-import`, `packages/map`, `packages/ui` (dialog, fields, page, http), `packages/service-kit` (pagination, correlation, problem), `apps/citizen-web`, `services/api-gateway`, `packages/contracts/openapi/api.yaml`, `tests/api`, `tests/e2e` config, CI workflows.
- Data, read-only: local `geo` and `geo_api` databases, cached Kyiv OSM download, published Kyiv tile archives (decoded).
- `docs/PROJECT-SPECIFICATION.md` appeared during this review. As instructed, it was not read or used. The baseline is the requirements and the code.

"Measured" below means measured on this machine with the local Kyiv data. "Calculated" means derived from code and data, not seen in a browser.

## 2. Requirement to implementation map

| Req. | What exists | What is missing | Status |
|---|---|---|---|
| MAP-03 | `geo_object` holds 3 types with stable UUIDs. Kyiv: 102,406 buildings, 23,248 street segments, 6,948 areas. District tiles have `buildings`, `streets`, `areas` with `id` and `address` (`tiles.ts:78-91`) | Any click handling: `DistrictMap` has no `onCreate` and no select callback. Courtyards are not imported (`features.ts:45,66-71`) | PARTIAL |
| MAP-04 | `promoteId: 'id'` on the district source, so feature state works with UUIDs. `CityMap` shows the hover pattern. `Dialog` exists in `packages/ui` | Highlight style, selection state, object window, `GET /objects/{id}` | NOT IMPLEMENTED |
| MAP-05 | Layer order street, area, building (`style.ts:72-88`), with a unit test | The click that uses the order; a rule for overlaps within one type | PARTIAL |
| MAP-06 | `address text`, in Ukrainian only | Endpoint, normalisation, index, English data, UI, moving the map to the object | NOT IMPLEMENTED |
| MAP-07 | List of districts (`CityPanel`) | Object search; a way to tell objects without a distinct address apart | PARTIAL |
| NFR-01 | `uk` and `en` locales; names of cities and districts in both | Object addresses in English | PARTIAL |
| NFR-02, 05 | Responsive layout, tiles split by district | See C3 and C6 | PARTIAL |
| NFR-04 | Unindexed substring search over all objects takes 15.5 ms (measured, one user) | Bounds on query length and results | Feasible |

Reusable as is: gateway allow-list pattern (`geo.controller.ts`), `ProblemError`, `parseUuid`, `HttpClient`, `Dialog`, pact and OpenAPI test setup.

## 3. Feasibility and boundaries

- **The service boundary fits.** Search and object data belong to `geo-service`; the gateway only forwards them. No other service is touched.
- **Shared normalisation has a home.** The importer already imports `geo-service/tiles`, so one normalisation function can be exported the same way and used for both stored text and queries.
- **Endpoints follow `ARCHITECTURE.md` section 8:** `GET /objects/{id}`, `GET /objects/search`. The architecture names no parameters. Proposal: required `cityId` and `q`, optional `limit`.
- **Route order matters.** `/objects/search` must be declared before `/objects/:id`, otherwise `parseUuid` answers 400. The gateway must list both routes.
- **Privacy is already right.** The request log writes the route pattern, never the query (`correlation.ts:31-32`). Keep search text out of any new log.
- **Dependencies:**

| Candidate | Needed? | Note |
|---|---|---|
| PostgreSQL built-in full-text search (`simple`, prefix match, GIN index) | Recommended | Part of PostgreSQL, nothing to approve |
| `pg_trgm` 1.6 | Only for typo tolerance (Q1) | In the current image, not installed, trusted |
| `unaccent`, `fuzzystrmatch` | No | Own normalisation covers the cases found |
| Search engine, geocoder, npm combobox or transliteration package | No | Transliteration is a small table |

## 4. Conflicts and gaps

**C1. HIGH: existing installations will not get the new data.** English names, search text and labels can only come from the import; an SQL migration cannot derive them. But every import path skips a city that is already published:
- `env:start` runs `map:import kyiv --if-missing`, and `seed.ts:12` has the same check;
- `tests/api/stack/prepare.ts` recreates only the identity and notification databases. `geo_api` survives, so local API and browser tests would run against the old test city, while CI, with a fresh database, would pass.

Recommended: store a data version with the release, and treat a city with an older version as not published. Recreate `geo_api` in `prepare.ts`. A plain `map:import kyiv --publish` can reuse the cached download, which already keeps all OSM tags.

**C2. HIGH: most objects have no address or a repeated one.** MAP-06 and MAP-07 depend on the address (Kyiv, measured):

| Objects | Without address or name |
|---|---|
| Buildings | 59,924 of 102,406 (58.5%) |
| Street segments | 4,560 of 23,248 (19.6%) |
| Areas | 3,545 of 6,948 (51%) |

- One street name covers up to 181 segments, all with the same text.
- 344 building addresses exist in more than one district ("Садова вулиця, 4" in six), so a result must show its district.
- A keyboard user therefore cannot reach, or tell apart, most objects. The same gap reaches the next step: `complaint.object_snapshot` stores this address. See Q3 and Q4.

**C3. HIGH: six of ten Kyiv districts probably open blank on a 360 px phone.** This is an existing stage 0 defect. District tiles start at zoom 10 (`tiles.ts:95`), and MapLibre requests no tiles below a source's minimum zoom. The calculated opening zoom at 360×640 is 9.4 to 9.97 for Holosiivskyi, Desnianskyi, Obolonskyi, Darnytskyi, Dniprovskyi and Sviatoshynskyi. `use-map.ts` also allows zooming out one level further, which reaches larger screens too. It breaks NFR-02 and hides every clickable object. Confirm in a browser, then build tiles from a lower zoom or raise the opening zoom. Fix it in this step, because the tiles are rebuilt anyway.

**C4. MEDIUM: there is no English address.** `geo_object.address` is one text column built from Ukrainian tags, while city and district names are `jsonb {uk, en}`. The cached OSM data has `name:en` for 1,947 of 2,558 street names. Matching a building's street to those names gives English for 36,091 of 42,480 addressed buildings (85%). See Q2.

**C5. MEDIUM: raw text matching would miss real addresses.** Found in the data:
- three apostrophes: ʼ 941, ’ 69, ' 55. PostgreSQL splits a word at ’ but not at ʼ, so the same street gives different tokens;
- both word orders ("вулиця X" and "X вулиця"), abbreviations in some names ("вул. Милославська");
- Latin letters inside Ukrainian words ("Безiменний"); 321 addresses with ґ;
- numbers written as "7-В", "43/2", "61 к143", "9к90".

The specification needs a table of equal forms as test data.

**C6. MEDIUM: low zoom levels do not contain every object.** At zoom 10 the archives hold 67 to 87% of buildings; one district has only 90% of buildings and 80% of street segments at zoom 12. Tippecanoe also merges tiny polygons at these zooms, so a click could select the wrong building. Zoom 15 is complete except 6 street segments of 23,248. Recommended: below an agreed zoom (14 or 15), a click zooms in and selects nothing. The six segments need a check in the import.

**C7. MEDIUM: MAP-05 does not cover overlaps within one type.** 315 areas lie fully inside another area, for example a playground in a park; 140 building pairs overlap by more than 10%. Drawing order inside a layer is not controlled, so the smaller object may be unselectable. Recommended: the smaller object wins, both in drawing and in clicking. This needs a size property in the tiles.

**C8. MEDIUM: the shared cursor does not fit ranked search.** `parsePageRequest` accepts only a UUID and pages sort by ID. Search needs relevance and natural house-number order (2 before 10). `ARCHITECTURE.md` says lists use cursor pagination. Recommended: a search-specific opaque cursor behind the existing `cursor` and `nextCursor` fields, default 20 results. Do not change the shared helper, because identity lists use it. The client must not use `HttpClient.all()` here: "вулиця" alone matches about 48,800 objects.

**C9. MEDIUM: map errors and early highlighting.** `use-map.ts` sends every map error to `onError`, and `MapOrError` then replaces the map for good, so one failed tile removes the map and the selection. Also, `setFeatureState` throws until the style has loaded, which is exactly the moment after search opens a district. Highlighting must wait for the style, and single tile errors should not remove the map.

**C10. LOW: the object needs an address in the browser.** AUTH-05 requires returning to the same object, and `returnPathFrom` keeps path and query. Recommended: `/cities/{c}/districts/{d}?object={id}`. A new path segment would trigger `useHeadingFocus`, which competes with the dialog for focus.

## 5. Specification and implementation drift

`docs/PROJECT-SPECIFICATION.md` was excluded, so this compares the architecture documents with the code.

| Document says | Code does | Rely on |
|---|---|---|
| "Courtyards" are imported (`ARCHITECTURE.md` section 6; the map legend says so too) | Parks, gardens, playgrounds, squares, bus and tram stops only | Code, until Q6 is answered |
| `geo_object_lineage` table | Does not exist | Code; it belongs to stage 3 editing |
| `geo_object.address`, language not stated | Ukrainian text | Code; update the document after Q2 |
| Comment in `tiles.ts:92`: the highest zoom keeps every object | 6 street segments are missing | Measured data |

## 6. Regression risks

| Risk | Where | Guard |
|---|---|---|
| Map recreated on every selection | `useMap` depends on `style` and `bbox`; both must stay stable | Selection through feature state only |
| IDs change on re-import | `publish.ts` matching; street segments match by outline | Keep the "repeated import changes nothing" test. Import from the cache, not `--refresh`, when only new fields are needed. No complaints refer to objects yet, so this is the safest time |
| New fields never updated | The change check in `publish.ts:87-88` lists columns by hand; rows with `manually_edited_at` are skipped | Extend the list and test it |
| Migration not applied | The journal is hand-written; Drizzle compares `when`, currently 1798070400000 | The new entry needs a later value |
| Object hidden after tiles were cached | `GET /objects/{id}` for a `HIDDEN` object | Return it with its status, because HIS-01 needs its history; leave it out of search |
| Test city counts | `map.spec.ts` and import tests expect 20, 10 and 3 | Add tags and move shapes, keep the counts |
| Build gates | Permission matrix, generated types, pacts, `MapCatalog` stub in the provider test | Two public matrix rows; regenerate; extend the stub |
| Public search load | The gateway has no rate limit on map routes | Minimum 2 characters, result limit, query timeout, debounce and request cancelling. A gateway limit would add Redis there: leave it for a separate decision |

**Test city gaps.** It has no English street or area names, apostrophes, ґ, letter suffixes, repeated addresses, old names, building over an area, or area inside an area. MAP-05, MAP-06 and MAP-07 cannot be proved on it until these are added.

**Performance.** District archives are 1.9 to 5.0 MB and are read in parts. The largest tiles are about 1.1 MB uncompressed, at zooms 10 to 11, where a district opens. No test covers NFR-05. Keep labels and English text out of the tiles; the window reads them from the API. The search index is a small addition to a 53 MB table.

## 7. Decisions for the human

**Q1. Must search tolerate typos?**
- A. No: word beginnings in any order, with spelling variants from C5. No extension.
- B. Yes: add the `pg_trgm` extension.
- Recommended: **A**. MAP-06 does not ask for typo tolerance. B can be added later without changing the API, but needs approval as a new extension.

**Q2. What do English users see and search?**
- A. The OSM English name, and official Ukrainian transliteration where it is missing. Search accepts both languages in either interface.
- B. Only OSM English names, otherwise Ukrainian text. About 15% of addressed buildings stay Ukrainian.
- C. Ukrainian only.
- Recommended: **A**. It is the only option that meets NFR-01 for every address. Generated names may differ slightly from street signs. The address becomes a `{uk, en}` value in the contract.

**Q3. What identifies a building or area without an address?**
- A. A label from the nearest address, "Building near вулиця X, 5", created at import and found by that address.
- B. A generic label; the object can be reached only by clicking.
- Recommended: **A**. With B, 58.5% of buildings stay unreachable by keyboard, so MAP-07 and WCAG 2.2 AA would need a recorded exception.

**Q4. How are segments of one street told apart?**
- A. By crossing streets, "вулиця X, between Y and Z", created at import; a number or nearby address where there is no named crossing.
- B. By number, "segment 12 of 181".
- C. Search returns the street once, and the user picks a segment on the map.
- Recommended: **A**. The importer already finds intersections. B is cheap but meaningless to residents; C fails MAP-07.

**Q5. Does search find old street names?** Kyiv has 624 street names with an old name in OSM.
- A. Yes, as a hidden search term; the current name is shown.
- B. No.
- Recommended: **A**. Many residents still use the old names, and adding this later would need another import on every installation.

**Q6. Are courtyards required now?** OSM has no usable courtyard data in the import.
- A. Accept playgrounds, gardens and nearby buildings for now, correct the legend and record the limitation. Admins add courtyards in stage 3.
- B. Generate courtyards from the space between buildings.
- Recommended: **A**. B is a separate piece of work with uncertain results.

**Defaults that need no separate decision, to be confirmed with the acceptance criteria:**
- The window shows type, address and district, with a close button. Tabs and "Submit a complaint" (CMP-01) arrive with their features; no empty tabs or inactive button now.
- The smaller object wins within one type (C7).
- A click at low zoom zooms in (C6).
- Search covers the current city, needs at least 2 characters, and always shows the district.
- The highlight uses an outline as well as colour and stays visible beside the window where the screen allows.

## 8. Readiness

**MINOR QUESTIONS.** With Q1 to Q6 answered, the step can go to specification. C1 and C3 must be in its scope.

**Main risks:** old data left on existing installations (C1), objects that cannot be found or told apart (C2), blank district maps on phones (C3), wrong selection at low zoom or within one type (C6, C7).

**Lower-priority notes**
- Some street names have two English spellings in OSM (23 names); the import must choose one the same way every time.
- `TESTING.md` replaces the map in stories, so clicks need a pure priority function with unit tests and one browser journey.
- Many stops share a name ("Школа" 19 times); the district and street help here too.

**Not inspected:** real browser behaviour, screen readers, a 4G measurement, search under load, `service-portal`, identity and notification code beyond its use of shared helpers, and the other analyst's report.
