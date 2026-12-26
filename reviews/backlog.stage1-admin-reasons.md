# Backlog: stage1-admin-reasons

| ID | Source | Where | Remark |
|---|---|---|---|
| B-01 | OI-1, accepted | `apps/service-portal`, rejection form | A chosen reason that has left the re-read list is shown as "Choose a reason" while the form still holds it. Sending is refused with a message; if the reason is enabled again first, it is used although nothing looks selected |
| B-02 | OI-2, accepted | `apps/admin-panel`: categories, departments, routes | The message of an earlier success stays while the next attempt runs or fails in its dialog. The settings and reasons pages remove it. Proposal: align the three older pages |
| B-03 | OI-3, accepted | Emails | A web address in the name of a reason may become a link in a mail client, as for categories (B-10 of `stage1-admin-categories`). Only the platform admin writes names |

## From code review round 1 (2026-12-26)

- **B-04 (M-1, older page).** `apps/admin-panel/src/categories.tsx`: an "Enable" that ends closes a dialog that was opened meanwhile, and what was typed there is lost. Fixed here for the reasons page only. Proposal: the same one-line change, together with B-02.
- **B-05 (m-1).** `apps/admin-panel/src/reasons.tsx`: only one reason can be marked as being enabled. Enabling A, then B, then pressing A again before the first answer can show "changed in the meantime" for the admin's own action. The same as B-01 of `stage1-admin-categories`.
