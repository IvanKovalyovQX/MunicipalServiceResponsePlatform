# Business analysis: stage1-admin-routes (slice 8a-3)

Lens: business and requirements. Base: commit `a943c97`. Statements about the code come from reading it; nothing was run.

**Verdict: MINOR QUESTIONS.** Three decisions are needed (section 6.1), each with a recommended answer. With those answers the slice fits: about 11 criteria, `catalog-service` plus forwarding in `api-gateway`, and one application (`admin-panel`).

**The main point.** Until now every route followed the main department of its category. Once an admin can set routes by hand, two finished places become partly untrue: the category form ("New complaints will go to this department in every district") and the deletion of a department, which can be refused because of a route that the admin must be able to find.

## 1. Inputs reviewed

- Task: slice 8a-3 of `docs/app-core/SLICES.md`.
- `REQUIREMENTS.md`: terms, role table, ROLE-01 to ROLE-05, LIF-01 to LIF-09, ADM-01 to ADM-11. Parts of `ARCHITECTURE.md`, `TESTING.md` and `README.md` about routes.
- `docs/PROJECT-SPECIFICATION.md` 3.1 to 3.4, 3.7, 3.9, 3.10, 5.3, 5.4, 6, 11, 12.
- Earlier slices, as background only: criteria and backlog of 8a-2, backlog of 8a-1, passages about routes in both specs, my own earlier reports.
- Code: `catalog-service` (`domain/routes.ts`, category and department stores, reader, writer, schema), the transfer rule in `complaint-service`, category and department cards and texts of `admin-panel`, English help articles.

**Not inspected:** the `ba-technical` report; reconciliation files (blocked for this agent); performance; locking in detail; Ukrainian help articles; gateway code; analytics.

## 2. Requirement quality

| Requirement | Assessment |
|---|---|
| "Chooses the unit for each category and district" (SLICES) | **Ambiguous.** Does not say whether the unit may be in another district (Q-1) |
| "Add, edit and delete ... routes" (ADM-06) | **Clear that a route can be deleted**, but not what the admin is told. SLICES does not mention deletion; REQUIREMENTS wins |
| "Sees missing routes" (SLICES) | **Ambiguous.** "Missing" is not defined for a route to an inactive unit, a disabled category or a hidden district (G-2, G-3) |
| "Each category has a main department" (ADM-06) | Clear, but silent on what a change of it does to routes set by hand (Q-2) |
| LIF-01, LIF-02 | Clear and testable |
| LIF-08 | Clear. A portal admin sends unrouted complaints on; a place without an active department is refused |
| LIF-09 | Clear. A reopened complaint returns to its old unit, whatever the route says now |
| ADM-04, ADM-07 | Clear. They limit this slice but ask for nothing new |
| ADM-10 | Clear. The existing audit log applies |
| ROLE-01 to ROLE-04 | Clear. The role table says "map, categories and settings" and does not name routes; read as platform admin only |

## 3. Gaps

**G-1 (high). Missing routes hardly occur today.** From the code, every new category, department and district gets what it needs, so a missing route arises only by a change in the database. If the admin cannot delete a route, the list of missing routes stays empty and cannot be tested through the product. ADM-06 asks for deletion, so it belongs here (DF-01).

**G-2 (high). Routes of hidden districts.**
- The deletion of a department counts every route, also those of hidden districts (`useOf` in `postgres-department-store.ts`).
- The refusal says "First point these routes to another department".
- If the new page shows only visible districts, the admin cannot find such a route, and the department can never be deleted. For a district that was replaced by one with a new ID, this is permanent.

So hidden districts must be on the page, marked (DF-04).

**G-3 (medium). Routes of disabled categories.** They also block the deletion of a department, and they work again when the category is enabled. They must be visible and editable (DF-05).

**G-4 (medium). Complaints that are already waiting.** Setting a missing route does not move complaints out of "Unrouted". By LIF-08 a portal admin sends each one on; the role table gives a platform admin no action on complaints. The person who repairs the route therefore cannot finish the job, and must be told so (DF-06).

**G-5 (medium). A unit without executors.** A route to such a unit is not missing, so its complaints do not appear in "Unrouted" and no executor sees them. A portal admin sees them only in the general list. The panel does not know about executors (Q-3).

**G-6 (medium). Two admins.** A route can change in two places: on the new page, and through a new main department. A stale save must be refused in both directions (DF-08).

## 4. Conflicts

**C-1 (high). The category form promises too much.** `en-admin.ts` (`newDepartment`) and `docs/help/en/categories.md` say that new complaints go to the new main department "in every district". `moveRoutes` moves only routes that lead to the old one; other routes stay, and missing ones stay missing. Harmless until now, untrue after this slice. See Q-2.

**C-2 (medium). A route set by hand is not remembered as such.** Only the unit is stored. Example:
1. "Road surfacing" has "Road service" as main department; in West the admin chose "Repair service".
2. The main department becomes "Repair service". East follows; West already leads there.
3. The main department goes back to "Road service". Both districts now follow, and the choice for West is lost.

It is rare and visible on the page. I propose to accept it (DF-07).

**C-3 (medium). Texts about departments become incomplete.** The department card shows "No categories" and the help says that a department handles the categories that have it as main department. After this slice it can also receive complaints through a single route. See DF-09.

**C-4 (low). "Delete a route" against "a complaint is not lost".** No contradiction: LIF-02 covers it. But residents can go on submitting, and the resolution deadline runs while the complaint is unrouted. The admin must be warned (DF-01).

## 5. Task against the project specification and the code

| Requirement | Code today | Status |
|---|---|---|
| Route for each category and district | Table `routing_rule`, one unit per pair; created automatically | IMPLEMENTED |
| New complaints and transfers use the route | `RULES` in `postgres-catalog-reader.ts`; an inactive unit counts as no route | IMPLEMENTED, reuse |
| Unrouted complaints | List and "Send to a unit" in the staff portal | IMPLEMENTED, reuse |
| Admin sees routes | No read exists | NOT IMPLEMENTED |
| Admin sets, changes, deletes a route | None | NOT IMPLEMENTED |
| Admin sees missing routes | None | NOT IMPLEMENTED |
| A deleted route does not come back | `giveInitialRoutes` runs once for each district | IMPLEMENTED |
| New main department moves routes | `moveRoutes`, keeps other routes | IMPLEMENTED; text must change (C-1) |
| Department deletion refused by a route | `useOf` | IMPLEMENTED; now reachable through the product |
| Audit | Log for categories and departments | PARTIALLY IMPLEMENTED |

**Specification statements that this slice changes:** 3.1 ("routes follow the categories and are not edited by hand"), 3.10 ("no screen or route can create such a route"), 6 and 11 ("only categories and departments").

**Drift.** Sections 3.1 and 3.4 still say that nothing reopens; the help and slice 6b show that reopening is built. The code is right, the document is stale, and this is already noted in its change history. I found no drift about routes.

## 6. Open questions

### 6.1. Decisions for the human

**Q-1. May complaints of one district go to a unit of another district?**

- **A. No, only units of the same district (recommended).** For West the admin chooses among the West units of all departments.
- **B. Yes, any unit of the city.**
  - *Consequence:* a complaint from East appears under "Road service, West". If West is hidden, the East route stops working too. The list of choices grows with the number of districts.

*Why A:* the requirements define a unit as "a department in a specific district". One team can already serve two districts, because an executor can belong to several units (ROLE-03). The database would allow B, so it can be added later.

**Q-2. When a category gets another main department, what happens to districts that the admin had set to a different department?**

- **A. They stay as set (recommended).** Only districts that led to the old main department follow. The form and help say so.
- **B. All districts go to the new main department.**
  - *Consequence:* simple to explain, but choices made by hand are lost, and deleted routes would come back.

*Why A:* someone made that choice on purpose, and losing it silently sends complaints to the wrong people. The code already works this way; only the text is wrong.

**Q-3. Should the page warn about units that have no executors?**

- **A. Only a fixed note (recommended).** The page and help say: check in the staff portal that the unit has executors. This is what you chose for departments in 8a-2.
- **B. Mark each unit without executors.**
  - *Consequence:* safer, because such complaints are easy to overlook. It also needs `identity-service`, which makes three services with the gateway, over the limit, and one or two more criteria. It should be a slice of its own.

*Why A:* it keeps the slice small, and portal admins can still see these complaints. If this worries you, plan B as a separate slice before launch.

### 6.2. Defaults, applied unless the human objects

| ID | Default |
|---|---|
| DF-01 | A route can be deleted by choosing "No unit". The panel first warns: new complaints will go to "Unrouted", and transfers to this category and district will be refused. Residents see no difference |
| DF-02 | "Missing" means what LIF-02 means: no route, or a route to an inactive unit, in a district that is shown |
| DF-03 | A third page for each city, "Routes", linked with "Categories" and "Departments". It shows every category with its districts and the unit of each, the number of missing routes at the top, and missing ones marked in text, not only by colour |
| DF-04 | Hidden districts that the catalog knows are shown and marked. Their routes can be changed but do not count as missing |
| DF-05 | Disabled categories are shown, marked and editable. Their missing routes are marked but not included in the number at the top |
| DF-06 | A change applies to new complaints and transfers. Existing complaints keep their unit, reopened ones too. Unrouted ones wait until a portal admin sends them on; the message after setting a missing route says so |
| DF-07 | The page marks routes that differ from the main department. That is also how the admin finds the routes that block the deletion of a department. The case in C-2 is accepted |
| DF-08 | If a route or the category changed in the meantime, the save is refused, nothing is overwritten and the current data is shown. A department deleted meanwhile cannot be saved in a route. Saving without a change records nothing |
| DF-09 | The refusal to delete a department names the "Routes" page. The help on departments and categories is corrected, and a "Routes" article is added in `uk` and `en`. The department card stays as it is |
| DF-10 | Every department that is not deleted can be chosen, also one that is not the main department of any category |
| DF-11 | Platform admin only, published cities only; everybody else is refused as in 8a-1 and 8a-2 |
| DF-12 | Each saved change is recorded in the existing audit log: who, when, category, district, old and new unit |
| DF-13 | A complaint sent at the moment of the change may still get the old unit for up to 4.8 s, as already accepted for categories |

### 6.3. Requirement wording to approve

With Q-1 A and Q-2 A, add to ADM-06: "A route leads to a unit in the same district. When a category gets another main department, only the routes to the old one change. Complaints without a route go to the 'Unrouted' queue."

## 7. Does the slice fit 12 criteria?

Yes, about 11 with the recommended answers:

1. Access for every role
2. The page: categories, districts, units, marks, states, links
3. Change a route: a new complaint and a transfer go to the new unit, existing and reopened ones stay
4. Delete a route: warning, new complaint is unrouted, transfer refused, the next synchronisation does not restore it
5. Set a missing route: number falls, a portal admin sends the waiting complaint on
6. Hidden district and disabled category: shown, changed, effective after return or enabling
7. New main department with a route set by hand and a missing one (Q-2)
8. Refused choices: a unit of another district or city, a deleted department
9. Department deletion refused by a route, then possible after the route is changed on the page
10. Two admins, and the audit record
11. Languages, 360 px, keyboard, accessibility, help (non-functional)

If criterion 10 is split into two, there are 12 and no reserve.

## Lower-priority notes

- A large city can have many rows (10 districts and 20 categories make 200). The page must stay usable at 360 px without horizontal scrolling. The layout is for the specification.
- A route to a unit of another district can exist today only through a change in the database. With Q-1 A the page should show it as it is and offer only units of the same district.
- Changing one category in all districts is already possible through its main department, so no bulk action is proposed.
- `ARCHITECTURE.md` already lists `/admin/routing-rules` among later addresses; it needs an update with the slice.
- `TESTING.md` API-11 covers a complaint without a route. It can now be prepared through the product instead of the database.

## Readiness verdict

**MINOR QUESTIONS.** Nothing blocks the slice. Q-1 and Q-2 must be answered before the criteria are written; Q-3 can be accepted as recommended.
