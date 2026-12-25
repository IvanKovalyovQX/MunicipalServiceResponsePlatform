# Performance pass: stage1-complaints

**Verdict: ACCEPTED, 0 blockers.** AC-NFR-03 PASS, AC-NFR-04 PASS. One laptop and a test stack; not a production capacity claim.

## Scope and environment

- AC-NFR-03, AC-NFR-04 and `risk.md` 3.2, on the isolated copy `c`.
- Apple M5, 10 cores, 16 GB; Docker 10 CPUs, 7.7 GiB; PostgreSQL 18.1.
- Volume: 100,000 generated complaints, 500 on the measured object, 200 of the measured resident, 30 unattached files. Each round adds 100 submissions; 100,201 rows and 209 MB after two rounds.
- The host was not completely idle: desktop applications, shared containers and a copy `d` stack were running. Load average fell from 5.9 to 2.4 during the pass. My own measurements did not overlap.
- The scripts were read first. They match the criteria: 200 reads per group, 10 at a time, non-empty answers required; 100 submissions with 5 photos and 1 video, 10 at a time, 100 residents, saved rows counted.
- The files are database rows without content. The numbers leave out upload, scanning, conversion, and storage traffic for the files themselves. Response times are from a local client, without network latency.

## AC-NFR-03: PASS

All requests succeeded (0 errors). Times in ms, as median / p95 / max; limit p95 < 500.

| Group | Items | Round 1 | Round 2 |
|---|---|---|---|
| History, page 1 | 50 | 8 / 20 / 23 | 7 / 15 / 24 |
| History, page 10 | 50 | 6 / 10 / 11 | 6 / 10 / 11 |
| History, last page (13) | 1 | not run | 3 / 5 / 5 |
| Similar | 50 | 9 / 13 / 20 | 9 / 15 / 22 |
| Public page | 6 files | 13 / 23 / 79 | 14 / 27 / 47 |
| Own list | 50 | 10 / 15 / 18 | 9 / 15 / 18 |
| Own page | 6 files | 13 / 17 / 22 | 13 / 17 / 23 |
| Limits | 1 | 4 / 8 / 17 | 4 / 9 / 15 |
| `GET /media` | 30 | 24 / 29 / 47 | 27 / 52 / 78 |

## AC-NFR-04: PASS

| Round | Median | p95 | Max | Answers | Saved |
|---|---|---|---|---|---|
| 1 | 29 ms | 59 ms | 70 ms | 100 of 100 are 201 | 100 |
| 2 | 30 ms | 65 ms | 66 ms | 100 of 100 are 201 | 100 |

Limits: p95 < 2 s, none over 5 s.

## Query plans (EXPLAIN ANALYZE)

No query reads the whole `complaint` or `complaint_media` table.

| Query | Index | Execution | Buffers |
|---|---|---|---|
| History, first page | `complaint_history` | 0.10 ms | 13 |
| History, after the 450th row | `complaint_history` | 0.25 ms | 236 |
| Similar | `complaint_similar` | 0.08 ms | 53 |
| Own list | `complaint_author` | 0.07 ms | 9 |
| Daily count | `complaint_author` | 0.04 ms | 4 |
| Files of a page of 50 | `complaint_media_pkey` | 0.53 ms | 160 |

The only sequential scan is on `city` (the published-city check), a very small table.

## Submission with one slow dependency

One service was paused during each submission (one photo), then resumed. The same key was sent twice more.

| Paused | First answer | Repeat | Third | Complaints |
|---|---|---|---|---|
| geo, 2 s | 502 "Service is temporarily unavailable", 1520 ms | 201 | 200, same number | 1 |
| catalog, 2 s | 502, 1523 ms | 201 | 200, same number | 1 |
| media, 2 s | 502, 1515 ms | 201 | 200, same number | 1 |
| media, 1 s | 201, 1023 ms | 200 | 200, same number | 1 |
| media, 6 s (resumed before the repeat) | 502, 1518 ms | 201 | 200, same number | 1 |

Every answer came well inside 5 s. The 1.5 s limit per call applies.

## Calls to media-service per page (from its log)

| Page | Calls |
|---|---|
| History, similar, own list, limits | 0 |
| Public page, own page | 1 (`/internal/media/links`) |
| `GET /media` | the request itself |

A generated closed complaint answered `filesUnavailable: true` (links 404). This is expected: its files are not in the media database.

## NFR-05: resident map page, previous and current build

Previous build: `acc/dist10-web` (it has no complaint or upload routes, so I take it to be the previous release). Current: `acc/dist11-web`. Served with gzip by a script of this pass, Chromium 390 px, cache disabled, three runs each. Times are "map canvas present / last response" in ms.

| Page | Network | Previous | Current | Transferred | Requests |
|---|---|---|---|---|---|
| District map | 9 Mbit/s, 85 ms | 800-930 / 1060-1130 | 790-820 / 1040-1080 | 434 -> 449 KB | 15 -> 17 |
| District map | 1.6 Mbit/s, 150 ms | 2790 / 3810-3840 | 2810-2870 / 3910-3930 | 434 -> 449 KB | 15 -> 17 |
| Object window | 9 Mbit/s, 85 ms | 800-810 / 1070-1080 | 790-820 / 1090-1110 | 436 -> 483 KB | 15 -> 18 |
| Object window | 1.6 Mbit/s, 150 ms | 2800-2820 / 3820-3850 | 2870-2900 / 4070-4090 | 436 -> 483 KB | 15 -> 18 |

- On the 9 Mbit/s profile both builds are far inside 3 s, with no visible difference.
- On the slow profile the map page is about 0.1 s (2-3%) later and the object window about 0.25 s later for the last response. The canvas appears under 3 s in both builds, the last response after 3 s in both builds.
- The window now also asks for `/objects/{id}/complaints`. The map page makes the same API calls as before.
- "Canvas present" is an approximation of "interactive". Tiles come from the local storage, and no real device or real 4G was used.

## Findings

No blocker, major or minor finding.

1. Note: a late history page filters the earlier rows of the object inside the index scan (450 rows removed by filter). The cost grows with the number of complaints on one object. At 500 it is 0.25 ms; no change needed now.
2. Note: the history answer for a page of 50 is 32,765 bytes and arrives uncompressed through the local gateway. If production has no compression at the edge, adding it would reduce the object window cost on a slow network.

## Not run

- Slow identity-service, several slow dependencies at once, a slow database, and a lost answer of `attach`.
- What the form shows the resident after the 502.
- Cold database cache, sustained or higher load, real file content.
- Gzip size of the history answer: the pipeline guard refused the command, because it also wrote and removed a temporary file. I repeated only the plain size read, without files.

## Left behind

- Copy `c` keeps the seeded data. All paused services were resumed; geo, catalog, media and complaint answer ready.
- Scripts and logs are in `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/s5-perf`. `session.json` there holds the session cookies of the generated test residents (mode 600). It could not be removed under the guard and can be deleted by hand.
