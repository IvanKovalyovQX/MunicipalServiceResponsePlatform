# Risk triage: stage1-map-objects

**Tier:** critical. Written before the spec and the acceptance criteria existed; based on the reconciliation (D1-D7 and the three fixes), both BA reviews, `REQUIREMENTS.md` and the code. Re-check section 3 against the criteria before approval.

References: "tech C1-C10" = `reviews/ba-technical.stage1-map-objects.md`; "D1-D7" = `reviews/reconcile.stage1-map-objects.md`. Kyiv figures are the analysts'; they were not re-measured here. Nothing was run.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | no | Both new routes are public, no permission change. AUTH-05 return path is regression scope; both routes still need permission matrix rows |
| `pii` | yes, narrow | Search text may be a home address; no account data is read or returned |
| `money` | no | Nothing billed |
| `data-integrity` | yes | New geo migration, data version and re-import on existing installations, district matching in `tools/osm-import/src/publish.ts` |
| `external-input` | yes | Unauthenticated free-text `q`, object and city IDs, `?object=`; OSM names and addresses shown to users |
| `perf` | yes | Public unthrottled search and nearby list over about 130,000 objects; heavier import; tile rebuild (NFR-04, NFR-05) |
| `ui` | yes | Selection, object window, search, list alternative, city list, map at 360 px |
| `public-contract` | yes | `GET /objects/{id}`, `GET /objects/search`, `{uk, en}` address, new cursor, new tile properties |

## 2. Failure scenarios

| # | Scenario | Data or users at stake | Where |
|---|---|---|---|
| F1 | District matching moves to outline overlap, but objects are still joined by `name ->> 'uk'` (six places in `stage.ts`, `publish.ts`, `report.ts`). For an admin-edited district that keeps its old name, fresh objects get an `object_id` with no `geo_object` row, the source insert breaks its foreign key and the whole publish rolls back | Import blocked for the city | `publish.ts:64-129` |
| F2 | District names swap, a district takes the name of a hidden one, or districts split or merge: the unique name index fails the publish, or the wrong row keeps the old ID. Unit IDs are `uuidV5(districtId, code)` | Staff unit assignments in identity point at the wrong or a vanished district | `identity-service/src/domain/units.ts:34` |
| F3 | The upsert updates boundary and status but not `name`. A rename keeps the ID and still shows the old name, also for a changed `name.en` | District names | `publish.ts:75-80` |
| F4 | New columns are missing from the hand-written change list, so the re-import reports success and writes nothing to existing objects | English addresses, labels, search text, size | `publish.ts:87-88` |
| F5 | An installation is treated as current although it is not: `seed.ts`, `--if-missing`, and `tests/api/stack` which keeps `geo_api`. CI on a fresh database stays green | Empty search and Ukrainian-only windows; blank phone maps stay, because old tiles stay | `cli.ts`, `seed.ts`, `prepare.ts` |
| F6 | The upgrade re-import fails (offline with no cache, Docker, MinIO). `env:start` chains with `&&`, so no application starts. If new code meets old data, rows have null new fields | Existing installations | `package.json` |
| F7 | The upgrade publishes whatever is in `.cache/osm/kyiv`, without report review: an older or newer snapshot than the live data, or a cache lacking newly requested tags | Objects hidden or re-identified; saved `?object=` links | `overpass.ts`, `env:start` |
| F8 | Slow searches keep running in PostgreSQL after the gateway's 5 s abort and fill the geo pool | The public map, city and district lists, unit lookup in identity | `upstream.ts`, `geo-service/src/main.ts` |
| F9 | `q` reaches `LIKE` or `tsquery` unescaped (`%`, `_`, `&!():*`), arrives as an array, holds a NUL byte, or normalises to nothing | 500 shown as 502, or a match-all scan | new search route |
| F10 | Search text leaks: database error logs, or `q` in the page URL, which sign-in stores as `returnTo` and sends to Google | Home addresses, linked to an account | `return-path.ts`; invariant 8 |
| F11 | The object query joins the page's `useQueryState`, or selection changes `style` or `bbox`: the map is destroyed on every click. `setFeatureState` before the style loads throws. One failed tile replaces the map (tech C9) | District screen | `pages.tsx`, `use-map.ts` |
| F12 | A click selects the wrong object: merged or dropped geometry at low zoom, overlaps within one type, or a label "near ..." taken for the object's own address. Six street segments are absent from the top zoom | Wrong object; later a complaint filed against it | `tiles.ts` |
| F13 | Lower tile zooms fix the blank phone map but drop or merge more objects and grow tiles | Phones; NFR-05 | `tiles.ts:95` |
| F14 | "Near ..." labels repeat: dozens of sheds match one address and bury the house, and keyboard users cannot tell them apart | MAP-07 alternative | D1 |
| F15 | A new route returns objects of a disabled or unpublished city, or a district screen opens a `?object=` belonging to another district or city | Hidden data shown; contradictory window | new routes |

## 3. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | external-input, pii | 3.1 (narrow) |
| performance | yes | perf | 3.2 |
| accessibility | yes | ui | 3.3 |

### 3.1 Security

Local stack only. No role matrix or session testing: nothing there changes.

1. Hostile `q`, `limit`, `cursor`, `cityId` and ID values (F9), including oversized, repeated parameters and a forged search cursor: always a 4xx problem or a bounded result, with a length limit before any work.
2. SQL built only with bound parameters, ranking and crossing-street queries included.
3. Only the two intended routes are exposed through the gateway; encoded `..` in an ID reaches no other geo path. `/objects/search` is matched before `/objects/{id}`.
4. Public responses carry no OSM source data, admin edit fields or internal storage keys.
5. OSM strings with markup, bidi controls or very long text are inert in the window, results and labels; `?object=` accepts only a UUID and cannot turn `returnTo` into an open redirect.
6. After forced database failures, search logs and reports for the query text (F10).

### 3.2 Performance

Imported Kyiv data, not the test city.

1. p95 under 500 ms (NFR-04) for: one-word worst case ("вулиця"), a two-letter minimum, no match, a deep cursor page, street grouping and segments (D2), object by ID with its nearby list.
2. Query plans: indexed text search; nearby uses the geometry index (a `::geography` cast bypasses the current GiST index); no query per row.
3. Parallel searches and aborted requests while loading districts: statement timeout, pool not exhausted (F8). No gateway rate limit exists; record this as accepted or open.
4. NFR-05 on the largest district, one named 4G profile, at 360 px: time to a clickable object; tile sizes before and after (F13).
5. Import and upgrade duration and memory; the nightly job limit is 60 minutes. Database size growth.

### 3.3 Accessibility

WCAG 2.2 AA in `uk` and `en`, at 360 and 1280 px.

1. Keyboard only: search, choose a street and segment, open the window, walk the nearby list, close, choose a city.
2. Result count, no-results, loading and error states are announced; typing does not move focus.
3. Window focus: deep link with no previous focus, after search, after a nearby-list jump, after Back. Escape closes once.
4. Highlight is not colour alone, has 3:1 contrast and is not hidden behind the window at 360 px (SC 2.4.11 for focused controls).
5. Language of addresses is marked where English and Ukrainian text mix; rows are distinguishable by their accessible name.
6. Small map targets are acceptable only if the list path reaches the same object (SC 2.5.8). Manual screen reader check of search and window.

## 4. Missing NFR criteria

No `AC-NFR-*` criteria exist yet. Each needs a criterion or an explicit waiver before approval.

1. NFR-04 for search and object reads, with data volume and query set.
2. Bounds: minimum and maximum query length, result limit, statement timeout, debounce and cancellation.
3. Gateway rate limit on public search: required or waived.
4. Upgrade: an existing installation gets the new data without deleting volumes, and object and district IDs do not change.
5. A failed or offline upgrade leaves the old map working and says what to do; new code tolerates old rows.
6. Search text is absent from logs and page URLs (F10).
7. NFR-05 definition of "interactive" and the 4G profile; NFR-02 as "every district shows objects at 360×640".
8. A tile error or a failed object request leaves the map and panel usable.
9. NFR-03 reachability: which objects must be reachable without a pointer, given the D1 nearby limit.

SPEC-ISSUE candidates, to settle in the spec:

- A modal window makes the header inert, and there is no button in the window, so a guest cannot start sign-in while an object is open. AUTH-05 for objects can be tested only through a direct `/sign-in?returnTo=` link unless the criterion says otherwise.
- `env:start` leaves Test City and Kyiv both published, so D7 shows Test City to local users.

## 5. Regression scope

| Existing behaviour | How it can break | Guard |
|---|---|---|
| Repeated import, stable IDs, hidden and returning objects, manual edits | District matching, new columns, size property | All cases in `tools/osm-import/test/import.spec.ts`; add rename, swap, edited-and-renamed; compare all IDs before and after an upgrade of real Kyiv |
| Migration on a filled database | Hand-written journal: a new `when` must exceed 1798070400000; `NOT NULL` without default fails | Upgrade from the current local volume, not only an empty one |
| Staff units and access requests | District ID or name changes | Identity tests; unit list identical before and after upgrade |
| City and district maps (MAP-01, 02, 09) | Tile zoom change, data version, `latestRelease` filter | `tests/api/src/map.spec.ts` totals 20/10/3 unchanged; all ten districts at 360 px |
| Test-city fixtures | New overlaps and addresses change counts | Provider, gateway and Pact tests; second city used by sign-in tests |
| Sign-in return path and header | City list crowds 360 px; `?object=` in `returnTo` | `return-path.spec.ts`, sign-in e2e |
| Gateway, identity paths | New routes and order | Pact files and OpenAPI diff: additions only |

Run the full gate, `integration`, `api` and `e2e` included, plus one manual Kyiv upgrade.

## 6. Exploratory charters

1. Explore the upgrade of an installation that has the previous release, with interrupted runs, Overpass unreachable, MinIO stopped and a stale cache, to discover lost IDs, half-updated data and a stack that will not start.
2. Explore Kyiv search with real resident input (old names that are now another street's name, "пр-т", Latin `i`, "7В" for "7-В", both apostrophes, transliterated and official English) to discover missed or misleading results.
3. Explore dense blocks, courtyards, stops inside squares and district edges by pointer and by touch on a real phone, to discover unselectable or wrongly selected objects and highlights that disappear on zoom.
4. Explore object links with refresh, Back and Forward, double Escape, a shared link in the other language, a hidden object and a mismatched district, to discover traps, leaving the application and stale windows.
5. Explore finding one unaddressed bench area or shed with a screen reader and no pointer, to discover where the "near ..." labels and nearby list fail to identify it.
