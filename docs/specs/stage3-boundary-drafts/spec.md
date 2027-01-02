# Specification: stage3-boundary-drafts (slice 12c-1)

Stage 3, "Boundary drafts; the server refuses self-intersecting ones and finds gaps and overlaps" (ADM-03, ADM-11). Base: `main` at `df2c3ea` with the working tree, which holds the accepted, uncommitted slice 12b-2e. Sources: `reviews/reconcile.stage3-boundary-drafts.md` (decisions D-1 to D-10, which win over both analyses), `reviews/ba-business.stage3-boundary-drafts.md`, `reviews/ba-technical.stage3-boundary-drafts.md`, [risk.md](risk.md) (gaps G-1 to G-13), `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: standard.

`GEO` is `services/geo-service/src`, `GW` is `services/api-gateway/src`. The **published outlines** of a city are the outlines of its shown (`ACTIVE`) districts. A **draft** holds other outlines for some of them. The **effective map** is the published outlines with those of the draft in their place. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin can keep unfinished changes to district boundaries on the server without changing anything that residents or staff see. The server refuses shapes that are not proper areas and shows where districts overlap or leave a place without a district. This is the server part of the boundary editor: 12c-2 draws and 12c-3 publishes.

## 2. Scope

**In scope:** reading, saving and discarding one draft per city; refusals of improper input; overlaps and gaps; versions and the out-of-date state; contracts, gateway routes and body limit; one additive migration; documents.

**Out of scope:** any page, interface text or help article (D-3); drawing and keyboard use (12c-2); objects that change district, publication, the edited mark, the audit log entry (12c-3); adding, renaming and removing districts (12c-4); a separately edited city boundary (D-2); objects (12d). No new service, database, dependency, setting or event.

## 3. Decisions

"go with your recommendations for 12c-1", 2027-01-01, as recorded in the reconciliation.

| ID | Decision | Here |
|---|---|---|
| D-01 | (D-1) A draft changes the outlines of existing, shown districts only. Adding, renaming and removing districts is slice 12c-4 | 4.3, 9.5 |
| D-02 | (D-2) The boundary of a city stays the union of its districts and is not edited by itself | 4.6, 9.1 |
| D-03 | (D-3) Server and contract only: no page, text or help. Released together with 12c-2 and 12c-3 | 2 |
| D-04 | (D-4) One draft per city, shared by all platform admins, with the changed districts only. It has a version; a save or discard based on an older one is refused. It does not expire, is in backups, and keeps who saved it last and when | 4.2, 4.7, 5 |
| D-05 | (D-5) Overlaps and gaps are shown and never prevent saving. Overlap: a place in two districts. Gap: a place in no district that the published map covers, or that is enclosed. Those already on the published map are marked. Below 100 m² they are not listed | 4.6 |
| D-06 | (D-6) A draft and a map update do not block each other. The draft is out of date only when a shown district was added, hidden, renamed or given another outline since; then it can be read or discarded, not saved. Never deleted by itself | 4.8 |
| D-07 | (D-7) Every city with a published map: open, disabled, not open yet, also without a source. Platform admins only | 4.1 |
| D-08 | (D-8) Saving and discarding write no log entry; the publication in 12c-3 writes one | 4.9, 9.1 |
| D-09 | (D-9) Refused, all or nothing, never repaired: self-intersection with district, reason and place (first fault of each district), any other improper area, unknown or hidden districts, the same district twice, more than 10,000 points, 256 kB or 100 districts. The body limit is raised for this address only, in the gateway and in `geo-service` | 4.4, 4.5, 5.3 |
| D-10 | (D-10) An outline equal to the published one leaves the draft; an empty draft does not exist any more | 4.3 |

## 4. Functional behaviour

### 4.1. Routes and access

`GET` and `PUT /api/v1/admin/cities/{cityId}/boundary-draft`. There is no `DELETE`: discarding is a `PUT` with an empty list. Answers carry `Cache-Control: no-store`.

| Caller | GET | PUT |
|---|---|---|
| `PLATFORM_ADMIN` | 200 | 200 |
| Executor, controller, portal admin | 403 `FORBIDDEN` | 403 `FORBIDDEN` |
| No staff session, also a resident | 401 `UNAUTHENTICATED` | 401 `UNAUTHENTICATED` |
| Without allowed `Origin` and `x-msrp-csrf: 1` | not needed | 403 `CSRF_REJECTED` |

A refusal of access tells nothing about the city: it is the same for an unknown one. For a platform admin an unknown city is 404 `NOT_FOUND`, a `cityId` that is no UUID is 400, and a city without a published map (no release) is 409 `CONFLICT` with `errors: [{ field: "map", reason: "REQUIRED" }]`. Every city with a map is served: open, disabled, not open yet, with or without a source.

### 4.2. Reading: the answer (`BoundaryDraft`)

`GET` and a successful `PUT` answer the same shape.

| Field | Content |
|---|---|
| `cityId` | The city |
| `version` | Integer, 0 when no draft was ever saved. It belongs to the city, grows by 1 with every change of its draft, a discard included, and never starts again |
| `base` | 64 hexadecimal characters: a fingerprint of the published districts now (4.8) |
| `state` | `NONE` (no draft), `CURRENT`, `OUT_OF_DATE` |
| `districts` | Every shown district: `districtId`, `name` (`uk`, `en`), `outline` (the published one), ordered by `districtId` |
| `draft` | Only when there is one: `savedAt`, `savedByMe`, `districts` (the changed ones: `districtId`, `name`, `outline`). It also lists a district that is hidden by now |
| `problems` | `total` and `items` (4.6). **Absent means not checked**, never "none". Checked and none: `total: 0`, `items: []` |

- An `outline` is `{ "type": "MultiPolygon", "coordinates": [...] }` with `[longitude, latitude]` in WGS 84, at most 7 decimals. Holes and several parts are kept. Answers give exterior rings counter-clockwise and holes clockwise (RFC 7946); the published shapes are not simplified, snapped or repaired, and points that two districts share stay identical.
- The city boundary is not a field: it is the outer edge of the districts (D-02).
- `savedByMe` is the only thing told about a person, as `startedByMe` on "Map update". The account ID is stored and never returned; no name is stored.
- Published outlines, draft, version and `base` come from **one snapshot** of the database. A publication between two statements must not give new outlines with an old state.
- `problems` is absent in three cases: the state is `OUT_OF_DATE`; the answer is to a `PUT` with an empty list; in a `GET`, the computation did not finish within the limits. In the last case the rest of the answer is still given with 200, so that the draft can be discarded.
- Size: no paging. At most 100 districts (the import's limit); for a city as large as Kyiv the published outlines are about 160 kB, a draft is bounded by the request limit, and `items` holds at most 100 entries.

### 4.3. Saving and discarding

Body of `PUT`, with exactly these fields, all required:

```json
{ "version": 0, "base": "<64 hex>", "districts": [ { "districtId": "<uuid>", "outline": { "type": "MultiPolygon", "coordinates": [] } } ] }
```

- **`PUT` replaces the whole draft** (G-4). A district that is not listed is no longer in the draft. The limits of 4.5 therefore bound the whole draft.
- **Discard:** `districts: []`. `base` must be well formed and is not compared. It works on an out-of-date draft.
- **Reset of one district:** leave it out, or send its published outline.
- **Rounding:** every coordinate is rounded to 7 decimals before any check; the rounded numbers are checked, stored and answered. The orientation of rings in a request is free.
- **Equal to published (D-10):** a listed outline that covers the same area as the published outline **as `GET` gives it** (rounded the same way) is dropped. Point order, start of a ring, orientation and an extra point exactly on a side do not make it different. When nothing is left, the city has no draft.
- **Nothing changed:** when the resulting draft has the same districts with the same stored points as the present one (also: no draft and an empty result), nothing is written: `version`, `savedAt` and the saver stay. The answer is 200.
- Otherwise the draft is replaced or removed, `version` grows by 1, and `savedAt` (from `Clock`) and the saver are set.
- All or nothing: any refusal leaves the draft and its version as they were.

### 4.4. Order of checks

1. Access (4.1) and size (4.5); in the gateway CSRF, then session, then size.
2. Structure of the body and limits (4.5): 400. All wrong entries are named.
3. City: 404. Map: 409.
4. `version` is not the present one: 409 `VERSION_CONFLICT`, also when the content is the same.
5. Empty list: discard.
6. The stored draft is out of date: 409 `CONFLICT`, `[{ field: "draft", reason: "INVALID" }]`.
7. `base` is not the present fingerprint: 409 `CONFLICT`, `[{ field: "base", reason: "INVALID" }]`.
8. Unknown or hidden districts and improper areas, together: 400, naming every wrong district.
9. Equal outlines dropped, then written.

A database or a check that does not finish within the limits is 503 `SERVICE_UNAVAILABLE`, and nothing is saved.

### 4.5. Refusals

All 400 have `code: VALIDATION_FAILED`. `<i>` is the index in `districts`.

| Fault | `errors` entry |
|---|---|
| Not JSON, not an object, unknown top field | none; `detail` says what is needed |
| `version`, `base` or `districts` missing | `field` of that name, `REQUIRED` |
| Wrong type or form of them (`version` is an integer 0 to 2147483646) | that field, `INVALID` |
| More than 100 entries | `districts`, `TOO_LONG`, and nothing else |
| More than 10,000 positions in all rings of all entries, closing positions included | `districts.points`, `TOO_LONG`, and nothing else |
| Entry not an object, unknown field in it | `districts.<i>`, `INVALID` |
| `districtId` missing or no UUID | `districts.<i>.districtId`, `REQUIRED` or `INVALID` |
| The same district again, in any letter case | `districts.<i>.districtId` of the later one, `INVALID`, with `districtId` |
| Unknown district, hidden one, one of another city | `districts.<i>.districtId`, `INVALID`, with `districtId` |
| `outline` missing | `districts.<i>.outline`, `REQUIRED`, with `districtId` |
| Another `type` (also `Polygon`), another member (`crs`, `bbox`), wrong nesting, empty array, a position that is not exactly two finite numbers, longitude outside -180 to 180 or latitude outside -90 to 90, a ring with under 4 positions, not closed, or with under 3 different positions after rounding | `districts.<i>.outline`, `INVALID`, with `districtId`. A ring is never closed for the admin |
| A boundary that crosses or touches itself, parts that cross or share a side | `districts.<i>.outline`, `SELF_INTERSECTION`, with `districtId` and `place` |
| Any other shape that PostGIS does not accept as valid (a hole outside its area, nested parts, repeated rings) | `districts.<i>.outline`, `INVALID`, with `districtId` and `place` |

- **Only the first fault** of a district is named, and one entry per wrong district.
- `SELF_INTERSECTION` is a new `FieldReason`. `FieldError` gets the optional fields `districtId` (UUID) and `place` (`[longitude, latitude]`, 7 decimals).
- The reason `SELF_INTERSECTION` stands for the database reasons "Self-intersection" and "Ring Self-intersection"; every other one is `INVALID`.
- A body above 262,144 bytes (counted after decompression) is 413 `VALIDATION_FAILED`.
- No input, however malformed or deeply nested, may end in a 500 or 502. In particular the gateway, which writes the body out again, must answer 400 to a body that it cannot write.
- **Older front ends:** they never call these routes, so they never receive the new reason or fields. The field text function already shows a general text for a reason it does not know. `errors` entries of other routes do not change.

### 4.6. Overlaps and gaps

Computed when read, from the effective map (4.2 outlines, same rounding). Nothing is stored. The baseline of gaps is the published outlines now. They never prevent saving.

- **Overlap:** an area that lies in two districts. Listed per pair and per connected part. A place in three districts gives one entry for each of the three pairs. A district inside another is an overlap of the inner area.
- **Gap:** an area in no district of the effective map that either lies in a district on the published map, or is enclosed by districts of the effective map. Listed per connected part.
- Moving the outer edge inwards gives a gap; moving it outwards is not reported. Other cities are not compared. Water and parks have no rule.
- Only areas count: a shared side or point gives nothing.
- A part whose area (`geography`, square metres) is **under 100 m²** is not listed and not counted.
- Each entry: `kind` (`OVERLAP`, `GAP`), `districtIds` (ordered; for an overlap the two; for a gap the shown districts whose effective or published outline lies within 0.0000001 degrees of it), `areaM2` (rounded to a whole number), `published`, `outline`.
- **`published: true`** when the part of the entry that the published map does not already have, as an overlap of the same pair or as a gap, is under 100 m². So an enclosed place of the published map stays marked when unchanged or made smaller, and loses the mark when the draft enlarges it by 100 m² or more.
- With no draft, the problems are those of the published map, all `published: true`.
- `total` is the number of entries; `items` holds the 100 largest, ordered by area, then `kind`, then `districtIds`.

### 4.7. Two admins

One draft per city, shared. Every `PUT` names the `version` seen. Two first saves with `version: 0` at once: one is saved, the other gets `VERSION_CONFLICT`. Because the version survives a discard and a reset (4.2), a save made before them is never accepted on a newer draft. Any platform admin can replace or discard a colleague's draft.

### 4.8. The map changes under a draft

- `base` is a fingerprint of the shown districts: their IDs, both names and outlines (canonical point order, the rounding of 4.2). Nothing else of a city counts: a release that changes only houses, streets or other objects leaves it the same.
- A save **names what the admin saw** and is refused when that is not the present map (G-2), also a first save. The draft keeps the `base` of its first save; later saves can only succeed while it is still the present one.
- `state` is `OUT_OF_DATE` when the draft's `base` differs from the present one: a shown district was added, hidden, renamed or has another outline. It can be read and discarded, not saved. If the districts become again exactly what they were, it is `CURRENT` again.
- This holds for every way of publishing: the panel, `pnpm map:import`, the renewal of 12b-2d.
- A publication, an update or the command never changes or deletes a draft, and a draft never blocks them or changes a waiting report.
- A publication or an import of the city holds its row; a save then waits at most 2 seconds and gets 503. Reading goes on.

### 4.9. What does not change

A save, a reset and a discard write only the two new tables. `city`, `district` (also `version` and `manually_edited_at`), `geo_object`, `map_release`, `geo_audit_log`, the stored map update, tiles, public answers, search, object windows, complaints and the internal routes are as before. No log entry (D-08). Service logs hold no coordinates and no request body.

## 5. Technical design

### 5.1. Short decision record

- **New tables in `public`**, not `osm_import` (left out of backups) and not columns on `district` (the import rewrites those rows).
- **`PUT` of the whole draft**, not one district per request: a shared side changes two districts, one version covers both.
- **Problems computed when read**: stored ones would go stale with the neighbours.
- **A fingerprint, not the release ID**, marks a draft out of date (D-06).
- **Validity by PostGIS** (`ST_IsValidDetail`), structure in TypeScript; never `ST_MakeValid`.

### 5.2. Data model: migration `0007_boundary_draft`

Journal entry `idx: 7`, `when: 1798675200000`.

```sql
CREATE TABLE boundary_draft (
  city_id uuid PRIMARY KEY REFERENCES city (id),
  version integer NOT NULL CHECK (version > 0),
  -- Empty after a discard. The row stays, so that a version is never used again.
  base text,
  saved_by uuid NOT NULL,
  saved_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE boundary_draft_district (
  city_id uuid NOT NULL REFERENCES boundary_draft (city_id),
  district_id uuid NOT NULL REFERENCES district (id),
  boundary geometry(MultiPolygon, 4326) NOT NULL,
  PRIMARY KEY (city_id, district_id)
);
```

"A draft exists" means district rows exist. The Drizzle schema gets the tables. No present table or row changes. The `TRUNCATE` list of `tools/osm-import/test/import.spec.ts` gets both tables (those integration tests are not run here). `GEO/infrastructure/migrations.spec.ts` looks `0006_new_city` up by name instead of expecting it last, with no other weakening.

### 5.3. Modules

| Where | Change |
|---|---|
| `GEO/domain` | Structure, limits and rounding of the body; version, discard, out-of-date and mapping of database reasons. No framework |
| `GEO/application` | The read and save cases, with `Clock` |
| `GEO/infrastructure` | Store: fingerprint, validity, problems, both tables |
| `GEO/api` | Controller with `AllowStaff('PLATFORM_ADMIN')`; `Cache-Control: no-store` |
| `GEO/app.ts` | 262,144 bytes for `PUT .../boundary-draft` only, and the service token, assertion and role are checked **before** that body is read. Every other route keeps 100 kB and its present parsers |
| `GW/app.ts`, `city-admin.controller.ts` | Both routes in `CITY_ADMIN_ROUTES`. For this `PUT` only: CSRF, then the staff session, then the body with the limit of 262,144 bytes. Every other address keeps 16 kB, with and without a session |
| `tests/api` permission matrix | `GET` (platform only, 200) and `PUT` (platform only, `{}` gives 400) |
| `packages/contracts` | 5.4, first |

Checking the session before the body is possible with a route handler that runs before the general parser; the session is asked once. The gateway does not know roles: a signed-in staff member of another role has the body read by the gateway and gets 403 from `geo-service`, which refuses before reading it. The larger limit must match no other address or method.

**Transactions and locks.**

- The validity of the sent shapes is computed **before** the city row is locked; its result is reported in the order of 4.4.
- A save then locks the row of the city (`FOR UPDATE`), as every change of a city does, reads the map and draft in statements of their own, writes, and computes the problems of the answer **in the same transaction**. If that does not finish, all is rolled back: 503. No advisory lock is taken.
- A `GET` takes no lock and reads one snapshot; its problems are computed from that snapshot's data so that their failure does not lose the rest.
- The present admin pool and limits (2 s a statement, 3 s a transaction) are not raised, so a request ends before the gateway gives up.
- GeoJSON for PostGIS is built from the checked numbers only; all values are query parameters; pairs of districts are joined by bounding box first.

### 5.4. Contracts

`api.yaml` 0.24.0 to 0.25.0, additive: the two operations with responses 200, 400, 401, 403, 404, 409, 502, 503 and for `PUT` 413; schemas `Outline`, `BoundaryDraft`, `BoundaryDraftChange`, `BoundaryProblem`; `FieldReason` gets `SELF_INTERSECTION`; `FieldError` gets optional `districtId` and `place`. `internal.yaml` unchanged. Types are generated, all applications typecheck. Gateway and `geo-service` pacts get the two routes. A contract diff tool may note the new enum value of a response; it is accepted.

### 5.5. Compatibility, backup, going back

- **Update:** run the migration, then `geo-service`, then the gateway. No setting.
- **Backup and restore:** the tables are in `public`, so a backup holds them; a restore brings the drafts back as saved. A draft saved after the backup is lost.
- **Going back:** the older version ignores the tables; a draft stays and may be out of date after going forward.
- **Release:** together with 12c-2 and 12c-3 (D-03).

### 5.6. Tests

Unit, contract and API only.

- **Unit:** structure, limits, rounding, order of checks, version, discard, fingerprint and stale rules, reason mapping, cap of 100, answer without `problems` when the computation fails or the draft is out of date, body limit per path in both apps, migration text, no live table written.
- **Contract:** the two routes between gateway and `geo-service`.
- **API (real PostGIS):** own cities with exact shapes (West and East squares of 400 m; a third district, a hole and small notches where needed), not `fixtures/own-city.ts`, whose districts overlap fully.

**Not provable with these tests:** cost on the shapes of real cities and database memory under a hostile shape (O-1); a draft through a real backup and restore; the migration on a filled old database; going back; true races.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Performance | Save and read at 10,000 points answer 200 within the present admin limits, on simple generated shapes | AC-NFR-01 |
| Security | Larger body for one address and method only; above it 413; elsewhere 16 kB in the gateway | AC-NFR-02 |
| Reliability | No 500 or 502 from any input; an unfinished check saves nothing and never looks like "no problems" | AC-NFR-03 |

## 7. Open items

| ID | Point for the human | Recommendation |
|---|---|---|
| O-1 | The cost of the checks on the real shapes of Kyiv is not proven by any allowed test | Accept it as unproven for this slice, with the API test on generated shapes at the limit of D-9 (AC-NFR-01), and measure in 12j-1. Until then a city whose checks take more than 2 s would get 503 on a save, and `GET` without `problems` |
| O-2 | The name of the second city was asked for and not given; it decides whether 12c-4 is needed for stage 3. Does not block 12c-1 | Name it before 12c-4 is ordered |

## 8. As built

- The rules are in `domain/boundary-request.ts` (the form of a request), `domain/boundary-draft.ts` and `domain/outline.ts`, the cases in `application/boundary-draft.ts`, and all SQL in `infrastructure/postgres-boundary-store.ts`. `geo-service` has no Drizzle schema file, so 5.2 added only the migration `0007_boundary_draft`.
- The gateway makes the signed assertion before it reads the body of a save. An upload that takes more than 60 seconds is answered 401 although the session is good; 12c-2 must not lose unsaved work then.
- The gateway passes very deeply nested bodies on when Node.js can write them, and `geo-service` refuses them with 400. Where it cannot write them, the gateway answers 400 itself.
- The cap of 100 problems is applied after all of them were computed.
- The new `GET` was added to the list of the speed measurements (`tests/perf/speed/reads.ts`). It has not been measured.

**Not proven** by the allowed tests: the cost of the checks on the real outlines of Kyiv (O-1, 12j-1); that the time limits of the database interrupt every computation of PostGIS. Integration tests and speed runs were not run.

## 9. New texts of the requirements and documents

Applied by the build after approval; this specification edits none of these files.

### 9.1. `REQUIREMENTS.md`

**ADM-02**, at the end (D-02):

> The boundary of a city is the outer edge of its districts: it is changed by changing them and is not edited by itself.

**ADM-03**, at the end:

> Any other shape that is not a proper area is refused too, and nothing is repaired. An overlap is a place in two districts. A gap is a place in no district that the published map covers, or that districts enclose. Places under 100 m² are not shown, those already on the published map are marked, and neither overlaps nor gaps prevent saving.

**ADM-10**, at the end (D-08):

> Saving or discarding a draft of boundaries has no entry: nothing that residents or staff see changes. Publishing it is recorded.

**ADM-11**, at the end:

> A city with a published map has one draft, shared by the platform admins, with the changed outlines of its shown districts. It does not expire. When a shown district has since been added, hidden, renamed or given another outline, the draft can be read and discarded but not saved.

### 9.2. `ARCHITECTURE.md`

In "geo-service", the `city` line gets "the boundary is the union of the district boundaries", the `district` line gets `manually_edited_at?`, and two lines follow it:

> - `boundary_draft`: city_id, version, base?, saved_by, saved_at; one row for a city once a draft was saved, kept after a discard so that a version is not used again
> - `boundary_draft_district`: city_id, district_id, boundary; the changed outlines

A paragraph after "Adding a city":

> **Boundary drafts.** A platform admin keeps changed district outlines of a city with a map apart from the live tables; nothing that residents see changes. A save replaces the whole draft and names the version and a fingerprint of the shown districts (IDs, names, outlines) that were seen; a draft made on other districts is out of date and can only be discarded. PostGIS refuses shapes that are not valid, and they are never repaired. Overlaps and gaps are computed when read. The body of this save alone may be 256 kB.

In the table of city routes:

> | GET, PUT | `/admin/cities/{cityId}/boundary-draft` | Read the published outlines, the draft, overlaps and gaps; save or discard the draft |

In "Later slices and stages" remove `/admin/map-drafts`. In the code table the row `VERSION_CONFLICT` adds "or draft of boundaries" to its list.

### 9.3. `ROLLBACK.md`, section 6

> - Drafts of boundaries stay in the database (`boundary_draft`, `boundary_draft_district`). The older version neither reads nor changes them. After going forward a draft can be out of date, if the older version published other districts.

### 9.4. `BACKUP.md`, section 4

Add to the point "Rows of the last map import":

> Drafts of district boundaries are saved.

### 9.5. `SLICES.md`

A new row after 12c-3:

> | 12c-4 | Districts are added, renamed and removed; a city without districts in OpenStreetMap can be added | ADM-01, ADM-02, ADM-04, ADM-06 | todo |

In the paragraph under the table, after "so are 12b-1a and 12b-1b.":

> 12c-1, 12c-2 and 12c-3 are released together; 12c-1 has no page and no help text. 12c-4 follows them and was added on 2027-01-01 (`reviews/reconcile.stage3-boundary-drafts.md`).

### 9.6. Notes for later slices

- **12c-2:** a confirmation before a colleague's draft is discarded; keep unsaved work through a 503; absent `problems` is not "no problems"; moving the outer edge outwards brings no objects.
- **12c-3:** set `manually_edited_at`, write a release, log the publication; a rule for objects in no district; `mergeCity` leaves an edited district that OpenStreetMap dropped out of the city boundary; a waiting report goes out of date; a published gap is a hole in the city from then on.
