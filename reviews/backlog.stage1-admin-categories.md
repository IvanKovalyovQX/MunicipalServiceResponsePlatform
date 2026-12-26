# Backlog: stage1-admin-categories

Minor remarks. None of them blocks the slice.

| ID | Source | Where | Remark |
|---|---|---|---|
| B-01 | Code review 1 | `apps/admin-panel/src/categories.tsx` (enabling) | Only one category can be marked as "being enabled". Enabling A, then B, then pressing A again can show a false "changed in the meantime" message |
| B-02 | Code review 1 | `apps/admin-panel/src/categories.tsx` (list) | If the list cannot be read again after a saved change, the old rows stay under the success message |
| B-03 | Code review 1 | `apps/admin-panel/src/categories.tsx` (focus) | The comment about when the focus is checked does not match the code; the behaviour is right |
| B-04 | Code review 1 | `apps/admin-panel/src/screens/confirm-dialog.tsx` | Any 503 on a deletion says "Nothing was deleted"; wrong if the connection to the database is lost during the commit |
| B-05 | Code review 1 | `services/api-gateway/src/catalog-admin.controller.ts` | A guest with a malformed ID gets 400 before 401; the media and complaint controllers do the same |
| B-06 | Code review 1 | `tests/api/src/admin-categories.spec.ts` | After the category is disabled W1 is taken but not resolved, although AC-07 says that it can be |
| B-07 | Tester B 1 (U-1, U-3) | Resident form | A form left open over a deletion says that the category is unavailable but still lists it, with a radio checked; the list is read again after a "disabled" refusal but not after a deletion (accepted in D-10) |
| B-08 | Tester B 1 (U-2) | Resident form | After a "disabled" refusal the category leaves the list; if it is enabled again, sending submits into it although nothing looks selected (as AC-07 says) |
| B-09, **fixed 2026-12-26** | Security 1 (m-1, m-2) | `services/catalog-service/src/domain/category-texts.ts` | Invisible characters (zero-width space) and direction marks (U+202E) are accepted in names: a blank entry in the resident form, and by the code a way past the duplicate check. Refuse or remove `\p{Cf}`. Platform admin only |
| B-10 | Security 1 (m-3) | Emails, text part | A web address in a category name stands there as written, and mail programs usually make it a link. Platform admin only |
| B-11, **fixed 2026-12-26** | Accessibility 1 (1) | `packages/ui/src/dialog.tsx`, `confirm-dialog.tsx`, `category-form.tsx` | **First to fix.** Escape twice while a request is running, and the request then fails: the dialog is closed, the error is not shown, and the same kind of dialog does not open again until a reload. Nothing is lost. WCAG 2.1.1, 4.1.3 |
| B-12 | Accessibility 1 (2) | `category-form.tsx` | At 360 x 640 a general error on saving moves the focused "Save" below the window (2.4.11, 2.4.7) |
| B-13 | Accessibility 1 (3) | `categories.tsx` | A failed "Enable" is announced, but its message can be far off screen |
| B-14 | Accessibility 1 (4) | Shared `Dialog` | The text and warning of a confirmation are not the description of the dialog (1.3.1, good practice) |
| B-15 | Accessibility 1 (5) | `category-form.tsx` | Fields for the other language have no `lang` (3.1.2) |
| B-16 | Accessibility 1 (6) | Shared `Button`, `StateMessage` | Waiting is not announced on Save, Disable, Delete, Enable (4.1.3) |
| B-17 | Accessibility 1 (7) | `PanelPage` | While the cities load, the page title says the name of the panel twice (2.4.2) |
