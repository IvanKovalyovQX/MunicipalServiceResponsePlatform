# Acceptance criteria: stage3-boundary-drafts (slice 12c-1)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-" (D-01 to D-10 are D-1 to D-10 of the reconciliation), "G-" (`risk.md`) and section numbers refer to `spec.md`. Every criterion is proven by unit, contract or API tests; no Storybook, integration test, browser journey, CI, look or speed run.

## Test conditions

**C** is an own published city of the test with two districts, squares of 400 m, **West** and then **East**, with a shared side; places are given in metres from its south-west corner. A criterion that needs a third district, a hole or another shape builds its own city. **PL** and **PL2** are two platform admins. "The path" is `/api/v1/admin/cities/{cityId}/boundary-draft`. "Save" is `PUT` with the `version` and `base` of the latest `GET`, unless said otherwise. "Nothing is saved" means that the next `GET` gives the `version` and `draft` of before. Places and coordinates are compared within 0.000001 degrees, areas within 1%.

## Criteria

**AC-01** (P1) ← D-07, ADM-11, G-13
- Given C, a disabled city, a city not open yet, a city without a source (all with a map), a city without a map, and an unknown city ID
- When `GET` and `PUT` are called
- Then PL gets 200 for the four cities with a map, 404 `NOT_FOUND` for the unknown one, and 409 `CONFLICT` with `[{"field":"map","reason":"REQUIRED"}]` for the one without a map; an executor, a controller and a portal admin get 403 `FORBIDDEN`, no staff session (also a resident's) gets 401, also for the unknown ID; `PUT` of PL without `x-msrp-csrf` gets 403 `CSRF_REJECTED`. Both routes are in the permission matrix.
- Observed by: API; unit.

**AC-02** (P2) ← D-02, D-04, D-05, ADM-11, G-3
- Given an own city whose West has a square hole of 50 m (2,500 m²), and no draft
- When PL reads the path
- Then `state` is `NONE`, `version` 0, `base` 64 hexadecimal characters, no `draft`; `districts` are exactly the two shown ones with both names and their `MultiPolygon` outlines, at most 7 decimals, the hole kept, exterior counter-clockwise and hole clockwise; `problems` has `total: 1`: a `GAP` of 2,500 m² with West only, `published: true`.
- Observed by: API; contract.

**AC-03** (P1) ← D-01, D-04, D-06, D-08, D-09, ADM-11, G-4, G-8, G-11
- Given C
- When PL saves West and East, West with their shared side moved from 400 m to 390 m, East to match, West also given a second part (a square of 20 m outside the city, clockwise ring) and one coordinate with 9 decimals; then saves East only
- Then the first answers 200 with `version` 1, `state` `CURRENT`, `savedByMe` true and `savedAt`, both outlines with two and one parts, coordinates rounded to 7 decimals; PL2 reads the same with `savedByMe` false and no account ID or name anywhere; after the second, `version` is 2 and `draft.districts` holds East only. After both, `districts`, the public city and district answers, search, the districts' versions and edited marks, the releases and the audit log are as before.
- Observed by: API; contract; unit.

**AC-04** (P1) ← D-09, ADM-03, G-5
- Given C with a draft
- When PL saves (a) West as a bow-tie (0,0), (400,400), (400,0), (0,400) and East with its hole outside its outline; (b) West as a ring that touches itself at one point
- Then (a) answers 400 `VALIDATION_FAILED` with two entries: `districts.0.outline`, `SELF_INTERSECTION`, West's `districtId`, `place` at (200,200); and `districts.1.outline`, `INVALID`, East's `districtId`, a `place`; (b) answers `SELF_INTERSECTION` with `place` at the touching point. Nothing is saved, also no district that was right, and no shape is repaired.
- Observed by: API; unit (the mapping).

**AC-05** (P2) ← D-01, D-09, ADM-03, G-5
- Given C, a hidden district and a district of another city
- When PL saves, each on its own: an unknown, hidden and foreign `districtId`; the same district twice, the second in capital letters; a `Polygon`; a `crs` member; a position with three numbers; latitude 91; an open ring; a ring that has under 3 different positions after rounding; 101 entries; 10,001 positions
- Then each answers 400 `VALIDATION_FAILED` with the `field`, `reason` and `districtId` of `spec.md` 4.5, and nothing is saved; 10,000 positions are accepted.
- Observed by: unit; API (the districts and one structural case).

**AC-06** (P2) ← D-05, ADM-03, G-3
- Given a city with West, East and a third district North that touches both
- When PL saves drafts in which: West reaches 10 m into East over 400 m; a district reaches into East by 11 m by 10 m, and by 9 m by 10 m; all three cover one square of 20 m; one district lies wholly inside another; a pair overlaps in two separate places
- Then each save answers 200; the entries are `OVERLAP` with the two district IDs, `published: false`, an outline and the area (4,000 m² for the first); 110 m² is listed, 90 m² is not; the shared square gives one entry for each of the three pairs; the inner district's whole area is listed; two places give two entries; shared sides give none.
- Observed by: API; unit (the cap of 100 with `total`).

**AC-07** (P2) ← D-02, D-05, ADM-03, G-3
- Given the city of AC-02 and city C
- When PL saves (a) West of C with its outer west side moved 10 m inwards; (b) West and East of C that leave a hole of 30 m between them; (c) in the AC-02 city the hole made 60 m, and then 40 m; (d) West of C with its outer side moved 10 m outwards; (e) gaps of 11 m by 10 m and 9 m by 10 m
- Then each answers 200; (a) a `GAP` of 4,000 m², `published: false`, naming West; (b) a `GAP` of 900 m² naming both; (c) 3,600 m² with `published: false`, then 1,600 m² with `published: true`; (d) no entry; (e) 110 m² is listed, 90 m² is not.
- Observed by: API.

**AC-08** (P1) ← D-04, D-10, ADM-11, G-1, G-10
- Given C with a draft of West at `version` 1
- When: PL2 saves with `version` 0 or discards with `version` 0; PL saves the same content with `version` 1; PL sends West's published outline as `GET` gave it, starting at another point, in the other direction and with one more point on a side; PL then saves a new draft and replays a save with `version` 1; PL discards; and, on another city, two first saves run at once
- Then the old versions get 409 `VERSION_CONFLICT` and change nothing; the same content answers 200 with `version` 1 and the same `savedAt`; the published outline answers `state` `NONE`, no `draft`, `version` 2; the new draft has `version` 3 and the replay gets 409; the discard (`districts: []`) answers `NONE`, `version` 4, without `problems`, and a second discard with `version` 4 changes nothing; of the two first saves one gets 200 and one 409 `VERSION_CONFLICT`.
- Observed by: API; unit.

**AC-09** (P1) ← D-06, ADM-11, G-2, G-9
- Given C, read by PL, and in turn a published change of the districts: added, hidden, renamed, another outline (set by SQL with a new release, or by a map publication)
- When PL makes (a) a first save with the `base` read before the change; (b) the same with a draft saved before the change, with the new `base`; and (c) a release changes only buildings, before a first save and before a later one
- Then (a) answers 409 `CONFLICT` on `base`; (b) `GET` gives `state` `OUT_OF_DATE`, the draft as saved (also for a district now hidden), the new published outlines and no `problems`; a non-empty save answers 409 `CONFLICT` on `draft`; a discard answers 200; nothing deletes or changes the draft by itself; (c) `base` is unchanged, the state stays `CURRENT` and both saves answer 200.
- Observed by: API; unit.

## Non-functional

**AC-NFR-01** (P2) ← D-09, ADM-03, ADM-11
- Given a city of 10 districts and a draft of all of them with 1,000 positions each (10,000 in all), simple shapes, a body of more than 200,000 and at most 262,144 bytes
- When PL saves it and reads it, through the gateway
- Then both answer 200 with `problems`, within the present admin limits (2 s a statement, 3 s a transaction), which are not raised.
- Observed by: API. The cost on the shapes of real cities is not covered (`spec.md` O-1).

**AC-NFR-02** (P1) ← D-09, G-7
- Given the path and other addresses
- When bodies of 150,000 bytes and of 262,145 bytes are sent, the latter also compressed
- Then the path accepts 150,000 bytes and answers 413 above 262,144; sign-in and `PUT /admin/cities/{cityId}` still answer 413 above 16 kB, with and without a session; a large body on the path without CSRF headers gets 403 and without a session 401, before it is read, also when it is not valid JSON; `geo-service` keeps 100 kB on its other routes and refuses this one without a platform admin before reading the body.
- Observed by: unit (gateway and geo app); API.

**AC-NFR-03** (P2) ← D-09, NFR-06, G-5, G-6
- Given a draft
- When input nested 100,000 deep, without a JSON content type or with broken JSON is sent; when the database or a check does not finish during a save; and when the computation of problems does not finish during a `GET`
- Then the inputs get 4xx, never 500 or 502; the save answers 503 `SERVICE_UNAVAILABLE` with nothing saved; the `GET` answers 200 with the draft and `version` and without `problems`, never with an empty list, and the draft can be discarded. No service log holds coordinates or a request body.
- Observed by: unit; API (the inputs).
