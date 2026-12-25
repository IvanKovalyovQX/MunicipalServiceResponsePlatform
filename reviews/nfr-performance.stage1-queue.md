# Performance pass: stage1-queue (delivery 6a)

**Verdict: ACCEPTED, 0 blockers.** AC-NFR-01 PASS. Findings: 4 Low, 2 Info. One laptop and a test stack; not a production capacity claim.

## Scope and environment

- AC-NFR-01 and `risk.md` 3.2, on the isolated copy `h` (services, databases and portal build `dist14` of this copy only).
- Apple M5, 10 cores, 16 GB, on battery (63-62%), load average about 2.5-4.5. PostgreSQL and the other containers are shared.
- Scripts are in `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/s6-perf/` (temporary directory).
- Times below are milliseconds through the gateway, 200 reads per group, 10 at a time, after a warm-up.

## AC-NFR-01: PASS

### Volume and reads against the criterion

- Counted after seeding: 100,003 complaints in the database (3 were there before), 40,001 `OPEN`, 10,000 `IN_PROGRESS`, 40,002 `CLOSED`, 10,000 `REJECTED`, 10,000 active in U1, 501 unrouted, 500 priority. The busy card has 6 files, 100 subscribers and 50 log entries. This matches.
- Reads: default list of EX1, PA-A and PL (pages 1 and 10), each filter of spec 4.5, the five-match combination, "Unrouted" and the card. This matches.
- Differences: the executor used (`ex-a`) has two units, U1 being the first. The single-value filters are read by PA-A (`mine` by the executor, `cityId` by PL). The 6 card files are report photos and a video made as `READY` rows, with no objects in storage.
- The repository script refuses the database of copy `h` (finding P-5), so a copy of the script and its data module was run with that check widened to `acc_h`, a warm-up, p99 and a no-reseed second run. Data and reads were not changed.

### Result (p50 / p95 / p99, run 1 and run 2; limit p95 < 500)

| Group | Run 1 | Run 2 | Failures |
|---|---|---|---|
| EX list, page 1 | 12 / 19 / 24 | 11 / 15 / 16 | 0 |
| EX list, page 10 | 11 / 16 / 16 | 11 / 18 / 20 | 0 |
| PA list, page 1 | 12 / 20 / 24 | 10 / 14 / 15 | 0 |
| PA list, page 10 | 11 / 14 / 19 | 10 / 13 / 16 | 0 |
| PL list, page 1 | 11 / 14 / 18 | 10 / 14 / 15 | 0 |
| PL list, page 10 | 11 / 17 / 22 | 10 / 13 / 14 | 0 |
| `status=OPEN` | 11 / 19 / 27 | 11 / 14 / 15 | 0 |
| `status=IN_PROGRESS` | 11 / 16 / 18 | 10 / 13 / 15 | 0 |
| `status=CLOSED` | 11 / 14 / 15 | 12 / 17 / 21 | 0 |
| `status=REJECTED` | 10 / 13 / 14 | 13 / 19 / 20 | 0 |
| `categoryId` | 10 / 15 / 16 | 13 / 18 / 19 | 0 |
| `districtId` | 11 / 17 / 19 | 11 / 17 / 18 | 0 |
| `from` | 11 / 15 / 17 | 12 / 19 / 23 | 0 |
| `to` | 11 / 14 / 16 | 13 / 17 / 19 | 0 |
| `priority=true` | 11 / 15 / 16 | 11 / 18 / 25 | 0 |
| `priority=false` | 11 / 14 / 15 | 10 / 14 / 15 | 0 |
| `unitId` | 12 / 17 / 19 | 11 / 16 / 20 | 0 |
| `mine=true` | 22 / 32 / 52 | 20 / 30 / 33 | 0 |
| `cityId` (PL) | 11 / 16 / 17 | 10 / 16 / 18 | 0 |
| five match | 9 / 11 / 13 | 9 / 10 / 11 | 0 |
| "Unrouted" | 8 / 12 / 13 | 8 / 11 / 13 | 0 |
| card | 15 / 23 / 33 | 15 / 24 / 31 | 0 |

The worst p95 of either run is 32 ms (`mine`). No service log of copy `h` holds a refused database connection.

## risk.md 3.2

### Reads the script leaves out (0 failures)

| Read | p50 / p95 / p99 |
|---|---|
| PL `status=CLOSED`, no city | 54 / 73 / 83 |
| PL `status=REJECTED`, no city | 28 / 36 / 39 |
| PL `OPEN`, priority, unrouted, no city | p95 13-16 |
| Executor with 2 units, `CLOSED` (empty) / `REJECTED` / priority | p95 34 / 16 / 25 |
| Executor with 1 unit, default / `CLOSED` | p95 27 / 15 |
| PA `CLOSED` + category with no match | 36 / 49 / 53 |
| PA `CLOSED` + priority (none) | 26 / 32 / 35 |
| PA `CLOSED` + rare category, rare district, one day | p95 8-15 |
| PA active + no match | p95 8 |
| Last page: PA active (501 pages of 100), EX active (101), PA and PL `CLOSED` (401) | p95 10-12 |

The seed has no truly rare category or district (the smallest hold 14,666 and 45,003 complaints), so "rare" was made with combinations that match nothing.

### Query plans (EXPLAIN ANALYZE, BUFFERS, on the service's own SQL)

| Query | Access path | Buffers / time |
|---|---|---|
| PL default, "Unrouted" | `complaint_active_all`, `complaint_unrouted` | 53-54 / < 0.1 ms |
| Executor default, 2 or 5 busy units | `complaint_active_all` with filter | 54-614 / < 0.4 ms |
| `mine=true` | bitmap on `complaint_active_unit`, sort | 8,122 / 6 ms |
| PL `CLOSED`, no city | **parallel sequential scan**, sort | 10,107 / 13 ms |
| PL `REJECTED`, no city | bitmap on `complaint_done_unit`, sort | 10,163 / 10 ms |
| PA `CLOSED` + category with no match | **parallel sequential scan** | 10,107 / 10 ms |
| PA `CLOSED` + priority (none) | `complaint_done_city`, all 40,002 rows filtered | 40,506 / 13 ms |
| Executor `CLOSED`, none in the own units | `complaint_done_city`, all 40,002 rows filtered | 40,506 / 17 ms |

### Card

- One read makes 1 call to media-service (`/internal/media/links`), 1 names call to identity-service, 1 units call to catalog-service, plus the session check. The count does not grow with files, subscribers or log entries (10 reads: 10 media, 10 catalog calls).
- Only the names call hanging (a proxy between complaint-service and identity-service): 200 in 1,518-1,533 ms with `namesUnavailable`.
- media-service paused: 200 in about 1,520 ms with `filesUnavailable`; 50 reads p95 1,551. The list stays at 23 ms.
- catalog-service paused: 200 in about 1,515 ms with `unitsUnavailable`; 50 reads p95 1,531. The list takes 1,521 ms (finding P-3).
- identity-service stopped entirely: card and list answer 502 in 3-10 ms; paused: 502 after 5,005-5,012 ms. No staff session can be checked then, so the card does not open (finding P-6).

### Take and close

- 30 s, 10 at a time, with two extra list readers: 3,431 takes (p50 22, p95 33, p99 45, max 75) and 3,431 closes with evidence (p50 61, p95 85, p99 111, max 151), all 200. Lists: 551 reads, p95 13, all 200. Evidence files were `READY` rows made for the run.
- `pg_stat_activity` peak, sampled every 250 ms: 44 connections on the whole shared server, of them 33 for copy `h` (complaint 11, identity 11, media 4, notification 4, catalog 3). The server limit is 100. No refused connection.
- media-service paused: close answers 502 in 1.5 s (3 singly, 10 at once, max 1,536). Take still works (p95 63). Lists p95 25. After resume the same close answers 200 in 34 ms.
- catalog-service paused: close answers 502 in 1.5 s (max 1,526), inside the 5 s limit. Take works. Lists answer 200 but in 1.5 s. After resume the same close answers 200 in 40 ms.

### Residents' reads

For this, 5,000 seeded complaints were moved to one object and 1,000 to one resident (by SQL, in copy `h`).

| Read | p50 / p95 / p99 |
|---|---|
| History of an object, page 1 / page 100 | 7 / 11 / 19, 8 / 13 / 14 |
| "My complaints", page 1 / page 20 | 11 / 18 / 19, 9 / 13 / 14 |
| Public page (resolved complaint, not moderated) | 7 / 9 / 11 |
| Own page | 9 / 11 / 12 |
| Similar complaints | 9 / 14 / 15 |

All 200, all under 500 ms. There is no before-and-after comparison at the same volume.

### Portal bundle

- First load: `index.js` 559 kB (174.5 kB gzip) and `index.css` 10.7 kB (2.7 kB gzip), about 177 kB gzip.
- Map: `map.js` 991 kB (258.8 kB gzip), its CSS 71 kB (10.1 kB), the worker 504 kB (142.8 kB) and `src.js` 22 kB (9 kB).
- In the browser, sign-in and the list requested only the two index files; the map files were requested on opening the card. PASS.
- The acceptance web server sends the files uncompressed; gzip sizes were computed from the files.

## Findings

**P-1 Low: some staff reads grow with the whole history.** PL `status=CLOSED` without a city and `CLOSED` with a filter that matches little or nothing scan all complaints or all resolved ones of the city (plans above). This is within the limit now (p95 73 ms at most), but the cost rises with every resolved complaint. To reproduce: `GET /staff/complaints?status=CLOSED` as PL, or with `&priority=true` as PA. Suggested fix: an index on `(status, (NOT is_priority), created_at, id)` for done complaints (PL); for the filtered cases, indexes that include `is_priority`, `category_id` or `unit_id` in the condition, added when real volume justifies them.

**P-2 Low: `mine=true` does not use `complaint_assignee`.** The query keeps `status IN ('OPEN','IN_PROGRESS')`, which does not imply the index's `status = 'IN_PROGRESS'`, so 10,050 rows of the unit are read to return 2,001 candidates. Suggested fix: add `status = 'IN_PROGRESS'` to the query when `mine` is set.

**P-3 Low: a hanging catalog-service slows every list to 1.5 s.** Unit names are asked on each list and card read, with no cache. This exceeds NFR-04's 500 ms for as long as the catalog hangs; it stays within the 5 s of AC-13. Suggested fix: keep the last known unit names in memory for a short time, or stop asking for a while after a time-out.

**P-4 Low: portal entry chunk is 559 kB.** 174.5 kB gzip, one chunk for sign-in and all pages. No limit is set for it. Route-level splitting would reduce the first load if one is wanted.

**P-5 Info: the perf script cannot run on copies `g` and `h`.** `tests/perf/complaint-data.mjs` accepts database names `acc_[a-f]`, `api` or `test`.

**P-6 Info: with identity-service fully down, no staff page can be read.** This is the session check, not the card. AC-13 concerns identity unreachable for complaint-service; only its names call was held here.

## Not covered

- A production-like host, a cold database cache, several service instances, more than 10 at a time, and long runs.
- media-service or catalog-service that is slow but answers inside the time-out (they were paused).
- The attach and processing cost of real evidence files during the load.
- Browser render times and behaviour on a slow network.
- A moderated public page: the guard hook refused the script that set the moderation status (its value is spelled like the lock marker), so that step was dropped.

## State left in copy `h`

All services are up and answering. complaint-service was restarted twice for the names check (the check script crashed in Node while cleaning up; the service was then started again with default settings and verified). The database keeps the 100,000 generated complaints, about 3,400 of them closed by the load run, and the rows moved for the residents' reads. Do not use this copy for count-based checks without re-creating it.
