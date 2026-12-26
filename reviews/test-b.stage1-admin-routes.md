# Tester B: stage1-admin-routes, round 1

## Verdict: ACCEPTED (0 blockers, 0 majors, 0 minor defects; 3 usability observations)

A platform admin can manage where complaints go: see the routes, change them, remove them, restore them and see which are missing. New and transferred complaints followed the saved route in every case tried. Existing complaints did not move.

## 1. Environment

- Tester B's disposable copy: admin panel :8575, staff portal :8574, residents :8573, control page :8590. Working tree on `a943c97`.
- Panel steps and PA-A's steps were done in the browser. Most complaints and the closing of complaints went through the control page. Reopening was done by R1 in the residents' application.
- RESET before AC-03 to AC-07, AC-09 and charter 1. Charter 2 continued from AC-05.

## 2. Criteria

| AC | Result | Evidence |
|---|---|---|
| AC-03 | PASS | Message "Route saved: Road surfacing, West District."; row "Repair service", "Not the main department". N (100005) and X (100004, transferred by PA-A in the portal) in West Repair service; M (100006) in East Road service; W1 (100002) and W2 (100003, reopened by R1) in West Road service |
| AC-04 | PASS | Warning in the dialog before Save (b-02); "Route removed: ..."; "No unit", "Missing route", number 1 (b-03). N (100009) has no unit and is listed under "Unrouted". Both of PA-A's attempts showed "No active unit handles this category in this district. Nothing was changed." (b-04), and both complaints kept unit and version. The HTTP status 409 was not captured. After North was added: North to Road service, West still no route |
| AC-05 | PASS | "Saved, was missing" text (b-05), number 0. M (100012) in West Road service. N (100011) had no unit until PA-A sent it on, then West Road service |
| AC-06 | PASS | East hidden: East rows "Hidden district", none "Missing route"; "Electrical problems" "Disabled", West "Missing route"; number 0; filter showed only that row (b-06). East back: 1; category enabled: 2 (the two expected rows). New complaint (100013) in East Repair service |
| AC-07 | PASS | Category form showed the new 4.4 text (b-07). West Repair service, only it "Not the main department"; East no unit, only it "Missing route"; North Electrical service (b-08) |
| AC-09 (manual part) | PASS | Delete of G refused with the new text (b-09); API 409 `CONFLICT`, `routes`: `INVALID`. Both routes on the page, marked "Not the main department" (b-10). One changed to Road service, one removed; second delete succeeded. The simultaneous calls are automated and not mine |

## 3. Charters (risk.md section 6)

**1. Unit without executors: no defect.** A route to the new "Green spaces service" saved, and a new complaint (100014) went to its unit. The page and the help warn about executors, and the number of missing routes stays 0 (accepted, D-05). After the route was corrected the complaint stayed. PA-A's transfer to the same pair was refused ("Choose a new category or district."). The help's way (move away, then back) worked and put it in Road service.

**2. Removal and restoring: no defect.**
- Cancel after choosing "No unit" changed nothing, and focus returned to the row's button.
- The removed route stayed removed after disable, enable and a change of main department. East moved with the main department.
- A complaint taken and closed, then reopened by R1 while the route was removed, stayed in West Road service.
- Waiting unrouted complaints did not move when the route was restored, as the message says.
- Not tried: an overdue unrouted complaint (no way to move time).

**5. Blocked department deletion: no defect.** Following only the panel texts, both blocking routes (one in a hidden district of a disabled category) were found, cleared, and G was deleted.

## 4. Impact regression

| Workflow | Result |
|---|---|
| Categories page: add, disable, enable, edit main department | Worked; the new category appeared in Routes with its main department in both districts |
| Departments page: add, refused delete, delete (focus helper moved to a shared file) | Worked; focus on the heading after adding |
| Links between the three pages, browser back and forward, back with a dialog open | Worked; the current page is marked; the dialog closed |
| Sign-in return to `/routes` and `/departments` | Both landed on the requested page |
| Submission, transfer, send on, reopening | Worked (section 2); submission was through the control page, not the residents' form |
| Error and recovery: `catalog-service` stopped during Save | "The service is temporarily unavailable..." in the dialog; after the start, Save again succeeded and stored the chosen unit |
| `uk` page and unknown city | Ukrainian texts shown; "Такого міста немає." and "Усі міста" |

## 5. Defects

None.

## 6. Usability observations (not defects, backlog)

- **U-1.** The deletion refusal names the "Routes" page but has no link to it, and the page cannot filter by department. In a large city the admin must scan every category and district; "Not the main department" helps.
- **U-2.** The message after adding a department still speaks only of choosing it "for a category". It does not say that single districts can be routed to it on "Routes", and the same executor caution applies there.
- **U-3.** Seen once: right after changing a main department, following "Routes" showed the previous main department and East unit for a moment; 2 s later the page was correct. This is probably the cached list shown while it is read again. A save from such a row should be refused by `seenUnitId`; not tried.

## 7. SPEC-ISSUEs

None.

## 8. NOT RUN

- AC-01, AC-02, AC-08, AC-10, AC-NFR-01: not in Tester B's list. AC-11 and the automated parts of AC-02 and AC-09: automated.
- Charters 3 and 4: not assigned.
- No test suites were run.

Screenshots: `reviews/acceptance-state/stage1-admin-routes/b-*.png`; helper `b-ctl.py` in the same folder. The copy was RESET at the end.
