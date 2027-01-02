# Risk: stage3-boundary-publish, slice 12c-3c (2027-01-02)

Basis: `reviews/reconcile.stage3-boundary-publish.md` (P-1 to P-14), both BA reports of 12c-3, `reviews/backlog.stage3-edited-borders.md`, the risk of `stage3-boundary-preview`, the map-update publication, supervisor and queue, the staging lock, the boundary store and `DRAFT_CHANGES`, saved data and renewal, the pools, the panel's save tasks and session. The spec of this slice was not read. Nothing was run; all statements about code come from reading it. `GEO` is `services/geo-service/src`, `IMP` is `GEO/map-import`, `AP` is `apps/admin-panel/src`.

**Lane: critical.** It changes the district of objects for all residents and has no undo (P-7).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | New admin write that changes a whole city, by session cookie; owner doubt of `AP` can be lifted by a late answer (edited-borders backlog 1) |
| `data-integrity` | Writes districts, `geo_object`, `city.boundary`, release, log and draft in one job beside map updates, imports and drafts; new migration |
| `perf` | All tiles of a city made again; tens of thousands of rows written under the city row lock |
| `external-input` | District names of OpenStreetMap and drawn outlines go into the log, the tiles and the next Overpass query |
| `ui` | Confirmation, tick, states, failure and result on the boundaries page; reason on the map-update page |
| `public-contract` | New routes and states in `api.yaml`, gateway route list, pacts; audit action; `ROLLBACK.md` |

Not marked: `pii` (the log holds the admin ID, outlines and counts; no resident data), `money`.

## 2. Required specialist passes

All by reading only; no browser testers.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | Role and CSRF on confirm and state, owner after every wait and in the open dialog, actor of the log taken from the session, confirm body cannot carry outlines or numbers, permission matrix and gateway list, nothing of complaints or outlines in service logs |
| performance | yes | perf, data-integrity | Confirm within the gateway's 5 s, length and locks of the job, statement plans for the largest change, polling and log entry size, memory of tile making, connections |
| accessibility | yes | ui | Dialog, tick with its error, focus after the dialog, waiting, publishing, published and failed announced once, 360 px, not by colour |

## 3. NFR criteria needed

1. Confirming answers within the gateway limit without counting or drawing anything; the state is a small read with no outlines. A publication ends, published or failed, within 60 minutes of its confirmation, and an abandoned one stops blocking map updates.
2. At every moment residents, search and new complaints see either the whole old or the whole new state. Any failure before the commit leaves districts, objects, release, draft and log unchanged, and publishing can be repeated.
3. One confirmation gives at most one publication and exactly one log entry, whose pairs, types and numbers equal the rows the same transaction wrote.

## 4. Gaps the criteria and test plan must cover

| # | Severity | Gap and scenario | Lowest layer |
|---|---|---|---|
| G-1 | blocker | **Order inside the transaction: nothing moves.** `DRAFT_CHANGES` finds candidates from the difference between `district.boundary` and the draft. If the job writes the outlines or `manually_edited_at` first, or removes the draft first, the difference is empty: borders change, no object moves, the log says 0. (The order in BA technical 6 reads that way.) Compute the changes once into a temporary result, refuse from it, write objects, log and numbers from it, then outlines and draft. Do not recompute | API: moved objects and numbers equal the preview of the same draft |
| G-2 | blocker | **Publishing something other than what was seen.** Confirm repeats version, base and release ID; confirm **and** job check all three after the locks. A save, discard or colleague's draft after confirm fails the job and keeps the newer draft (or is refused; the spec picks one, the check stays). Same SQL and same domain refusals as the preview (outside, emptied), on the job's own rows. No `mergeCity`, no staging rows, no saved download. Only `district_id` changes on objects, never their edit mark. Mark exactly the drafted districts. No "Publish" with unsaved work, an out-of-date draft, a preview or problem check that is unfinished, or figures of another moment. Say whether the server checks the tick for new overlaps and gaps; if not, record that it is the page only | API (stale version, base, release; save after confirm); unit; Storybook |
| G-3 | blocker | **Two map jobs, or none possible.** The unique index "one running on the platform" covers `map_update` only; a second state table shares nothing with it. Confirm must look at both under `lockMapUpdates`, and start and confirm of an update, city change of source, and `UpdateQueue.take` must see border jobs. Without that, both pass at once, or both are taken. A dead border job must be judged by lease and time limit as updates are, or it blocks every map update | API (update running, border job running, both directions); unit (expiry) |
| G-4 | blocker | **Lock order and deadlock.** Job: staging advisory lock (session), then city row `FOR UPDATE`, and no `map-update` lock while it holds that row. Confirm: city row, then `map-update` lock, then state rows, as `postgres-city-store.ts` does; the reverse order deadlocks with a city change. The map-update store takes no city row and must stay so. Job writes its state row only at the end. Without the staging lock a preparation stages old borders against the new release, and a command import merges over the publication; with it, releases are read again **after** the wait. `takeStaging` writes `waiting_for_import` to `map_update` by name: give it the right table | API (held locks); unit; read |
| G-5 | blocker | **Release marks.** Copy `update_id`, `data_date`, `data_version` of the release before; `data_release_id = COALESCE(previous.data_release_id, previous.id)`, or the **second** border publication points at a border release and the saved data is lost: renewal fails and search answers 503. Do not write `MAP_DATA_VERSION`, do not write a saved-data mark, do not draw an outdated city as current. A waiting report goes `OUT_OF_DATE` | API (two publications in a row, then release row and renewal); unit |
| G-6 | major | **Crash, kill, time limit.** Tiles are uploaded before the commit: a crash leaves unused files under a new release ID, never overwrite a key. Keep the guard of the map publication: final state update by holder, lease and 60 minutes, in the same transaction. Name the connection `map-update-<id>` (or extend `endSessions`), or a dead job keeps the city row for up to an hour. Remove containers on every end. A lost `COMMIT` answer must not turn `PUBLISHED` into failed, also not in the log line. No job continues after a restart or a restore (state in `osm_import`) | unit (fake database, supervisor, draw and upload failing) ; API for one real failure if the stack can cause it |
| G-7 | major | **Lost answer and double click.** A 202 that never arrives, then a repeat: one publication, the second gets "already running" or "stale", never a second log entry. After success the draft is gone: the page must read the state and say "published", not "discarded by a colleague" or "failed". The state names which confirmation it is, because a colleague's next one overwrites the single row. The publish task has a time limit and releases the page (as `TASK_LIMIT_MS`), and "no answer" never reads as "not published" | API (two parallel confirms); unit; Storybook |
| G-8 | major | **Wrong person's session.** Fix backlog 1 of 12c-3a **before** the button exists: only a request started after the last `doubtOwner` restores ownership. Sign-out or another sign-in closes the dialog and clears tick, seen figures and pending confirm. The log takes `confirmedBy` from the session that confirmed; a left page says the outcome only to the same owner | unit (late `getMe`); Storybook; API (401, 403, CSRF) |
| G-9 | major | **Numbers in the log.** From the job's transaction, never from the client or the preview: old and new outline read before the overwrite, names, version, release before and after, moved counts by type and pair. One entry per publication, none for a failure. No open-complaint figure unless the spec asks (it is "now" and not transactional). Nothing shows `geo_audit_log` in the panel: state that the old outlines can be read from the database only, so "correct with a new draft" means drawing by eye | API (entry equals rows written); read |
| G-10 | major | **A complaint sent during the switch.** `complaint-service` reads object and district before it saves: a read before the commit stores old district with old unit, after it the new pair, never a mix. It must take both from one read. Old complaints keep district, unit, snapshot and statistics. A moved object can now meet a district with no route: the complaint goes to "Unrouted"; say so in the help or the confirmation | API (complaint before and after, route differs, district without route) |
| G-11 | major | **Limits for a large city.** Confirm must not count (admin pool 2 s). The job has 10 minutes a statement, 10 a container, 60 in all; 51,000 moved rows plus `ANALYZE` plus 11 tile sets under the city row lock, so city changes and draft saves of that city answer 503 meanwhile: the page must say why. Update by ID from the temporary result, not row by row. Log entry up to about 0.4 MB, higher with 10,000-point outlines: bounded by the draft's byte limit, and no list or state route returns it. Kyiv time and memory are **unmeasured** | read; API (limit paths on a small city) |
| G-12 | major | **The next map update of an edited city.** This slice sets the first edit mark ever. A kept border of up to 10,000 points goes into two Overpass `poly` statements (backlog 2): if too slow, the city can no longer be updated, with no way to remove the mark. Try one large district before release, or simplify as the backlog says. Also backlog 4 and 5 (renewal passes kept borders) belong here | unit (query, renewal); hand trial (needs permission) |
| G-13 | major | **Deployment and going back.** Order: migration (additive, a new number after `0008`), both `geo-service` processes, gateway, panel. A new HTTP process with an old import process leaves a confirmation untaken until it is judged interrupted: say that, and that nothing changed. Before going back no publication may run. An older version keeps published borders but ignores `data_release_id` and the new state table, and must not update or renew edited cities: lines in `ROLLBACK.md` and `BACKUP.md`. A new panel on an old server must not break the page | unit (expiry); read |
| G-14 | minor | **Cached tiles and pages.** Tiles have a new URL per release and old files stay, so open pages keep working up to 5 minutes (`staleTime` of `citizen-web`) with old borders; a click there returns the new district and `correctedPath` must follow. The admin who published and the draft, changes and map-update queries must read again (`staleTime: Infinity`). The confirmation must not promise "at once" for open pages | API (tiles URL changes); Storybook |
| G-15 | minor | Titles may repeat after a move (P-10), and `city.boundary` can get hairline holes where a rounded outline meets an unrounded neighbour: check that gap lists and the city edge do not show them | API; read |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | States, expiry, refusals, release marks, supervisor with failing draw, upload and commit, owner and task limit |
| API (own city, never a shared one) | Moved objects, log, release, draft removal, stale and double confirm, update exclusion, complaints before and after, roles |
| contract | New routes and states |
| Storybook | Dialog, tick, states, lost answer, other person signing in, accessibility checks |

**Not provable:** Kyiv duration and memory, real Overpass with kept borders, the real map and browser caches, a crash at each step, true simultaneity, backup and restore (integration tests are not run), migration on a filled old database, going back. Name these as not run. The hand trial and one timed Kyiv publication of P-14's note need the owner's permission before they are run; recommended before release.

## 6. Exploratory charters for the owner's final look

1. Explore a publication of a wide strip and of two exchanged districts on a copy of the Kyiv map to discover waiting times, a page that seems stuck and objects on the wrong side of the new border.
2. Explore two admins and a map update of the same and of another city around the moment of "Publish" to discover refusals that do not say what to do, or figures that stay on screen although they are no longer true.
3. Explore a slow or cut connection, a restarted import process and a sign-in as another person during publication to discover whether the page tells the truth about whether borders changed.
4. Explore the residents' map, search, an old complaint link and a new complaint for moved objects with a tab opened before publishing to discover mixed old and new districts or "Unrouted" complaints.
5. Explore the way back from a deliberate mistake (draw the old border again, publish, then update the map) to discover what cannot be restored: titles, outlines, kept districts that can no longer be updated.
