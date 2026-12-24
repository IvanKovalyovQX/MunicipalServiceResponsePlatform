# Security pass: stage1-map-objects

**Verdict: ACCEPTED** (0 blockers, 0 findings).

## Scope and environment

- Section 3.1 of `risk.md`; AC-NFR-07, 08, 09, 10 and AC-16.
- Local acceptance copy `c` (gateway `localhost:4700`, database `geo_acc_c`), Test City. Only localhost was contacted.
- Read-only attacks and reversible changes: one title, one object status and one city status were changed and restored; `geo_object` was locked in an open transaction and rolled back; database connections were switched off and on for `geo_acc_c` only.

## Acceptance criteria

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-07 (bounds) | PASS | 400 `VALIDATION_FAILED`, `application/problem+json`, for: `q` of 2 and 151 characters, 21 words, `limit` 0 and 51, malformed `cursor`, `cityId` and object ID, `q` twice, `q` with NUL, `q` missing. 200 for "цен", a 150-character query, a 20-word query, `limit` 1 and 50. Unknown `cityId`: 404 |
| AC-NFR-08 (hostile input) | PASS | `%%%`, `___`: 400. `a&b!(c):*`, `'; DROP TABLE geo_object; --`, `<img src=x onerror=alert(1)>`: 200 with 0 items. No 5xx. Object count afterwards 132,670, equal to the sum by city and type before. Title set to `<b>X</b>`, to an `<img onerror>` payload and to a U+202E plus 3000-character string, found by "вулиця Центральна, 6": shown literally in results, window and nearby list, no injected elements, no dialogs raised, window `scrollWidth` = `clientWidth` (319). Field sets match spec 5.5 |
| AC-NFR-09 (no query in logs or addresses) | PASS | See below |
| AC-NFR-10 (lock) | PASS | 20 parallel searches: all 503 `SERVICE_UNAVAILABLE`, slowest 2.03 s. `GET /cities` during the lock: 200 in 13 ms. 0 active queries in `geo_acc_c` 3 s after the last search. After release: 200 |
| AC-16 (disabled city) | PASS | Object, segments, nearby, search: 200 before, all 404 `NOT_FOUND` after `city.status='DISABLED'`; the single-section read, its nearby list and `/cities/{c}/districts` also 404. The house 4 link showed "This page does not exist." and "There is no such object." Status restored, 200 again |

### AC-NFR-09 detail

- Markers: "Таємна вулиця 77123" and my own "Зозулина вулиця 88231".
- Phases: normal (UI and API); `geo_object` locked (UI and API, 503); database unreachable (UI and API, 503); also rejected requests (repeated `q`, bad cursor, NUL) and geo-service stopped (gateway 502).
- "PostgreSQL stopped" was simulated, not performed: `ALTER DATABASE geo_acc_c ALLOW_CONNECTIONS false` plus `pg_terminate_backend` for that database only, then reverted. The shared server was never stopped.
- Search for both markers, Cyrillic (case-insensitive) and URL-encoded prefixes: 0 matches in all seven files of `logs-c/`, and 0 in 514 lines of `docker logs msrp-postgres-1 --since 6m`. The gateway 502 request was checked separately in the gateway and geo-service logs: 0 matches.
- PostgreSQL logs the search statement on timeout with placeholders only. This relies on the server not logging bind parameters (the default); I did not test a server configured otherwise.
- Page address and `returnTo` never held the query, in all three database phases. Local and session storage, history state and readable cookies held no marker (checked in the normal and locked phases). Error bodies did not echo it.

## Risk section 3.1

| Item | Result | Evidence |
|---|---|---|
| 1. Hostile `q`, `limit`, `cursor`, IDs | PASS | Also: array and object forms of `q` and `cityId`; forged cursor offsets 0, -1, 10001, 99999 rejected, 10000 gives an empty 200; cursor reused with another query rejected; segments `limit` 0, 201, repeated and bad cursor rejected; invalid UTF-8 and lone surrogate give an empty 200; a 20,000-character query is refused with 431 by the server before the application |
| 2. Bound parameters only | PASS (code reading) | `postgres-object-catalog.ts` passes all values as parameters; the text query is built from normalised words (`toTextQuery`) and passed as `$2` |
| 3. Gateway routes | PASS | Encoded `..` and encoded slashes in IDs give 400 or 404; `/health`, `/health/ready`, `/internal`, `/objects`, extra path suffixes give 404; POST, PUT, PATCH, DELETE on an object give 404; `/objects/search` is matched before `/objects/{id}` |
| 4. No internal fields | PASS | Object: `id, cityId, districtId, districtName, type, status, title, detail, bbox`. Search item adds `kind, segmentCount` and has no `cityId` or `status`. District tile features carry `id` and `area` only (code reading) |
| 5. Inert OSM strings; `?object=` | PASS | Markup inert (above). Non-UUID values of `?object=` (external URL, protocol-relative URL, path traversal, markup) made no `/api/v1/objects` request and showed "no such object". After sign-in, `returnTo` of `//evil.example`, `/%2F%2Fevil.example`, `/\evil.example` and `https://evil.example` all ended at `/`. A wrong city path was corrected to the object's own city and district |
| 6. No query text after forced failures | PASS | AC-NFR-09 above |

Also checked: a hidden object answers 200 with `status: HIDDEN`, has an empty nearby list and is not in search results.

## Notes, not findings

- The public search and object routes have no rate limit. This is the known decision OI-01, to be taken before launch. Under the lock, one client's requests were each ended within about 2 s.
- With the database unreachable, search answers 503 and `GET /cities` answers 502. Both are problem+json without internal detail.
- Bidi control characters in names are returned and placed in the DOM unchanged. They execute nothing; their visual effect was not inspected.

## Not run

- Markup in `detail`, district names and map labels on the canvas (the React and map code has no `innerHTML`, `dangerouslySetInnerHTML` or `setHTML` use in the three source folders searched).
- Hostile strings entering through the OSM importer (titles were set directly in the database).
- Object, segments and nearby reads under lock or database failure.
- Worst-case query cost on Kyiv and sustained load (performance pass).
- Role matrix and session tests (out of scope per `risk.md`).
- Visual inspection of screenshots.

## State left behind (orchestrator action)

- **Copy `c` geo-service now runs outside `stack.mjs`.** I stopped it through the helper port and `POST http://localhost:4798/start/geo-service` did not bring it back: `stack.mjs` has no `geo-service` entry in `START`, so it runs a script named "undefined". I started it myself with the same database and port (process group 30644, output not logged to `logs-c/`). Health, cities and search answer 200. Stopping the stack will not stop this process; use `kill -- -30644`.
- The same helper defect affects every copy, so other passes that use `/start/geo-service` will see it.
- Early in the pass I created scripts (`a.mjs`, `b.mjs`, `c.mjs`, `p.mjs`) and possibly `disabled.png` in `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/sec2/` with shell commands, before the guard blocked a later edit and showed that this agent may write only under `reviews/`. I created no more files there afterwards. No repository file other than this report was written by me.
