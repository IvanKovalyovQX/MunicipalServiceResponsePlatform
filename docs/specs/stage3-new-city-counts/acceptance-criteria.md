# Acceptance criteria: stage3-new-city-counts (slice 12b-2e)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-" (D-01 to D-07 are D-1 to D-7 of the reconciliation) and section numbers refer to `spec.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, browser tester, CI, look or speed run.

## What replaces earlier criteria

The locked files of earlier slices are not edited. These parts no longer hold:

- **12b-2c (`stage3-new-city-staff`) AC-10:** "the dialog shows `openText` with no counts and asks for nothing new from any service" (also its D-06). The rest of AC-10 stays, except the section "Open the city" of `new-city`, which is that of `spec.md` 4.7.
- **`stage1-admin-routes`:** the text "Note on executors" and the help sentence "The panel does not know this" are those of `spec.md` 4.6 and 4.7.

## Test conditions

**City W** is "Drawn Town", a new city with a map, not open. **PL** is a platform admin. Texts named by a key are those of `spec.md` 4.6, in `uk` and `en`. The **example answers** for W are:

- categories C1 and C2 enabled, C3 disabled; districts H1 and H2 shown, H3 hidden;
- routes of C1: H1 to unit U1, H2 to U2, H3 to U5; of C2: H1 to U1, H2 to the inactive unit U4, H3 none; of C3: H1 to U3, H2 none;
- accounts: an `ACTIVE` `EXECUTOR` with U1; a `BLOCKED` `EXECUTOR` with U2; an `ACTIVE` `CONTROLLER` and an `ACTIVE` `PORTAL_ADMIN`.

## Criteria

**AC-01** (P1) ← D-02, ADM-01
- Given the example answers
- When units without executors are counted
- Then the result is 1 of 2 (U2). It is 0 of 2 when an `ACTIVE` executor with U2 is added, also with `twoFactorEnabled` false and unit state `UNCHECKED`, or when the one of U1 holds U1 and U2; it stays 1 of 2 with a second executor of U1. With no shown district, or every route of C1 and C2 missing, it is 0 of 0.
- Observed by: unit.

**AC-02** (P2) ← D-02, ADM-06
- Given the example answers
- When missing routes and disabled categories are counted
- Then they are 1 (C2 in H2) and 1 of 3: the hidden district and the missing route of the disabled category are not counted, and the number of missing routes equals that of the "Routes" page for the same answer. With nothing missing and nothing disabled they are 0 and 0 of 2.
- Observed by: unit.

**AC-03** (P2) ← D-02, D-03, ADM-01
- Given the opening dialog of W in `uk` and `en`
- When it is opened with the two reads held, and they are then released with the example answers, or with answers that have nothing missing
- Then at once the title, `openText`, `ready.heading`, `ready.checking` and both buttons are shown; afterwards, in place of `ready.checking`, "Missing routes: 1", "Units without executors: 1 of 2" and "Disabled categories: 1 of 3" (in `uk` the texts of 4.6 with the same figures), or all three lines with 0; never only some of the three, and no name of a unit or person.
- Observed by: Storybook.

**AC-04** (P2) ← D-04
- Given a routing answer for W with every category disabled, or with no category
- When the dialog is opened, with the staff list answering, failing or not answering
- Then `ready.noCategory` stands instead of the three lines, without waiting for the staff list, and no number is shown.
- Observed by: unit; Storybook.

**AC-05** (P1) ← D-01, D-03, D-07, ADM-01
- Given the dialog in each state of 4.4: checking, numbers with gaps, no category, units unknown, all unknown
- When PL chooses "Open city"
- Then exactly one `PUT /admin/cities/{id}` with `enabled: true` and the version seen is sent, as before this slice, the dialog closes with `admin.newCity.opened`, running reads are aborted, neither read is made again and no result is announced afterwards; when the opening is refused, its message and the lines of the dialog both stay; "Enable" of a disabled city still acts at once and reads nothing.
- Observed by: Storybook.

**AC-06** (P1) ← D-03
- Given the dialog of W
- When (a) the routing read answers 404, 503 or 502, or does not answer; (b) the routing read succeeds and the first or second page of the staff list fails, or does not answer
- Then (a) shows `ready.unknown` only, at once for an error; (b) shows the missing routes, `ready.unitsUnknown` and the disabled categories. Nothing that was not read is shown as 0 or any number. Each failed request is sent once. A read that does not answer is aborted 10 seconds after the opening, and a later answer changes nothing. The dialog has no "Try again".
- Observed by: unit (the limit, with a controlled clock; one request); Storybook (the states).

**AC-07** (P2) ← D-05
- Given a staff list of two pages, with the executor of U2 on the second, and a dialog of W that was opened before
- When the dialog is closed (cancel, Escape), the answers of the server change, and it is opened again
- Then both reads are made again, all pages; until they answer only `ready.checking` is shown, none of the earlier numbers; the new numbers count the second page; a read still running at a closing is aborted and shows nothing in the next dialog; the result of the reading holds the state and figures only, no name or email.
- Observed by: unit; Storybook.

**AC-08** (P2) ← D-05, ADM-01
- Given city W made through the API, with an executor given a unit of it, not opened
- When PL reads `GET /admin/cities/{id}/routing-rules` and all pages of `GET /staff/accounts`
- Then both answer 200; the account has role `EXECUTOR`, status `ACTIVE` and the ID of a unit that a route of W leads to. The panel's contract with the gateway holds for `GET /staff/accounts`.
- Observed by: API; contract.

**AC-09** (P3) ← D-06, DOC-05, NFR-01, ADM-06
- Given the interface texts, the help and the "Routes" page in `uk` and `en`
- When they are read
- Then the texts of `spec.md` 4.6 and the help changes of 4.7 are in both languages word for word, the "Routes" page shows the new `admin.routes.executors`, and no text says that the panel does not know whether a unit has executors.
- Observed by: unit (text and help checks); Storybook ("Routes").

## Non-functional

**AC-NFR-01** (P2) ← NFR-02, NFR-03
- Given every state of 4.4 for a city with an 80-character name, in `uk` and `en`
- When shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then Storybook reports no A or AA violation without an opt-out; nothing needs sideways scrolling; "Cancel" and "Open city" are reached by keyboard; the result stands in a `status` region that was there with `ready.checking` from the opening; when it arrives, the element that held the focus still holds it; no state is told by colour alone.
- Observed by: Storybook.
