# Risk triage: stage1-admin-departments (slice 8a-2)

Date: 2026-12-26, code at `4ddd01a` plus the working tree. Read-only: nothing was run. Inputs: REQUIREMENTS (ADM-06 with the Q-6 text, ADM-04, LIF-08, LIF-09, STF-06), `reviews/reconcile.stage1-admin-departments.md`, both BA reports, targeted code reads. `spec.md` was not read. `CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `ID` is `services/identity-service`, `GW` is `services/api-gateway`.

## 1. Tier: Standard

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. The role (platform admin), the guard, the assertion, CSRF, origins and service credentials stay as 8a-1 left them. "No new staff for an inactive unit" exists (ADM-04); it gets a third cause. This is the closest call, because a unit decides which complaints an executor sees: R-1 must be proven by tests |
| Migrates existing data | No. `CAT` migration only adds; existing rows get a default version |
| Breaks a contract a deployed consumer uses | No. New routes; `AdminDepartment` gets `version`; `Unit` and `CityUnit` keep their shape |
| The human asks | No |

**The tier becomes Critical if the design** removes or rewrites unit or department rows, changes `ID` or `CS` access rules, adds a service credential, or changes LIF-08 so that complaints move (Q-5 B).

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | Three new admin writes; unit activity limits who can be given a unit (ADM-06, `ID/src/application/staff-scope.ts`) |
| `pii` | no | Audit holds an actor ID and department names; no resident data is read or written |
| `money` | no | None |
| `data-integrity` | yes | Migration, rows for every district in one write, races with synchronisation, categories and approvals |
| `external-input` | yes, low | Admin names in `uk` and `en`; shown to anybody through `GET /cities/{id}/units` |
| `perf` | no | Rare admin writes; units grow by one per district per department |
| `ui` | yes | Second page in `apps/admin-panel`, navigation between the lists (DF-13) |
| `public-contract` | yes, internal | Admin API additions; the meaning of `active` in `CityUnit` changes for `ID` and `CS` |

## 3. Risks and how to test them

| ID | Level | Risk | How to test |
|---|---|---|---|
| R-1 | high | "Active" is decided in **three separate places** of `CAT/src/infrastructure/postgres-catalog-reader.ts`: the `active` column of `UNITS`, the own `WHERE` of `activeUnits`, and the `WHERE` of `RULES`. Changing `UNITS` alone leaves the public list offering a closed unit | `CAT` integration, one case per place: public list omits it, internal list says `active: false`, `submission-rules` returns no unit (route inserted by SQL, as DF-05 prevents it otherwise). A public-list cursor on a closed unit still works. API: new request, approval of an older request and a new assignment are refused; a held unit stays |
| R-2 | high | **Stuck and unseen complaints.** A closed unit gets no new staff, is not "Unrouted" and is not marked. LIF-08 refuses a transfer with the same category and district (`CS/src/domain/transitions.ts`). Worst case: a department that never had executors received complaints (Q-4), its category moved away, then it was deleted: nobody can ever take them. Also a reopened one (LIF-09) | API: after deletion an existing executor takes, closes with evidence and sees a reopened one; a portal admin moves a complaint of an ownerless closed unit by another category or district and back. The dialog and the help say that reopened complaints return there and that a unit without executors cannot get one. Accepted by Q-1 and Q-5: put the move in the backlog |
| R-3 | high | **Deletion beside a category change.** A category is added, moved or enabled onto the department while it is deleted | Both checks (any category, also disabled; any route to its units) and the mark are in one `inCity` transaction. Integration, both orders: exactly one succeeds. A stale category form gets a refusal at `departmentId` and reads the list again. Delete is also refused after the last route was added by hand (8a-3 will do this) |
| R-4 | medium | **Synchronisation beside an add.** Missing units in hidden districts give wrong or no routes later, for good (initial routes are given once) | Units for all districts in the same locked transaction. Integration: hidden district, add, move a category and add one, district returns; district inserted during the add, both orders. `addMissingUnits` skips deleted departments: delete, then run with a new district, no unit and no route for it |
| R-5 | medium | **Unit IDs.** `unitId` is computed from district and department code (`CAT/src/domain/ids.ts`). A reused code gives former holders the new department's complaints | Unit test or integration: add, delete, add the same names: all department and unit IDs differ. Code is random and never derived from the name |
| R-6 | medium | **Approval or role change beside deletion.** `ID` reads units, then saves later with no time limit, so a new holder can get a closed unit, against ADM-06 | Not closable without changing `ID`. Record as accepted in the spec; no test. The state is one that `ID` and `CS` already handle |
| R-7 | medium | **Submission or transfer beside a route move and deletion.** Saved up to 4.8 s later into the closed unit; same outcome as R-2 | Accepted end state (no waiting time, DF-06). R-2 tests cover the handling |
| R-8 | medium | **No undo.** A mistaken deletion means a new department, new units and assigning everybody again; open complaints stay behind. Role change away from executor also loses a held closed unit for good (`ID/src/domain/roles.ts`, `heldUnits`) | Confirmation text checked in the story; help article says it. No restore |
| R-9 | medium | **Migration and rollback.** The widened check on `catalog_audit_log` must keep the append-only trigger. Old code on the new schema offers units of deleted departments again, approves staff into them, and adds units for them in new districts; no route leads there | Migrate a database that has 8a-1 data and audit rows, then repeat the append-only test. Set `status = 'DISABLED'` with `deleted_at`. Write the rollback effect in the spec; no rollback test |
| R-10 | low | **Deleted rows leak back** through the admin list, the category form, edit or a second delete | List and `find` leave them out; edit and repeat delete answer 404 with no second audit record; a page cursor on a deleted one still works; name of a deleted one can be used again; positions still count them |
| R-11 | low | **Volume.** `ID` accepts at most 200 units per person or request (`ID/src/api/input.ts`); request and role forms list every active unit as a checkbox | No test now. Backlog |
| R-12 | low | **Accepted steps.** `scripts/deletion-timing.spec.mjs` reads a constant by path; `gateway-bypass.spec.ts` counts 5 admin operations; contract stubs need `version`; initial-data tests expect 5 departments | Own city for new tests; run the `CAT`, gateway, contract and script tests after moving shared store code |

A rename shows at once on old complaints and history (Q-3, accepted): one API or story check that the card shows the new name; stored log entries are not touched.

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **no** | `auth`, `external-input` are present, but nothing new in the mechanism | See below |
| performance | **no** | No `perf` trigger | None |
| accessibility | **yes**, narrow | `ui` | Only what is new: departments page and navigation between the two lists (current page, title, focus after navigation); add, edit and delete dialogs; the refusal that names why deletion is not possible; the notice about missing executors after adding (announced, not lost); focus after delete and after "already gone"; long names and category lists at 360 px in `uk` and `en`. Not sign-in, code screens, city choice, idle warning or the category page. Do not report B-12 to B-17 of the 8a-1 backlog again unless the new screen repeats them in a worse form |

**Security: why not.** Already covered by the 8a-1 pass and unchanged: `CallerGuard` (default deny, `CAT/src/api/access.ts`), assertion, CSRF, origin list, tokens, text cleaning. What is new is deterministic and belongs to tests and code review:

- each new route as guest, resident, the other three staff roles, without the CSRF header, and at `CAT` without the gateway token; rows in the permission matrix;
- names with markup, control and `\p{Cf}` characters refused or cleaned by the same functions as categories, extra body fields refused;
- the assignment refusals of R-1.

Run the pass if the diff touches `access.ts`, gateway session or CSRF code, `ID`, `CS`, or writes its own text cleaning.

## 5. NFR criteria needed

Merge into existing criteria; no new ones.

1. **Access.** Each new endpoint answers 401 to guests and residents and 403 to other staff roles, and nothing changes.
2. **All or nothing.** A department, its units and its audit record are saved together or not at all; a change with a stale version is refused; of a deletion and a simultaneous category choice exactly one succeeds.
3. **Accessibility.** The new page and dialogs work with the keyboard only and at 360 px, and the automated check reports no violations.

## 6. Exploratory charters

1. Explore deletion of a department that has open, taken, closed and reopened complaints, with its executor, a portal admin and the author, to discover complaints that nobody can move or finish, or wording that does not tell why.
2. Explore add, delete and add again under the same name, with a pending request, a staff list, the complaint filter and old history open, to discover two units that cannot be told apart, "Unknown unit", or staff who seem to hold the new one.
3. Explore a new department made a category's main one before executors are assigned, then assigned late, with a resident sending complaints, to discover work that nobody notices and whether the notice after adding is enough.
4. Explore two admins with old forms (category choice, rename, delete) while a district is hidden and returned, to discover false success messages, stale lists or routes to the wrong department.
5. Explore long, renamed and look-alike names (dashes and commas as in unit names) with many departments, through the request form, role dialog, filter and card in both languages, to discover names that read as another unit and unit lists that cannot be used.
