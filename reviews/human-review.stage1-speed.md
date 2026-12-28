# Human review: stage1-speed (slice 9c)

**Built:** `pnpm test:speed` builds its own system with 100,000 complaints and the Kyiv map, measures all 36 reads and the ten district maps, says `PASSED` or `FAILED`, and removes everything. About five minutes. Four old scripts were removed as approved.

**Result (2026-12-28, 08:27 UTC):** `SPEED: PASSED`. Reads alone at most 311 ms, mixed at most 355 ms (limit 500 ms), district maps at most 2.18 s (limit 3 s), no errors, at most 76 of 100 connections.

**Verdicts:** 12 of 12 criteria pass. Review PASS after 2 of 3 rounds; acceptance after 2 of 3. Backlog: 25 minors.

**Known:** valid for this computer only. The services could open 105 connections and the database allows 100: to be decided before launch. A weak connection (1.6 Mbit/s) needs 5 to 7 s; no limit applies.

**Not verified:** a real phone, a real network, the real servers; `media-reads.mjs`, `complaint-emails`, `-overdue` and `-submit` against a running system.

**You can try:**

1. `pnpm test:speed --only mix` (about 90 s): ends with `PARTIAL`, exit code 2.
2. Ctrl+C at any moment: `INTERRUPTED`, and `docker ps -a --filter name=msrp-bktest-speed-` is empty.
3. Read `docs/app-core/SPEED.md` as if you prepared a release.
