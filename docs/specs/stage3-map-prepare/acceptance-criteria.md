# Acceptance criteria: stage3-map-prepare (slice 12b-1a)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "O-", "G-" and section numbers refer to `spec.md` and `risk.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, look or speed run.

## What replaces earlier criteria

- `stage3-cities` AC-02, buttons of a city in the list: also "Map update" / "Оновлення мапи", for enabled and disabled cities.
- `stage3-cities` O-6 and `stage2-threshold-state` AC-NFR-02: the sum of connections is 125, not 122.
- `stage1-help-portal` AC-01 and `stage1-help-admin` AC-01: the platform admin's articles also have `map-update`, after `panel-first-steps`.

Everything else of them stays valid.

## Test conditions

**City M** is made by the API test with the command against the stand-in (spec 5.6): districts West and East of the test city, source columns set, published. **Edition 1** is the data it was published from. **Edition 2** is edition 1 without the house number 8 of West, with one new house number 10 in West away from any street, and with West's house number 1 renumbered 1А. Seeded cities have no source.

## Criteria

**AC-01** (P1) ← ADM-01, ROLE-02, D-01, D-02
- Given City M, a seeded city and an unknown city ID
- When the three routes are called by a guest, a resident, an executor, a controller, a portal admin and a platform admin, through the gateway and directly on `geo-service`
- Then only the platform admin through the gateway gets through; guest and resident get 401, other staff 403, every direct call without the gateway credential and a signed identity 401, and nothing is saved by them; the unknown city is 404; for the seeded city `hasSource` is false and a start is 409 `CONFLICT` with nothing saved; the start has no request body, and a body that is sent changes nothing.
- Observed by: API (permission matrix, bypass); contract.

**AC-02** (P2) ← ADM-01, D-03, D-04, O-5, O-6
- Given City M, disabled, and a second own city with a source; the stand-in delays its answers
- When a platform admin starts M; reads it; another admin starts M again, then the second city; and after M's report is ready, starts M again and then the second city
- Then the first start is 202 within 5 s with `QUEUED` or `PREPARING` and `startedByMe` true (false for the other admin); both further starts are 409 `CONFLICT` and the read of the second city gives `runningElsewhere` with M's ID and name; with the report of edition 2 waiting, M's start is 409 and the second city's is 202; M stays disabled; after a report without changes M's start is 202. The database allows one `QUEUED` or `PREPARING` row only.
- Observed by: API; unit (start rules, text of the index).

**AC-03** (P1) ← ADM-01, T-3, G-8
- Given City M with the source at edition 2; before the start one active building that edition 2 keeps is set `HIDDEN`, and another building is marked as edited by hand
- When the update reaches `READY`, and the command then publishes edition 2
- Then for buildings the report has added 1, hidden 1, returned 1, kept as edited 1, changed at least 1, and for each of the three types after = now + added + returned − hidden; each of added, changed plus returned, and hidden equals what the publication then created, updated and hid; the hand-edited object is in none of them; every object that only stayed keeps its ID, and house 1А has its old ID and the new address. Staged rows carry the update's mark.
- Observed by: API (report against rows read before and after); unit (shared predicates of count and merge).

**AC-04** (P2) ← ADM-01, ADM-04, D-05, O-11
- Given City M and further editions: East renamed only in English to "Eastern District"; the border of West and East moved from 400 m to 250 m east of the origin; a third district "Північний район" with one building; East absent; and edition 1 again
- When each is prepared
- Then the report gives in turn: East `RENAMED` with its old names; West and East `BOUNDARY` and moved objects at least 3; the third district `NEW`; East `DISAPPEARING` with all its buildings counted as hidden; and for edition 1 `upToDate` true with all change figures 0. A hidden district that comes back is `RETURNED`, a hand-edited one is never `DISAPPEARING`. Each district row has "now" and "hidden" per type; the report has the five quality figures, the data date of the stand-in and the date of the published map.
- Observed by: API; unit (`RETURNED`, hand-edited).

**AC-05** (P2) ← D-05, T-5, G-6, G-7, G-9
- Given City M, and a source that in turn: answers 500; redirects; answers no districts; answers no buildings for East only; has a tag of 256 characters, a non-numeric ID or 101 districts; sends a layer over 64 MiB or more than 256 MiB in all
- When an update runs for each
- Then it ends `FAILED` with, in turn, `SOURCE_UNAVAILABLE`, `SOURCE_UNAVAILABLE` (the redirect target gets no request), `NO_DISTRICTS`, `DISTRICT_EMPTIED` naming East, `SOURCE_INVALID`, `SOURCE_TOO_LARGE`; staged rows are as before, its download folder is gone, no text of the source or its address is in the answer or a log, and the next start is 202. No streets at all gives a report with them hidden, not a failure. The command behaves as before on the same data.
- Observed by: API (500, redirect, no districts, empty East, no streets); unit (the rest, with a fake `fetch`).

**AC-06** (P1) ← D-03, T-2, G-4, G-5, O-3, O-4
- Given an update in `QUEUED`, in `PREPARING` while the stand-in delays, and `READY`
- When it is cancelled; and when the import process gives no sign for 30 s, its lease of 60 s runs out, 60 minutes pass since the start, the job ends without a result, or the process is stopped
- Then cancel gives 200 `CANCELLED` in each state, also with no import process; within 10 s the job is killed with its database sessions, no further request reaches the source, and it never becomes `READY`; a second cancel is 409, an old update ID 404. A silent process reads `processAnswers` false; the other cases read `FAILED` with `INTERRUPTED`, `TIMED_OUT` (queued too, and without a process), `INTERNAL`, `INTERRUPTED`; after each a start is 202 for any city with a source and no waiting report with changes. Nothing resumes by itself.
- Observed by: unit (every state, `QUEUED` included; guarded write; supervisor with fake runner and `Clock`: silent, lease, 60 minutes, no result, stopped); API (cancel while preparing, no further request).

**AC-07** (P2) ← D-03, T-3, T-4, G-12
- Given a `READY` report of City M, a new one for each case
- When 7 days pass; in other cases the command stages or publishes the city, a newer `map_release` appears, or `MAP_DATA_VERSION` rises
- Then 1 second before 168 hours it is `READY` and at 168 hours `EXPIRED`; each of the others reads `OUT_OF_DATE`; neither state shows a report, and a start is 202. A failed or cancelled update never reads as either.
- Observed by: unit (`Clock`, version, a newer release alone); API (command without `--publish`; command with it, in the flow of AC-03).

**AC-08** (P1) ← D-02, G-1, G-13
- Given the migrations, an installation whose Kyiv row exists, and one where it does not yet
- When the database is migrated, the command publishes a new city with a source, and publishes it again with another relation in its file
- Then `0004` only adds, allows both source columns or neither and only positive values, sets Kyiv to 421866 and 10 without touching `version`, and is later in the journal than `0003`; the new city gets the values of its file; present values are never overwritten; the seeded cities have none.
- Observed by: unit (text of the migration, Kyiv's values included; journal; statement); API (City M new and republished; seeded cities).

**AC-09** (P1) ← T-1, G-3
- Given the import code moved into `geo-service`
- When the checks and the command are run
- Then the moved unit tests run there with the same number of cases and unchanged expectations; the present map, object, search and disabled-city API tests pass unchanged on data seeded by the moved code; the command with the same arguments stages, publishes and keeps IDs; the download folder is still `.cache/osm/<name>`; the entry of the HTTP process reaches no import code, storage client or child process.
- Observed by: unit (counts, path, import graph); API.

**AC-10** (P2) ← ADM-01, D-04, D-11, DOC-05, O-1, O-10
- Given the panel in `uk` and `en` with an enabled city, a disabled one and one without a source, and mocked answers for every row of spec 4.7
- When the list is used, the page opened (also after sign-in, by its address) and start and cancel used, including their 409 and a 503
- Then each city has the button "Map update" / "Оновлення мапи" and no seventh tab; each state shows the texts of spec 4.8 and only the buttons of spec 4.7; there is never a "Publish" button and a report says that the map cannot be published yet; cancel asks first; the page reads every 5 s only while queued or preparing; the help article `map-update` exists in both languages, is linked from the page and says what spec 4.9 says.
- Observed by: Storybook; unit (help checks, paths).

## Non-functional

**AC-NFR-01** (P1) ← ADM-01, T-2, D-09, risk 3
- Given City M published
- When updates end with a report, cancelled, failed, expired and interrupted, and the configuration of the processes is checked
- Then the `city` row (name, boundary, status, language, version) and the city's `district`, `geo_object`, `geo_object_source` and `map_release` rows are equal before and after, no map file is written, and residents' map and search answer the same; the job's environment has no storage key, Docker or service token; `start` of the HTTP process needs no new variable; all pools and the job's client sum to 125, at most 200.
- Observed by: API (rows and public answers after a report, a cancel and a failure); unit (expired and interrupted are derived by reads that write no live table; the job imports no code that draws or stores tiles; environment of the job, `connections.spec.mjs`, starters name the import process).

**AC-NFR-02** (P2) ← NFR-02, NFR-03
- Given the list of cities, the page in every state, the report and the cancel dialog, in `uk` and `en`
- When shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then Storybook reports no violation, without an opt-out; nothing needs sideways scrolling; the tables have names and headers; no state or mark is told by colour alone; the state text is announced without moving focus; after a used button disappears focus is on the heading, and after the dialog is dismissed on the button that opened it.
- Observed by: Storybook.
