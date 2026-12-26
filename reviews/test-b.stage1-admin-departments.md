# Test B (validation and impact): stage1-admin-departments, round 1

**Verdict: ACCEPTED. 0 blockers, 0 majors, 1 minor defect.**

## 1. Environment

- Disposable copy: panel `:8575`, portal `:8574`, residents `:8573`, mail `:8526`, control `:8590`. Working tree on `c8248d9`, uncommitted changes.
- Screens were driven as PL, EX-W, PA-A, R1, a new applicant and a new executor. Where the criteria allow it, and for test data (W1 to W4, G1, G2, several assignments), API calls were used (control page "call", resident API).
- No test suite was run.
- Left in the copy: departments and complaints created by this run, districts "North District B" and "South District B". East is ACTIVE, `catalog-service` was started again.

## 2. Validation

| Workflow (role) | Completed | Friction |
|---|---|---|
| Rename a department (PL) | yes | none; hint and message clear |
| Add a department, staff it, give it a category (PL, applicant, PA-A, new executor) | yes, end to end with email, password and 2FA | the "no executors" warning is shown once (section 6) |
| Delete a department with work in it, finish the work (PL, EX-W, R1, PA-A) | yes | unit without executors gives no explanation (section 6) |
| Recover from a refused deletion (PL) | yes | refusal says what to do; it does not name the categories (accepted, spec 5.7) |
| Report a problem after the deletion (R1, resident screens) | yes, complaint 100005 went to Repair service | none |

## 3. Impact regression

| Workflow | Result |
|---|---|
| Category add, edit, disable; new department in the category form | PASS; deleted department is not offered |
| Staff access request form, approval, role form | PASS; old inactive unit and new unit of the same name differ by "(inactive)" |
| Staff queue, card, filter, history, staff list, take, close, reopen, transfer, reject | PASS |
| Panel sign-in deep link to `/departments`, links between the two pages, heading focus | PASS |
| Shared heading focus (`packages/ui/page.tsx`, now `main h1`) | PASS on panel navigation and resident city to district navigation; other apps only incidentally |

## 4. Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC-06 | PASS | "Changes saved: Highways service."; new name on W1, W2, W3 history, filter, EX-W in staff list, public list, category card; unit IDs and category name unchanged; audit row holds "Road service" |
| AC-08 | PASS | dialog text as 4.4; message at once; `unitIds` 400 for two requests, approval of P, three assignments; EX-W's role saved, unit kept; W1 taken and closed, W2 reopened, same unit, "(inactive)"; 100005 in Repair West; W4 same category and district 400 `categoryId`, other category moved it |
| AC-03 | PASS | East hidden: exact "Added" text; units for West and East at once, public list West only; request, approval, sign-in succeeded; G1 and G2 in the units of G; new district got one unit of G and a route |
| AC-09 (screen and API part) | PASS | deleted G got no unit in "South District B"; same names accepted with new unit IDs in all districts; EX-W holds only the old, inactive one; old G stays deleted. Automated last-department part: NOT RUN |
| AC-07 | PASS | (a) category with G as main refused, API 409 `categories`; (b) disabled category refused; (c) refused with "routes lead to it", API 409 `routes`; tables unchanged on (b) and (c) by fingerprint; deletion succeeded after the route was set back |
| AC-02 (incidental, partial) | observed parts PASS | stopped service gives error and "Try again" then the list; "(disabled)" and "No categories" shown |
| AC-NFR-01 (incidental, partial) | observed parts PASS | at 360 px no horizontal scrolling with 80-character names; failed save at 360 x 640 keeps input and the focused button in the window; focus on heading after add and delete, on the opening button after Cancel |

### Charters (`risk.md` 6)

1. Open, taken, closed and reopened complaints of a deleted department can all be finished by the holder of the unit. In a unit nobody holds, the portal admin could move one (by category) and reject one.
2. Add, delete, add again: no "Unknown unit"; new staff do not get the old unit and old holders do not get the new one; filter and role form tell the two apart by "(inactive)".
3. New department made main before all units were staffed: the complaint in East was visible to the portal admin as taken by nobody, and to EX-E as soon as the unit was assigned.

## 5. Defects

| ID | Where | Steps | Expected / actual | Severity |
|---|---|---|---|---|
| TB-1 | `docs/help/uk/departments.md` and `en`, "Add a department" | Add a department, make it main, submit a complaint, sign in as portal admin | Help says "nobody sees the complaints of a unit without executors". The portal admin sees them in the queue and can act (100007). A platform admin may think they are lost. Better: "no executor sees them or can take them" | minor |

### Accepted limits

- B-01, B-02, B-03: behave as described, no further harm. B-02: the second "Send" succeeded with the other choices and the typed name kept. B-03: reopening the category form removed the deleted choice.
- B-08: a failed save at 360 x 640 was tried (fine). A failed deletion at that size was not.
- B-04, B-05, B-07: not tested.

## 6. SPEC-ISSUEs and usability concerns

**SPEC-ISSUE (wording, minor).** AC-08 and spec 4.5 say the queue shows "(inactive)". An executor with exactly one unit sees no unit in the queue at all (`complaint-list.tsx`, `showsUnit`, not changed by this slice). Seen with the new executor of G; EX-W, with several units, sees it. The card shows the unit in both cases.

**What a real admin would find confusing**

- A closed unit without executors: the card shows only "(inactive)". Nothing says that nobody can ever take the complaint. A transfer with the same category and district answers "Choose a new category or district" without the reason. These complaints are not under "Unrouted", so they are found only by filtering on each inactive unit.
- The delete dialog gives no hint whether such complaints exist, although the help asks the admin to look before deleting, and the platform admin does that outside the panel.
- "Its units have no executors yet" is shown once after adding. The department card and the category form show nothing about it later, so a department can be made main while some districts are unstaffed.
- The unit filter of the portal admin collects the inactive units of every deleted department in every district, also units that never had a complaint. Deleting the same name twice would give two identical "(inactive)" entries (not tried).

**One observation, not reproduced.** Right after G1 was submitted, one API read of its card returned the unit without a name. 15 later reads had it. Probably the catalog call timed out; the flag was not recorded that time.

## 7. Not run

- AC-01, AC-02 (full), AC-05, AC-10, AC-NFR-01 (full): assigned to the other tester.
- AC-04, AC-11, last-department part of AC-09: automated.
- Charters 4 and 5: not asked (long names at 360 px were tried briefly).
- A screen reader, and the help pages as rendered in the applications (the files were read).

## Note on file writes

Early in the run the report skeleton and helper script were written with shell heredocs, and helper scripts wrote two small JSON files, all under the allowed paths. A later shell command was blocked by the guard; after that only the Write tool was used (screenshots excepted). Helper files and screenshots: `reviews/acceptance-state/stage1-admin-departments/`.
