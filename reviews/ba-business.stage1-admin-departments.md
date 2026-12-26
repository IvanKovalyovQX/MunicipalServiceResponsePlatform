# Business analysis: stage1-admin-departments (slice 8a-2)

Lens: business and requirements. Base: commit `4ddd01a` plus the uncommitted fixes B-09 and B-11. Statements about the code come from reading it; nothing was run.

**Verdict: MINOR QUESTIONS.** Five decisions are needed (section 6.1), all with a recommended answer. With the recommended answers the slice fits: about 10 criteria, one service (`catalog-service`) and one application (`admin-panel`).

**The main point.** Deleting a department cannot mean the same as deleting a category. Staff accounts, access requests, complaints and their history all point to the units of a department. The requirements do not say what happens to them.

## 1. Inputs reviewed

- Task: slice 8a-2 of `docs/app-core/SLICES.md`.
- `REQUIREMENTS.md` (all), parts of `ARCHITECTURE.md`, `TESTING.md`, `README.md` (search for departments and units).
- `docs/PROJECT-SPECIFICATION.md` 3.1 to 3.4, 3.7 to 3.9, 5 to 7, 11, 12.
- `docs/specs/stage1-admin-categories/`: `spec.md`, `acceptance-criteria.md`; the backlog of 8a-1; help articles in `docs/help/en`.
- Code: `catalog-service` (domain, stores, synchronisation, schema), `complaint-service` (transfer, staff reads and views), `identity-service` (units of staff and requests), `service-portal` (unit names, filter), `admin-panel` (category form and list).

**Not inspected:** `ba-technical`; reconciliation files (blocked for this agent, so 8a-1 decisions come from its spec); locking and performance; the Ukrainian help articles; analytics.

## 2. Requirement quality

| Requirement | Assessment |
|---|---|
| "Add departments" (ADM-06) | Ambiguous. No fields or limits. The unit in every district is written only in `SLICES.md`; ADM-06 speaks only of a new *district*. "Every" does not say whether districts hidden from the map count (G-3) |
| "Edit departments" (ADM-06) | Ambiguous. Does not say whether old complaints and their history show the old or the new name (C-1) |
| "Delete departments" (ADM-06) | Not testable as written. Nothing says when it is allowed or what happens to units, staff and complaints (G-1) |
| "Each category has a main department" (ADM-06) | Clear. It follows that a department with a category cannot simply disappear |
| "A new district gets a unit of every department" (ADM-06) | Clear and built. Must be limited to departments that are not deleted |
| LIF-08 "a place that has no active department" | Uses a term that is not defined: only units can be inactive today |
| ADM-10 audit | Clear. The 8a-1 pattern applies |
| ROLE-01, ROLE-02 | Clear in effect. The role table says "map, categories and settings" and does not name departments; read as platform admin only |

## 3. Gaps

**G-1 (high). What deletion does to units in use.** Units are referred to by:

- `staff_role` and `access_request` in `identity-service`;
- `complaint.unit_id`, the transfer entries of the log, and `staff_access` in `complaint-service`.

`PROJECT-SPECIFICATION.md` 3.1 and `0000_catalog.sql` say units are never deleted for this reason. If the rows really went, staff would see "Unknown unit", and old complaints would lose the name of their unit. The nearest existing rule is ADM-04, for a district that disappears: the unit becomes inactive, its staff keep it and finish its complaints, and it gets no new staff or complaints. Nothing says that it applies to departments. See Q-1.

**G-2 (high). A department without executors swallows complaints silently.**

- A new department's units have no staff. Existing executors do not get them.
- If a category then uses the department, a new complaint *has* a unit, so it does not appear in "Unrouted" (LIF-02 does not help). No executor sees it.
- Portal admins, controllers and platform admins see it only in the general list. Section 11 confirms that units without executors are not marked.
- The panel cannot know this, because staff belong to `identity-service`. See Q-4.

**G-3 (high). Districts hidden at the moment of adding.** The synchronisation creates missing units only for *active* districts (`addMissingUnits`). If adding a department did the same:

- a category moved to it would keep its route to the *old* department in the hidden district (`moveRoutes` leaves a route when there is no new unit);
- a category added for it would get no route there, and initial routes are given only once for each district.

When the district returns, its complaints would go to the wrong department or become unrouted, and nobody is told. A new department therefore needs a unit in every known district, hidden ones included (DF-04).

**G-4 (medium). Complaints cannot follow their category to its new department.**

- After a category moves from department A to B, its open complaints stay with A (8a-1, D-03).
- They cannot be transferred with the same category and district: `transitions.ts` answers "nothing would change", because only an unrouted complaint may be sent on unchanged (LIF-08).
- The way out is two transfers: to another category or district, and back.
- This exists since 8a-1, but deleting A makes it permanent. It matters when A's executors leave, because an inactive unit cannot be given to anybody new. See Q-5.

**G-5 (medium). Categories of a department that is to be deleted.** ADM-06 requires a main department for each category. Disabled categories count too, because enabling one restores its routes. In 8a-3 routes set by hand can also lead to the department's units. All three must block a deletion, or new complaints become unrouted (DF-05).

**G-6 (medium). Which categories a department has is not visible.** The admin needs this to understand why a deletion is refused, and to notice a department without categories, which is a normal state (DF-07).

**G-7 (low). Two admins at once.** One deletes a department while the other chooses it for a category. Exactly one may succeed (DF-09).

## 4. Conflicts

**C-1 (medium). Renaming works differently from categories, and touches LIF-10.** A complaint stores its own copy of the category name. It stores only the ID of its unit, and the unit name is put together from department and district at each reading (`unitName`, `toUnitView`). So a rename shows at once on every staff screen, also in the history of old complaints: "Unit: X → Y" changes its wording. No log entry is changed, but the reader sees a name that did not exist then. See Q-3.

**C-2 (medium). "Delete" in ADM-06 against "units are never deleted"** (project specification 3.1). Both hold if the department disappears from the panel and from every choice while its units stay as inactive ones. This needs a sentence in `REQUIREMENTS.md`, which only the human may approve (section 6.3).

**C-3 (low). The 8a-1 pattern of "disable first, wait 10 seconds, then delete" does not fit.** It exists because a complaint might be saved in a category that no longer exists. If units stay, a late complaint still has a valid unit, so no waiting is needed.

**C-4 (medium). Strict deletion against the slice limit.** "Delete only what nobody uses" means asking both `complaint-service` and `identity-service`. That makes three services, and the limit is two.

## 5. Task against the project specification and the code

| Requirement | Code today | Status |
|---|---|---|
| List of departments for the admin | `GET /admin/cities/{cityId}/departments`: ID, name, enabled; only used in the category form | PARTIALLY IMPLEMENTED |
| Add, edit, delete a department | None | NOT IMPLEMENTED |
| Unit in every district for a new department | The synchronisation would do it within about a minute, active districts only; no immediate creation | PARTIALLY IMPLEMENTED |
| New district gets a unit of every department | `addMissingUnits`; ignores the state of a department | IMPLEMENTED, needs a limit for deleted ones |
| Main department of a category must be enabled | `requireDepartment` | IMPLEMENTED |
| Inactive units for staff, requests, complaints | Kept, marked "(inactive)", refused for new staff and new complaints; reopening returns to them (LIF-09) | IMPLEMENTED, reusable |
| Audit, versions, text rules | Built for categories | Reusable |

**Behaviour that changes:** "a unit is active when its city is published and its district is active" gets a third condition: its department is not deleted.

**Where names are seen:**

- **Residents:** nowhere. No screen of `citizen-web` and no email names a department or a unit.
- **Without signing in:** the staff access request form and the public `GET /cities/{cityId}/units` show unit names of active units. Department names are therefore public.
- **Staff:** own page, requests, staff list, complaint list, card, history and filter.

**Drift** (the code is right, the document is stale):

- Sections 3.1, 3.4 and the overview still say that nothing reopens; delivery 6b is built. Already noted in the change history.
- `department.status` allows `DISABLED`, but unit activity and routing ignore it (`UNITS`, `RULES` in `postgres-catalog-reader.ts`). A department disabled by hand in the database would go on receiving complaints. The specification does not say this. It has no effect today, because nothing sets the state.
- The help article `staff-management.md` names only two reasons for an inactive unit. It needs the third one after this slice.

## 6. Open questions

### 6.1. Decisions for the human

**Q-1. What happens to units, staff and complaints when a department is deleted?**

- **A. The department closes (recommended).** It disappears from the panel and from every choice. Its units become inactive, as in ADM-04: executors keep them and finish the open complaints, reopened ones return there, nobody new is assigned, and old complaints keep the unit name with "(inactive)". It cannot be undone.
  - *Consequence:* one service, nothing is lost, and later statistics by department stay possible (ANL-01). A department added by mistake leaves its units as "(inactive)" in the staff filter.
- **B. Only an unused department can be deleted.** Refused while any executor, request or complaint refers to it.
  - *Consequence:* cleaner, but a department that ever worked can never be removed. Three services, so the slice must be split.
- **C. As A, but refused while the department has open complaints.**
  - *Consequence:* the admin must wait until all are finished. Two services. A complaint reopened later still returns to the closed unit.

**Q-2. Is "disable" needed for departments as well?**

- **A. No, only delete (recommended).** ADM-06 does not ask for it, and ADM-07 speaks only of categories. A department without categories already receives nothing.
- **B. Yes, disable and enable.** It can be undone, but someone must decide what happens to its categories: they would stay open to residents while every new complaint goes to "Unrouted".

**Q-3. After a rename, which name do old complaints and their history show?**

- **A. The new name everywhere, at once (recommended).** A department is an organisation that still exists, and staff look for it under its present name. This is how the code works. The audit log keeps the old name. The form says: "The new name appears everywhere, also on old complaints. For a different service, add a new department."
- **B. Old entries keep the old name,** as for categories. This needs a stored copy in `complaint-service`, and old complaints have none.

**Q-4. How is the admin protected from a department without executors?**

- **A. A fixed notice (recommended).** After adding a department, and in the help: "Its units have no executors yet. Assign them in the staff portal before you choose this department for a category." Nothing is blocked.
  - *Consequence:* cheap, but relies on the admin reading it.
- **B. Show the number of executors, or block the choice.** Safer, but needs `identity-service` and more criteria. Could go to 8a-3, together with missing routes.

**Q-5. May open complaints be moved to the new department without changing category or district?**

- **A. Not in this slice (recommended).** The old department finishes them. The help explains the two transfers, and a backlog item proposes allowing it for complaints in an inactive unit.
- **B. Now.** Changes LIF-08 and `complaint-service`, and adds one or two criteria.

### 6.2. Defaults, applied unless the human objects

| ID | Default |
|---|---|
| DF-01 | Name in `uk` and `en`, both required, 2 to 80 characters, cleaned as category names are. No other fields |
| DF-02 | Unique in the city per language, ignoring case and spaces, among departments that are not deleted. A department may have the same name as a category (this is so today) |
| DF-03 | A new department stands last; the order cannot be changed. It has no categories and receives no complaints until a category uses it |
| DF-04 | It gets a unit at once in every known district of the city, hidden ones included. Units in shown districts can be requested and assigned immediately |
| DF-05 | Deletion is refused while a category, also a disabled one, has it as main department, or a route leads to one of its units. The admin first chooses another department for these categories |
| DF-06 | Deletion asks for confirmation and says what happens to staff and open complaints. No waiting time |
| DF-07 | The list shows the categories of each department, or "No categories" |
| DF-08 | A deleted department gets no unit in a new district, and the synchronisation does not bring it back, also not an initial one. The last department may be deleted |
| DF-09 | Changes carry a version as in 8a-1; a stale one is refused. A category saved with a department deleted meanwhile is refused at the department field |
| DF-10 | A pending request that names a unit of a deleted department stays. Approval needs another unit, with the message that exists |
| DF-11 | Platform admin only; published cities only; other callers as in 8a-1 |
| DF-12 | Every change is recorded in the existing audit log with old and new values; an addition or deletion also lists the units |
| DF-13 | A second page in the panel for each city, "Departments", linked with "Categories" |
| DF-14 | One help article in `uk` and `en`; `staff-management.md` gets the third reason for an inactive unit |

### 6.3. Requirement wording to approve

If Q-1 A and Q-2 A are chosen, add to ADM-06: "A new department gets a unit in every district. A department can be deleted when no category and no route uses it. Its units become inactive: their staff keep them and finish their complaints; they get no new staff and no new complaints."

## 7. Does the slice fit 12 criteria?

Yes, with the recommended answers: about 10.

1. Access for every role (ROLE-02)
2. List with categories, states, choice of page
3. Add: units in every district at once, requestable by staff
4. Add with a hidden district and a later new one, then a category that uses the department (G-3)
5. Text rules and duplicates
6. Rename: seen on staff screens, old complaints included
7. Deletion refused: enabled category, disabled category, route
8. Deletion: units inactive, executor finishes an open complaint, a closed one is reopened, a request is refused
9. Two admins, also deletion against the choice in a category
10. Audit
11. Languages, 360 px, keyboard, help (non-functional)

Q-1 C adds one criterion and a second service. Q-1 B or Q-4 B brings in `identity-service` and should then be a slice of its own.

## Lower-priority notes

- Units are departments times districts, and the request form shows them all as checkboxes. Many departments make a long list; there is no limit today.
- ANL-04 (stage 2) sets a threshold for each district and department; a new department will need the initial 20%.
- Deleting a department by mistake means adding it again and assigning all executors again. The confirmation should make that clear.
- The remarks on category dialogs in the 8a-1 backlog (B-01 to B-04, B-12 to B-17) would be repeated if the screens are copied.

## Readiness verdict

**MINOR QUESTIONS.** No requirement is impossible. Q-1 and Q-2 must be answered before the criteria are written; Q-3 to Q-5 can be accepted as recommended.
