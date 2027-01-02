# Test plan: stage3-edited-borders (slice 12c-3a)

Base: `main` with 12c-2c. Inputs: `spec.md`, `acceptance-criteria.md` (10, locked), `risk.md` (standard). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run** (`tools/osm-import` import specs are integration), no browser tester, no CI. E2E budget 0. Nothing was run for this plan. Development runs at the same time, so names of new functions, fields and files may differ.

Short paths: `GEO` = `services/geo-service/src`, `IMP` = `GEO/map-import`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. C, West, East, "East is kept", update, command and release of borders are as in the criteria.

**Titles.** New titles start with `stage3-edited-borders AC-NN` and the requirement IDs, and say in brackets which part they prove: `(statements only)`, `(the stand-in map)`, `(the model only)`.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different thing.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | A district that OpenStreetMap dropped stays, with its houses | api (A1); unit (U1) | Only PostGIS matches and merges; the request text is not seen by the stand-in | new `API/kept-districts.spec.ts`; new `IMP/overpass.spec.ts` | automated |
| AC-02 | Renamed and moved: kept, and named in the report | api (A2); contract (C1) | Report and publication are the server's; the field is a contract | `kept-districts.spec.ts`; contract specs | automated |
| AC-03 | Wholly in both; new ID and name beside it | api (A3); unit (U2) | Shares and ties are SQL; the order of statements is code | `kept-districts.spec.ts`; new `IMP/stage.spec.ts` | automated |
| AC-04 | Two districts without a mark: a house stays | api (A4) | Only the database has the tie | `kept-districts.spec.ts` | automated |
| AC-05 | No districts, name taken, emptied | api (A5); storybook (S2) | Refusals before a report; the sentence is page | `kept-districts.spec.ts`; new `AP/map-edited.stories.tsx` | automated |
| AC-06 | Release of borders: out of date, renewal, move of a download | api (A6, A7); unit (U3) | Only real queries pick a release; each reader is code | new `API/kept-renewal.spec.ts`; `IMP/command.spec.ts`, `migrations.spec.ts` | automated |
| AC-07 | The list of kept districts | storybook (S1); contract (C1); unit (H1) | Page states and texts | `map-edited.stories.tsx`; `scripts/help.spec.mjs` | automated |
| AC-08 | A late answer after somebody else signed in | storybook (W1 to W6); unit (U4) | The sequence lives in the page; the owner mark is data | new `AP/boundary-owner.stories.tsx`; `AP/session.spec.ts` | automated |
| AC-NFR-01 | Additive migration, readers, same requests | unit (U5, U1, U3); api (present) | Text and request list | `GEO/infrastructure/migrations.spec.ts` | automated |
| AC-NFR-02 | 360 px, languages, help | storybook (S3); unit (H2, H3) | The runner checks axe and width; help is a file | `map-edited.stories.tsx`; `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | automated |

**Placement rules applied:** matching, assignment, refusals and release choice need the database, so API; request text, statement order, reader list and owner mark in unit; shape of the answer in contract; what an admin sees in Storybook.

## 2. Unit tests

| # | File and cases | Arrangement that must be shown | Deliberate break (must turn red) |
|---|---|---|---|
| U1 | `IMP/overpass.spec.ts` (new). AC-01, NFR-01: with no kept district the list of layer names and queries is exactly today's; with two kept borders (one of two parts) one more layer each, named by district ID. The query has the city's area, `[building]`, the outer ring of every part in latitude-longitude order, and none of the signs of the other layers | The expected four-plus-per-district list is written out, not built by the code under test | ask for the border without the city's area; longitude first; ask for a city without kept districts |
| U2 | `IMP/stage.spec.ts` (new, fake database as `job.spec.ts`). AC-03: live objects are matched before districts are assigned, and districts before titles | All three statements are found (no -1 in the order) | assign before matching; title before assigning |
| U3 | `IMP/command.spec.ts`. AC-06: a release that names another reads the folder marked with that one; the new mark names the new release. NFR-01: one that names none reads its own; saved data without the kept layer is still used, with it the layer's buildings are imported once. `IMP/panel-cities.spec.ts`: a city whose data release differs is renewed, and the publication is decided on the newest release | Newest ID and data ID differ in the arrangement | read the mark by the own ID; require the kept layer; one ID for both purposes |
| U4 | `AP/session.spec.ts`. AC-08, the owner mark only: stale after another person is claimed, after sign-out, and from a `signed-in` message before `getMe` has answered; still good when the same person signs in again | The mark is good before each change | take the mark from `claim` only |
| U5 | `migrations.spec.ts`. NFR-01: `0008` is exactly one `ALTER TABLE map_release ADD COLUMN data_release_id uuid`, last in the journal after `0007`. AC-06: the sources of `GEO` (no specs) that name `data_release_id` are only those of the three readers (saved data of command, renewal, move of a download) | Exact statement list, not a search for words | add a default or backfill; use the column in tiles, facts or publication |

### Text and help checks

| # | File | Change | Deliberate break |
|---|---|---|---|
| H1 | `scripts/help.spec.mjs` | The four `admin.mapUpdate.edited.*` texts and `DISTRICT_NAME_TAKEN` equal the table of spec 8.4, both languages | swap two texts |
| H2 | same, the article about the map | Expected blocks get the section of spec 8.5 after "The report" (the present test compares all blocks, so it must change) | section in one language, or elsewhere |
| H3 | `packages/ui/src/help/articles.spec.ts`, names in bold of `map-update` | Adds the name of the boundaries page | bold text differs from the interface |

## 3. Contract tests

**C1.** `apps/admin-panel/test/contract/consumer.spec.ts` and `services/geo-service/test/contract/provider.spec.ts`: one report with a kept district carrying `edited` (`isGone`, `otherName`, `otherBoundary`), one failed update `DISTRICT_NAME_TAKEN` with names. The present report cases, which have no `edited`, stay unchanged and stand for a stored older report. Break: the server sends `edited` under another name.

## 4. API tests

Two new files, because updates run one at a time on the platform and the renewal command takes every outdated city. In `playwright.config.ts`: projects `kept-districts` (after `new-city-versions`) and `kept-renewal` (after it), both `fullyParallel: false`, both in `testIgnore` of `api`; `log-scan` depends on the last. Cities from `mapCity()` unless said. Requests are read through an own-city filter on `[relation, West, East, ids added by the file]`.

| # | Criterion | Case and control | Deliberate break (P1) |
|---|---|---|---|
| A1 | AC-01 | Publish C, keep East (also set its `osm_id` to null: the case without OSM ID). Stand-in: `withoutEast`, East's houses only under `buildings[city.relation]`. Update, publish: the facts of AC-01, object IDs compared one by one, `ST_Covers` of the city boundary. Exactly one `buildings` request of the city relation. `city.command(true)` on the same data, then an update: `upToDate`. Also: East's houses answered by both requests give no double objects | no added row (East disappears); no kept request (`DISTRICT_EMPTIED`); match only rows with an OSM ID |
| A2 | AC-02 | East kept and widened to 350 m. OSM renames East and moves both borders: `edited` of East, marks of West, `editedDistricts` 1; after publishing, East's row is unchanged and created, hidden and changed rows equal the report (as the present AC-03 test counts). Then the same data with only East different again: `upToDate` and East still named. The publication comes first, because widening alone moves a street segment | - |
| A3 | AC-03 | First publish with the OSM border at 250 m, with a house at x=210 (stored West), those at x=280 (stored East) and two houses of one address. Then keep East and set its border to 200..800, OSM back to 400 plus a new house wholly in the strip, and two houses partly in both (more West, more East). **The kept district must be the one with the larger ID**, so that "smaller ID" fails every time: mirror the geometry (x to 800 - x) when West has it. Assert each district, the titles of one address by district, a hidden house of the strip returning where it was, state `PUBLISHED`. Then OSM has East only with new ID and name (`buildings[newId]` = East's houses): listed `NEW`, East kept, no house of East moved or hidden | smaller ID first; current district not used; kept preference missing; match live objects after assignment; overlap matching takes the kept district |
| A4 | AC-04 | No mark. Publish so that the house is covered by one district only, the one with the larger ID (choose the geometry after reading the IDs). Publish the overlap, then update the same data: house there, all change figures 0. Control: the house is wholly in both (`ST_Covers`) | - (P2) |
| A5 | AC-05 | East kept. (a) districts whose outer way has two points, so that they pass reading and build no area (an empty list is refused earlier and proves nothing of G-1); `buildings` still names both IDs. (b) West renamed to East's Ukrainian name, East renamed. (c) `buildings[East]` empty and none for the city relation. Each: `FAILED`, code, East's name for (b) and (c), no report, `liveRows`, staged rows and releases unchanged. Command for (a), (b): exit 1 with the sentence | count kept rows as districts of OSM; no name check (report `READY`); skip `emptied` for kept districts |
| A6 | AC-06 | A city added in the panel (`newMapCity`, `publishMap`, `untilSaved`), East kept and widened. Start an update: `READY` (control). Insert a release of borders: read says `OUT_OF_DATE`. `age`, assert `outdatedIds` is this city only, `renew()`: no request to the stand-in, search 200, East's border, new release with `update_id`, `data_date` as before and empty `data_release_id`, mark names it. A second round of borders release and renewal | mark compared with the own ID (search 503); one ID also used as "decided on" (city not renewed); report staleness by data ID |
| A7 | AC-06, move | After A6's publication has been moved: insert a release of borders, make a copy of the saved folder with one extra marker file and a mark naming the **data** release, outside `MAP_UPDATES`, then rename it into it under a new UUID (a half-written folder would be removed by the import process). Wait until the folder is gone; the marker is in the saved folder | newest own ID in the queue query: folder removed, marker absent |

`afterAll`: `unage`, cancel reports, `closeAll` / `close()`. Only named folders are removed.

**New helpers**, in new `API/fixtures/kept-district.ts`: `keep(cityId, districtId, box?)` (sets `manually_edited_at`, and the border when given); `releaseOfBorders(cityId)` (copies the newest row: new ID and time, `data_release_id` = its `data_release_id`, else its `id`); the own-city request filter; the mirrored geometry of A3 and A4. The stand-in needs **no change** while the new query holds `area(<city>)` and `[building]` (U1): it then answers `buildings[city.relation]`. Every district ID that is served must be a key of `buildings`, also empty, or the stand-in answers 400. No test reaches the public server: `mapCity` and `renew` refuse any host but `127.0.0.1`.

## 5. Storybook

New `AP/map-edited.stories.tsx` with `fakeMap` of `map-update-story-kit.tsx`.

| # | Criteria | Story and assertions | Deliberate break |
|---|---|---|---|
| S1 | AC-07 | Four kept districts (two with one English name), ready, "up to date" and published: one list under the count, five lines in order, texts of the story's language, "uk / en" in the name line. Older report: count, no list. Count 0: no list | key by name; one line per district; list only when ready |
| S2 | AC-05 | `DISTRICT_NAME_TAKEN` with the district's name | missing `{{districts}}` |
| S3 | AC-NFR-02 | 360 px, 60-character names: `list` with its accessible name or heading, `scrollWidth` at most 360, axe | names that do not wrap |

New `AP/boundary-owner.stories.tsx`, the whole panel as `boundary-work.stories.tsx`. A's session ends by `queryClient.setQueryData(['staff','me'], null)` and B signs in through the form, as in its `ended` story. Answers are `held`. Each story first asserts that the answer is still held and that B's work (where given) is there, then releases it and asserts: request counts unchanged, `boundaryWorks.read` is the same object, no notice and no alert.

| # | Story (AC-08, P1) | Deliberate break |
|---|---|---|
| W1 | Save answers 200; B signed in on the tab, no work | keep the result of the save unchecked |
| W2 | Save answers 409; another tab said `signed-in` and `getMe` is held | read again or send again after 409 |
| W3 | Save 409 at once, the reading is held; B signs in with own work | check only after the save, not after the reading |
| W4 | "Open the saved draft", reading held; B signs in with own work | `keep(begin(...))` unchecked |
| W5 | Discard answers 200, and again 409; B with own work | `works.drop` or the reading unchecked |
| W6 | Control: A signs in again, then the 409 arrives: compared and sent once more as today | treat every new sign-in as another person |

W6 also shows that the wait used by W1 to W5 is long enough to see a further request. The developer must run the breaks of W3 and W4: a reading that the sign-in has cancelled may never deliver, and then the story passes without the check. If it does not turn red, move the sequence out of the hook and prove it in a unit test with held promises.

## 6. Risk gaps

| Gap | Tests | Gap | Tests |
|---|---|---|---|
| G-1 | A5(a), A1 | G-6 | U4; W1 to W6 |
| G-2 | U2; A3, A4 | G-7 | C1; S1 |
| G-3 | U3, U5; A6, A7 | G-8 | H2 (help text only) |
| G-4 | A5(b); C1; S2 | G-9 | none: read; `MAP_DATA_VERSION` unchanged |
| G-5 | (a) U1, A5(c); (b) A3 second part; (c) present renewal rule, section 8 | G-10 | U5; `ROLLBACK.md` read |

## 7. Regression, data and gate

**Must pass unchanged:** `API/map-update`, `map-publish`, `new-city-map`, `new-city-versions`, `boundary-drafts`, `boundary-problems`; `IMP/job.spec.ts` (it expects exactly two object-matching statements: move the call, do not repeat it), `download`, `saved-data`, `import-city`, `publication`, `supervisor` specs; present boundary and map-update stories; present contract cases. `command.spec.ts` and `panel-cities.spec.ts` may add only new fields to their fixtures. Only H2 and H3 change present expected values.

Local disposable stack. No new setting, credential or flag. `caffeinate -u -i -s`, mains power, `pnpm dev` stopped before an API run.

**During the build, affected only:**

```bash
pnpm --filter geo-service test:unit && pnpm --filter admin-panel test:unit
pnpm --filter @msrp/ui test:unit && pnpm --filter @msrp/i18n test:unit && node --test scripts/*.spec.mjs
pnpm test:contract
pnpm --filter @msrp/ui test:storybook map boundary
pnpm --filter api-tests test:api --project=setup --project=kept-districts --no-deps
```

**Gate, once before acceptance** (contract, persistence and shared texts change): `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole), `pnpm test:storybook` (whole). A run with skipped tests is not a pass. Named as not run: `test:integration` (with the import specs of `tools/osm-import`, backup and restore), `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 8. What stays unproven

- That the real Overpass server answers the new request as meant: the stand-in ignores the polygon and the city's area, so "outside the city's boundary" (O-5) is proven by the query text only.
- Real OpenStreetMap shapes, shares that tie without one district covering the object, time and size for Kyiv.
- A merge where a disappearing neighbour leaves objects hidden beside a kept border (G-5c), and a tie where the present district is gone and several others cover the object.
- The seed and the console list of the command (no criterion; the seed has no test of the allowed kinds).
- Migration of a filled database, restore, going back.
- Two real people on one browser with a real slow network.

## SPEC-ISSUE

None blocks the build. The criteria are not edited.

1. **AC-08, last sentence.** "When A signs in again, A's work is there" can hold only if nobody else became known on the tab in between: `claim` of B removes A's work (12c-2b), and spec 4.7 keeps that for the same person only. Tests read it so (W6, U4).
2. **AC-01, "Observed by: unit"** for a kept district without an OSM ID: a unit test cannot run the matching SQL, so A1 proves it.

## 9. Counts

- Primary layer per criterion (10): api 6 (AC-01 to 06), storybook 3 (AC-07, 08, NFR-02), unit 1 (NFR-01); contract, integration, e2e, acceptance-only 0.
- Test entries: unit 5 (U1 to U5) and 3 text checks (H1 to H3); contract 1 (C1); API 7 (A1 to A7); Storybook 9 (S1 to S3, W1 to W6).
- Acceptance check: `ui` 0, `automated` 10.
- **E2E budget: 0.**
