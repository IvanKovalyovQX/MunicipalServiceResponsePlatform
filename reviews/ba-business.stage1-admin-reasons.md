# Business analysis: stage1-admin-reasons (slice 8b-2)

Date: 2026-12-26. Base: `176750b`. Lens: business and requirements. Verdict: **MINOR QUESTIONS** (4 questions, each with a recommendation). The slice fits in 12 criteria; no split is needed.

Statements about the code come from reading it. Nothing was run.

`CAT` = `services/catalog-service`, `CS` = `services/complaint-service`, `SP` = `apps/service-portal`.

## 1. Inputs reviewed

- `docs/app-core/REQUIREMENTS.md`: section 2 (roles), LIF-05 to LIF-11, HIS-06, HIS-07, NOT-03, section 8, ADM-06 to ADM-10, DOC-01 to DOC-05, NFR-01 to NFR-03.
- `docs/app-core/SLICES.md`; the parts of `ARCHITECTURE.md` about reasons and events.
- `docs/PROJECT-SPECIFICATION.md`: passages about reasons, rejection, emails, audit and known limits.
- Accepted neighbours: 8a-1 and 8b-1 (specification and criteria); the parts of 8a-2, 8a-3, queue, catalog and emails that touch reasons; backlogs of 8a-1 and 8b-1; help articles `categories.md`, `settings.md`, `complaints-executor.md`, `complaints-portal-admin.md`.
- Code: reasons in `CAT` (tables, initial data, reads, audit), rejection in `CS`, the reject form in `SP`, event schemas, email content, places where a reason is shown.

Not inspected: the running product, visual layout, Pact files, the synchronisation beyond the initial data, performance. A search pattern of mine also covered `reviews/reconcile.*`; the guard blocked it and nothing from those files was read.

## 2. Requirement quality

| Requirement | Assessment |
|---|---|
| ADM-08, "rejection reasons, set for each city" | **Ambiguous.** Names the object, not the operations (add, rename, disable, delete, order) or the limits (Q-1, Q-2) |
| LIF-07, "Reasons: spam, not a municipal problem, duplicate, insufficient information" | **In conflict with ADM-08** if read as a fixed list (Q-3). "A reason from the list and a comment" is clear and testable |
| ADM-10, audit with old and new values | Clear, testable; no screen until stage 3 |
| Roles: "Change the map, categories and settings", platform admin only | Clear, testable |
| HIS-06, HIS-07, NOT-03 | Clear: the reason is shown to author, followers and in emails. They do not say which name after a renaming; the code answers it (section 5) |
| LIF-11 | Clear, but stage 2 (`SLICES.md`, "Later stages"). Not to be built here; see G-4 |
| NFR-01 to NFR-03, DOC-05 | Clear, testable as in the neighbours |

## 3. Gaps

**G-1 (high). A city without an enabled reason.** Nothing forbids it. LIF-07 requires a reason from the list, so nobody in the city, portal admin included, could reject anything. The reject form would show an empty choice without an explanation (`SP/src/complaints/place-fields.tsx`, `ReasonField`). Spam could then only be transferred, returned or left to become overdue; closing needs evidence (LIF-05, LIF-06). The neighbours point both ways: the last category may be disabled after a warning, but zero is never allowed for a setting. → Q-1.

**G-2 (medium). Deletion is not mentioned.** Technically it would be safe for old complaints, because each keeps its own copy of code and name. → Q-2.

**G-3 (medium). Renaming while an executor has the form open.** The form sends only the code, and the server stores the name of that moment (`CS/src/domain/transitions.ts`, case `reject`). The executor picks "Duplicate"; if it has just been renamed, the resident and the emails get the new name, which the executor never saw. A rejection is final. The list is read again when the form opens and can be refreshed on return to the window, so this is rare. → Q-4.

**G-4 (medium). A reason as a way around the evidence.** LIF-11 exists so that rejection does not become one. A freely added reason such as "Fixed" or "Done" would invite exactly that, and the complaint would leave the public history (HIS-07). The software cannot judge meaning. Proposed default DF-10: a sentence on the page and in the help.

**G-5 (high for correctness, no question). New reasons need a code that the rejection event accepts.** Events allow only `^[A-Z0-9_]{1,64}$` for `reasonCode` (`packages/contracts/src/events.ts:157`). Categories and departments give added items the code `added-<uuid>` (`CAT/src/application/category-admin.ts:104`), which has lower-case letters and hyphens. Copying that would make the event of such a rejection invalid, so NOT-03 emails would fail. A criterion must reject **with an added reason** and check the emails, not only the four initial ones.

**G-6 (low). A reason disabled while chosen in an open form.** Already handled: the server refuses, the form says "This reason is no longer available. Choose another one.", keeps the comment and reads the list again (`action-form.ts`, `use-actions.ts`). It was only ever reached by SQL; now it becomes an everyday case and needs a criterion.

## 4. Conflicts

**C-1. LIF-07 against ADM-08.** A fixed list against a list set for each city. → Q-3.

**C-2. Help articles.** `SLICES.md` rule 6 puts help articles in 8c; the task, DOC-05 and all accepted admin slices put the article for the page in the slice. The practice is settled: the article belongs here, the Help section to 8c. No question.

## 5. Task against specification and code

| Topic | Today | Status |
|---|---|---|
| Four reasons for each city, `uk` and `en`, order, enabled or disabled | `rejection_reason`; given once, never overwritten or recreated by the synchronisation | Built |
| Public list of enabled reasons, also for a switched-off city | `GET /cities/{id}/rejection-reasons` | Built |
| Rejection only with an enabled reason | `CS` reads the present list for each rejection | Built |
| Old rejections keep their name | `complaint.rejection_code`, `rejection_name`, `rejection_comment`. The author's page, the follower's view, the staff card and history, and emails, also delayed ones, use the stored name | Built; prove again |
| Repeat after a lost answer | Recognised before the reasons are read, so it succeeds even if the reason was disabled meanwhile | Built |
| Admin page, admin API, version check for reasons | None | Missing |
| Audit for reasons | The log exists; its allowed types are category, department and settings, and it identifies an entry by UUID, while a reason has only city and code | Extend |

**No overlap** with an existing feature. The optional reason for refusing a staff access request is a different thing; the help should not mix them up.

**Drift in `docs/PROJECT-SPECIFICATION.md`** (the code is right, the specification is stale):
1. It says that a follower of a rejected complaint "sees that it does not exist" and that rejected ones are visible "only" to the author. HIS-07 and the code (`packages/ui/src/complaints/followed-view.tsx`) show the follower status, category, dates and reason. The header already says that 6b is still to be described.
2. Section 11 says "Rejection reason codes have no database check until step 8". This is step 8: the specification of the slice must say whether the check is added or the note is dropped.
3. After the slice, the statements "no screen manages them" and "ADM-08 is met only in part" need an update.

## 6. Decisions

### 6.1 Questions for the human

**Q-1. May an admin switch off the last enabled reason of a city?**
Without any reason nobody in that city can reject a complaint, not even spam.
- **A (recommended). No.** The panel refuses and says that at least one reason must stay enabled. Executors can always reject.
- B. Yes, after a warning, as for categories. Then the reject form also needs a text for "no reasons", so the staff portal joins the slice.

Why not simply as for categories: without categories the city takes no new complaints; without reasons the complaints already there get stuck.

**Q-2. Can a reason be deleted, or only disabled?**
- **A (recommended). Only disabled.** Executors no longer see it, old complaints keep it, and it can be enabled again. A typing mistake is corrected by renaming. Unneeded reasons stay in the admin's list, marked "Disabled".
- B. A disabled reason can also be deleted for good. Old complaints keep their text. About one more criterion, still within 12.
- C. As B, but only if no complaint was rejected with it. This needs a check in a second service, as for categories.

**Q-3. Are the four reasons of LIF-07 only the starting list?**
- **A (recommended). Yes.** All reasons are equal: the first four can be renamed and disabled too, and each city has its own list. LIF-07 and ADM-08 get the wording of 6.3.
- B. The four are fixed; an admin can only add others and disable those.

**Q-4. An executor has the reject form open while the admin renames the chosen reason. What happens?**
- **A (recommended). The rejection is accepted with the new name.** The page tells the admin to correct wording only, and to add a new reason if the meaning changes. No change to the staff portal.
- B. The rejection is refused, and the executor has to look at the reason again. Safer, but it changes the staff portal, the complaint service and an accepted interface for a rare case.

### 6.2 Defaults (used unless the human objects)

| ID | Default | Basis |
|---|---|---|
| DF-01 | Platform admin only; published cities only. Guest and resident 401, other staff 403 and "No access". A switched-off city cannot be changed; its staff go on rejecting with its reasons | 8a, 8b-1 |
| DF-02 | Own page for each city, linked with the other four, showing all reasons in their order, disabled ones marked in words | 8a, 8b-1 |
| DF-03 | Name required in `uk` and `en`, 2 to 80 characters, one line, cleaned like category names | 8a-1 |
| DF-04 | Names unique in a city for each language, ignoring case; disabled ones count | 8a-1 |
| DF-05 | A new reason is enabled and stands last. The order cannot be changed | 8a-1; order of categories is in the backlog |
| DF-06 | The code is created by the system, never changes, is never used again, is not shown to the admin, and fits the event (G-5) | Catalog DF-07 |
| DF-07 | A new name applies to rejections after saving. Earlier ones, their pages and emails keep the old name; nobody is notified | 8a-1 D-13; built |
| DF-08 | Disabling asks for confirmation, enabling does not. A rejection already being sent may still pass for a few seconds | 8a-1 |
| DF-09 | A change based on old data is refused with a message; saving without a change records nothing; each saved change is in the audit log with old and new values. Two admins who switch off the last two reasons at once: only one succeeds | 8a, 8b-1 |
| DF-10 | The page and the help say: residents see the name; do not add reasons such as "Fixed", because a solved problem is closed with evidence | LIF-05, LIF-11 |
| DF-11 | A city changed by hand to have no enabled reason still opens on the page, and a reason can be enabled or added | Follows from Q-1 A |
| DF-12 | New help article in `uk` and `en`; no help search or links | DOC-05, 8a-1 D-08 |
| DF-13 | No change of the reject form, resident pages or emails; they are only proved again | Section 5 |

### 6.3 Requirement wording (needs approval together with Q-1 to Q-3)

- **LIF-07:** "Rejection requires a reason from the list of the city and a comment. The list is initially: spam, not a municipal problem, duplicate, insufficient information. A complaint keeps the name that its reason had when it was rejected."
- **ADM-08**, added: "Rejection reasons can be added, renamed, disabled and enabled; at least one stays enabled."

With Q-1 B, Q-2 B or C, or Q-3 B the wording changes accordingly.

## 7. Size and verdict

| # | Expected criterion |
|---|---|
| 1 | Access and roles, for the API and the page |
| 2 | Page, states, links |
| 3 | Add; the executor sees the reason and rejects with it; author and follower get their emails |
| 4 | Rules for names, duplicates |
| 5 | Rename: new rejections against old ones, on all pages and in a delayed email |
| 6 | Disable and enable; existing rejections unchanged |
| 7 | The last enabled reason, two admins at once included |
| 8 | Open reject form: reason disabled, reason renamed |
| 9 | Concurrent admins |
| 10 | Audit |
| 11 | Languages, 360 px, keyboard and screen reader, help |

11 criteria with the recommended answers, 12 with Q-2 B or C. **No split.** Should it grow, take deletion out first.

**Verdict: MINOR QUESTIONS.** After Q-1 to Q-4 and the wording of 6.3 the specification can be written.

## 8. Lower-priority notes

- In an open reject form, a chosen reason that has left the list is shown as "Choose a reason", but the form still holds its code. If it is enabled again before the form reads the list, sending uses it although nothing looks selected. The same kind of case is B-08 in the backlog of 8a-1. Proposal: backlog.
- A web address in a reason name could become a link in the email, as for categories (B-10 in the backlog of 8a-1). Platform admin only.
- The list of enabled reasons is public, so names must not hold internal information. The sentence of DF-10 covers this.
- No statistics by reason are required at any stage (section 8, LIF-11). The unchanging code would allow them later.
- No limit for the number of reasons is proposed, as for categories.
