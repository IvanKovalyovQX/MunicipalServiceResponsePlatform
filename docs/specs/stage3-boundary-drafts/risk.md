# Risk: stage3-boundary-drafts, slice 12c-1 (2027-01-01)

Basis: `reviews/reconcile.stage3-boundary-drafts.md` (D-1 to D-10), both BA reports, `docs/app-core/app.md`, the code. The spec was not read. Nothing was run. `GEO` is `services/geo-service/src`, `GW` is `services/api-gateway/src`.

**Lane: standard.** No rule of authentication, permissions, personal data or money changes, the migration only adds tables and moves no data, and the contract change only adds. It becomes critical if the slice writes to `district` or `city`, alters an existing table, or changes who may call a route.

**Needs the human before approval:** one thing, and it does not block. No allowed test measures the checks on the real shapes of Kyiv. Either give the word for one measurement, or accept in words that the cost on real data is unproven (G-6 covers only size, with simple shapes).

**Checked, no problem found:** the gateway asks for the session before it forwards (`GW/city-admin.controller.ts`, `session.ts`). A publication holds the city row (`GEO/map-import/publication.ts:125`), so a save that locks it cannot pass a publication. An import does not delete districts, it hides them (`publish.ts:75-80`). Backups leave out only the data of `osm_import`, so tables in `public` are saved (`tools/backup/src/adapters/source-databases.ts:239`).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | Two new platform-admin routes (D-7); a larger body limit that callers without a session reach (D-9) |
| `external-input` | Geometry from the client is parsed, checked and handed to PostGIS (ADM-03, D-9) |
| `data-integrity` | Additive migration; versions shared by two admins (D-4); a draft against a changing live map (D-6) |
| `perf` | New geometry queries on the admin pool of 2 connections, 2 s a statement, 3 s a transaction (`GEO/infrastructure/pools.ts:40-44`, `admin-database.ts:9`) |
| `public-contract` | New routes, a new field reason and a fault place in the types that three front ends share (`packages/contracts`) |

Not marked: `ui` (D-3), `money`, `pii` (a draft keeps a staff account ID; the spec says what the answer returns of it).

## 2. Required specialist passes

Both by reading only.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | The larger limit matches only this address, with `16kb` everywhere else; no client object reaches `ST_GeomFromGeoJSON`; no recursion or unbounded loop over input; no bad input becomes a 500; both routes carry `AllowStaff('PLATFORM_ADMIN')` and CSRF; SQL is parameterised; no coordinates in logs |
| performance | yes | perf | What runs while the city row is locked and inside the 3 s transaction; pairs joined by bounding box; number of statements per request; results capped; nothing on a public path |
| accessibility | no | none | No page (D-3) |

## 3. NFR criteria needed

1. A save and a read at the limit of D-9 (10,000 points, about the bytes of Kyiv, simple shapes) answer 200 within the admin limits. The limits themselves are not raised, so a request ends before the gateway gives up.
2. A body above the limit of this address gets 413, and every other address still refuses above 16 kB, with and without a session.
3. Any input, however malformed, gets a 4xx, and any check that cannot finish gets a 503 with nothing saved. No answer reports an empty list of problems for a check that did not run.

## 4. Gaps the spec and tests must cover

| # | Severity | Gap, scenario and what a test must show | Lowest layer | Evidence |
|---|---|---|---|---|
| G-1 | blocker | **Old version accepted after a discard.** D-10 says an empty draft does not exist, D-4 says an older version is refused. If the row is deleted and numbering starts again, a save from before the discard overwrites the new draft. The version must survive discard and the reset of the last district. Also two first saves: one 409, no key error | unit; API | D-4, D-10 |
| G-2 | blocker | **Old outlines saved as current.** Admin A reads, a map update changes districts, A sends the first save. A baseline taken at save time marks it current, and 12c-3 would publish the old borders back. The save must name what the admin saw (a fingerprint of the shown districts: IDs, names, outlines) and be refused when it differs. Later saves keep the baseline of the draft. A release that changes only houses is not refused, also on a first save. The renewal by command is covered too | unit; API | D-6, `GEO/map-import/publish.ts:82-91` |
| G-3 | major | **False "no problems".** Must each be shown: a place lost at the outer edge; a new hole between two draft districts; a published enclave that the draft enlarges is not marked "already on the published map"; overlap of a draft district with an unchanged one; one district inside another; a shared border gives nothing (results with lines and points); just above and below 100 m² for each connected part; more than the cap keeps the total. The gap baseline is the live shown districts. A failed computation is an error, never an empty list. For an out-of-date draft the spec says whether problems are given, and an omitted check must not look clean | API; unit (mapping, cap) | D-5 |
| G-4 | major | **Replace or merge.** The two analyses differ: does PUT carry the whole draft or only changes to it? It decides what an omitted district means, whether the 10,000 points and 256 kB bound the draft or one request, and how one district is reset. Recommended: PUT replaces the set | unit; API | D-4, D-9, D-10 |
| G-5 | major | **Hostile input.** Third coordinate (the column is 2D, so a 500), a `crs` or other extra member, `Polygon` or another type, NaN-like strings, out of range, open or short ring, ring that collapses after rounding, empty arrays, very deep nesting, many tiny rings (points count all rings), no JSON content type, a foreign or hidden district, a duplicate ID in other letter case. Build the GeoJSON from checked numbers only | unit; API for the PostGIS reasons | D-9 |
| G-6 | major | **A slow check locks admins out.** Two valid comb-shaped districts make the overlay grow with the product of their points; two such requests fill the admin pool, which cities and map update also use. Run the checks of the shapes before the city row is locked, and problems outside the save transaction or decide that a save rolls back with them. A stored draft whose problems time out must still be readable enough to discard it (the version is needed). The 503 after a time limit is a platform-admin-only risk and may be accepted in words | unit; API (size of NFR 1) | `pools.ts:40-44`, `GW/upstream.ts` (5 s) |
| G-7 | major | **Body limit.** Both services: the gateway (`16kb`) and `geo-service` (framework default 100 kB). The larger parser is set for this path only and before the general one. The body is parsed before the session and CSRF checks, so its bound is the whole protection. Show: accepted above 100 kB, 413 above the limit, sign-in still 413 above 16 kB. The limit is counted on inflated bytes | unit (gateway and geo app); API | `GW/app.ts:81-83` |
| G-8 | major | **Draft and live mixed.** A save, reset and discard leave `district`, `city`, versions, `manually_edited_at`, release, audit log, public answers and tiles unchanged. A read takes draft and live districts from one snapshot: at read committed a publication between two statements gives new outlines with state `CURRENT` | unit (SQL text); API | D-6, D-8, `admin-database.ts` |
| G-9 | major | **Stale draft.** Out of date after add, hide, rename, new outline; not after houses only, and not for an equal outline with other point order. It is never changed or deleted by an update or by the command; discard works, a non-empty save does not. A draft shape of a district now hidden must still be in the answer, or it cannot be read | API; unit | D-6 |
| G-10 | major | **Equal to published (D-10).** Read the published outline and send it back: no draft remains. Define equality (point order, start, extra point on a straight side) and the precision: rounding input to 7 decimals against a live shape with more would leave a false draft. Never simplify or snap, shared points stay identical | API | D-10 |
| G-11 | minor | **Shared contract types.** `FieldError` is a closed schema: the place is optional, the new reason is additive. Contracts first, generated types, then typecheck of all three applications and the present pacts. Public routes must not change. The place is longitude, latitude; only the first fault of a district is reported | contract; unit; typecheck | `api.yaml:4029-4049` |
| G-12 | minor | **Going back and cleanup.** The migration only adds; the test that expects `0006_new_city` last looks it up by name, no weaker. A foreign key to `city` or `district` would break the `TRUNCATE` of the import integration tests, which are not run, so nobody would see it: add the new tables there | unit (migration text) | `GEO/infrastructure/migrations.spec.ts:132`, `tools/osm-import/test/import.spec.ts:27` |
| G-13 | minor | **Matrix and city states.** Both routes in `CITY_ADMIN_ROUTES` and the permission matrix; 401 for residents and no session, 403 for other staff roles, also for a city that does not exist. Disabled, not open and no-source cities work; no published map gives the stated refusal | unit; API | D-7 |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Structure, limits, rounding, version, baseline and stale rules, mapping of database reasons, per-path body limit, migration text, no live table in the draft SQL |
| contract | Panel to gateway and gateway to `geo-service` as far as the present pacts go |
| API | Real PostGIS: refusals with place, overlap and gap areas, holes and parts kept, two admins, out of date after a publication, live data unchanged, 401/403/413, NFR 1 with generated shapes |
| Storybook | Nothing, there is no screen |

Use own cities with exact shapes, not `fixtures/own-city.ts`, whose districts overlap fully.

**Not provable:** cost on real city shapes, memory of the database under a hostile shape, a draft through a real backup and restore, the migration on a filled old database, going back to the older version, true races. Integration tests are not run.

## 6. Exploratory charters for the final human review

1. Explore reading a draft of a real-sized city with hand-moved borders to discover slow answers, or a 503 that also stops the cities and map update pages.
2. Explore shapes moved by a few metres along shared borders, around the two rightful enclaves and far outside the city, to discover problems that are missing, noisy or wrongly marked as published.
3. Explore two admin sessions with save, discard, save again and a map update between them to discover lost work or old borders taken as current.
4. Explore what 12c-2 and 12c-3 will be given (the read answer for a current and an out-of-date draft) to discover something they cannot draw or publish from.
