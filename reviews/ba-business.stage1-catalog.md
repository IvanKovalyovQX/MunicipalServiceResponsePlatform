# Business analysis: stage1-catalog

**Gate: MINOR QUESTIONS** (3 questions, section 6). No contradiction blocks the step, but question 1 decides its size.

**Tier: critical.** The step adds public endpoints and moves the owner of an existing one (`GET /cities/{id}/units`): label "public contract". It also takes over the units that define an executor's access: label "auth".

## 1. Inputs reviewed

- `docs/specs/stage1-catalog/request.md`; `REQUIREMENTS.md`, `ARCHITECTURE.md`, `README.md`, `app.md` in full; catalog-related lines of `TESTING.md`.
- `docs/PROJECT-SPECIFICATION.md` as it was during its update for step 2.
- `stage1-sign-in`: catalog, unit, role and outage parts of the spec and criteria, Change 1. `stage1-map-objects`: scope, decisions, import and unit-related criteria.
- Code: units, assignment and staff views in `identity-service`; all of `complaint-service/src/domain`; district matching and publishing in `osm-import`; unit selection and display in `service-portal`; `listUnits` in OpenAPI.

Not inspected: gateway internals, database migrations, CI, performance, other reports in `reviews/`. No test was run. Technical design is left to the other analyst.

## 2. Requirements in the request

All IDs in the request exist. "Now" assumes the recommended answer to question 1.

| ID | Quality | Exists today | Now | Left for later |
|---|---|---|---|---|
| ADM-06 | Ambiguous: units are not named; no rule for deleting a department | No | Data and reading | Changing: step 8 |
| ADM-07 | Clear; cannot be tested before complaints exist | Domain refuses a disabled category (`submit.ts`) | Enabled/disabled state | Refusal: step 5. Delete rule: step 8 |
| ADM-08 | Ambiguous: no ranges, scope or effective time, except SLA-05 | Settings type in the complaint domain | Stored values, reading | Changing: step 8. Threshold: stage 2. Email templates: stage 3 |
| LIF-01 | Clear | Domain accepts a ready `unitId` | Route lookup | Use: step 5 |
| LIF-02 | Clear | Domain allows an empty unit | "No route" is a normal answer, not an error | Queue: step 6 |
| LIF-07 | Clear; Ukrainian texts missing | Codes only in test data (`fixtures.ts`) | Four reasons with texts | Use: steps 5 and 6 |
| SLA-05 | Clear | Domain computes the deadline once, at submission and reopening | Stored value | Changing: step 8 |
| CMP-02 | Clear | Domain | Category list with examples only | Form: step 5 |
| CMP-03 | Ambiguous: size of "MB"; are formats a setting | Counts only; no file size in the settings type | Counts and sizes | Checks: media step |
| CMP-10 | Ambiguous: "per day" | Domain compares a given count | Stored value | Count: step 5 |
| 7.3, A9 | Clear in English; Ukrainian missing | Five departments in `identity-service/src/domain/units.ts`; no categories | Initial data | |
| ROLE-03, STF-01, STF-03 | Clear, built | Yes | Must keep working with the same unit IDs | |
| NFR-01 | Clear | Yes | Both languages for every name | |
| Invariant 9 | Clear; see C2 | Partly | Settings have an owner | |

**IDs missing from the request**

| ID | Why it belongs |
|---|---|
| ROLE-02 and the "categories and settings" row of the role table | Who may read and change |
| ADM-10, invariant 7 | Audit of every change, as soon as changes are possible |
| LIF-05, LIF-09, SLA-01, SLA-04 | Evidence limits, reopening window and deadline use these settings |
| LIF-08 | A transfer needs a new route |
| ADM-04 | District changes must not move existing complaints |
| HIS-06, NOT-03 | A rejection reason is shown to the author in both languages, also later |
| NFR-04 | New public reads |

## 3. Gaps

**G1. Is changing the catalog part of this step?** The request lists ADM-06 to ADM-08 as concerned and moves only the admin panel *screens* to step 8. Its goal, however, needs only reading. Without screens nobody can use a change API; ADM-07 ("a category that has complaints") cannot be checked before step 5; and every change needs an audit entry (ADM-10). Question 1.

**G2. A district that disappears.** The import hides it (`osm-import/src/publish.ts`), and its units leave the derived list. Step 2 decided only that staff are not moved (its DF-23). Today:
- an executor whose only district is hidden is shown to administrators as "The units could not be loaded. Refresh the page", permanently (`holder-details.tsx` assumes an empty list means a loading failure);
- the role form is filled from the visible units (`assignment.ts`), so saving any change silently drops the hidden unit;
- no document says who finishes the open complaints of that district, although ADM-04 keeps them there.

Question 3.

**G3. A district or city that is added.** Units appear today for every active district of every published city without any action, and locked AC-31 relies on it. No document says that routes appear too. Without them every complaint of a new district goes to "Unrouted". Proposals P1 and P2.

**G4. Deleting or disabling departments, units and routes.** ADM-07 protects only categories. Nothing covers a department whose units have staff or complaints. Matters once changes are possible. Proposal P9.

**G5. Settings lack ranges, scope and effective time.** Proposals P4 to P7 and P10.

**G6. Rejection reasons have no Ukrainian text and no life cycle.** A reason that is removed must still be readable in old complaints (HIS-06). Question 2 and P8.

**G7. Catalog not available.** NFR-06 covers only analytics and email. Proposal P11.

## 4. Conflicts

**C1. Help articles.** The accepted sign-in spec (2.3) promises the searchable Help section with the "Catalog step", and `ARCHITECTURE.md` gives help articles to `catalog-service`. The request puts them in step 8. The request is newer: follow it and record the move.

**C2. Description length.** Invariant 9 says limits come from settings, not constants. `submit.ts` holds 10 and 2000 as constants, and ADM-08 does not list them as a setting. Proposal P7.

**C3. Audit log stage.** ADM-10 and invariant 7 have no stage; `README.md` puts the audit log in stage 3, while catalog changes come in stage 1. Reading: entries are written from the first change, and the screen comes in stage 3.

**C4. Scope of the minimal admin panel.** `README.md` stage 1 names categories, routing, deadline and limits. ADM-06 and ADM-08 add departments and rejection reasons. Decide in step 8; it does not affect the recommended scope of this step.

## 5. Project specification and code

- **New to the specification:** categories, routes, settings, rejection reasons. No duplicate exists.
- **Taken over:** units. IDs, names, public access and response must not change (D-02; step 2 criteria also compare unit IDs).
- **Drift 1.** Specification section 3 says limits are "settings, not constants". The description length is a constant (C2). The specification is wrong.
- **Drift 2.** Sign-in spec 5.3 defines permanent department IDs, but `units.ts` creates only unit IDs. Harmless, since nothing stores a department ID. The catalog should use the documented rule.
- **Drift 3.** OP-03 (a renamed district gets a new ID) is no longer true: `match-districts.ts` keeps the ID. The specification is being updated now.
- **Changed outage behaviour.** Sign-in spec 4.9 says the unit list answers 502 when `geo-service` is down. After the move this depends on the catalog, so the text needs updating. Staff sign-in must keep working, as it does today.

## 6. Questions

| No. | Question | Options | Recommendation |
|---|---|---|---|
| 1 | Can the catalog be changed in this step? | **A.** Reading and initial data now; changing, with audit, together with its screens in step 8. **B.** A change API for the platform admin now, without screens. | **A.** It meets the goal of the request, and the delete rule can then be tested on real complaints. Consequence: ADM-06, ADM-07, ADM-08, SLA-05 and the "configurable" part of CMP-10 stay partly met until step 8. With B, P9 and P10 must be approved now, and audit is included |
| 2 | Are the texts in section 7 approved? | **A.** As written. **B.** With your corrections. | **A**, after a native reader has checked them. They become data of every city, and correcting them later needs a data change |
| 3 | A district disappears from the map while its units have staff or open complaints. What happens? | **A.** The unit stays, marked inactive: its staff keep it and finish existing complaints; it is not offered for new assignments and gets no new complaints. **B.** The unit is closed: staff lose it, and its open complaints go to "Unrouted". | **A.** Nothing is lost, it fits ADM-04, and it works again if the district returns. B needs somebody to redistribute the work |

## 7. Texts for approval

English category names, department names and examples are taken from REQUIREMENTS 7.3. Department names in both languages are already in use since step 1. **New: Ukrainian categories and examples, and the Ukrainian reasons.**

| Order | Category (uk) | Category (en) | Examples (uk) | Examples (en) | Department (uk / en) |
|---|---|---|---|---|---|
| 1 | Благоустрій | Public amenities | Зламаний паркан, сміття, дерева | Broken fence, litter, trees | Служба благоустрою / Public amenities |
| 2 | Проблеми з водопостачанням і трубами | Plumbing problems | Немає гарячої води, протікання | No hot water, leak | Сантехнічна служба / Plumbing service |
| 3 | Проблеми з електрикою | Electrical problems | Не працює вуличний ліхтар, немає світла в під’їзді | Broken street light, no light in the stairwell | Електрослужба / Electrical service |
| 4 | Дорожнє покриття | Road surfacing | Яма, проблема на проїжджій частині | Pothole, problem on the roadway | Дорожня служба / Road service |
| 5 | Ремонтні роботи | Repair works | Не працює ліфт, пошкоджений фасад | Broken elevator, damaged facade | Ремонтна служба / Repair service |

Initial routes: each category goes to the unit of its department in the same district.

| Rejection reason | uk | en |
|---|---|---|
| `SPAM` | Спам | Spam |
| `NOT_MUNICIPAL` | Проблема не належить до міських служб | Not a municipal problem |
| `DUPLICATE` | Дублікат | Duplicate |
| `INSUFFICIENT_INFORMATION` | Недостатньо інформації | Insufficient information |

## 8. Proposed defaults

Approved together with the criteria unless you object.

**For this step**

| No. | Default |
|---|---|
| P1 | Every published city, including the test cities, gets the initial categories, departments, routes and settings automatically. Each city has its own copy. A repeated start never overwrites existing values |
| P2 | A new district gets its units and routes automatically, without a manual command, within 5 minutes of publication. Until then its complaints are accepted as unrouted (LIF-02). A renamed district keeps its units, and their names follow |
| P3 | **Who sees what.** Everybody: enabled categories with examples, units, and the limits the form shows. Executors and portal admins: rejection reasons. Platform admin: everything. Routes are not public. Only the platform admin may change anything; a portal admin may not (role table). Names of disabled categories stay readable for old complaints |
| P4 | Settings belong to a city, not to the platform (`ARCHITECTURE.md`, section 5) |
| P5 | **Initial values:** deadline 14 days; reopening window 7 days; 10 complaints per day; 5 photos of 10 MB; 1 video of 100 MB; the four reasons. 1 MB = 1,048,576 bytes, so a file shown as 10 MB is never refused |
| P6 | "Per day" is a calendar day in the city's time zone, counted for each city separately. Applied in step 5 |
| P7 | File formats and the description length (10 to 2000) are fixed product rules, not settings. Invariant 9 is read as covering the ADM-08 list |
| P8 | A rejection reason has a permanent code. It can later be disabled but not deleted |
| P11 | **Catalog unavailable:** maps, object pages, resident sign-in and staff sign-in work. Unit names may be missing. Requesting access and assigning units show a temporary error. A complaint cannot be submitted, the entered text is kept, and no built-in limits are used instead |
| P12 | `catalog.changed.v1` is not published yet: nothing changes and nobody listens (its consumer, analytics, is stage 2) |

**For step 8, or now if the answer to question 1 is B**

| No. | Default |
|---|---|
| P9 | A category or department can be deleted only if no complaint, staff member, access request or route refers to it; otherwise it can only be disabled. A department cannot be disabled while a route leads to it. Removing a route sends new complaints to "Unrouted"; existing complaints keep their unit |
| P10 | **Ranges:** deadline 1 to 365 days; reopening window 1 to 90 days; complaints per day 1 to 100; photos 1 to 10; photo size 1 to 20 MB; videos 0 to 3; video size 1 to 500 MB; at least one reason enabled. A change applies to new actions within one minute. The deadline applies only to new and reopened complaints (SLA-05). The reopening window in force when the resident reopens counts, as the domain already works. Each change writes one audit entry with the old and new value |

## 9. Lower-priority notes

- There is no "Other" category, and a category is required. A resident with noise or an abandoned car must choose a wrong one. This follows 7.3; consider it after launch.
- At the start no unit has staff. Complaints routed there wait until somebody is approved, and nothing warns about it. Consider in step 6.
- For step 5 or 6: a transfer to a disabled category should be refused, while a complaint in a disabled category can still be processed and reopened.
- A route could lead to a unit of another district. Nothing forbids it; the initial routes do not use it. Decide in step 8.
- Step 5 needs "no route" and "disabled category" for its tests (API-11, API-14). With answer A to question 1 these states are prepared in test data.
- `PROJECT-SPECIFICATION.md` was being edited during this analysis; recheck section 5 if its unit parts change.
