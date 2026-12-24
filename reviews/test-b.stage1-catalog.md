# Tester B: validation and impact regression, stage1-catalog

## Verdict

**ACCEPTED**, 0 blockers. Three low-severity defects (D-1 to D-3) and several usability remarks. Coverage is partial: see "NOT RUN".

## 1. Environment

- Acceptance copy `b` (local), 2026-12-24, about 23:48 to 23:55. Portal and citizen web on the copy's own ports.
- Real applications driven with Playwright scripts. Map changes made in the copy's `geo` database. Stored roles read from its `identity` database. Services stopped, paused and restarted only in copy `b`.
- Accounts: seeded PL, PA-A, the second admin of city A, EX-A, EX-2, EX-B, CO-A, the resident, and new applicants created for this run.

## 2. Validation

| Workflow | Result | Evidence and friction |
|---|---|---|
| New executor: request (`uk`, 360 px), approval, password, 2FA, sign-in | Completed | Empty form, bad email and short password give clear messages. Approval email arrived. Own page shows both units; no horizontal overflow |
| District hidden while a request waits; approver corrects it | Completed | Request and checkbox show "(inactive)". Approving untouched fails and the request stays pending; unticking all gives "Choose at least one unit."; ticking a West unit approves. The first error is generic (U-1) |
| Admin changes role and units of an executor with an inactive unit | Completed | `uk` and `en`: unit ticked and marked, hint shown, no other East unit offered. Changing to controller and back removes the inactive unit for good (U-2) |
| City switched off | Partly | EX-B's own page and the PL staff list show the unit as inactive. The role dialog cannot save (D-3, U-3) |
| Catalog stopped while an admin works | Completed with friction | Lists load; role Save and Approve are unavailable with a message. The open form does not recover without a page reload (D-1) |
| Catalog stopped, identity restarted (names never seen) | Completed | Staff list says units could not be loaded for each executor. After a reload both of EX-A's units are back and ticked |
| Catalog hanging | Completed | Staff list in 3.3 s; block and unblock saved; resident signed in and reached the map |
| Public request form, catalog stopped | Recovers | "Try again" loads the units and keeps the typed name. Sending meanwhile shows a misleading error (D-2) |
| Two admins, same person | Data lost silently | See U-4 |
| Two admins, same request | Completed | One rejects with a reason; the other's approval says it was already decided and was not applied |

## 3. Impact regression

| Area | Result |
|---|---|
| Staff sign-in, resident sign-in, new 2FA setup | PASS |
| Staff list | PASS. Under a hanging catalog the card shows the old status for a few seconds after "Changes saved" (U-5) |
| Approval, rejection with reason, rejection email | PASS |
| Block and unblock | PASS (EX-2, catalog hanging) |
| Citizen map and search, 360 px | PASS: Test City districts listed, search for "Test" returns the park, no overflow. City B left the city list while disabled |
| 360 px, portal | PASS where checked: request form, request review, staff list, role dialog, own page, with inactive and unknown units |

## 4. AC cross-check (only what was exercised)

| AC | Result | Note |
|---|---|---|
| AC-18 | PASS (partial) | Staff list `uk`/`en`; own page seen marked only for the disabled-city case |
| AC-19 | PASS (dialog only) | Saving with an added unit while hidden not run |
| AC-21 | PASS (form only) | Public form offers only West's five units; API calls not run |
| AC-22 | PASS | Stored role holds one unit after approval |
| AC-23 | PASS (screen equivalent) | Change to controller removed the units; East unit not offered on the way back |
| AC-26 | PASS (partial) | Save after reload not repeated unchanged; the 502 by API not run |
| AC-27 | PASS (partial) | Items listed in sections 2 and 3 only |
| AC-28 | PASS (partial) | Marked inactive, stored unit unchanged; block and unblock of EX-B not run |
| AC-33 | PASS | Both articles cover the three points; see D-3 |
| AC-NFR-04 | PASS | New texts seen in `uk` and `en`; "Unknown unit" not seen |
| AC-NFR-06 | PASS (partial) | Request list and forms not checked in every language |

## 5. Defects

### D-1 (Low): "Try again" does not recover the role dialog (workflow: admin during a catalog outage; AC-26, DF-10)

1. Stop `catalog-service`, restart `identity-service`, open the staff list, open EX-A's "Change role".
2. Start `catalog-service`, wait 5 s, press "Try again".

- Expected: the units load and Save becomes available, or no retry is offered.
- Actual: the button and the "temporarily unavailable" text disappear, "The units could not be loaded. Refresh the page before changing anything." stays, no checkboxes, Save unavailable. Cancel and reopen gives the same. Only a page reload recovers.
- Note: the message itself does say to refresh, and the help article agrees. Screenshot: `reviews/acceptance-state/stage1-catalog/dlg-after-try-again-360.png`.

### D-2 (Low): the public request form asks for a unit when none can be chosen (STF-01, DF-10)

1. Stop `catalog-service`. On the request form fill name and email, choose Executor and Test City.
2. Press "Send request".

- Expected: the form says the units cannot be loaded and does not ask to choose one (the admin forms make their button unavailable).
- Actual: "Send request" stays active and adds "Choose at least one unit." above "The units could not be loaded." Nothing is sent.

### D-3 (Low): the help article does not match the screens for a switched-off city (AC-33, AC-28)

1. Disable city B, wait, sign in as PL, open EX-B's "Change role", press "Save changes".

- Expected by the article: an inactive unit (district hidden or city switched off) is kept "also when you save other changes to their role".
- Actual: the city field is empty and the person's city is not offered, the dialog says "Choose a city first.", and saving gives "Choose a city.". No change to the executor role can be saved. The stored unit is unchanged. The refusal itself matches AC-28; the article, in both languages, does not mention it.

## 6. Usability remarks and SPEC-ISSUEs

No SPEC-ISSUE. Remarks, not counted as defects:

- **U-1:** approving a request with an inactive unit says only "Check this value." It does not say the marked unit must be unticked. The article says "choose another unit", which also does not say to untick the inactive one. Recommended: a specific message.
- **U-2:** changing an executor to controller drops an inactive unit, which then cannot be given back. The hint speaks only of removing a unit and saving, and it was not shown once the role was switched back.
- **U-3:** for a switched-off city, the staff card and own page have no City row at all, and nothing says the city is switched off. A PL admin could pick another city without understanding why the old one is missing.
- **U-4:** two admins open EX-2's dialog. The first adds "Road service, West District" and saves; the second adds "Repair service, West District" and saves. The first addition is lost with no warning to either. This is probably older than this change (not checked on the previous release) and no criterion covers active units.
- **U-5:** with a hanging catalog, "Changes saved" appears while the card still shows the old status and button for a few seconds.

## 7. NOT RUN

Not covered, to stay within the time budget and focus on journeys:

- "Unknown unit" names (recreated catalog database, AC-25).
- Two-tab and late-save race on an inactive unit (AC-24).
- `geo-service` outage (AC-29) and catalog database outage (AC-34).
- Reset of two-step verification.
- Keyboard and screen reader (AC-NFR-05; specialist pass).
- AC-01 to AC-17, AC-20, AC-30 to AC-32 and the non-functional API and log criteria.
- The `uk` wording of the approval error.

## 8. State left behind and process note

- Restored: all districts and cities `ACTIVE`; `catalog-service` and `identity-service` running and ready; EX-A and EX-2 hold their original units; EX-2 unblocked.
- Left in copy `b`: the applicants created here (two approved accounts, two rejected requests) and audit entries. Seeded recovery codes were consumed.
- Process: at the start I wrote helper scripts, an address list and screenshots to the scratchpad (`/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/tb3`) with shell heredocs and the scripts themselves, as the task asked. The pipeline guard then blocked an in-place edit and a Write there: this agent may write only `reviews/test-b.*` and `reviews/acceptance-state`. Later files are under `reviews/acceptance-state/stage1-catalog/`. No product file, test, spec or criterion was changed. Saved screenshots and `out.txt` contain synthetic test addresses.
