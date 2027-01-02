# Test plan: stage3-boundary-drafts (slice 12c-1)

Base: `main` at `df2c3ea` with the uncommitted 12b-2e. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (standard). Layers: unit, contract, API. The slice has no page, so no Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run** (`test/integration` stays type-correct only), no browser tester, no CI. E2E budget 0. Nothing was run for this plan. It is planned from the spec, so function and file names may differ.

Short paths: `GEO` = `services/geo-service/src`, `GW` = `services/api-gateway/src`, `API` = `tests/api/src`. New titles start with `stage3-boundary-drafts AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets. C, PL, PL2, "Save" and "the path" are as in the criteria.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different behaviour.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Who may read and save; city states | api; unit | Sessions, roles and CSRF need both services; IDs and roles are rules | new `API/boundary-drafts.spec.ts`, `permissions/matrix.ts`; `GEO/api/access.spec.ts`, `GW/app.spec.ts` | automated |
| AC-02 | Reading without a draft | api; contract | Rounding, orientation and the published gap come from PostGIS | new `API/boundary-problems.spec.ts`; pacts | automated |
| AC-03 | Save, replace, who saved, nothing live changed | api; contract; unit | Stored rows and public answers need the stack | `boundary-drafts.spec.ts`; pacts; new `GEO/api/boundary-draft.controller.spec.ts`, `infrastructure/postgres-boundary-draft-store.spec.ts` | automated |
| AC-04 | Self-intersection and other faults with a place | api; unit | Only PostGIS finds them; the reason mapping is a rule | `boundary-drafts.spec.ts`; new `GEO/domain/boundary-draft.spec.ts` | automated |
| AC-05 | Structure, limits, wrong districts | unit; api | Rules on the body; districts need the database | `domain/boundary-draft.spec.ts`; `boundary-drafts.spec.ts` | automated |
| AC-06 | Overlaps | api; unit | Geometry; the cap is a rule | `boundary-problems.spec.ts`; domain spec | automated |
| AC-07 | Gaps | api | Geometry only | `boundary-problems.spec.ts` | automated |
| AC-08 | Versions, equal outline, discard, two first saves | api; unit | Key and lock are real; the version rules | `boundary-drafts.spec.ts`; `GEO/application/boundary-draft.spec.ts` (new) | automated |
| AC-09 | The map changes under a draft | api; unit | Fingerprint of real rows; the state rules | same two | automated |
| AC-NFR-01 | 10,000 points save and read | api | Real PostGIS and the real limits | `boundary-drafts.spec.ts` | automated |
| AC-NFR-02 | Body limit per address | unit; api | Order of checks before reading needs the app alone | `GW/app.spec.ts`, new `GEO/app.spec.ts`; `boundary-drafts.spec.ts` | automated |
| AC-NFR-03 | No 500; unfinished checks | unit; api | A slow computation can only be faked | `GW/app.spec.ts`, `GEO/app.spec.ts`, application and store specs; `boundary-drafts.spec.ts` | automated |

**Placement rules applied:** structure, limits, order of checks, version and failure rules in unit; anything PostGIS decides (validity, equality of areas, overlaps, gaps, areas) in API; the shape between gateway and `geo-service` in contract.

## 2. Tests below the API

The developer keeps as pure functions: the structure check with rounding, the decision of 4.4 from the facts read, the mapping of database reasons, and the sorting and cap of problems. Without that, the cap of 100 (AC-06) and the order of checks have no unit layer.

### Unit

| # | File | Criteria | Cases | Deliberate break (must turn red) |
|---|---|---|---|---|
| 1 | new `GEO/domain/boundary-draft.spec.ts` | AC-05 structure | Table: every row of spec 4.5 with exact `field`, `reason`, `districtId`, and several wrong entries named together; `Polygon`, `crs`, `bbox`, wrong nesting, empty arrays, 3 numbers, `NaN`-like strings, non-finite (`1e999`), latitude 91, longitude 181, open ring, 3 positions, under 3 different after rounding; 100 and 101 entries; 10,000 and 10,001 positions over several rings, closing ones counted; the same ID in capitals; version -1, 2147483647, `1.5`, `"1"`; base 63 characters | `>` to `>=` on either limit; count outer rings only; compare IDs case-sensitively |
| 2 | same | AC-05, AC-03 rounding | 9 decimals become 7 before the "3 different positions" check; holes and parts kept; request is built anew from numbers (an extra member never reaches the result) | round after the checks; pass the client object through |
| 3 | same | AC-04 mapping | "Self-intersection" and "Ring Self-intersection" give `SELF_INTERSECTION`; "Hole lies outside shell", "Nested shells", "Duplicate Rings" and an unknown text give `INVALID`; `place` rounded to 7 | map every reason to `SELF_INTERSECTION` |
| 4 | same | AC-06 cap | 101 problems: `total` 101, 100 items, order by area, then `kind`, then `districtIds`; 99.99 m² dropped and not counted if the filter is in TS | `total` = length of `items`; smallest first |
| 5 | new `GEO/application/boundary-draft.spec.ts` | AC-01, AC-05 order | Fake store: one case for each neighbouring pair of steps 2 to 8 of spec 4.4 where both faults are present; 404 and 409 `map`; 403 never reaches the store | swap version and out-of-date checks; city before structure |
| 6 | same | AC-08 | Old version with the same content is 409; same content writes nothing and keeps `savedAt`; all equal gives no draft with version + 1; discard ignores `base`, works when out of date, second discard writes nothing; version after a discard continues; `savedAt` from `Clock` | delete the draft row on discard; compare content before version; `new Date()` |
| 7 | same | AC-09 | `NONE`, `CURRENT`, `OUT_OF_DATE`, back to `CURRENT`; first save with an old `base` 409 `base`; non-empty save when out of date 409 `draft`; a later save keeps the first `base`; a read writes nothing | take `base` at save time instead of from the request; delete a stale draft on read |
| 8 | same | AC-NFR-03 | Check or write that does not finish: 503, nothing written; problems fail in `GET`: 200, `problems` absent (not `total: 0`); absent too when out of date and after an empty `PUT` | return `{ total: 0, items: [] }` from the catch |
| 9 | new `GEO/api/boundary-draft.controller.spec.ts` | AC-01, AC-03 | Non-UUID `cityId` 400 before anything is read; `Cache-Control: no-store`; `savedByMe` true and false; no account ID in the JSON | return `savedBy` |
| 10 | `GEO/api/access.spec.ts` | AC-01 | Both new handlers: only `PLATFORM_ADMIN` passes, as present city routes | remove `AllowStaff` from one handler |
| 11 | new `GEO/infrastructure/postgres-boundary-draft-store.spec.ts` | AC-03, AC-09 (statements only) | Fake client: no `INSERT`, `UPDATE` or `DELETE` names anything but the two draft tables; save locks the city `FOR UPDATE`, validity asked before it; a read takes one snapshot (one statement or one repeatable-read transaction) and no lock; a timeout becomes 503 with rollback; a failed problem statement in a read keeps the rest; no value in the SQL text | touch `district.version`; read draft and live outlines in two snapshots; concatenate a value |
| 12 | `GEO/infrastructure/migrations.spec.ts` | AC-03 (text only) | `0007_boundary_draft`: exactly the two `CREATE TABLE`, no `DROP`, `DELETE`, `ALTER`; `idx` 7 and `when`. The `0006` test looks its entry up by name and still checks that it is later than the one before | add an `ALTER` of a present table |
| 13 | new `GEO/app.spec.ts` | AC-NFR-02, AC-NFR-03 | On the real app with fake cases: 150,000 bytes accepted on the path; 262,144 accepted and 262,145 413, also gzip; `PUT .../cities/{id}` with 110,000 bytes 413; without service token, assertion or platform role the answer comes for broken JSON and for headers with a `Content-Length` and no body; `POST` on the path keeps 100 kB | raise the limit for all routes; parse before the guard |
| 14 | `GW/app.spec.ts` | AC-01, AC-NFR-02 | Both routes need a staff session and are passed on as sent; `PUT` without CSRF 403; on the path 150,000 passes, 262,145 413 (also gzip); sign-in and `PUT /admin/cities/{cityId}` 413 above 16 kB with and without a session; large and broken bodies: 403 without CSRF, 401 without session, no upstream body call, also with headers only; the session is asked once | `app.useBodyParser` at 256 kB; match the path by prefix or any method; parse before the session |
| 15 | same | AC-NFR-03 | 100,000 levels of arrays (200 kB): 400, never 500; broken JSON 400; `text/plain` 4xx | remove the catch around writing the body out |

### Contract

`api.yaml` 0.25.0 first, then `check:generated` and `pnpm typecheck`. In `services/api-gateway/test/contract/consumer.spec.ts` add interactions: `GET` 200 with draft and one problem; `GET` 200 without `draft` and without `problems`; `PUT` 200; `PUT` 400 with `SELF_INTERSECTION`, `districtId`, `place`; `PUT` 409 `VERSION_CONFLICT`. Their states go to `services/geo-service/test/contract/provider.spec.ts` with a fake boundary case in `createGeoApp`. No front end calls the path, so their pacts stay unchanged.

Deliberate break: rename `savedByMe` or drop `place` in `geo-service`; provider verification must fail.

## 3. API tests

New `API/boundary-drafts.spec.ts` and `API/boundary-problems.spec.ts` (two files for size), each `mode: 'serial'`, both added to `CHANGE_CATALOG` in `tests/api/playwright.config.ts` because they add cities.

**Fixture**, new `API/fixtures/boundary-city.ts`:
- `boundaryCity(shapes)`: inserts by SQL, through `inGeo`, a city with its own random ID, the given districts built with `place`/`box` of `fixtures/map-update.ts`, and one release. The city boundary is their union. Never `fixtures/own-city.ts`, whose districts overlap fully.
- `close()`: deletes the draft rows **of its own city IDs only**, then disables its cities (a city cannot be deleted). No other delete, no `NOT IN`, no delete without an ID list.
- A second platform admin and an executor, controller and portal admin are made by the file with the present staff fixtures.

Areas are compared within 1% (`place` is spherical, `geography` is not; the difference is about 0.3%), places within 0.000001 degrees.

| # | File, criterion | What it holds | Deliberate break |
|---|---|---|---|
| A1 | drafts, AC-01 | C, disabled, not open, no source: 200 for `GET` and `PUT`; no map 409 `map`; unknown 404 (`PUT` with a well-formed body); other roles 403, guest and resident 401, also for the unknown ID; no CSRF header 403. Matrix: both rows (`GET` 200, `PUT {}` 400) | serve only enabled cities; 404 before the role |
| A2 | problems, AC-02 | As the criterion, `expectSchema('BoundaryDraft')`, exact set of districts, orientation of both rings | simplify the outline; leave PostGIS orientation |
| A3 | drafts, AC-03 | As the criterion. Compare `liveRows`, `geo_audit_log`, public city and district answers and one search before and after; PL2 answer holds no account ID or name; `version` 2, East only | merge instead of replace; write `district.manually_edited_at` |
| A4 | drafts, AC-04 | Bow-tie plus hole outside; ring touching at a point; `version` and `draft` unchanged after both | `ST_MakeValid`; save the right district |
| A5 | drafts, AC-05 | Unknown, hidden, foreign district; one `Polygon` case; all 400 with the stated entries, nothing saved | drop the city or status condition |
| A6 | problems, AC-06 | Own city West, East, North: each draft of the criterion; shared sides give none | no 100 m² threshold; overlap per pair without splitting into parts; count lines and points |
| A7 | problems, AC-07 | (a) to (e) | baseline without the outer edge; `published` true by mere intersection |
| A8 | drafts, AC-08 | The whole sequence; "equal" sent from the outline of `GET`, rotated, reversed, with one more point on a side; two first saves by `Promise.all` on a new city: one 200, one 409 | `ST_Equals` replaced by comparing text; delete the version row on discard |
| A9 | drafts, AC-09 | Own city per change: added, hidden, renamed, outline by SQL with a new release; (a), (b), then the change undone gives `CURRENT`. (c) on a `mapCity()`: the command publishes the same districts with one more building, `base` unchanged, both saves 200 | fingerprint = release ID; leave names out; non-canonical point order |
| A10 | drafts, AC-NFR-01 | 10 districts, 1,000 positions each, **each moved by some metres**: collinear points alone count as equal and would be dropped. Assert body over 200,000 and at most 262,144 bytes, `PUT` and `GET` 200 with `problems` | join all pairs without a bounding box may not turn it red: see section 6 |
| A11 | drafts, AC-NFR-02 | Through the gateway: a valid save padded with spaces to 150,000 bytes 200; 262,145 413, also gzip; sign-in above 16 kB 413; large body on the path without session 401 | limit left at 16 kB on the path |
| A12 | drafts, AC-NFR-03 | 100,000 levels, no JSON content type, broken JSON: 4xx; city row held with `holding()` of `fixtures/waiting-city.ts`: save 503 `SERVICE_UNAVAILABLE`, `GET` 200, after `letGo` version unchanged | no statement limit or lock on the save |
| A13 | drafts, AC-NFR-03 (last in the file) | `geo-service.log` and `api-gateway.log` hold none of the distinctive 7-decimal coordinates sent by this file, in refused and accepted bodies | log the request body on a 400 |

## 4. Present tests that change

| File | Change | Why it is not weakening |
|---|---|---|
| `GEO/infrastructure/migrations.spec.ts`, `0006` test | Looks the entry up by name | A later migration exists; the order check stays |
| `tools/osm-import/test/import.spec.ts` | Both tables in the `TRUNCATE` list | Integration test, type-checked only, **not run** |
| `GEO` and contract specs that call `createGeoApp` | One more fake case in the options | Fixture only |
| `API/permissions/matrix.ts` | Two rows | `completeness.spec.ts` demands them |
| `tests/api/playwright.config.ts` | Two files in `CHANGE_CATALOG` | Additive |

`GW/app.spec.ts` "AC-62 ... served as documented" picks up both routes from `api.yaml`, with no body on `PUT`: it must stay green unchanged. Any other red test is a finding.

## 5. Risk gaps

| Gap | Tests | Gap | Tests |
|---|---|---|---|
| G-1 | unit 6; A8 | G-8 | unit 11; A3 |
| G-2 | unit 7; A9 | G-9 | unit 7; A9 |
| G-3 | unit 4, 8; A6, A7 | G-10 | A8 |
| G-4 | unit 6; A3 | G-11 | contract; `typecheck` |
| G-5 | units 1, 2, 15; A4, A5, A12 | G-12 | unit 12 |
| G-6 | units 8, 11; A10, A12 | G-13 | units 10, 14; A1, matrix |
| G-7 | units 13, 14; A11 | | |

## 6. What stays unproven

From `spec.md` 5.6 and O-1:
- **Cost on the shapes of real cities and database memory under a hostile shape (O-1).** A10 uses simple generated shapes and shows only that those finish. A city whose checks take more than 2 s would get 503 on a save and a `GET` without `problems`.
- A draft through a real backup and restore.
- The migration on a filled old database.
- Going back to the older version and forward again.
- True races: A8 sends two saves at once but cannot force them to overlap; a publication between two statements of a read is shown only by unit 11.

Also: the routes as 12c-2 and 12c-3 will use them (no page), the update order of the services, `env:start`.

### Criteria that tests cannot fully prove as written

None needs a change. These are proven only in part:
1. **AC-NFR-03, a computation of problems that does not finish during `GET`:** fakes only (units 8, 11); no allowed test makes PostGIS slow for one statement. The save 503 also has A12 with a held row, not a slow check.
2. **AC-08, "two first saves run at once":** the result is asserted, the overlap is not guaranteed.
3. **AC-NFR-01, "limits are not raised":** no test asserts the values; the reviewer checks that `pools.ts` and `admin-database.ts` limits are unchanged in the diff.
4. **AC-09, "nothing deletes or changes the draft by itself":** shown for the changes made in A9 only; the import integration tests are not run.

## 7. Test data and environment

Local disposable stack only (`*_api` databases), Docker with PostGIS and `msrp-tippecanoe` (A9 runs the import command with the Overpass stand-in). No new setting, credential or stub. Own cities only; section 3 states what is deleted.

## 8. Commands and regression scope

`caffeinate -u -i -s`, mains power, `pnpm infra:up`, `pnpm dev` stopped before an API run.

**During the build, affected only:**

```bash
pnpm --filter geo-service test:unit
pnpm --filter api-gateway test:unit
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm turbo run typecheck
pnpm test:contract
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup boundary-drafts boundary-problems
```

Plus, as affected API files: `permissions`, `admin-cities`, `new-city`, `map-update`, `cookies-csrf` and `gateway-bypass` (body parsing and CSRF order in the gateway), in their projects.

**Full gate, once before acceptance:** `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole, which also proves the project order, the matrix and `log-scan`). A run with skipped tests is not a pass. Name as not run: `test:integration`, `test:system`, `test:storybook`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Specialist passes** (`risk.md` 2), by reading: security, performance.

## 9. Counts

- Primary layer per criterion (12): api 9 (AC-01, 02, 03, 04, 06, 07, 08, 09, NFR-01), unit 3 (AC-05, NFR-02, NFR-03); contract, integration, storybook, e2e, acceptance-only 0.
- New, about: 15 unit entries (5 new spec files, 3 extended), 5 pact interactions, 13 API tests in 2 new files, 2 matrix rows.
- Acceptance check: `ui` 0, `automated` 12.
- **E2E budget: 0.** Nothing for the Playwright agents.
