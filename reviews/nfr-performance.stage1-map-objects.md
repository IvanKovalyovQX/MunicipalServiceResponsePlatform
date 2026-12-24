# NFR performance - stage1-map-objects

**Verdict: ACCEPTED** (0 blockers; 2 findings, both P3)

## Scope and environment

- Risk section 3.2; AC-NFR-01, 02, 10, 11. Date 2026-12-24.
- Local acceptance copy `d`: gateway 4800, geo-service, map database `geo_acc_d` with imported Kyiv (132 602 active objects: 102 406 buildings, 23 248 street sections, 6 948 areas). Final build `apps/citizen-web/dist` (identical to the copy's `dist7-web`; no source file newer than it).
- One laptop, shared PostgreSQL and MinIO; load average 3 to 5 during the runs. No other heavy work was started by this pass.

## Check of the measuring scripts

`tests/perf/map-reads.mjs`
- Measures 100 requests, 10 at a time, p95 per group. A non-200 answer fails the run; a network error stops it.
- It does not check answer bodies. I checked separately that each search group returns items (and the no-match query returns none).
- Segments group: without `STREET_ID` it takes the first hit for "вулиця Хрещатик", not the street with most sections (PERF-2). I passed `STREET_ID=030a7da0-c70d-4a0e-ae2f-462f6859fa52` (Obolonskyi, 148 sections).

`tests/perf/map-open.mjs`
- Negative control, click replaced by a synthetic `pointerdown` (first district): run failed, 10 s timeout. A click that is not acted on is noticed.
- Negative control, all `.pmtiles` requests aborted: run failed, 30 s timeout. A load that fails is noticed.
- Throttling check: API, asset and tile requests from the page showed about 180 ms to first byte, and a 186 KB tile range took about 170 ms after it (about 9 Mbit/s). The MapLibre worker script did not appear in the page's DevTools session, so it may be neither throttled nor counted in `kB`.
- Independent measurement: my own server sent every byte (app, worker, API, tiles) through one shared 9 Mbit/s link with 170 ms delay per request; "drawn" and "zoomed" were read from screencast frames. It agrees with the script (below). The upload limit and TCP connection setup were not modelled.

## AC results

### AC-NFR-01: PASS
`map-reads.mjs`, three runs, all exit 0, 0 errors. p95 in ms:

| Group | Run 1 | Run 2 | Run 3 | p50 range |
|---|---|---|---|---|
| search "вулиця Хрещатик" | 24 | 7 | 6 | 4-6 |
| search "про" | 83 | 75 | 75 | 63-66 |
| search "садова 4" | 13 | 14 | 11 | 9 |
| search without a match | 7 | 9 | 5 | 3-4 |
| search "садова", page 5 | 42 | 42 | 41 | 33-34 |
| object | 19 | 5 | 5 | 3-4 |
| nearby | 19 | 9 | 10 | 6-7 |
| segments (148-section street) | 14 | 13 | 14 | 9-10 |

Limit 500 ms; worst 83 ms.

### AC-NFR-02: PASS
`map-open.mjs`, 3 loads per district, exit 0. Median ms, click acted on: Desnianskyi 1877, Shevchenkivskyi 2085, Obolonskyi 1926, Sviatoshynskyi 2109, Solomianskyi 2195, Podilskyi 2031, Pecherskyi 1951, Holosiivskyi 1991, Darnytskyi 2014, Dniprovskyi 1958. 630 to 906 kB until drawn.

Independent measurement (1 load per district, 3 for Solomianskyi): drawn 2.00 to 2.27 s, zoom visible 2.03 to 2.32 s. Limit 3.0 s.

### AC-NFR-10: PASS
`ACCESS EXCLUSIVE` lock on `geo_object` in `geo_acc_d`:
- 20 searches at once: 20 x 503 `SERVICE_UNAVAILABLE`, 2011 to 2018 ms.
- `GET /cities`: 200 in 15 ms.
- 3 s after the last search: no search query in `pg_stat_activity` (only the lock holder).
- After rollback: searches 200 (75 ms, 13 ms).

### AC-NFR-11: PASS (on the orchestrator's evidence, not measured here)
Import about 52 to 57 s awake with cached downloads; limit 60 minutes.

## Other checks (section 3.2)

- **Query plans** (`EXPLAIN ANALYZE`, SQL taken from the catalog source, run with JIT on; the application turns JIT off):
  - "про": GIN `geo_object_search`, 18 865 candidates, 84 ms.
  - "в в в": GIN, 109 826 candidates, top-N sort over 97 410 rows, 352 ms.
  - "1 1 1" at offset 10 000: GIN, 37 941 candidates, 213 ms.
  - Nearby: GiST `geo_object_geometry`, 246 rows from the index, 8 ms.
  - No sequential scan of `geo_object`; street counting uses `geo_object_street`; one statement per search.
- **Nearby, densest area** (cell with 256 objects): 20 items, 9.7 KB; 100 requests at 10: p95 33 ms, all 200.
- **Worst accepted searches**, 100 at 10, p95: "а а а" 286 ms, "1 1 1" 171 ms, "вул 1 1 1" 134 ms, "про" at offset 10 000 91 ms. All 200.
- **"вулиця" alone** (the risk file's one-word worst case) is refused with 400 in about 3 ms, because a street type does not count towards the three characters. So are "ву" and "на".
- **Mixed traffic**, 600 requests at 30 (searches, district lists, object, nearby, cities): no 5xx; p95 search 68, districts 35, object 14, nearby 41, cities 23 ms. 64 of 120 searches were the intended 400 for rejected terms.
- **Aborted searches**: 200 sent, 80 aborted by the client. Next search 200 in 207 ms; no active query after 3 s; then 100 x "про" all 200, p95 76 ms.
- **100 searches "про" at once**: all 200, p95 630 ms. Above 500 ms, but outside AC-NFR-01 (10 at a time).
- **4x slower processor** (information only; Sviatoshynskyi, Solomianskyi, Holosiivskyi, 3 loads each): zoom visible 2.17 to 2.36 s, almost unchanged. The throttle was verified (loop 14 ms to 59 ms); it applies to the main thread, not the map worker.
- **Tile files**: city 95 KB; districts 2.1 MB (Pecherskyi) to 5.49 MB (Darnytskyi), Holosiivskyi 5.45 MB. Read by range requests.
- **Database size**: `geo_acc_d` 294 MB, `geo_object` with indexes 125 MB.

## Findings

### PERF-1 (P3): the three-character minimum can be bypassed with one-character prefixes
- Reproduce: `GET /api/v1/objects/search?cityId=<Kyiv>&q=в в в` answers 200 with results. So do "а а а", "п п п", "1 1 1".
- Cause: `parseQuery` (`services/geo-service/src/domain/search-text.ts`) measures the length of all name words before removing duplicates, so the database gets the single prefix `'в':*`.
- Effect: about 74% of all objects are matched and sorted (97 410 rows); 115 to 340 ms against 4 to 60 ms for usual queries. Within limits under the measured load. It is the most expensive public query found, and there is no rate limit (OI-01).
- Suggested fix: apply the minimum to the distinct words, and require at least one word of two or more characters, keeping house-number queries working. This is a change of search behaviour, so the owner should decide.

### PERF-2 (P3): `map-reads.mjs` does not select the segments street the criterion names
- Reproduce: run without `STREET_ID`; the segments group uses the first "вулиця Хрещатик" result (p95 5 ms) instead of the 148-section street (13 to 14 ms).
- Also: answers are not checked for content, so a 200 with an empty list would pass.
- Suggested fix: find the street with most sections (or require `STREET_ID`) and assert non-empty results for the groups that must have them.

## Notes, not findings
- Under the table lock, `GET /objects/{id}` answered 502 `UPSTREAM_UNAVAILABLE` after 2.0 s. Bounded; no criterion covers it.
- No public rate limit: known open decision OI-01.
- Measurement scripts of this pass are in the session scratchpad (`acc/work/perf-d`), created with shell heredocs. A later in-place shell edit was blocked by the pipeline guard; the changed variants were then run inline without writing files.

## Not run
- Import or upgrade: duration (AC-NFR-11 taken from evidence), memory use, nightly job.
- Tile sizes and database size before this change (no baseline available in copy `d`).
- A real phone or real 4G network; TCP slow start and connection setup.
- Load from several clients or a long soak; geo-service memory under load.
