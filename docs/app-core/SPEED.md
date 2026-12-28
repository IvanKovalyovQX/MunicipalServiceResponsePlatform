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

It takes about five minutes. The command builds its own system with 100,000 complaints, measures it and removes it. It never uses your data, `.env` or the settings of your terminal.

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
- the ten district maps of Kyiv, five loads each with an empty cache at 9 Mbit/s and 170 ms. The connection at 1.6 Mbit/s is only written down.

Not covered:

- writing: only reads are judged. The database runs without `fsync`, and a small stand-in replaces the virus scanner;
- a real phone, a real network, and the time to set up a connection. The browser runs at the speed of this computer;
- the mix does not fill the connection pools of `media-service` and `notification-service`, and that of `geo-service` only with the map reads. The services together could open 105 connections and PostgreSQL allows 100, so the peak below is no upper bound. This has to be decided before the launch;
- more than one city with a full map, and more than 100,000 complaints.

## 3. Latest full run

| What | Value |
| --- | --- |
| Date | 2026-12-28 08:27 UTC |
| Commit | 4f272ec, with uncommitted changes |
| Measured | everything |
| Computer | Apple M5, 10 cores, 16 GB, darwin 27.3.0 |
| Power | AC Power |
| Load at the start and the end | 4.0 and 3.5 |
| Complaints, all waiting | 100000 |
| Complaints, main set | 100004 |

**Each read on its own**, 10 at a time

| Read | Requests | p50 | p95 | Slowest | Errors |
| --- | --- | --- | --- | --- | --- |
| GET /staff/moderation, page 1 | 200 | 18.3 ms | 28.8 ms | 46.3 ms | 0 |
| GET /staff/moderation, page 10 | 200 | 17.5 ms | 24.1 ms | 39 ms | 0 |
| GET /cities | 200 | 3.6 ms | 8.8 ms | 27.2 ms | 0 |
| GET /cities/{cityId}/districts | 200 | 3.2 ms | 7.1 ms | 10.7 ms | 0 |
| GET /cities/{cityId}/units | 200 | 4.1 ms | 9.3 ms | 20.8 ms | 0 |
| GET /cities/{cityId}/categories | 200 | 3.5 ms | 5.1 ms | 5.4 ms | 0 |
| GET /cities/{cityId}/limits | 200 | 3.5 ms | 4.9 ms | 5.4 ms | 0 |
| GET /cities/{cityId}/rejection-reasons | 200 | 3.2 ms | 5.2 ms | 6.6 ms | 0 |
| GET /objects/search, "вулиця Хрещатик" | 200 | 54.1 ms | 97.1 ms | 176.4 ms | 0 |
| GET /objects/search, "про" | 200 | 101.3 ms | 120.6 ms | 135.5 ms | 0 |
| GET /objects/search, "садова 4" | 200 | 50.9 ms | 66.4 ms | 76.5 ms | 0 |
| GET /objects/search, one-letter words | 200 | 251.3 ms | 311.2 ms | 387.6 ms | 0 |
| GET /objects/search, "садова", page 5 | 200 | 69 ms | 81.8 ms | 101.3 ms | 0 |
| GET /objects/search, no match | 200 | 47.6 ms | 61.9 ms | 75.1 ms | 0 |
| GET /objects/{id} | 200 | 3.1 ms | 5.4 ms | 19.2 ms | 0 |
| GET /objects/{id}/segments | 200 | 9.1 ms | 14.9 ms | 20.4 ms | 0 |
| GET /objects/{id}/nearby | 200 | 8.8 ms | 15.7 ms | 24 ms | 0 |
| GET /objects/{id}/complaints, page 1 | 200 | 7.3 ms | 12 ms | 23.6 ms | 0 |
| GET /objects/{id}/complaints, page 10 | 200 | 6.7 ms | 14.8 ms | 20.3 ms | 0 |
| GET /complaints/{id} | 200 | 12 ms | 22.6 ms | 34.7 ms | 0 |
| GET /auth/providers | 200 | 2.3 ms | 3.5 ms | 3.7 ms | 0 |
| GET /me | 200 | 6.7 ms | 9.6 ms | 18.5 ms | 0 |
| GET /me/complaints | 200 | 9.2 ms | 13.4 ms | 17.3 ms | 0 |
| GET /me/complaints/{id} | 200 | 12.7 ms | 18.1 ms | 21.5 ms | 0 |
| GET /me/similar-complaints | 200 | 8.8 ms | 13.5 ms | 14.7 ms | 0 |
| GET /complaints/{id}/subscription | 200 | 6.3 ms | 8.2 ms | 9.4 ms | 0 |
| GET /me/followed-complaints/{id} | 200 | 5.9 ms | 8.1 ms | 8.7 ms | 0 |
| GET /media | 200 | 23.8 ms | 27.9 ms | 33.5 ms | 0 |
| GET /media/{id} | 200 | 5.8 ms | 7.6 ms | 8.6 ms | 0 |
| GET /staff/me | 200 | 9.1 ms | 20.4 ms | 26.2 ms | 0 |
| GET /staff/complaints, executor, page 1 | 200 | 10.7 ms | 17.9 ms | 41 ms | 0 |
| GET /staff/complaints, executor, page 10 | 200 | 11.1 ms | 15.7 ms | 18.2 ms | 0 |
| GET /staff/complaints, executor, only mine | 200 | 20.4 ms | 27.7 ms | 36.1 ms | 0 |
| GET /staff/complaints, controller, page 1 | 200 | 10.2 ms | 15.4 ms | 19.5 ms | 0 |
| GET /staff/complaints, portal admin, page 1 | 200 | 10.4 ms | 13.6 ms | 14.8 ms | 0 |
| GET /staff/complaints, portal admin, page 10 | 200 | 10.5 ms | 13.6 ms | 15.9 ms | 0 |
| GET /staff/complaints, OPEN | 200 | 11.1 ms | 17.6 ms | 22.7 ms | 0 |
| GET /staff/complaints, IN_PROGRESS | 200 | 11.7 ms | 14.8 ms | 16 ms | 0 |
| GET /staff/complaints, CLOSED | 200 | 10.8 ms | 14.9 ms | 18 ms | 0 |
| GET /staff/complaints, REJECTED | 200 | 10.5 ms | 16 ms | 18.5 ms | 0 |
| GET /staff/complaints, category | 200 | 10.3 ms | 13.9 ms | 17.7 ms | 0 |
| GET /staff/complaints, district | 200 | 10.2 ms | 13.1 ms | 15.4 ms | 0 |
| GET /staff/complaints, from | 200 | 11 ms | 15.1 ms | 17.1 ms | 0 |
| GET /staff/complaints, to | 200 | 11.1 ms | 15.7 ms | 18.7 ms | 0 |
| GET /staff/complaints, priority | 200 | 10.4 ms | 14.7 ms | 18.4 ms | 0 |
| GET /staff/complaints, no priority | 200 | 10.4 ms | 14.7 ms | 16.4 ms | 0 |
| GET /staff/complaints, unit | 200 | 10.1 ms | 15.7 ms | 17.4 ms | 0 |
| GET /staff/complaints, five filters | 200 | 8.6 ms | 12.1 ms | 18.4 ms | 0 |
| GET /staff/complaints, unrouted | 200 | 7.5 ms | 12.4 ms | 14.7 ms | 0 |
| GET /staff/complaints, platform admin, page 1 | 200 | 10.7 ms | 14.3 ms | 15.8 ms | 0 |
| GET /staff/complaints, platform admin, page 10 | 200 | 11.5 ms | 20.9 ms | 26.3 ms | 0 |
| GET /staff/complaints, platform admin, city | 200 | 11.4 ms | 15.5 ms | 19.1 ms | 0 |
| GET /staff/complaints/units | 200 | 7.2 ms | 10.7 ms | 11.4 ms | 0 |
| GET /staff/complaints/{id} | 200 | 14.8 ms | 20.3 ms | 25.7 ms | 0 |
| GET /staff/media | 200 | 24.2 ms | 34.5 ms | 100.2 ms | 0 |
| GET /staff/media/{id} | 200 | 6 ms | 8.5 ms | 10.7 ms | 0 |
| GET /staff/accounts, platform admin | 200 | 14.4 ms | 18.6 ms | 21.4 ms | 0 |
| GET /staff/accounts, portal admin | 200 | 13.9 ms | 17.8 ms | 20.1 ms | 0 |
| GET /staff/access-requests, platform admin | 200 | 8.8 ms | 11.4 ms | 12.7 ms | 0 |
| GET /staff/access-requests, portal admin | 200 | 8.4 ms | 10.5 ms | 12.8 ms | 0 |
| GET /admin/cities/{cityId}/categories | 200 | 5.7 ms | 9.6 ms | 13.1 ms | 0 |
| GET /admin/cities/{cityId}/departments | 200 | 5.4 ms | 8.1 ms | 8.9 ms | 0 |
| GET /admin/cities/{cityId}/routing-rules | 200 | 8 ms | 12.1 ms | 13.9 ms | 0 |
| GET /admin/cities/{cityId}/units | 200 | 6.2 ms | 8.8 ms | 11.2 ms | 0 |
| GET /admin/cities/{cityId}/settings | 200 | 5.9 ms | 8.3 ms | 8.9 ms | 0 |
| GET /admin/cities/{cityId}/rejection-reasons | 200 | 5.4 ms | 7.8 ms | 8.6 ms | 0 |

**All reads mixed**, 30 at a time

| Read | Requests | p50 | p95 | Slowest | Errors |
| --- | --- | --- | --- | --- | --- |
| GET /admin/cities/{cityId}/categories | 307 | 16.2 ms | 29.7 ms | 50.4 ms | 0 |
| GET /admin/cities/{cityId}/departments | 307 | 16.6 ms | 30 ms | 43.9 ms | 0 |
| GET /admin/cities/{cityId}/routing-rules | 307 | 18.3 ms | 32.6 ms | 52 ms | 0 |
| GET /admin/cities/{cityId}/units | 307 | 16.9 ms | 29.6 ms | 45.2 ms | 0 |
| GET /admin/cities/{cityId}/settings | 307 | 16.2 ms | 29.4 ms | 45 ms | 0 |
| GET /admin/cities/{cityId}/rejection-reasons | 307 | 16 ms | 27 ms | 45.3 ms | 0 |
| GET /me/complaints | 334 | 17.9 ms | 32.2 ms | 49.2 ms | 0 |
| GET /me/complaints/{id} | 334 | 23.3 ms | 37.6 ms | 62 ms | 0 |
| GET /me/similar-complaints | 334 | 19 ms | 32.9 ms | 65.4 ms | 0 |
| GET /complaints/{id}/subscription | 334 | 16.5 ms | 29.6 ms | 49.4 ms | 0 |
| GET /me/followed-complaints/{id} | 334 | 14.4 ms | 25.6 ms | 55.4 ms | 0 |
| GET /staff/complaints | 334 | 23.5 ms | 43.7 ms | 116.1 ms | 0 |
| GET /staff/complaints/units | 334 | 19.3 ms | 32.2 ms | 44.9 ms | 0 |
| GET /staff/complaints/{id} | 334 | 33.7 ms | 52.2 ms | 87.8 ms | 0 |
| GET /staff/moderation | 333 | 33.3 ms | 62.6 ms | 109.6 ms | 0 |
| GET /me | 201 | 13.7 ms | 25.2 ms | 40.4 ms | 0 |
| GET /media | 201 | 17.3 ms | 33.1 ms | 61.5 ms | 0 |
| GET /media/{id} | 201 | 15.1 ms | 27.9 ms | 45.6 ms | 0 |
| GET /staff/me | 201 | 20.9 ms | 35.7 ms | 60.2 ms | 0 |
| GET /staff/media | 200 | 18.5 ms | 29.1 ms | 49.7 ms | 0 |
| GET /staff/media/{id} | 200 | 15.9 ms | 27.3 ms | 41.2 ms | 0 |
| GET /staff/accounts | 200 | 27.3 ms | 45.1 ms | 68.1 ms | 0 |
| GET /staff/access-requests | 200 | 23.7 ms | 39.8 ms | 51.9 ms | 0 |
| GET /cities | 204 | 5.8 ms | 13.1 ms | 39.8 ms | 0 |
| GET /cities/{cityId}/districts | 204 | 8.2 ms | 17.1 ms | 44.3 ms | 0 |
| GET /objects/search | 204 | 142.6 ms | 354.7 ms | 440 ms | 0 |
| GET /objects/{id} | 204 | 5.6 ms | 12.8 ms | 96.5 ms | 0 |
| GET /objects/{id}/segments | 204 | 11.8 ms | 23.9 ms | 47.6 ms | 0 |
| GET /objects/{id}/nearby | 203 | 20.3 ms | 42.9 ms | 133.5 ms | 0 |
| GET /cities/{cityId}/units | 214 | 7.9 ms | 16.8 ms | 23.1 ms | 0 |
| GET /cities/{cityId}/categories | 214 | 6.9 ms | 14.4 ms | 31.4 ms | 0 |
| GET /cities/{cityId}/limits | 214 | 6.9 ms | 15.3 ms | 24.4 ms | 0 |
| GET /cities/{cityId}/rejection-reasons | 214 | 6.7 ms | 13.8 ms | 19.7 ms | 0 |
| GET /objects/{id}/complaints | 214 | 9.5 ms | 18.3 ms | 33.3 ms | 0 |
| GET /complaints/{id} | 214 | 14.4 ms | 24.8 ms | 34.1 ms | 0 |
| GET /auth/providers | 213 | 2.6 ms | 5.1 ms | 13.2 ms | 0 |
| All together (judges nothing) | 9171 | 16.7 ms | 42.6 ms | 440 ms | 0 |

Most connections to the database at one moment: 76; 100 are allowed and 105 possible.

**District maps**, the middle one of five loads

| District | Drawn | Usable | Slowest | kB | Weak connection |
| --- | --- | --- | --- | --- | --- |
| Shevchenkivskyi district | 2.03 s | 2.06 s | 2.20 s | 840 | 6.23 s |
| Desnianskyi district | 1.85 s | 1.87 s | 1.88 s | 658 | 5.23 s |
| Obolonskyi district | 1.91 s | 1.92 s | 1.94 s | 700 | 5.42 s |
| Sviatoshynskyi district | 2.09 s | 2.11 s | 2.12 s | 871 | 6.28 s |
| Pecherskyi district | 1.92 s | 1.94 s | 1.95 s | 716 | 5.53 s |
| Solomianskyi district | 2.16 s | 2.18 s | 2.19 s | 935 | 6.70 s |
| Darnytskyi district | 1.99 s | 2.01 s | 2.02 s | 782 | 5.88 s |
| Holosiivskyi District | 1.99 s | 2.00 s | 2.00 s | 765 | 5.84 s |
| Dniprovskyi district | 1.93 s | 1.95 s | 1.95 s | 719 | 5.54 s |
| Podilskyi district | 2.03 s | 2.05 s | 2.06 s | 792 | 6.31 s |

**Time of each stage**

| Stage | Time |
| --- | --- |
| checks | 0 s |
| preparation | 56 s |
| restart | 3 s |
| waiting | 9 s |
| data | 8 s |
| reads | 31 s |
| mix | 7 s |
| map | 183 s |
| removal | 1 s |

Verdict: `SPEED: PASSED`

## 4. Earlier runs

| Date | Commit | Verdict |
|---|---|---|
| 2026-12-28 08:17 UTC | 4f272ec, with uncommitted changes | `SPEED: PASSED` |
