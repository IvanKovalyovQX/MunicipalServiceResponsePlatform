# Tester A: stage1-rollback, round 1

## 1. Environment under test

- Staff portal `http://localhost:5174`, admin panel `http://localhost:5175` (local disposable system, invented people), headless browser, interface language English.
- Running version: the older version of the platform, as stated by the orchestrator. Neither application shows a version or commit in the UI.
- Roles: Executor (portal), Platform admin (panel). Each signed in with a password and one recovery code; both codes are now used.
- Identity check before any change: complaints 110005 and 110013 both opened; 110013 was "In progress" with assignee "Yours".
- Scope: AC-02 only, the part observed by the tester.

## 2. AC table

| AC-ID | Result | Evidence |
|---|---|---|
| AC-02 | PASS | Steps below. Screenshots are in `reviews/acceptance-state/stage1-rollback/`. |

| Check | Result | Observed |
|---|---|---|
| Page of C-O (110005) | PASS | Status "Rejected", "Reason for rejection: Duplicate", also "Duplicate" in the history (`a-portal-110005.png`). |
| Rejection dialog of 110013 | PASS | Options: "Not a municipal problem", "Duplicate (trial)", "Insufficient information", "Rollback trial". No "Spam" (`a-portal-110013-dialog.png`). |
| Reject with "Rollback trial" and a comment | PASS | Confirmation dialog accepted; "Complaint rejected." After reopening the URL: "Rejected", "Reason for rejection: Rollback trial", the comment, and a "Rejected" history entry by Petro Koval (`a-portal-110013-rejected.png`). |
| No Help in the portal | PASS | Header and navigation hold only "Staff portal", "My profile", "Complaints" and the language switch; no footer element; no help text or link on My profile, the complaint list or the page of 110013. |
| No rejection reasons page in the panel | PASS | City menu: "Categories", "Departments", "Routes", "Settings". The guessed address `/cities/<city id>/rejection-reasons` shows "Page not found". |
| No Help in the panel | PASS | No help link or text and no footer on Cities, Categories, Departments, Routes and Settings. |
| "Reopening window, days" 8 to 7 | PASS | Showed 8 before (`a-panel-settings-before.png`); saved 7 with the message "Settings saved: Test City."; still 7 after a reload (`a-panel-settings-after-reload.png`). |

The sentence "the reloaded pages show the signed-in person without a new sign-in" is shown by the trial itself and was not part of this check.

## 3. Defects

None.

## 4. SPEC-ISSUEs

None.

## 5. NOT RUN

None within the assigned part of AC-02.

Not checked: AC-01, AC-03 and AC-04 (not assigned), the Ukrainian interface, and the database state (the trial compares it row by row).

## Data changed

Two intended changes: complaint 110013 rejected with "Rollback trial" and the comment "Rejected during the rollback acceptance check."; the city's "Reopening window, days" set from 8 to 7. Besides these, the two sign-ins used one recovery code each and created sessions. The portal session was signed out; the panel session was left signed in. Nothing was started, stopped or restarted.

## Verdict

**ACCEPTED** for AC-02. Blockers: 0. Majors: 0.
