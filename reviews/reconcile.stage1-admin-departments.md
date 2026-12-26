# Reconcile: stage1-admin-departments (slice 8a-2)

Date: 2026-12-26. Inputs: `ba-business.stage1-admin-departments.md`, `ba-technical.stage1-admin-departments.md`, both MINOR QUESTIONS.

## Agreed by both
- Deleting a department cannot copy the deletion of a category: staff accounts, access requests, complaints and history point to its units.
- Only `catalog-service` changes, plus gateway routes and `admin-panel`. 11 to 12 criteria, no spare room. Tier Standard.
- "Active" ignores the state of a department today; it gets a third condition.
- A new department gets its units at once, in every district, hidden ones too. Leaving that to the synchronisation would give a returning district wrong or missing routes.
- If more than 12 criteria: 8a-2a (list, add, edit, units, audit, page) and 8a-2b (deletion).

## Only one of them
- Business: a department without executors gets complaints that nobody sees, and they never reach "Unrouted"; a rename touches the reading of old history (LIF-10); wording of ADM-06.
- Technical: IDs of units from a random code, or a department that is deleted and added again would give former staff its complaints back; after a rollback of the code, units of deleted departments are active again, though no route leads to them.

## Contradictions
None. The technical question whether deletion waits for active complaints is option C of the business question Q-1.

## Decisions (Gate 1)

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | What does deleting a department do? | A: it closes for good, its units stay as inactive ones, executors finish open complaints, after a clear warning. B: only when no staff, request or complaint ever used it; three services, split. C: as A, but refused while complaints are open; a second service, one more criterion | A (both) | as recommended, 2026-12-26 |
| Q-2 | Can a department also be disabled and enabled? | A: no. B: yes; its categories would send complaints to "Unrouted"; probably over 12 criteria | A (both) | as recommended, 2026-12-26 |
| Q-3 | Which name do old complaints show after a rename? | A: the new one everywhere, as the code works; the form says so. B: the old one; changes stored complaints, Critical | A (both) | as recommended, 2026-12-26 |
| Q-4 | How is a department without executors handled? | A: a notice after adding and in the help. B: show the number of executors or block the choice; needs `identity-service` | A (business) | as recommended, 2026-12-26 |
| Q-5 | May open complaints move to the new department without a change of category or district? | A: not now, backlog. B: now; changes LIF-08 | A (business) | as recommended, 2026-12-26 |
| Q-6 | Add to ADM-06: "A new department gets a unit in every district. A department can be deleted when no category and no route uses it. Its units become inactive: their staff keep them and finish their complaints; they get no new staff and no new complaints." | yes; other wording | yes, if Q-1 A and Q-2 A | as recommended, 2026-12-26 |

The human agreed to all six and the defaults on 2026-12-26 (written "нуз", that is "yep" on the Ukrainian keyboard layout; the reading was told to the human). The text of Q-6 is in `REQUIREMENTS.md`.

## Defaults
DF-01 to DF-14 of the business report and D-1 to D-12 of the technical one; they do not contradict each other. The main ones: names in `uk` and `en`, 2 to 80 characters, unique in the city; deletion refused while a category (also a disabled one) or a route uses the department; no waiting time; versions and audit log as for categories; a second page per city in the panel; one help article in both languages.
