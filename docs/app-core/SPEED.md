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
- the statistics in six forms: the present month, a quarter, a year, a year of one district, of one district and department, and a year for the platform admin. The 100,000 complaints have their events, `analytics-service` reads them as after an installation, and nothing is measured before it knows every complaint, closing and overdue complaint. In the mix the forms take turns and are judged together;
- the ten district maps of Kyiv, five loads each with an empty cache at 9 Mbit/s and 170 ms. The connection at 1.6 Mbit/s is only written down.

Not covered:

- writing: only reads are judged. The database runs without `fsync`, and a small stand-in replaces the virus scanner;
- a real phone, a real network, and the time to set up a connection. The browser runs at the speed of this computer;
- the mix does not fill the connection pools of `media-service` and `notification-service`, and that of `geo-service` only with the map reads. The peak below is therefore no upper bound. At the time of that run the services together could open 105 connections and PostgreSQL allowed 100. Since stage 2 they can open 110, a backup 8 more, and PostgreSQL allows 200; `scripts/connections.spec.mjs` adds them up;
- the history of the statistics as a limit: the time that `analytics-service` needs to read it is only written down;
- more than one city with a full map, and more than 100,000 complaints.

## 3. Latest full run

This run was made on battery, although section 1 asks for mains power. It passed all the same.

| What | Value |
| --- | --- |
| Date | 2026-12-30 14:30 UTC |
| Commit | 10f9756, with uncommitted changes |
| Measured | everything |
| Computer | Apple M5, 10 cores, 16 GB, darwin 27.3.0 |
| Power | Battery Power |
| Load at the start and the end | 8.1 and 2.6 |
| Complaints, all waiting | 100000 |
| Complaints, main set | 100004 |

**Each read on its own**, 10 at a time

| Read | Requests | p50 | p95 | Slowest | Errors |
| --- | --- | --- | --- | --- | --- |
| GET /staff/moderation, page 1 | 200 | 18.9 ms | 37 ms | 52 ms | 0 |
| GET /staff/moderation, page 10 | 200 | 17.5 ms | 24.2 ms | 28 ms | 0 |
| GET /cities | 200 | 3.3 ms | 8.6 ms | 31.5 ms | 0 |
| GET /cities/{cityId}/districts | 200 | 3.3 ms | 5.9 ms | 9 ms | 0 |
| GET /cities/{cityId}/units | 200 | 4.4 ms | 9.5 ms | 14.4 ms | 0 |
| GET /cities/{cityId}/categories | 200 | 3.4 ms | 4.9 ms | 6.4 ms | 0 |
| GET /cities/{cityId}/limits | 200 | 3.6 ms | 5 ms | 5.5 ms | 0 |
| GET /cities/{cityId}/rejection-reasons | 200 | 3.6 ms | 5.2 ms | 6.4 ms | 0 |
| GET /objects/search, "вулиця Хрещатик" | 200 | 47.3 ms | 70 ms | 118.3 ms | 0 |
| GET /objects/search, "про" | 200 | 104.8 ms | 141.2 ms | 195.6 ms | 0 |
| GET /objects/search, "садова 4" | 200 | 49.9 ms | 62.2 ms | 79 ms | 0 |
| GET /objects/search, one-letter words | 200 | 246.8 ms | 277.4 ms | 313.1 ms | 0 |
| GET /objects/search, "садова", page 5 | 200 | 67.6 ms | 83.6 ms | 91.8 ms | 0 |
| GET /objects/search, no match | 200 | 44.7 ms | 56.1 ms | 63.4 ms | 0 |
| GET /objects/{id} | 200 | 3.2 ms | 5.5 ms | 21.8 ms | 0 |
| GET /objects/{id}/segments | 200 | 10.3 ms | 20.1 ms | 24.3 ms | 0 |
| GET /objects/{id}/nearby | 200 | 9.4 ms | 16 ms | 19.9 ms | 0 |
| GET /objects/{id}/complaints, page 1 | 200 | 8 ms | 15.9 ms | 21.7 ms | 0 |
| GET /objects/{id}/complaints, page 10 | 200 | 6.6 ms | 11.6 ms | 13.8 ms | 0 |
| GET /complaints/{id} | 200 | 11.8 ms | 19.9 ms | 40.5 ms | 0 |
| GET /auth/providers | 200 | 2.4 ms | 3.9 ms | 4.1 ms | 0 |
| GET /me | 200 | 6.6 ms | 9.5 ms | 19.3 ms | 0 |
| GET /me/complaints | 200 | 8.9 ms | 12.2 ms | 15.2 ms | 0 |
| GET /me/complaints/{id} | 200 | 12.2 ms | 17.8 ms | 21.4 ms | 0 |
| GET /me/similar-complaints | 200 | 9.3 ms | 13.2 ms | 16.3 ms | 0 |
| GET /complaints/{id}/subscription | 200 | 5.8 ms | 8.3 ms | 9.2 ms | 0 |
| GET /me/followed-complaints/{id} | 200 | 6.3 ms | 8.9 ms | 11.5 ms | 0 |
| GET /media | 200 | 23.8 ms | 27.9 ms | 41.1 ms | 0 |
| GET /media/{id} | 200 | 5.6 ms | 8 ms | 9.7 ms | 0 |
| GET /staff/me | 200 | 8.5 ms | 12.9 ms | 17.1 ms | 0 |
| GET /staff/complaints, executor, page 1 | 200 | 10.7 ms | 15.3 ms | 16.9 ms | 0 |
| GET /staff/complaints, executor, page 10 | 200 | 10.5 ms | 14.1 ms | 16.2 ms | 0 |
| GET /staff/complaints, executor, only mine | 200 | 21 ms | 29.2 ms | 37.7 ms | 0 |
| GET /staff/complaints, controller, page 1 | 200 | 11.3 ms | 14.5 ms | 17.1 ms | 0 |
| GET /staff/complaints, portal admin, page 1 | 200 | 11 ms | 17.8 ms | 23.8 ms | 0 |
| GET /staff/complaints, portal admin, page 10 | 200 | 12.1 ms | 18.2 ms | 25.9 ms | 0 |
| GET /staff/complaints, OPEN | 200 | 10.9 ms | 18.2 ms | 31 ms | 0 |
| GET /staff/complaints, IN_PROGRESS | 200 | 11.6 ms | 16.6 ms | 21.5 ms | 0 |
| GET /staff/complaints, CLOSED | 200 | 11 ms | 14.7 ms | 16.2 ms | 0 |
| GET /staff/complaints, REJECTED | 200 | 10.7 ms | 14.1 ms | 16.9 ms | 0 |
| GET /staff/complaints, category | 200 | 10.5 ms | 16.8 ms | 23.6 ms | 0 |
| GET /staff/complaints, district | 200 | 12.7 ms | 17 ms | 23.5 ms | 0 |
| GET /staff/complaints, from | 200 | 11.4 ms | 17.4 ms | 19.4 ms | 0 |
| GET /staff/complaints, to | 200 | 11.4 ms | 16.3 ms | 19.7 ms | 0 |
| GET /staff/complaints, priority | 200 | 11 ms | 15.1 ms | 18.3 ms | 0 |
| GET /staff/complaints, no priority | 200 | 10.8 ms | 14.7 ms | 16.3 ms | 0 |
| GET /staff/complaints, unit | 200 | 10.4 ms | 14.7 ms | 16.2 ms | 0 |
| GET /staff/complaints, five filters | 200 | 8.9 ms | 11.8 ms | 14.1 ms | 0 |
| GET /staff/complaints, unrouted | 200 | 7.5 ms | 11.5 ms | 13.9 ms | 0 |
| GET /staff/complaints, platform admin, page 1 | 200 | 10.6 ms | 18.8 ms | 23.1 ms | 0 |
| GET /staff/complaints, platform admin, page 10 | 200 | 11.3 ms | 15 ms | 16.5 ms | 0 |
| GET /staff/complaints, platform admin, city | 200 | 9.9 ms | 13.7 ms | 17 ms | 0 |
| GET /staff/complaints/units | 200 | 8.6 ms | 14.9 ms | 16.4 ms | 0 |
| GET /staff/complaints/{id} | 200 | 14.5 ms | 20.1 ms | 26.3 ms | 0 |
| GET /staff/media | 200 | 23.9 ms | 29.7 ms | 36.2 ms | 0 |
| GET /staff/media/{id} | 200 | 5.7 ms | 8.4 ms | 15.8 ms | 0 |
| GET /staff/accounts, platform admin | 200 | 14.8 ms | 21.7 ms | 25.3 ms | 0 |
| GET /staff/accounts, portal admin | 200 | 13.8 ms | 16.8 ms | 19.7 ms | 0 |
| GET /staff/access-requests, platform admin | 200 | 8.8 ms | 11.2 ms | 12.8 ms | 0 |
| GET /staff/access-requests, portal admin | 200 | 8.9 ms | 12 ms | 15.9 ms | 0 |
| GET /admin/cities/{cityId}/categories | 200 | 5.7 ms | 9.4 ms | 13.4 ms | 0 |
| GET /admin/cities/{cityId}/departments | 200 | 5.7 ms | 8.8 ms | 10.1 ms | 0 |
| GET /admin/cities/{cityId}/routing-rules | 200 | 7.4 ms | 10.4 ms | 12.3 ms | 0 |
| GET /admin/cities/{cityId}/units | 200 | 5.7 ms | 7.6 ms | 9.6 ms | 0 |
| GET /admin/cities/{cityId}/settings | 200 | 6 ms | 9.1 ms | 10.1 ms | 0 |
| GET /admin/cities/{cityId}/rejection-reasons | 200 | 5.8 ms | 7.8 ms | 8.7 ms | 0 |

**All reads mixed**, 30 at a time

| Read | Requests | p50 | p95 | Slowest | Errors |
| --- | --- | --- | --- | --- | --- |
| GET /admin/cities/{cityId}/categories | 305 | 16 ms | 29 ms | 42.3 ms | 0 |
| GET /admin/cities/{cityId}/departments | 305 | 15.4 ms | 33 ms | 61 ms | 0 |
| GET /admin/cities/{cityId}/routing-rules | 305 | 18.6 ms | 34.2 ms | 50.8 ms | 0 |
| GET /admin/cities/{cityId}/units | 304 | 16.5 ms | 30.6 ms | 127 ms | 0 |
| GET /admin/cities/{cityId}/settings | 304 | 16.1 ms | 30.6 ms | 43 ms | 0 |
| GET /admin/cities/{cityId}/rejection-reasons | 304 | 15.7 ms | 30.6 ms | 39.9 ms | 0 |
| GET /me/complaints | 332 | 18.1 ms | 33.7 ms | 44.8 ms | 0 |
| GET /me/complaints/{id} | 332 | 23.9 ms | 41.1 ms | 51 ms | 0 |
| GET /me/similar-complaints | 332 | 18.9 ms | 35.1 ms | 76.2 ms | 0 |
| GET /complaints/{id}/subscription | 332 | 16.5 ms | 31.5 ms | 45.5 ms | 0 |
| GET /me/followed-complaints/{id} | 332 | 14.4 ms | 26.7 ms | 93.3 ms | 0 |
| GET /staff/complaints | 332 | 23.1 ms | 43.8 ms | 68.7 ms | 0 |
| GET /staff/complaints/units | 331 | 19 ms | 34.2 ms | 54.3 ms | 0 |
| GET /staff/complaints/{id} | 331 | 35.2 ms | 56.7 ms | 85.3 ms | 0 |
| GET /staff/moderation | 331 | 32.6 ms | 55.2 ms | 110.3 ms | 0 |
| GET /me | 201 | 13.8 ms | 23.1 ms | 38 ms | 0 |
| GET /media | 201 | 18.2 ms | 29.2 ms | 43.7 ms | 0 |
| GET /media/{id} | 201 | 15.7 ms | 27.3 ms | 46.2 ms | 0 |
| GET /staff/me | 201 | 21.2 ms | 36.7 ms | 72.9 ms | 0 |
| GET /staff/media | 201 | 18.1 ms | 31.9 ms | 38.3 ms | 0 |
| GET /staff/media/{id} | 200 | 15.4 ms | 30.1 ms | 42.9 ms | 0 |
| GET /staff/accounts | 200 | 27.1 ms | 44 ms | 64.1 ms | 0 |
| GET /staff/access-requests | 200 | 23.5 ms | 38.8 ms | 52.1 ms | 0 |
| GET /cities | 217 | 5.6 ms | 12.2 ms | 87.6 ms | 0 |
| GET /cities/{cityId}/districts | 217 | 8.6 ms | 17 ms | 42.2 ms | 0 |
| GET /objects/search | 216 | 132.4 ms | 322.9 ms | 439.5 ms | 0 |
| GET /objects/{id} | 216 | 5.6 ms | 12.3 ms | 32 ms | 0 |
| GET /objects/{id}/segments | 216 | 13.1 ms | 22.5 ms | 52 ms | 0 |
| GET /objects/{id}/nearby | 216 | 20 ms | 47.1 ms | 79 ms | 0 |
| GET /cities/{cityId}/units | 209 | 8.7 ms | 18 ms | 30.8 ms | 0 |
| GET /cities/{cityId}/categories | 208 | 7.3 ms | 16.2 ms | 30.5 ms | 0 |
| GET /cities/{cityId}/limits | 208 | 7.1 ms | 14.5 ms | 29.6 ms | 0 |
| GET /cities/{cityId}/rejection-reasons | 208 | 6.8 ms | 15.2 ms | 21.7 ms | 0 |
| GET /objects/{id}/complaints | 208 | 10.1 ms | 18.3 ms | 23.3 ms | 0 |
| GET /complaints/{id} | 208 | 13.8 ms | 26.3 ms | 40.8 ms | 0 |
| GET /auth/providers | 208 | 2.5 ms | 4.3 ms | 6.7 ms | 0 |
| All together (judges nothing) | 9172 | 16.7 ms | 42.9 ms | 439.5 ms | 0 |

Most connections to the database at one moment: 77; 100 are allowed and 105 possible.

**District maps**, the middle one of five loads

| District | Drawn | Usable | Slowest | kB | Weak connection |
| --- | --- | --- | --- | --- | --- |
| Darnytskyi district | 2.00 s | 2.02 s | 2.10 s | 788 | 5.97 s |
| Podilskyi district | 2.02 s | 2.04 s | 2.06 s | 797 | 5.51 s |
| Solomianskyi district | 2.17 s | 2.19 s | 2.20 s | 940 | 6.70 s |
| Desnianskyi district | 1.86 s | 1.88 s | 1.91 s | 663 | 5.27 s |
| Obolonskyi district | 1.90 s | 1.92 s | 1.92 s | 705 | 5.48 s |
| Holosiivskyi District | 1.98 s | 1.99 s | 2.01 s | 770 | 5.87 s |
| Sviatoshynskyi district | 1.90 s | 1.92 s | 1.96 s | 725 | 5.58 s |
| Pecherskyi district | 1.93 s | 1.95 s | 1.96 s | 722 | 5.56 s |
| Dniprovskyi district | 1.93 s | 1.95 s | 1.96 s | 724 | 5.56 s |
| Shevchenkivskyi district | 2.06 s | 2.07 s | 2.09 s | 845 | 6.25 s |

**Time of each stage**

| Stage | Time |
| --- | --- |
| checks | 0 s |
| preparation | 52 s |
| restart | 3 s |
| waiting | 8 s |
| data | 8 s |
| reads | 31 s |
| mix | 7 s |
| map | 180 s |
| removal | 1 s |

SPEED: PASSED

## 4. Earlier runs

| Date | Commit | Verdict |
|---|---|---|
| 2026-12-28 08:17 UTC | 4f272ec, with uncommitted changes | `SPEED: PASSED` |
| 2026-12-28 08:27 UTC | 4f272ec, with uncommitted changes | `SPEED: PASSED` |
