# Risk triage: stage1-admin-reasons (slice 8b-2)

Date: 2026-12-26, code at `176750b`. By reading only: nothing was run. Inputs: REQUIREMENTS (LIF-07, ADM-08, ADM-10, with the agreed wording), `reviews/reconcile.stage1-admin-reasons.md` (accepted by the human), the BA technical report, targeted code reads. `spec.md` was not read. `CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `NS` is `services/notification-service`, `GW` is `services/api-gateway`, `AP` is `apps/admin-panel`, `SP` is `apps/service-portal`.

## 1. Tier: Standard

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. Platform admin only, with the existing guard and CSRF check (ROLE-02) |
| Migrates existing data | No. `0004` adds `id` and `version` with defaults and widens one `CHECK`. Existing rows are filled by the defaults; no existing value changes |
| Breaks a contract a deployed consumer uses | No. New admin operations only. The public list stays `{code, name}`; `submission-rules` and `complaint.rejected.v1` keep their shape |
| The human asks | No |

It becomes Critical if the design rewrites codes of existing reasons, changes the event contract, `access.ts`, gateway session or CSRF code, or changes `CS` or `NS`.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | New admin read and writes for a city by city ID and reason ID (ADM-08) |
| `pii` | no | Names of reasons; the audit row holds an actor ID and the old and new names. Events carry the code only |
| `money` | no | No quota or payment |
| `data-integrity` | yes | Migration `0004`, concurrent changes, "at least one stays enabled", codes that an event must accept |
| `external-input` | yes | Free text in two languages, shown to the public and sent in emails |
| `perf` | no | A few rows for each city; admin writes under the existing city lock. No new hot query |
| `ui` | yes | New page in `AP`, a fifth city link, a confirmation dialog |
| `public-contract` | yes, internal | Admin API additions; the public list gets content that an admin writes |

## 3. Risks and how each is covered

"AC" says whether an acceptance criterion is needed.

| ID | Level | Risk | Covered by | AC |
|---|---|---|---|---|
| R-1 | high | **Rejection emails are lost silently.** `complaint.rejected.v1` allows `^[A-Z0-9_]{1,64}$` (`packages/contracts/src/events.ts`). A code made like `added-<uuid>` passes `CS`, which does not check the event it writes; `NS` sends it to the dead-letter queue. The screen shows success | Code from the server in the allowed form. Unit: the form of a new code against the event schema. API: reject with an **added** reason, find the email for the author **and** a follower. A `CHECK` in the database is advisable; the spec decides. Tests with initial codes alone stay green and prove nothing | **yes** |
| R-2 | high | **The migration breaks the synchronisation or is skipped.** The writer inserts reasons without an ID (`postgres-catalog-writer.ts`, `giveInitialData`), so `id` needs a database default. A journal time not later than 1798293600000 makes drizzle skip `0004` without an error on an existing database | Integration: upgrade a `0003` database with its initial reasons and audit rows; every code, name, position and status stays, IDs are distinct, a second run changes nothing; then publish a new city. The three tests of `upgrade-rows.spec.ts` also drop the new columns | **yes** |
| R-3 | medium | **Rollback.** The previous `CAT` must run on the new table. It reads and inserts without the new columns; added and renamed reasons stay in use and nobody can edit them; audit rows of the new type stay | The defaults on `id` and `version`; integration insert in the old shape. No down migration. Running the old version is not tested: by reading, it applies no migration and reads named columns only | inside R-2 |
| R-4 | medium | **Synchronisation undoes an admin's work.** Today it gives reasons once, under `initial_data_at` | Proof only: extend `initial-data.spec.ts` to a renamed and an added reason, synchronise again, nothing returns or changes | **yes** |
| R-5 | high | **A city with no enabled reason.** Nobody can reject, and the `SP` form shows an empty list without an explanation. Two admins disabling the last two reasons both see "one is left" | The check is inside the city lock (`inCity`) and reads all reasons, not one page. API: refuse the last one; two simultaneous disables, one succeeds. A state made by SQL is not covered | **yes** |
| R-6 | medium | **Concurrent changes and duplicates.** A stale form overwrites a rename or enables what another admin disabled; two adds take the same name or position; the panel reads again on focus and pairs a new version with old input (a risk named in 8b-1) | Version, and the uniqueness and position checks inside the lock. Integration: stale save, two simultaneous adds of one name, audit failure rolls back, unchanged save records nothing. Story: data changes under unsaved input, then Save | **yes** |
| R-7 | medium | **Whatever an admin types is public at once** and goes into emails: abuse, personal names, a web address that a mail client turns into a link. Without deletion a wrong name stays in the admin list, but leaves the public list when disabled; rejections keep their copy and cannot be corrected | Accepted by Q-1 and Q-3: trusted role, audit log. The page and help say that residents see the name. Text rules of `category-texts.ts` (invisible and control characters, spaces, 2 to 80, unique). Markup is escaped by React and by the email layout, which also puts the value on one line (`complaint-templates.ts`) | text rules and sentence: **yes** |
| R-8 | medium | **A reason such as "Solved" is added.** Executors can reject instead of closing with evidence, around invariant 1 and LIF-06 | No technical check is possible. Sentence on the page and in the help; audit log. Tell the human in the final report | sentence: **yes** |
| R-9 | low | **Rename under an open form.** The form sends the code only, so the resident gets a name the executor did not see | Accepted (Q-4). The page asks to correct wording only. The test fixes the behaviour: new name on this rejection, old name on earlier ones | **yes** (copy kept) |
| R-10 | low | **Disabled or added under an open form.** Disabled: 400, message, list read again, comment kept (`action-form.ts`, `use-actions.ts`). A rejection already past the check may still be saved; harmless. Added: appears when the list is read again | API or component proof of the message and the kept comment; no change in `SP` | **yes** |
| R-11 | low | **Long names.** 80 characters, also without a space, in the `SP` select and card, resident lists and pages, emails, the admin list and dialog | Story with 80-character names at 360 px for the admin list; testers look at `SP`, `citizen-web` and one email. A defect in shared views goes to the backlog unless content is unreachable | **yes** (texts stay readable) |
| R-12 | medium | **Tests and testers disturb each other.** Other suites reject with `SPAM` and `DUPLICATE` in City A and read their names; added reasons cannot be deleted | API tests use an own city and a run marker in names, and disable what they added. Each tester changes a different city. A provider state never leaves a city without an enabled reason | no (test plan, preflight) |
| R-13 | low | **Accepted steps** | New `GW` lines, `matrix.ts` and its line in `permissions.spec.ts`, `gateway-bypass.spec.ts` (13 operations), `AP/src/paths.ts`, link lists in stories, `help.spec.mjs`; `ConfirmDialog` has category texts built in, so the category page must stay as it is | access AC |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **no** | `auth`, `external-input` present, nothing new in the mechanism | See below |
| performance | **no** | no `perf` trigger | A few short rows, admin traffic, public list of the same shape |
| accessibility | **yes**, narrow | `ui` | Only the reasons page, its dialog and the new link: each input labelled with its language; errors tied to their field and focus moved to the first; "last enabled", conflict and success announced; focus returns after the dialog and after add, disable, enable; status not shown by colour alone; each button names its reason; keyboard only; 360 px in `uk` and `en` with five city links and 80-character names. No `SP` audit, no repeat of 8a or 8b-1 backlog items unless worse here |

**Security: why not.** Guard, CSRF, origins and assertion are those of 8a, and the text is escaped by existing code. Tests and code review cover each operation as guest, resident, the three other staff roles, without the CSRF header, at `CAT` without the gateway token, with an unknown reason ID and an unpublished city, and that the public answer has no `id` or `version`. Run the pass if the diff touches `access.ts`, session or CSRF code, `identity-service`, `CS` or `NS`, or renders a name as HTML.

## 5. NFR criteria needed

Access, text rules and the email with an added reason (R-1) are ordinary criteria of the slice and are not counted here.

1. **All or nothing, one at a time.** A change and its audit row are saved together or not at all; a change based on old data is refused; a save without a change records nothing; simultaneous changes never leave a city without an enabled reason or with a repeated name.
2. **Upgrade keeps everything.** After the migration all reasons are as before; the synchronisation, also with the inserts of the previous version, can still give reasons to a new city, and never changes or restores those of a known one.
3. **Page.** Keyboard only, and 360 px in `uk` and `en` with 80-character names without horizontal scroll; the automated check reports no violations.

## 6. Exploratory charters

1. Explore rejection with added and renamed reasons, with an author and a follower in both languages and the email stub, to discover a missing email, a wrong language, or old and new names mixed between page, list, history and email.
2. Explore an executor's open rejection form while an admin disables, renames and adds reasons, including the chosen one, over a slow connection, to discover a lost comment, a stale option that stays selected or a rejection under a meaning the executor did not intend.
3. Explore two admins and two tabs with unsaved names, repeated clicks and a repeated Save after a lost answer, to discover duplicates, silent overwrites or a conflict message for one's own save.
4. Explore names of 80 characters with and without spaces, mixed scripts, apostrophes, emoji, web addresses and look-alikes of existing names, on a phone, to discover broken layouts, two reasons that cannot be told apart or a link in an email.
5. Explore the page and help as a new city admin who wants to delete a mistake, change the meaning of a reason or add "Already solved", to discover expectations that the texts do not prepare the admin for.
