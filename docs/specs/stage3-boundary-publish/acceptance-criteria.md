# Acceptance criteria: stage3-boundary-publish (slice 12c-3c)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "O-", "G-" and section numbers refer to `spec.md` and `risk.md`. The texts of `spec.md` section 8 are approved with these criteria. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, CI, look or speed run. What they cannot prove is in `spec.md` 5.6.

## What replaces earlier criteria

`stage3-boundary-preview` AC-01 "the page has no publish button". `stage3-map-publish` AC-04 "one update runs on the platform": it now includes a publication of borders. Everything else stays valid.

## Test conditions

**C** is the city of `stage3-boundary-preview`, published from the stand-in server: districts **West** (x 0 to 400 m) and **East** (x 400 to 800 m), both y 0 to 400 m, each with a unit and a route. East has buildings H1 (x 420 to 440), H3 (x 470 to 510), H2 (x 590 to 610), and one street section and one area within x 400 to 500. **D** is a saved draft whose shared border is at x = 500. **PA** and **PB** are platform admins. **Confirm** is `POST /admin/cities/{cityId}/boundary-draft/publication` with `version`, `base`, `releaseId` and `newProblems` as read. A **held publication** waits because the test holds `map_release` in `EXCLUSIVE` mode. "Nothing changed" means: districts, objects, city boundary, releases, draft, log and residents' answers are as before.

## Criteria

**AC-01** (P1) ← ADM-02, ADM-04, ADM-11, D-09, D-12, D-13, G-1
- Given C, D saved by PA, and one hidden object in East within x 400 to 500
- When PB reads the changes, confirms with `newProblems: 0` and it ends
- Then the answer is 202 `CONFIRMED` and the state becomes `PUBLISHED`. Exactly the objects of the preview moved: H1, H3, the section and the area are in West, H2 in East; their IDs, shapes and titles are unchanged, and the hidden object is untouched. West and East have the drafted outlines, are marked as edited and keep their names; the published map lists no overlap or gap that the draft did not have. The public search and object read give West for H1, and the city list names new map addresses. The new release has the `update_id`, data date and data version of the one before and names it as its data release. There is no draft, the old version cannot be saved again, and no download and no email happened.
- Observed by: API; unit; contract.

**AC-02** (P1) ← ADM-04, LIF-09, G-10
- Given C, D, on H1 one open complaint assigned in East's unit and one resolved complaint, and one category that East routes and West does not
- When D is published; then a resident sends new complaints on H1 and reopens the resolved one
- Then the old complaints keep East, East's unit, assignee, deadline and texts; the reopened one is in East's unit; East's statistics for the period before count the same complaints as before. A new complaint is in West and in West's unit; one of the category that West does not route is in West and "Unrouted".
- Observed by: API.

**AC-03** (P1) ← ADM-11, ROLE-02, D-11, D-12, G-2, G-7, G-11
- Given C and D, a new state for each case
- When confirm is called by a guest, a resident, every staff role and PA, through the gateway and directly on `geo-service`, without CSRF, and with: a missing or extra field; an old `version`; another `base`; an old `releaseId`; a map update running in another city; the import process silent for 30 s; and twice at the same time
- Then only PA through the gateway gets 202, and of two at once one 202 and one 409; guest and resident 401, other staff roles and missing CSRF 403, direct calls 401, a bad body 400, every other case 409 with the codes of `spec.md` 4.2. After each refusal nothing changed and no publication is stored. The confirmation runs no count, overlap check or tile work and answers within 5 s. The state read follows the same roles and holds no outline.
- Observed by: API (permission matrix, bypass); unit (order of checks, silent process, statements of the confirmation); contract.

**AC-04** (P1) ← D-02, D-03, D-04, ADM-11, O-3, G-1, G-2
- Given C and: a draft that leaves H2 in no district; one that moves all buildings of East to West; a draft with one new gap and no moved object lost, confirmed with `newProblems` 0 and 2; D, which a colleague replaces after the confirmation and before the job starts
- When each is confirmed and the job runs
- Then the first two end `FAILED` `PREVENTED`, the gap draft `FAILED` `NOT_CONFIRMED` (with 1 it is published), and D `FAILED` `MAP_CHANGED`; in each failure nothing changed, and the draft that is saved then is kept.
- Observed by: API; unit (each refusal, also a check that does not finish; the changes are computed once, before any outline or draft row is written, by the statement and refusal function of the preview).

**AC-05** (P1) ← ADM-11, D-07, G-6
- Given C, D and a held publication
- When residents read cities, districts, H1 and search; PA saves the draft and renames C; then the job's database session is ended
- Then before the end residents get the answers from before; save and rename get 503 within 4 s. The publication ends `FAILED` `INTERNAL`, nothing changed, and a new confirmation of D publishes it with exactly one log entry. The same holds for a failed tile build or upload, no Docker or storage (`PUBLISH_UNAVAILABLE`), the 60 minutes (`TIMED_OUT`), a lost lease or a stop (`INTERRUPTED`), and a final write that matches no row. A lost commit answer reads `PUBLISHED` and no log line says that it failed.
- Observed by: API (held publication); unit (failure at each step, containers removed).

**AC-06** (P2) ← D-11, ADM-11, G-3, G-4
- Given C with a map update report that waits, D, and a second city K
- When D is confirmed and held; meanwhile PA starts an update of K and of C and changes the map source of C, and PB reads the state of C and the map update pages of C and K; then it ends. Separately, confirm of D and start of an update of K are sent at the same time
- Then the starts and the source change are refused; PB sees `PUBLISHING`, "by another platform administrator"; the update page of C says that its borders are being published, that of K names C; neither offers start or publish. Afterwards the report of C is `OUT_OF_DATE`, its confirmation is 409 and a new update can be started. Of the two sent at once exactly one is accepted. A publication not taken for 5 minutes or with a lost lease reads `FAILED` `INTERRUPTED`, also with the import process stopped, and no longer blocks an update.
- Observed by: API; unit (`Clock`, unique index, lock order, waiting mark in the right table); Storybook.

**AC-07** (P2) ← ADM-10, D-08, invariants 7 and 8, G-9
- Given a publication of D, one that failed and one that was refused
- When the log is read and an update or delete of the entry is tried
- Then there is exactly one entry: who confirmed, C, time, draft version, release before and after, West and East with names and old and new outlines, the numbers by pair of districts and type equal to the rows that were written (East to West: 2 buildings, 1 street section, 1 area) and the confirmed number of new overlaps and gaps. It holds no complaint, object list or email; update and delete are refused. Service logs hold no outline or title.
- Observed by: API; unit (migration has the trigger; backup check demands it; log lines).

**AC-08** (P1) ← ADM-02, ADM-04, D-09, G-5
- Given C after two publications of borders in a row
- When a map update is prepared and published from the same source; and separately `MAP_DATA_VERSION` rises and the panel cities are renewed
- Then the second border release names the release with the data, not the first border release. After the update and after the renewal West and East keep the published outlines and names and H1 stays where it was published; the renewal uses the saved data, succeeds, and search answers. A border release on an outdated map leaves it marked as outdated.
- Observed by: API (stand-in server, command); unit (release fields, saved-data mark; the renewal passes the kept borders).

**AC-09** (P2) ← ADM-11, D-03, D-06, D-07, D-12, G-2, G-7, G-14
- Given the page with D saved by another admin, one new gap, 3 open complaints on moved objects, a report that waits and a disabled city
- When PA opens the dialog, confirms without the tick, then with it; and when separately: complaints are uncounted, changes are unsaved, something prevents publishing, another job runs, the process is silent, the state is `CONFIRMED`, `PUBLISHING`, `PUBLISHED` and each `FAILED` code, no answer comes in 30 s, the changes are not read in 30 s, and a discard fails after its page was left
- Then the dialog says everything of `spec.md` 4.3 with the exact numbers; without the tick there is an error at the checkbox and no request; with it one request with `newProblems: 1`. In the five blocking cases there is no **Publish draft** (uncounted: **Try again**). Each state shows its text of 8.2; while it runs there is no edit, save, discard or publish and unsaved work is kept; after `PUBLISHED` draft and state are read again and the page says "published" and "There is no draft.". A 409 or 503 shows its text and the page reads again; without an answer it never says "not published". Changes not read in time show "could not be counted"; the failed discard is said once by the page that is open.
- Observed by: Storybook; unit.

**AC-10** (P2) ← backlog 12c-3a item 1, G-8
- Given PA with unsaved borders or an open publication dialog, and an account read for PA that started before another tab signed in PB and answers after it
- When the answer arrives and a save then returns 409; and separately PA signs out or PB signs in
- Then the doubt about the owner stays until a read that started after the message answers; the dialog closes with its tick and numbers; nothing of PA is sent in PB's session, and PB is not told the outcome of PA's action.
- Observed by: unit; Storybook.

**AC-11** (P3) ← backlog 12c-3a item 4, O-7, G-12
- Given a city of the command with an edited district, every layer saved except that of the kept border, and a map service that does not answer
- When `pnpm map:import <city> --publish --if-missing` runs on an outdated map
- Then the map is published from the saved data, the command warns with the name of the district and ends without an error.
- Observed by: unit (command with a fake service).

**AC-NFR-01** (P2) ← NFR (WCAG 2.2 AA), DOC-05, i18n, 12c-3b backlog 8, 9, 13
- Given the page, dialog and states of AC-09 in `uk` and `en` at 360 px
- When they are used by keyboard only
- Then there is no axe A or AA violation and no sideways scrolling; each change of state, and what prevents publishing or that nothing does, is announced once; new overlaps and gaps stand under their own heading; the dialog takes the focus and gives it back, and focus never falls to the page body when a control or the numbers go away; the texts of `spec.md` 8.2 and the help of 8.3 are there in both languages.
- Observed by: Storybook; unit (translation keys, help articles).
