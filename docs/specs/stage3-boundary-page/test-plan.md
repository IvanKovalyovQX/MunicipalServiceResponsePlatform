# Test plan: stage3-boundary-page (slice 12c-2a)

Base: `main` at `cf57814` with the updated `SLICES.md`. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (standard). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run** (`test/integration` stays type-correct only), no browser tester, no CI. E2E budget 0. One production build of the panel is read for G-8. Nothing was run for this plan. It is planned from the spec, so function and file names may differ.

Short paths: `GEO` = `services/geo-service/src`, `GW` = `services/api-gateway/src`, `AP` = `apps/admin-panel/src`, `MAP` = `packages/map/src`, `API` = `tests/api/src`. New titles start with `stage3-boundary-page AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets. C, PL, PL2, "the page" and "the path" are as in the criteria.

## 1. Layer map

The layer named first is the primary one. Where a row names several, each proves a different behaviour. Test numbers are those of sections 2 to 4.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Link, ways in, refusals, help | storybook (S1); unit (U7, U10) | What is shown per city and role; return path and articles are rules | `AP/cities.stories.tsx`, new `AP/boundary-ways.stories.tsx`; `session.spec.ts`, help specs | automated |
| AC-02 | No draft, own and other draft | storybook (S2); unit (U1, U2) | Page states; line kinds are layer definitions | new `AP/boundary-page.stories.tsx`; `MAP` specs | automated |
| AC-03 | Map file addresses and background | api (A1 to A4); contract; unit (U1, U3, U13); storybook (S6, S9) | Only a published city has files; the failure is a page state | `API/boundary-drafts.spec.ts`, `new-city-map.spec.ts` | automated |
| AC-04 | Problems, "Show on the map" | storybook (S3); api (A5); unit (U1, U2) | Keyboard, focus, announcement; "published" comes from PostGIS | `boundary-page.stories.tsx`; `API/boundary-problems.spec.ts` | automated |
| AC-05 | None, not checked, more than 100 | storybook (S4); unit (U11, U12) | Two behaviours: the texts of the page, the count and cap of the server | new `AP/boundary-states.stories.tsx`; `GEO` specs | automated |
| AC-06 | Out-of-date draft | storybook (S5); unit (U1, U5) | Page state; which outlines are drawn is data | `boundary-states.stories.tsx` | automated |
| AC-07 | Discard | storybook (S7); contract; unit (U6) | Dialog, focus, second reading; the request is a shape | new `AP/boundary-discard.stories.tsx` | automated |
| AC-08 | Conflicts and failures of a discard | storybook (S8); unit (U5) | Each answer is faked at will | `boundary-discard.stories.tsx`; new `AP/boundary.spec.ts` | automated |
| AC-09 | Reading, failed, no map canvas | storybook (S6) | Page states only | `boundary-states.stories.tsx` | automated |
| AC-NFR-01 | Keyboard, axe, 360 px, languages | storybook (S10); unit (U1) | The runner checks axe, width and language in every story | all boundary stories, new `AP/boundary-map.stories.tsx` | automated |
| AC-NFR-02 | Map code only by dynamic import | unit (U8) | A rule about the source | new `AP/map-imports.spec.ts` | automated |
| AC-NFR-03 | Path spellings; database limits | unit (U15, U16) | The order of checks and the error codes need fakes only | `GEO/app.spec.ts`, `postgres-boundary-store.spec.ts` | automated |

**Placement rules applied:** layers, framing, outcomes of an answer, SQL text, error codes and path patterns in unit; the shapes between panel, gateway and `geo-service` in contract; anything PostGIS decides or a real publication makes in API; what an admin sees and does in Storybook.

## 2. Unit tests

The developer keeps as pure functions: the sources, layers and features of the map; framing; the subscription to map errors (given a map object, so a fake can emit events); the loader of the map component (given its `import`); the choice of state texts and the outcome of a discard answer.

| # | File | Criteria, gaps | Cases | Deliberate break (must turn red) |
|---|---|---|---|---|
| U1 | new `MAP/boundary-layers.spec.ts` | AC-02, 04, 06, NFR-01; G-3, G-7, G-12 | Published line solid, draft line dashed; with a draft of West, the published features still hold West and East; out of date: new published and old draft in different sources, a hidden district of the draft drawn, a new one published only; holes and several parts unchanged; overlap and gap differ in pattern and colour; highlight holds only the chosen item, its outline width a constant in pixels; labels in both languages; one source per district with distinct source and layer IDs, URL exactly `pmtiles://{tilesUrl}`, every background layer with a stated `minzoom`; no `tilesUrl` gives no source; no city file | filter the drafted district out of the published source; same dash for both lines; one source ID for all districts; drop `minzoom` |
| U2 | new `MAP/boundary-framing.spec.ts` | AC-02, 04; G-3, G-12 | First view holds a draft point outside all published outlines; frame of a district holds published and draft; frame of a long thin gap holds both ends and has a size | frame the published outlines only |
| U3 | new `MAP/boundary-events.spec.ts` | AC-03; G-6 | Fake map. **One district file of three fails**, as the first event before anything opened: the background is reported, `onError` is not called. The same after the others opened. All three fail: the same. A lost tile: nothing. An error of no source before the map opened: `onError` | wire the errors to `preventsOpening` unchanged |
| U4 | new `AP/boundary-map-loader.spec.ts` | AC-09 (c); G-6 | An `import` that rejects gives the component that reports "cannot be created"; no rejection escapes | remove the `catch` |
| U5 | new `AP/boundary.spec.ts` | AC-05, 06, 08; G-1, G-2 | Texts: `total` 0, absent `problems` in `CURRENT` and `NONE` (retry), `OUT_OF_DATE` (sentence, no retry), `total` above the items. Outcomes: 409 `VERSION_CONFLICT` with no draft (gone), with a draft (changed); 502, 503, network, 500, 409 of another code (dialog stays). A 409 whose new reading fails is never "gone" or "changed" | `problems?.total ?? 0`; treat every 409 as "gone" |
| U6 | `AP/api.spec.ts` | AC-07; G-2 | The discard is one `PUT` with exactly `version`, `base`, `districts: []`; a 503 is not repeated | send the read draft back; add a retry |
| U7 | `AP/session.spec.ts` | AC-01; G-11 | New rows: `{city}/district-boundaries` returns; `.../district-boundaries/x` gives `/` | leave `CITY` in `paths.ts` as it is |
| U8 | new `AP/map-imports.spec.ts` | AC-NFR-02; G-8 | Over every source file of the panel that is not a spec, story or story kit: no static value `import` or `export ... from` of `@msrp/map`, also multi-line and by subpath; `import type` and `import()` pass (the scanner is checked on sample strings). Dependencies of the panel equal the present list plus `@msrp/map` | a static `import { BoundaryMap } from '@msrp/map'`; add `leaflet` |
| U9 | `packages/i18n/src/index.spec.ts` (unchanged) | AC-NFR-01 | Parity of `uk` and `en` covers `admin.boundary.*` | omit one `uk` key |
| U10 | `packages/ui/src/help/articles.spec.ts`, `scripts/help.spec.mjs` | AC-01 | Article for platform admins only, after `map-update`; `see` in both directions; names in bold are interface texts (cities, link, show, check again, discard); both languages equal spec 9.3; `map-update` holds the added sentence | give it to `PORTAL_ADMIN`; change a button text only in i18n |
| U11 | `GEO/domain/boundary-draft.spec.ts` | AC-05, AC-03; G-4, G-5 | Order of items: area, kind, district IDs; `total` is the number given by the store, not the length; `fingerprintOf` is the same with and without `tilesUrl` | `total: items.length`; put `tilesUrl` into the fingerprint |
| U12 | `GEO/infrastructure/postgres-boundary-store.spec.ts` | AC-05, AC-03 (statements only); G-4, G-5 | Problems statement: all places of 100 m² or more are counted before the limit of 100; order before limit; district IDs and `published` after the limit. Fake rows: none gives `total` 0, not absent; 100 rows with count 140 give 140. The release is read in the one statement of the districts, newest by publication | count after the limit; no rows gives `null`; read the release in a second statement |
| U13 | `GEO/application/boundary-draft.spec.ts` | AC-03; G-5 | Every shown district has the release of the facts; `draft.districts` never; also in the answer of a save and a discard | add the address to `OutlinedDistrict` |
| U14 | `GEO/api/boundary-draft.controller.spec.ts` | AC-03; G-5 | Address is base, city, release and district ID, as the public district list builds it; no other new member in the JSON | build it from the district name; return `releaseId` |
| U15 | `postgres-boundary-store.spec.ts` | AC-NFR-03 (b); G-10 | `53200`, `54000`, `54001`, `XX000` on **each statement of a save** (shapes, lock, reading, comparison, both inserts, delete, problems): 503, no `COMMIT`, no coordinate in the log. `42601`, `23505`, `53100` stay faults. A read whose check ends with `53200` or `54000` keeps the rest | map only `XX000`; map only the shape statements |
| U16 | `GEO/app.spec.ts` | AC-NFR-03 (a), AC-NFR-02; G-9 | `boundary-draft/`, `Boundary-Draft`, the whole path in capitals, each also with a query: broken JSON and headers only give 401 without session and 403 as executor; a platform admin has 150,000 bytes accepted and 262,145 refused; `.../boundary-draft//`, `/x` and other addresses keep the usual limit | leave the pattern; `/\/boundary-draft/i` without an end |
| U17 | `GW/app.spec.ts` | G-9 (gateway unchanged) | Pins today: a capital spelling gets the large limit only with a session; a trailing slash keeps the usual limit (150,000 bytes 413) | allow `/?` in `GW/large-body.ts` |

## 3. Contract tests

`api.yaml` 0.26.0 first, then generate, `check:generated`, `typecheck`.

| # | File | Interactions | Deliberate break |
|---|---|---|---|
| C1 | `apps/admin-panel/test/contract/consumer.spec.ts` (first for these routes); states in the stubs of `services/api-gateway/test/contract/provider.spec.ts` | `GET` with draft, one problem and `tilesUrl`; `GET` without `draft` and `problems`; `PUT` discard 200; `PUT` 409 `VERSION_CONFLICT` | the client sends `districtIds` instead of `districts`; rename `savedByMe` in the stub |
| C2 | `services/api-gateway/test/contract/consumer.spec.ts`; `services/geo-service/test/contract/provider.spec.ts` | `tilesUrl` added to the present `GET` and `PUT` answers; the fake facts hold a release | `geo-service` omits `tilesUrl` or calls it `url` |

## 4. API tests

No new file, so `CHANGE_CATALOG` is unchanged. Own cities only, as in 12c-1. `boundaryCity` cities have a release row but **no files**, so downloads use really published cities.

| # | File | What it holds | Deliberate break |
|---|---|---|---|
| A1 | `boundary-drafts.spec.ts`, new | On `mapCity()`: every district has a `tilesUrl` that answers `HEAD` 200, open and then disabled | build the key with the city release of another city or a wrong ID |
| A2 | same, extends the AC-01 test | Disabled and not open cities with two releases: the newest release in every address; a hidden district is not listed | take the oldest release |
| A3 | `new-city-map.spec.ts`, extends "after the first map" | Before the opening: addresses present and downloadable; public district list still leaves the city out (present assertions) | give addresses to open cities only |
| A4 | `boundary-drafts.spec.ts`, extends AC-09 (only houses) | After a publication the addresses name the new release and answer 200; `base` is unchanged (present) | release ID into the fingerprint |
| A5 | `boundary-problems.spec.ts`, new (backlog 2) | A city whose published districts already overlap: `published: true` without a draft and with an unrelated draft; the overlap enlarged by a draft is `false` | `published` false for overlaps; true by mere intersection |

Present tests that carry gaps and must stay green unchanged: "the 100 largest of 101 overlaps" (G-4, the only proof of the SQL cap on PostGIS; break: `LIMIT` before the count gives `total` 100), AC-08 versions (G-2), AC-NFR-02 through the gateway (G-9).

## 5. Storybook

Page stories answer the path themselves, use the stand-in map and new `AP/boundary-story-kit.tsx`. The stand-in shows outlines, line kinds, background addresses, framed and highlighted place, and has controls that report "cannot be created" and "background failed".

| # | Criteria, gaps | Stories and assertions | Deliberate break |
|---|---|---|---|
| S1 | AC-01; G-11 | `cities`: link for open, disabled and not open with `hasMap`, none for `hasMap` false or absent; it opens the titled page; help link. City without map: its text and the map update link. Unknown city. Executor, controller, portal admin: "No access". No session: sign-in with `returnTo` of the page, and back | show the link without `hasMap` |
| S2 | AC-02 | No draft, own, other: texts, time in the city's zone (use a zone far from the browser's), changed names, no ID or person name, legend, both lists, "changed in the draft", each "Show on the map" frames that district, no save, move or reset control | format in the browser zone; swap "by you" and "by another" |
| S3 | AC-04; G-12 | Keyboard only, gap then overlap: order, areas with grouping, published mark, only that place framed and highlighted, announcement, focus stays. "Checked: the published map." without a draft. At 360 px the map comes into view. After "Check again" with other items no highlight remains | keep the old highlight; move focus to the map |
| S4 | AC-05; G-1 | `total` 0; absent `problems` with "Check again" that reads once and shows the result; 100 of 140 | render "none" when `problems` is absent |
| S5 | AC-06; G-1, G-3 | Both sentences, no "none", no "Check again", hidden district "no longer on the map", new published and old draft outlines given apart, discard works | show "Check again"; drop the hidden district |
| S6 | AC-09, AC-03; G-6, G-11, G-1 | Loading; 503 and network with "Try again"; a **later reading that fails** shows no earlier outline or list; map "cannot be created": text, lists without "Show on the map", discard completes; no `tilesUrl`: background text; **one district file of several reported failed**: "Streets and buildings could not be loaded.", the map stays, all outlines and addresses still given, lists and discard work | replace the map on a background failure; keep `data` when `error` |
| S7 | AC-07; G-2 | Both dialog texts; "Cancel" and Escape send nothing; two fast confirmations send one `PUT`; not closable while it runs; body is the shown `version` and `base`; reconnect or focus while the dialog is open reads nothing; then one new `GET`, "The draft was discarded.", "There is no draft.", problems of the published map (never those of the `PUT`, which has none), focus on the heading. **Discard succeeds, the next reading answers 503:** problem text and "Try again", no old draft line, outlines or list, no "No overlaps or gaps.", no "Discard draft"; "Try again" shows "There is no draft." | show the `PUT` answer as the state; `setQueryData` with it; keep the old list on a failed reading |
| S8 | AC-08; G-2 | 409 and then no draft; 409 and then another draft (one `PUT` only, a new dialog names the new version's author and time); 503 and network: dialog stays, draft line unchanged, second confirmation sends again; 401: sign-in, and the draft is unchanged | resend with the new version on 409; close the dialog on 503 |
| S9 | AC-03; G-6, G-7 | `boundary-map.stories.tsx`, real canvas, addresses that do not exist: the canvas stays, the background is reported, `onError` is not; map title and zoom buttons named, reachable by keyboard; after new data, highlight and language the canvas is the same element | build the style inline on each render; use `useMap`'s error path |
| S10 | AC-NFR-01 | Names of 60 characters with a draft and problems at 360 and 1280 px: no horizontal scroll, all actions in tab order, discard by keyboard, legend text names solid, dashed, overlap and gap with different marks; the runner adds axe and both languages | `white-space: nowrap` on names; a legend of colour only |

## 6. Risk gaps

| Gap | Tests | Gap | Tests |
|---|---|---|---|
| G-1 | U5, U12; S4, S5, S6, S7 | G-7 | U1; S9 |
| G-2 | U5, U6; C1; A: AC-08; S7, S8 | G-8 | U8; build of section 7 |
| G-3 | U1, U2; S5 | G-9 | U16, U17; A: AC-NFR-02 |
| G-4 | U11, U12; A: 101 overlaps | G-10 | U15; A5 |
| G-5 | U11 to U14; C2; A1 to A4 | G-11 | U7; S1, S6 |
| G-6 | U3, U4; S6, S9 | G-12 | U1, U2; S3 |

Two places where `risk.md` differs from the spec; the plan follows spec and criteria. G-1 expects "not checked" after a failed second reading: spec 4.4 shows the failed reading with no list at all. G-9 expects the new spellings in both services: spec 5.3 leaves the gateway unchanged (U17).

## 7. G-8: the panel build

A build, not a test or a browser run; before review and again at the gate.

```bash
pnpm --filter admin-panel build
```

Read `apps/admin-panel/dist/index.html` and the chunk list: a separate `map-*.js` chunk and the map worker exist; neither the entry script nor any `modulepreload` is the map chunk; no file the entry imports statically holds `maplibre`. Deliberate break, once and undone: a static import in the page; the map chunk then appears in `index.html`.

## 8. Present tests and fixed lists that the change touches

Each change follows approved spec text or an added contract field; no assertion is removed without an equal or stronger one.

| File | Change |
|---|---|
| `scripts/help.spec.mjs`, new-city "approved text" test | `see` of `map-update` is `[new-city]` today; becomes `[new-city, district-boundaries]` |
| same, map-prepare/publish article test | Its exact block list gets the new sentence at the end of "After publishing" |
| same, catalog "other articles" test | The pattern after the `map-update` sentence requires a heading next; allow exactly the new sentence between |
| `packages/ui/src/help/articles.spec.ts` | Platform admin list; `related` of `map-update` and the new article |
| `packages/ui/src/help/help.stories.tsx` (`ListPlatformAdmin`) | Add `district-boundaries` after `map-update` |
| `apps/service-portal/src/help-pages.stories.tsx` (`MenuPlatformAdmin`) | Same |
| `AP/help-pages.stories.tsx` (`ARTICLES`) | Same |
| `AP/cities.stories.tsx`, `cities-story-kit.tsx` | `Several`: exact list of links and their order; `Keyboard`: one more tab stop; the data gets `hasMap` |
| `GEO` and contract specs with boundary facts or `createGeoApp` | Release and tiles base in fixtures |
| `GEO/domain/boundary-draft.spec.ts`, "100 largest" | If the cap moves to SQL, split into U11 and U12; the API test keeps the behaviour |
| `GEO/infrastructure/postgres-boundary-store.spec.ts` | Problem rows carry the count |

**Unchanged, checked:** no route and no public `GET` is added, so the counts of `API/gateway-bypass.spec.ts` (17, 10, 10, 10, 21), `API/permissions/matrix.ts`, `tests/perf/speed/reads.ts` (38 reads) and `CHANGE_CATALOG` stay. Help files are found by glob.

**Look lists:** the 43 stories of `tests/look/src/stories.ts` stay. The four pictures `admin-cities--several-*` are out of date because of the new link (spec 5.5 does not update them), so a later `test:look` will report them. Not run, not updated.

Any other red test is a finding.

## 9. Test data, commands and regression scope

Local disposable stack only; Docker with PostGIS, MinIO and `msrp-tippecanoe` (A1, A3, A4 publish maps). No new setting, credential or stub. `caffeinate -u -i -s`, mains power, `pnpm dev` stopped before an API run.

**During the build, affected only:**

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm --filter geo-service test:unit && pnpm --filter api-gateway test:unit
pnpm --filter @msrp/map test:unit && pnpm --filter admin-panel test:unit
pnpm --filter @msrp/ui test:unit && pnpm --filter @msrp/i18n test:unit && node --test scripts/*.spec.mjs
pnpm turbo run typecheck
pnpm test:contract
pnpm --filter @msrp/ui test:storybook boundary cities help-pages help
pnpm --filter admin-panel build
```

**Affected API files:** `boundary-drafts`, `boundary-problems`, `new-city-map` (changed); `gateway-bypass`, `cookies-csrf`, `permissions` (body parsing before the session in `geo-service`); `map-update`, `admin-cities`, `new-city`, `disabled-city`, `map` (bodies of `geo-service`, map file addresses).

**Broader gate, once before acceptance:** `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract`, `pnpm test:api` (whole), `pnpm test:storybook` (whole: the maps of the other applications and the shared help), the build of section 7. A run with skipped tests is not a pass. Name as not run: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Specialist passes** (`risk.md` 2), by reading: security, performance, accessibility.

## 10. What stays unproven

- The look and drawing of the real map: solid and dashed lines, fill patterns, highlight, framing, names, background on real files. Layer definitions and the stand-in show what the map is told, not what is drawn.
- **A real partly failed background.** U3 uses faked events and S6 the stand-in; S9 has only missing files. How MapLibre reports one bad file among good ones is not observed.
- That the panel's origin may read the map bucket (production needs CORS); A1 downloads from Node, which does not check it.
- Speed on Kyiv, including the moved cap (D-13 is not repeated); how many files load at city zoom.
- Touch, Safari, real screen readers, true races of two admins.

No criterion needs a change. AC-02, AC-04 and AC-NFR-01 are proven for the real map only as data and layer definitions.

### SPEC-ISSUE

1. **Spec 5.3, item 4 is narrower than AC-NFR-03 (b).** The spec maps `53200` and class 54 "in the shape statements"; the criterion says during a save, never 500. The inserts of draft outlines and the lock are not shape statements today. U15 follows the criterion.
2. **Spec 5.3, item 1 contradicts itself for ties.** Order is area, kind, district IDs, but IDs of gaps are to be computed only for the 100 kept. Gaps of equal area at the cut cannot be ordered by IDs not yet computed. The build needs another fixed tie rule (for example by shape) or computes IDs for the tied rows. No criterion depends on it.

## 11. Counts

- Primary layer per criterion (12): storybook 9, unit 2 (NFR-02, NFR-03), api 1 (AC-03); contract, integration, e2e, acceptance-only 0.
- New, about: 17 unit entries (6 new spec files), 2 contract entries (4 new panel interactions, present gateway ones extended), 5 API tests or extensions in 3 present files, 10 Storybook groups in 5 new story files.
- Acceptance check: `ui` 0 (no browser tester; Storybook and the other layers are the evidence), `automated` 12.
- **E2E budget: 0.** Nothing for the Playwright agents.
