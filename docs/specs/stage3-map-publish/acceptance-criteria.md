# Acceptance criteria: stage3-map-publish (slice 12b-1b)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "H-", "G-" and section numbers refer to `spec.md` and `risk.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, look or speed run.

## What replaces earlier criteria

`spec.md` 5.13 lists the statements. Of `stage3-map-prepare`: AC-10 "there is never a Publish button and a report says that the map cannot be published yet"; AC-02 "one `QUEUED` or `PREPARING` row only" (now one row of `QUEUED`, `PREPARING`, `CONFIRMED`, `PUBLISHING`); AC-NFR-01 "the job's environment has no storage key, Docker" (true for preparation only) and "`start` of the HTTP process needs no new variable" (it needs `COMPLAINT_GEO_TOKEN`). Of `stage1-map-objects`: the update of a new version does not download for a city published from the panel (AC-09). Everything else stays valid.

## Test conditions

**City M**, **edition 1** and **edition 2** as in `stage3-map-prepare` (West and East; edition 2 lacks West's house 8, adds house 10, renumbers house 1 to 1А). A **held publication** is one that waits because the test holds `map_release` of the stack's database in `EXCLUSIVE` mode (spec 5.11).

## Criteria

**AC-01** (P1) ← ADM-01, ROLE-02, H-2
- Given City M with a `READY` report
- When publish and effects are called by a guest, a resident, an executor, a controller, a portal admin and a platform admin, through the gateway and directly on `geo-service`, publish also without the CSRF header and with `reviewed: "yes"`; and the open-complaints read of `complaint-service` is called with no, a wrong and another caller's credential
- Then only the platform admin through the gateway gets through; guest and resident 401, other staff 403, direct calls without the gateway credential and a signed identity 401; without CSRF 403; the wrong body type 400; an unknown city or another update ID 404; the internal read answers 401 to each and 200 only to the credential of `geo-service`; after a refusal of each kind (guest, other staff, direct, CSRF, body, ID) the update is still `READY`.
- Observed by: API (permission matrix, bypass); unit (guard of `complaint-service`); contract.

**AC-02** (P1) ← ADM-01, ADM-04, D-04, G-1
- Given City M, first enabled with the `READY` report of edition 2 and an open complaint on West's house 8, and later disabled with another `READY` report
- When a platform admin who did not start it confirms it and it ends
- Then the answer is 202 `CONFIRMED`; the state becomes `PUBLISHED`; no request reaches the source after the report; the numbers created, changed plus returned and hidden equal the report; house 1А has the ID of house 1; house 8 is "no longer on the map", takes no new complaint, and the open complaint keeps unit, district, status and deadline; the public search finds house 10 and the city list names new map addresses. The second report is published too, and the city stays disabled.
- Observed by: API; unit (the job calls no download or stage).

**AC-03** (P2) ← T-4, G-1
- Given a `READY` report of City M, a new one for each case
- When before the confirmation the command stages or publishes the city, 7 days pass, or `MAP_DATA_VERSION` rises; and when after the confirmation and before the checks of the job the mark of either staged table, the newest release or the job's data version differs, or the counts of the merge differ from the report
- Then in the first group the confirmation is 409 and the read is `OUT_OF_DATE` or `EXPIRED`; in the second the update is `FAILED` `MAP_CHANGED` and nothing of the list of AC-05 changed.
- Observed by: API (command without `--publish` before confirmation); unit (each fact alone, the count mismatch, `Clock`, order: staging lock, transaction, city row, checks).

**AC-04** (P1) ← D-03, G-2, G-12
- Given a `READY` report confirmed 3 days after preparation
- When it is confirmed twice at once; cancel is sent afterwards; another city is started or confirmed while it runs; the process is silent; and time passes
- Then one confirmation is 202 and one 409, with one publication; cancel is 409 in `CONFIRMED`, `PUBLISHING` and `PUBLISHED`; the other city's start and confirmation are 409; confirmation with no sign of the process for 30 s is 409; the 60 minutes count from the confirmation, not from the start; `CONFIRMED` not taken for 5 minutes, or `PUBLISHING` with an expired lease, reads `FAILED` `INTERRUPTED`, and 60 minutes read `TIMED_OUT`, also with the process stopped; afterwards a start is 202, a waiting report of another city can be confirmed, and nothing is taken again. A report without changes cannot be confirmed (409).
- Observed by: unit (every state and limit with `Clock`, supervisor, queue text, index text); API (double confirmation, cancel, other city).

**AC-05** (P1) ← ADM-01, T-7, G-4, G-8
- Given City M published, and a held publication of edition 2
- When residents read cities, districts, an object and search; an admin reads the state, cancels a `READY` report of another city and renames City M; then the test terminates the job's database session
- Then before the end residents get exactly the answers from before; state and cancel answer 200; the rename is 503 within 4 s and saves nothing; the update ends `FAILED` `INTERNAL`; `city`, `district`, `geo_object`, `geo_object_source`, `map_release`, `geo_audit_log` and the saved data are as before, and residents' answers are unchanged. The same holds for a failure of merge or tile check (`INTERNAL`), of container or upload (`PUBLISH_UNAVAILABLE`), at the time limit (`TIMED_OUT`) and at a stop (`INTERRUPTED`). When the final guarded write changes no row, everything is rolled back and the job writes no state. A lost commit answer reads `PUBLISHED`.
- Observed by: API (held publication); unit (failure at each step with fake client, storage and containers).

**AC-06** (P2) ← D-05, G-9
- Given reports: a district disappears; 11 of 100 buildings hidden in the city; 10 of 100; 1 of 5 areas in one district; objects that only move
- When each is shown and confirmed without `reviewed`, with `reviewed: false` and with `true`
- Then the first, second and fourth carry their warnings (`DISTRICT_DISAPPEARS`; `MANY_HIDDEN` with the type, and for the fourth the district) and are 409 with nothing saved until `reviewed: true`; 10 of 100 and moved objects give no warning and are 202 without the field; a disappearing district gets no `MANY_HIDDEN` of its own, and its hidden objects still count for the city.
- Observed by: unit (`warningsOf`, confirmation); API (East absent); Storybook (the dialog lists them and needs the tick).

**AC-07** (P2) ← ADM-04, G-7
- Given City M with 2 open and 1 closed complaint on West's house 8 and 1 open on an object that stays, and an edition without East where East has 3 open complaints
- When effects are read for each report, and while `complaint-service` does not answer
- Then the first gives `openOnHidden` 2; the second gives East with 3 open complaints and `openOnHidden` 3; only open complaints are counted; the answer holds counts and district names only; without `complaint-service` it is 503 and the page shows "could not be counted" with "Try again" and no "Publish map"; reading the state again with the same report does not read the figures again.
- Observed by: API (figures); unit (503, timeout of 2 s); contract; Storybook.

**AC-08** (P2) ← ADM-10, D-07
- Given a publication of edition 2, and a refused and a failed one
- When the log is read
- Then there is exactly one new row, `MAP_PUBLISHED`, `CITY`, City M, its actor the one who **confirmed**, with old and new `releaseId`, `publishedAt`, `dataDate`, active counts of the three types and district names, and new `updateId`, `confirmedAt`, added, changed, hidden, returned and `notDrawn`; no complaint, object list or email; refused and failed ones add no row.
- Observed by: API (rows); unit (same transaction as `map_release`).

**AC-09** (P1) ← D-08, D-09, G-3
- Given City M published from the panel
- When the saved data is looked at and the command is run; and in turn the process stops after each step of the swap, the download or the saved folder is removed, its mark names another release or a layer is missing
- Then the saved folder holds the published layers only (no older `buildings-*` file) and the new release ID; `--publish` without `--refresh` keeps the published data and IDs; a stopped swap is finished by a later poll; in each broken case, and after a `--refresh` without `--publish`, the automatic update publishes nothing, downloads nothing, prints the warning of spec 5.7 and ends successfully, and `--publish` without `--refresh` changes nothing and ends with an error and the same advice; `--publish --refresh` works; after a failed publication the saved data is the old one; the files of replaced releases still exist.
- Observed by: API (saved folder, command, old tile address); unit (each crash point, each broken case, automatic update).

**AC-10** (P2) ← ADM-01, D-06, D-11, DOC-05
- Given the panel in `uk` and `en` and mocked answers for each row of spec 4.7
- When the page is used through confirmation, success, refusal and each failure code, and the server refuses a confirmation because the update has changed
- Then each row shows the texts of spec 4.9 and only its buttons; the dialog says that this cannot be undone in the panel; "cannot be published yet" appears nowhere; that refusal closes the dialog, shows the refusal text and reads the state again; each failure says that the map has not changed; a refusal message disappears when the state changes; `PUBLISHED` shows the time, the number not drawn when above 0 and the sentence on new districts; the help article is the text of spec 4.10 in both languages.
- Observed by: Storybook; unit (help checks).

## Non-functional

**AC-NFR-01** (P1) ← T-6, G-5, G-6
- Given the configuration of the processes, and fake containers and storage
- When a publication runs, is killed, and the import process starts
- Then every container has the name and installation label, `--network none`, 4 GB, a process limit, dropped capabilities and only the work folder mounted, and lasts at most 10 minutes; containers of its label are removed after a kill, at start and before a publication, never those of another label; without Docker, image or storage settings the update is `FAILED` `PUBLISH_UNAVAILABLE` with nothing locked or changed; the publication job gets only the variables of spec 5.8 with `MAP_S3_*` and never `S3_ACCESS_KEY`, and calls only object uploads (no bucket or policy call); preparation and the HTTP process reach no storage or Docker code; the failure fields of answers and states and the failure log line hold codes, IDs and the district names of `DISTRICT_EMPTIED` only; connections stay 125.
- Observed by: unit (arguments, environment, calls, import graph, `connections.spec.mjs`, text of the starters).

**AC-NFR-02** (P2) ← NFR-02, NFR-03
- Given the page in every state of spec 4.7, the figures and the dialog with and without warnings, in `uk` and `en`
- When shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then Storybook reports no violation, without an opt-out; nothing needs sideways scrolling; the dialog has a name and description; the checkbox error is tied to the checkbox and announced; no warning is told by colour alone; state, refusal and "could not be counted" are announced without moving focus; dismissing the dialog returns focus to "Publish map"; when a used button disappears, focus is on the heading.
- Observed by: Storybook.
