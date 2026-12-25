# Acceptance test A, part 2: stage1-queue (screens)

Verdict: **ACCEPTED** (no release-blocking defect found; one criterion only partly verifiable).

Scope: AC-48 to AC-62, AC-NFR-05, AC-NFR-06, and the three complaint help articles (the screen part of AC-63). Black box, running staff portal of acceptance copy `b`, headless Chromium driven from Node, `uk` and `en`. Scripts and screenshots are in `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/s6-a2`.

Counts: 16 PASS (AC-48 to AC-62, AC-NFR-05), 1 PARTLY (AC-NFR-06), 0 FAIL, 0 SPEC-ISSUE. AC-63: the help part checked here passes.

## Results

| AC | Result | Evidence |
|---|---|---|
| AC-48 | PASS | EX1, CO-A, PA-A, PL have "Complaints"; all but EX1 have "Unrouted"; `/complaints/unrouted` for EX1 says the section is not available. |
| AC-49 | PASS | 60 complaints, one priority: it is first with icon and word; 50 then "Show more" gives 60 distinct; focus moves to the 51st. Entry fields, "Taken by a colleague", unit for CO-A present. |
| AC-50 | PASS | Seven filters set as PA-A: same filters, address and result after reload, after card and Back, and via "Back to the list"; "Clear filters" returns to default. |
| AC-51 | PASS | Empty, filtered to nothing, `?status=DONE` (list and Unrouted) and `complaint-service` stopped each show their own message with "Clear filters" or "Retry"; Retry loads the list. See observation 2. |
| AC-52 | PASS | Card shows all fields of AC-11 (subscriber count 0 here, not 2); object highlighted on the map. With O1 hidden: address and "The object is no longer on the map.". |
| AC-53 | PASS | Buttons on W and P for EX1, EX2, CO-A, PA-A, PL are exactly as worded. |
| AC-54 | PASS | EX2 gets "A colleague has already taken this complaint." and the present card without actions (`uk`, `en`). |
| AC-55 | PASS | Changed message, present state, text kept, send unavailable, Cancel closes. After transfer: not-available state, read-only unsent text, link to the list. |
| AC-56 | PASS | Both field errors, resident hint, window "cannot be undone"; Cancel sends nothing and keeps input; Reject shows reason and comment. |
| AC-57 | PASS | No route (rule removed in the catalog database, then restored): refusal text, form kept; with route N moves. EX1 transfer: "Complaint transferred." and list link. |
| AC-58 | PASS | 360 px touch context: photo and video, upload progress (storage POST delayed in the browser), processing, button unavailable with reason, confirmation text, resolved card with both. |
| AC-59 | PASS | Too large, GIF, damaged, failed upload (request aborted in the browser) each named; Try again, Remove, earlier file Add and Remove work; comment and other files stay. |
| AC-60 | PASS | Take, release, return, transfer, send to a unit, reject, close: double click gives one POST and one change. Lost answer (request forwarded, answer dropped): unknown-outcome message, resend gives the success result, also with the card 404 or closed; Take shows "Yours". |
| AC-61 | PASS | Comment and ready file kept after list and back, and after sign-in again (session ended by clearing cookies). EX2 on the same tab sees nothing of them; empty forms on W; storage holds no comment. Reload and tab close raise the browser warning. |
| AC-62 | PASS | Idle list 240 s after EX2 took an entry: no request, no socket. It updated on window focus (event dispatched by script) and on Refresh. Closing form, own scanner stopped, page clock advanced by script: polls up to 590 s, then "Still processing." and "Check again"; no request in the next 600 s; "Check again" sends one. |
| AC-NFR-05 | PASS | 360 px and 640 CSS px (1280 at 200%): list, filters, Unrouted, cards, forms, windows, empty, bad filter, 404, error, partial, unsent text; 1000-character comments without spaces, long unit and category names (changed in the catalog database, restored), long file name. No horizontal overflow or overlap. Staff personal names were not lengthened. |
| AC-NFR-06 | PARTLY | All texts viewed match spec 4.10 in the language shown; times are Kyiv time also in a New York browser. Not viewed: the history entry "Became a priority" (nothing available to me creates it). Seen only in `uk`: reason gone, category gone, switched-off city, "Still processing." / "Check again", files and map unavailable. |

States produced by changing answers in the browser: 403 "You can no longer do this", names, files, units and map unavailable, list error 503. The switched-off city, disabled reason and category, and deleted file were real changes to copy `b`.

## Help articles

`complaints-executor`, `complaints-view`, `complaints-portal-admin`, `uk` and `en`: the described buttons, steps, roles and effects match the portal (including return on block and on a removed unit, the platform administrator's disabled filters, the 10-minute "Check again"). Not tried: "photos open for a few minutes", and that files of an unfinished closing cannot be removed.

## Defects

None that fails a criterion.

## Observations (not counted against a criterion)

1. Low. "Cancel" on the closing form discards the comment and the chosen files without a warning; an upload in progress stays in "Your earlier files" as "Upload failed". Steps: Mark as resolved, type a comment, add a file, Cancel, open the form again: comment empty, file not chosen. A ready file can be added again from earlier files. No criterion covers Cancel here; the executor article says unfinished text and files stay while the tab is open and does not mention Cancel.
2. Cosmetic. With `complaint-service` stopped the list shows two identical error boxes with "Retry" (filters and list); retrying the lower one leaves the upper one.
3. Cosmetic. After a session ends with a typed comment, the sign-in page says "Your unfinished decision is kept..." ("Незавершене рішення..."), which reads oddly for a complaint comment.
4. For the accessibility pass (AC-NFR-03, not mine): after AC-55, "Cancel" puts focus on the page heading although spec 4.8 names the result message when the opening button is gone.
5. When unit names are unavailable the card's Unit field reads "Name not available" (spec 4.10 lists that text for the assignee).

## Exploratory (hurried executor)

Spaces-only comment is refused; Escape and browser Back close the confirmation without sending; switching language keeps the form; a second tab repeating the same release gets the success result (spec 4.4). Nothing beyond observation 1.

## Not run

Phone camera and gallery (no device), real screen reader (other pass), AC-63 upgrade part (others).

## State left on copy b

Catalog names, routing rule, rejection reason, category, city, hidden object, `ex-r1` role and unit restored; services and scanner running; test complaints and uploaded files remain. Recovery codes of the seeded accounts in the copy's state file were partly used (`ex-r1` has none left; sign in with the app code).
