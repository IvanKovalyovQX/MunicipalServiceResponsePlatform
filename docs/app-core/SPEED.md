# Speed before a release

For the person who prepares a release. Rule: [TESTING.md](TESTING.md), section 7. Limits: NFR-04 (95% of the requests of each read under 500 ms) and NFR-05 (a district map usable within 3 s on a phone with 4G).

## 1. Run it

You need:

- Docker with at least 5 GB free, and the images of the development system. If one is missing, the command names it; `pnpm infra:up` gets it once. The development system itself may run or not;
- the map of Kyiv in `.cache/osm/kyiv`, which the first import of the city leaves there. Nothing is downloaded during the run;
- Chromium: `pnpm --filter perf-tests exec playwright install chromium`;
- a computer on mains power that does nothing else. Stop `pnpm dev` and close other heavy programs. Import no map and run no tests at the same time.

```bash
pnpm test:speed
```

It takes about six minutes. The command builds its own system with 100,000 complaints, measures it and removes it. It never uses your data, `.env` or the settings of your terminal.

| Last line | Exit code | Meaning |
|---|:-:|---|
| `SPEED: PASSED` | 0 | Every limit is kept. The only result that counts for a release |
| `SPEED: FAILED` | 1 | Every line above it that starts with `-` is one reason |
| `SPEED: PARTIAL (…), not a release result` | 2 | One part was measured with `--only reads`, `--only mix` or `--only map` |
| `SPEED: INTERRUPTED` | 130 | Ctrl+C. Everything is removed first |

After the last line, pnpm adds its own notice for every exit code except 0.

Then copy `.cache/speed/<run>/record.md` into section 3 and add the run before it to section 4. After a failed run, find the cause: do not repeat the run until it passes, and do not change a limit.

If the run was killed, or the computer went off, its containers and volumes can be left. While they are still running, the next run refuses to start and names one of them. After the computer went off they are stopped, and the next run does **not** notice them, so look yourself. The name of the system was printed at the start and is part of the container names:

```bash
docker ps -a --filter name=msrp-bktest-speed-            # what is left
pnpm --filter backup test:stack down speed-<8 characters>
```

Small folders `bktest-*` and `msrp-clamav-*` can stay in the temporary folder of the computer. They do no harm.

## 2. What it proves, and what not

**This computer only.** The result is no proof for the real servers. The load measurement before the launch ([REQUIREMENTS.md](REQUIREMENTS.md), section 11) is still open.

Measured:

- each public read of the API on its own, 200 times, 10 at a time. A read that is new in the contract and missing here makes the command fail;
- all reads mixed, 30 at a time, each with its own verdict;
- the statistics in six forms: the present month, a quarter, a year, a year of one district, of one district and department, and a year for the platform admin. The 100,000 complaints have their events, `analytics-service` reads them as after an installation, and nothing is measured before it knows every complaint, closing and overdue complaint. In the mix the forms take turns and are judged together;
- the ten district maps of Kyiv, five loads each with an empty cache at 9 Mbit/s and 170 ms. The connection at 1.6 Mbit/s is only written down.

Not covered:

- writing: only reads are judged. The database runs without `fsync`, and a small stand-in replaces the virus scanner;
- a real phone, a real network, and the time to set up a connection. The browser runs at the speed of this computer;
- the mix does not fill the connection pools of `media-service` and `notification-service`, and that of `geo-service` only with the map reads. The peak below is therefore no upper bound. The services together can open 110 connections, a backup 8 more, and PostgreSQL allows 200 (in stage 1: 105, and 100 allowed); `scripts/connections.spec.mjs` adds them up;
- the history of the statistics as a limit: the time that `analytics-service` needs to read it is only written down;
- more than one city with a full map, and more than 100,000 complaints.

## 3. Latest full run

The first run in which the statistics have facts: slice 11h-3, on mains power, made once. The statistics are the slowest read of the mix, at 413 ms of the 500 ms allowed. In the mix 30 requests run at a time on one computer together with everything else.

| What | Value |
| --- | --- |
| Date | 2026-12-31 20:32 UTC |
| Commit | fcbbc0c, no uncommitted changes |
| Measured | everything |
| Computer | Apple M5, 10 cores, 16 GB, darwin 27.3.0 |
| Power | AC Power |
| Load at the start and the end | 2.3 and 3.5 |
| Complaints, all waiting | 100000 |
| Complaints, main set | 100004 |
| Facts of the statistics | 100004 complaints, 40000 closings, 500 overdue |
| Reading the history, no limit | 10.5 s |

**Each read on its own**, 10 at a time

| Read | Requests | p50 | p95 | Slowest | Errors |
| --- | --- | --- | --- | --- | --- |
| GET /staff/moderation, page 1 | 200 | 24 ms | 36.5 ms | 47.9 ms | 0 |
| GET /staff/moderation, page 10 | 200 | 22.1 ms | 30.4 ms | 36.1 ms | 0 |
| GET /cities | 200 | 3.9 ms | 15.4 ms | 26.9 ms | 0 |
| GET /cities/{cityId}/districts | 200 | 4.6 ms | 7.6 ms | 9.2 ms | 0 |
| GET /cities/{cityId}/units | 200 | 6.3 ms | 17.1 ms | 26.9 ms | 0 |
| GET /cities/{cityId}/categories | 200 | 4 ms | 5.2 ms | 6.5 ms | 0 |
| GET /cities/{cityId}/limits | 200 | 4.1 ms | 9.3 ms | 13.9 ms | 0 |
| GET /cities/{cityId}/rejection-reasons | 200 | 3.2 ms | 4.8 ms | 5.4 ms | 0 |
| GET /objects/search, "вулиця Хрещатик" | 200 | 72.3 ms | 118.5 ms | 160.9 ms | 0 |
| GET /objects/search, "про" | 200 | 123.9 ms | 175.8 ms | 233.7 ms | 0 |
| GET /objects/search, "садова 4" | 200 | 63.5 ms | 128.3 ms | 178 ms | 0 |
| GET /objects/search, one-letter words | 200 | 273.6 ms | 346.5 ms | 384.2 ms | 0 |
| GET /objects/search, "садова", page 5 | 200 | 83.2 ms | 123.8 ms | 177.4 ms | 0 |
| GET /objects/search, no match | 200 | 68.1 ms | 105.5 ms | 124.7 ms | 0 |
| GET /objects/{id} | 200 | 3.6 ms | 6.2 ms | 24.6 ms | 0 |
| GET /objects/{id}/segments | 200 | 14.5 ms | 27.1 ms | 36.7 ms | 0 |
| GET /objects/{id}/nearby | 200 | 10.9 ms | 18.5 ms | 26 ms | 0 |
| GET /objects/{id}/complaints, page 1 | 200 | 10 ms | 34.6 ms | 57.3 ms | 0 |
| GET /objects/{id}/complaints, page 10 | 200 | 8.1 ms | 13.9 ms | 16.7 ms | 0 |
| GET /complaints/{id} | 200 | 31.2 ms | 48.3 ms | 56.4 ms | 0 |
| GET /auth/providers | 200 | 3.9 ms | 5.7 ms | 7.3 ms | 0 |
| GET /me | 200 | 13 ms | 36.1 ms | 40 ms | 0 |
| GET /me/complaints | 200 | 17.1 ms | 30.5 ms | 34.6 ms | 0 |
| GET /me/complaints/{id} | 200 | 28.3 ms | 45.6 ms | 52.4 ms | 0 |
| GET /me/similar-complaints | 200 | 18.2 ms | 25.9 ms | 44.8 ms | 0 |
| GET /complaints/{id}/subscription | 200 | 11.7 ms | 24.2 ms | 29.9 ms | 0 |
| GET /me/followed-complaints/{id} | 200 | 9.6 ms | 16.4 ms | 32.5 ms | 0 |
| GET /media | 200 | 43.5 ms | 74.9 ms | 95.4 ms | 0 |
| GET /media/{id} | 200 | 7.1 ms | 17.6 ms | 27.2 ms | 0 |
| GET /staff/me | 200 | 13.4 ms | 19.8 ms | 26 ms | 0 |
| GET /staff/complaints, executor, page 1 | 200 | 13.4 ms | 25.9 ms | 40.7 ms | 0 |
| GET /staff/complaints, executor, page 10 | 200 | 14.1 ms | 36.7 ms | 59.8 ms | 0 |
| GET /staff/complaints, executor, only mine | 200 | 27.6 ms | 40.4 ms | 51.1 ms | 0 |
| GET /staff/complaints, controller, page 1 | 200 | 15.9 ms | 23.1 ms | 33.7 ms | 0 |
| GET /staff/complaints, portal admin, page 1 | 200 | 17.1 ms | 31 ms | 50.9 ms | 0 |
| GET /staff/complaints, portal admin, page 10 | 200 | 11.8 ms | 17.1 ms | 24.1 ms | 0 |
| GET /staff/complaints, OPEN | 200 | 15 ms | 20.7 ms | 26.3 ms | 0 |
| GET /staff/complaints, IN_PROGRESS | 200 | 13.2 ms | 20.4 ms | 28.4 ms | 0 |
| GET /staff/complaints, CLOSED | 200 | 15 ms | 25 ms | 41.3 ms | 0 |
| GET /staff/complaints, REJECTED | 200 | 14.5 ms | 20.3 ms | 24.6 ms | 0 |
| GET /staff/complaints, category | 200 | 12.4 ms | 17.9 ms | 20.6 ms | 0 |
| GET /staff/complaints, district | 200 | 11.8 ms | 19.5 ms | 25.9 ms | 0 |
| GET /staff/complaints, from | 200 | 15.9 ms | 25.9 ms | 28.5 ms | 0 |
| GET /staff/complaints, to | 200 | 16 ms | 49.6 ms | 87.1 ms | 0 |
| GET /staff/complaints, priority | 200 | 12.5 ms | 18 ms | 23.3 ms | 0 |
| GET /staff/complaints, no priority | 200 | 14 ms | 19.8 ms | 22.7 ms | 0 |
| GET /staff/complaints, unit | 200 | 12.6 ms | 19.3 ms | 23.1 ms | 0 |
| GET /staff/complaints, five filters | 200 | 11.2 ms | 15 ms | 18.8 ms | 0 |
| GET /staff/complaints, unrouted | 200 | 7.8 ms | 12.2 ms | 13.6 ms | 0 |
| GET /staff/complaints, platform admin, page 1 | 200 | 11.5 ms | 16.3 ms | 19.7 ms | 0 |
| GET /staff/complaints, platform admin, page 10 | 200 | 16.5 ms | 32.9 ms | 60.5 ms | 0 |
| GET /staff/complaints, platform admin, city | 200 | 10.8 ms | 17.1 ms | 20.2 ms | 0 |
| GET /staff/complaints/units | 200 | 9.8 ms | 22.3 ms | 50.4 ms | 0 |
| GET /staff/analytics/summary, present month | 200 | 122.5 ms | 170.4 ms | 224.5 ms | 0 |
| GET /staff/analytics/summary, quarter | 200 | 131.2 ms | 219.6 ms | 268.9 ms | 0 |
| GET /staff/analytics/summary, year | 200 | 129.6 ms | 166 ms | 208 ms | 0 |
| GET /staff/analytics/summary, year, district | 200 | 132 ms | 200.8 ms | 272.6 ms | 0 |
| GET /staff/analytics/summary, year, district and department | 200 | 126.7 ms | 176.9 ms | 203.3 ms | 0 |
| GET /staff/analytics/summary, year, platform admin | 200 | 139.1 ms | 214.4 ms | 270.6 ms | 0 |
| GET /staff/complaints/{id} | 200 | 23.1 ms | 58.1 ms | 74.2 ms | 0 |
| GET /staff/media | 200 | 26.8 ms | 34.2 ms | 134.1 ms | 0 |
| GET /staff/media/{id} | 200 | 5.9 ms | 8.8 ms | 9.6 ms | 0 |
| GET /staff/accounts, platform admin | 200 | 20.5 ms | 30.6 ms | 36.2 ms | 0 |
| GET /staff/accounts, portal admin | 200 | 18.9 ms | 37.8 ms | 60.3 ms | 0 |
| GET /staff/access-requests, platform admin | 200 | 9.7 ms | 12.6 ms | 15.2 ms | 0 |
| GET /staff/access-requests, portal admin | 200 | 9.1 ms | 15.4 ms | 18.6 ms | 0 |
| GET /admin/cities/{cityId}/categories | 200 | 8 ms | 28.4 ms | 55 ms | 0 |
| GET /admin/cities/{cityId}/departments | 200 | 7.1 ms | 10.5 ms | 12.2 ms | 0 |
| GET /admin/cities/{cityId}/routing-rules | 200 | 9.4 ms | 13.3 ms | 16 ms | 0 |
| GET /admin/cities/{cityId}/units | 200 | 6.5 ms | 8.9 ms | 11.7 ms | 0 |
| GET /admin/cities/{cityId}/settings | 200 | 5.8 ms | 8.8 ms | 9.9 ms | 0 |
| GET /admin/cities/{cityId}/rejection-reasons | 200 | 6.4 ms | 9.2 ms | 10.3 ms | 0 |

**All reads mixed**, 30 at a time

| Read | Requests | p50 | p95 | Slowest | Errors |
| --- | --- | --- | --- | --- | --- |
| GET /admin/cities/{cityId}/categories | 327 | 23.9 ms | 61.9 ms | 158.4 ms | 0 |
| GET /admin/cities/{cityId}/departments | 327 | 23.2 ms | 61.5 ms | 151.1 ms | 0 |
| GET /admin/cities/{cityId}/routing-rules | 327 | 27.4 ms | 64.5 ms | 142.3 ms | 0 |
| GET /admin/cities/{cityId}/units | 327 | 24.5 ms | 67.8 ms | 145.7 ms | 0 |
| GET /admin/cities/{cityId}/settings | 327 | 22.9 ms | 59.4 ms | 133.2 ms | 0 |
| GET /admin/cities/{cityId}/rejection-reasons | 326 | 24.7 ms | 59.1 ms | 156.2 ms | 0 |
| GET /me/complaints | 204 | 27.6 ms | 69.5 ms | 156.9 ms | 0 |
| GET /me/complaints/{id} | 204 | 36.2 ms | 90.4 ms | 160.1 ms | 0 |
| GET /me/similar-complaints | 204 | 28.9 ms | 72.6 ms | 158.4 ms | 0 |
| GET /complaints/{id}/subscription | 204 | 26.3 ms | 65.5 ms | 105.7 ms | 0 |
| GET /me/followed-complaints/{id} | 203 | 22.2 ms | 52.5 ms | 132 ms | 0 |
| GET /staff/complaints | 203 | 37.5 ms | 126.8 ms | 449.3 ms | 0 |
| GET /staff/complaints/units | 203 | 27.4 ms | 62.9 ms | 123.5 ms | 0 |
| GET /staff/analytics/summary | 203 | 257.8 ms | 412.9 ms | 703.8 ms | 0 |
| GET /staff/complaints/{id} | 203 | 53.9 ms | 119.3 ms | 188.6 ms | 0 |
| GET /staff/moderation | 203 | 49.8 ms | 104.1 ms | 176.6 ms | 0 |
| GET /me | 220 | 20 ms | 49.7 ms | 106.2 ms | 0 |
| GET /media | 220 | 23.5 ms | 55.4 ms | 107.8 ms | 0 |
| GET /media/{id} | 220 | 21.8 ms | 52.5 ms | 116.4 ms | 0 |
| GET /staff/me | 220 | 31.1 ms | 82.9 ms | 159.4 ms | 0 |
| GET /staff/media | 220 | 24.9 ms | 58.9 ms | 120.8 ms | 0 |
| GET /staff/media/{id} | 220 | 22.5 ms | 61.7 ms | 149 ms | 0 |
| GET /staff/accounts | 220 | 44.8 ms | 96.1 ms | 180.2 ms | 0 |
| GET /staff/access-requests | 219 | 35.9 ms | 89.5 ms | 173.5 ms | 0 |
| GET /cities | 459 | 8.2 ms | 24.4 ms | 66.4 ms | 0 |
| GET /cities/{cityId}/districts | 459 | 12.2 ms | 36.1 ms | 111.4 ms | 0 |
| GET /objects/search | 458 | 48 ms | 325.8 ms | 581.8 ms | 0 |
| GET /objects/{id} | 458 | 7.9 ms | 22.5 ms | 83.2 ms | 0 |
| GET /objects/{id}/segments | 458 | 17.7 ms | 44.7 ms | 89.8 ms | 0 |
| GET /objects/{id}/nearby | 458 | 23.4 ms | 57.1 ms | 125.5 ms | 0 |
| GET /cities/{cityId}/units | 229 | 12.4 ms | 36 ms | 94.7 ms | 0 |
| GET /cities/{cityId}/categories | 229 | 10.5 ms | 31.9 ms | 93.5 ms | 0 |
| GET /cities/{cityId}/limits | 229 | 10.5 ms | 30.2 ms | 122.6 ms | 0 |
| GET /cities/{cityId}/rejection-reasons | 229 | 10.8 ms | 31.3 ms | 94.9 ms | 0 |
| GET /objects/{id}/complaints | 229 | 14.3 ms | 35.2 ms | 92.2 ms | 0 |
| GET /complaints/{id} | 229 | 20.6 ms | 51.5 ms | 105.3 ms | 0 |
| GET /auth/providers | 228 | 3 ms | 9.8 ms | 26.6 ms | 0 |
| All together (judges nothing) | 10106 | 22.1 ms | 95.8 ms | 703.8 ms | 0 |

Most connections to the database at one moment: 76; 200 are allowed and 110 possible.

**District maps**, the middle one of five loads

| District | Drawn | Usable | Slowest | kB | Weak connection |
| --- | --- | --- | --- | --- | --- |
| Darnytskyi district | 2.00 s | 2.02 s | 2.07 s | 791 | 6.01 s |
| Podilskyi district | 2.03 s | 2.05 s | 2.16 s | 867 | 5.56 s |
| Shevchenkivskyi district | 2.06 s | 2.08 s | 2.09 s | 847 | 6.24 s |
| Holosiivskyi District | 1.99 s | 2.00 s | 2.04 s | 773 | 5.87 s |
| Obolonskyi district | 1.91 s | 1.92 s | 1.94 s | 708 | 5.46 s |
| Sviatoshynskyi district | 1.92 s | 1.93 s | 1.97 s | 728 | 5.55 s |
| Desnianskyi district | 1.86 s | 1.87 s | 1.91 s | 666 | 5.26 s |
| Pecherskyi district | 1.93 s | 1.95 s | 1.95 s | 725 | 5.56 s |
| Dniprovskyi district | 1.91 s | 1.93 s | 1.95 s | 727 | 5.60 s |
| Solomianskyi district | 2.15 s | 2.18 s | 2.20 s | 943 | 6.71 s |

**Time of each stage**

| Stage | Time |
| --- | --- |
| checks | 1 s |
| preparation | 72 s |
| restart | 5 s |
| waiting | 10 s |
| data | 25 s |
| reads | 61 s |
| mix | 12 s |
| map | 180 s |
| removal | 1 s |

SPEED: PASSED

## 4. Earlier runs

| Date | Commit | Verdict |
|---|---|---|
| 2026-12-28 08:17 UTC | 4f272ec, with uncommitted changes | `SPEED: PASSED` |
| 2026-12-28 08:27 UTC | 4f272ec, with uncommitted changes | `SPEED: PASSED` |
| 2026-12-30 14:30 UTC | 10f9756, with uncommitted changes, on battery, statistics almost without facts | `SPEED: PASSED` |
