# BA technical review: stage1-admin-reasons (slice 8b-2)

Verdict: **MINOR QUESTIONS** (three decisions). Base: commit `176750b`. All statements come from reading the code; no test was run.

Abbreviations: `CAT` = `services/catalog-service`, `CS` = `services/complaint-service`, `GW` = `services/api-gateway`, `NS` = `services/notification-service`.

## 1. Inputs reviewed

- Task; `SLICES.md` row 8b-2; `REQUIREMENTS.md` LIF-07, ADM-06 to ADM-10; `ARCHITECTURE.md` (routes, events); `app.md`; `docs/PROJECT-SPECIFICATION.md` (exists, used as baseline).
- `CAT`: migrations 0000 to 0003, synchronisation, reader, category, department and settings admin, integration and provider tests.
- `CS`: rejection, settings read, stored columns, views, events. `NS`: event intake, complaint email content. `GW`: public and admin catalog routes.
- `apps/service-portal` rejection form, `apps/admin-panel`, `packages/contracts`, `packages/ui` views, `tests/api`, help.
- The accepted slices were used only as the pattern.

## 2. Requirement to implementation

| Requirement | Today | Status | What changes |
|---|---|---|---|
| ADM-08: reasons set for each city | Table `rejection_reason` per city (`CAT/drizzle/0000_catalog.sql:80`), no write path | PARTIAL | Admin list, add, edit, disable, enable in `CAT`; routes in `GW`; page in the panel |
| LIF-07: reason from the list, and a comment | `CS/src/domain/transitions.ts:228-235` checks against the city's enabled reasons, read for each request (`staff-actions.ts:117-121`) | IMPLEMENTED | Nothing in `CS`. The requirement text is a closed list of four (Q-1) |
| Old rejections keep their text | Code, name (both languages) and comment are copied to the complaint (`rejection_code`, `rejection_name`, `rejection_comment`, `CS/drizzle/0000_complaint.sql:36-38`) | IMPLEMENTED | Prove only |
| ADM-10: audit with old and new values | `catalog_audit_log`; allowed types `CATEGORY`, `DEPARTMENT`, `SETTINGS`; `entity_id uuid NOT NULL` | PARTIAL | New type; the reason needs a UUID |
| ROLE-02: platform admin only | `@AllowStaff('PLATFORM_ADMIN')`, `GW/src/catalog-admin.controller.ts` | IMPLEMENTED | Reuse for the new routes |
| Initial reasons survive the synchronisation | Given once, under `city.initial_data_at` (`CAT/src/infrastructure/postgres-catalog-writer.ts`, `giveInitialData`); proved for a disabled one in `initial-data.spec.ts` ("later changes are never undone") | IMPLEMENTED | Extend the proof to a renamed and an added one. No seed writes reasons |

**What people see after a rename or disabling.** Every reader uses the copy on the complaint, never the catalog: author's list and page, followers' page, staff card and its history (`CS/src/application/staff-view.ts:122-124`, `complaint-view.ts`, `staff-reads.ts:106-109`) and emails, also ones sent or retried later (`email-reads.ts:89`). Old complaints therefore keep the old text.

## 3. Feasibility and boundaries

Feasible inside the existing structure. One service (`CAT`) plus `GW` route entries, one application (`admin-panel`). No change in `CS`, `NS`, `service-portal` or `citizen-web`, **provided** C-1 is respected and Q-2 is answered as recommended.

Reusable: `inCity` (lock per city), `writeAudit`, `readPage`, `reusedNames`, text rules of `category-texts.ts`, `isLastEnabled`, the card and form pattern of the panel.

**Size:** about 9 functional criteria and 1 or 2 non-functional ones; it fits in 12 without a split. If deletion is added (Q-3, option B) it still fits, but tightly. If it had to be split: first list, add and edit; then disable and enable.

**Tier:** Standard is right. The migration only adds columns, no published contract changes incompatibly, and the permission rule is an existing one.

## 4. Conflicts

### C-1 (HIGH) The code pattern used for added categories would silently stop rejection emails

- Added categories and departments get the code `added-<uuid>` (`CAT/src/application/category-admin.ts:104`, `department-admin.ts:87`).
- A reason's code goes into the event `complaint.rejected.v1` as `reasonCode` (`CS/src/application/change-event.ts:20`), and the contract allows only `^[A-Z0-9_]{1,64}$` (`packages/contracts/src/events.ts:157`). Lower case and hyphens fail.
- `CS` writes the event to the outbox without checking it. `NS` checks it (`receive-event.ts:27`) and sends an invalid one to the dead-letter queue.
- Result: the rejection succeeds, but neither the author nor the followers get an email, and nobody sees an error on the screen.
- **Needed:** codes made by the server in the event's form, for example `ADDED_` and the UUID in upper case with `_`. That is 42 characters, also within the 64 that `CS` accepts (`api/staff-requests.ts:92`). A database check of the form is advisable; `PROJECT-SPECIFICATION.md:531` already notes that the codes have none "until step 8".
- **Proof needed:** one API test that rejects with an *added* reason and finds the email. Existing tests use only the initial codes and would stay green.

### C-2 (MEDIUM) LIF-07 names a closed list, ADM-08 lets each city set it

`REQUIREMENTS.md:123` against `:215`. As written, a city that disables "Duplicate" breaks LIF-07. See Q-1.

### C-3 (MEDIUM) The table lacks what an admin page and the audit log need

- `rejection_reason` has key `(city_id, code)`, no ID and no version. The audit log needs a UUID, `readPage` needs `id`, `GW` accepts only UUIDs in a path, and a stale save needs a version.
- **Needed:** migration `0004` adding `id uuid NOT NULL DEFAULT gen_random_uuid()` (unique) and `version integer NOT NULL DEFAULT 1`, and widening the audit check with `REJECTION_REASON`. The primary key can stay.
- The **default on `id` is essential**: the synchronisation, also that of the previous version after a rollback, inserts reasons without an ID.
- Its journal time must be later than 1798293600000.

### C-4 (MEDIUM) An empty list blocks rejection without an explanation

- `CS` refuses every reason if none is enabled. The portal form (`apps/service-portal/src/complaints/place-fields.tsx`, `ReasonField`) then shows only "Choose a reason" with nothing to choose, and no message.
- Explaining it there would touch a second application. See Q-2.

### C-5 (LOW) A form that is open during a change

- **Disabled meanwhile:** handled. `CS` answers 400 for `reason`, the form says "This reason is no longer available. Choose another one.", reads the list again and keeps the comment (`action-form.ts:148`, `use-actions.ts:195`).
- **Renamed meanwhile:** the form sends only the code, so the complaint gets the new name, which the executor did not see. Harmless for a corrected spelling, wrong if the meaning changed. Default D-5.
- **Disabled between check and save:** a rejection that has just read the rules may still be saved. Harmless: the text is copied.
- There is no cache in `CAT`, `GW` (`no-store`) or `CS`; the portal reads the list each time the form is shown.

### C-6 (LOW) The public answer must not grow

`GET /cities/{id}/rejection-reasons` is open to everybody, and `public-answers.spec.ts` forbids a field `version` there. The admin answer needs its own schema (`AdminRejectionReason`); `RejectionReason` stays `{code, name}`. Texts that an admin writes are public at once; the form or help should say so.

## 5. Specification and code

| Place | Finding | Rely on |
|---|---|---|
| `PROJECT-SPECIFICATION.md:93, 97, 104` | Match the code | Both |
| `PROJECT-SPECIFICATION.md:19` | The summary of `catalog-service` omits the public read of reasons | Code; fix at the update |
| `PROJECT-SPECIFICATION.md:27, 97, 518, 531` | Say "no screen", "cannot be changed", "no database check until step 8" | Correct now; change after acceptance |
| `ARCHITECTURE.md:350` | Lists the admin routes for reasons as later | Correct now; change in this slice |

No drift that affects the slice.

## 6. Regression risks

**Consumers.** The internal `submission-rules` answer and the public list keep their shape, so no existing pact breaks. New interactions are needed in the pacts panel to `GW` and `GW` to `CAT`, with stub answers and provider states. `complaint-service`'s pact expects at least one enabled reason, so a provider state must not leave the city without any.

**Existing tests that must change**

| File | Why |
|---|---|
| `CAT/test/integration/upgrade-rows.spec.ts:19, 51, 87` | All three tests go back to an older version and run every later migration. `0004` would fail on columns that already exist: drop them there too |
| `tests/api/src/gateway-bypass.spec.ts:37-46, 139` | List of admin paths, and exactly 13 operations |
| `tests/api/src/permissions/matrix.ts`, `permissions.spec.ts:104-107` | New rows; without its own line a new path is labelled as a criterion of the categories |
| `apps/admin-panel/src/paths.ts:3`, `session.spec.ts:70` | The page must be allowed as a return address after sign-in |
| `apps/admin-panel/src/settings.stories.tsx:121` and other stories that list the city links | A fifth link |
| `scripts/help.spec.mjs` | New help article |

Unchanged and useful as guards: `rejection-reasons.spec.ts`, `submission-rules.spec.ts`, `reject.spec.ts`, `initial-data.spec.ts`.

**Other**

- `ConfirmDialog` in the panel has texts about categories built in (`screens/confirm-dialog.tsx`); reuse needs parameters without changing the category page.
- New API tests should use their own city: other suites reject with `SPAM` and `DUPLICATE` in City A.
- **Deployment:** migration, `CAT`, `GW`, panel. **Rollback:** the previous version runs on the new table without a database change; added and changed reasons stay in use, and nobody can edit them.
- **Concurrent changes:** the lock per city puts changes in order, also against the synchronisation. The version refuses a stale save. "Last enabled" (Q-2) must be checked inside the lock, or two admins could disable the last two together.

## 7. Questions for the human

**Q-1. May a city change the four reasons of LIF-07, or only add to them?**
- A (recommended): all reasons can be renamed and disabled. LIF-07 is reworded: the four are the initial reasons, and each city can change its list. This is what ADM-08 says.
- B: the four are fixed and a city can only add its own. LIF-07 stays, but ADM-08 is met only in part.
- Either way this interprets a requirement, so it needs your consent.

**Q-2. What happens when an admin disables the last enabled reason?**
- A (recommended): it is refused, with a message to enable or add another one first. Staff can always reject, and the staff portal needs no change.
- B: allowed after a warning, as for the last category. Staff then cannot reject anything in that city, spam included, and see an empty list without an explanation unless the staff portal is changed too.

**Q-3. Can a reason be deleted, or only disabled?**
- A (recommended): only disabled and enabled again. It is reversible and the smallest solution. A mistaken reason stays in the admin list as "Disabled" and can be renamed.
- B: a disabled reason can also be deleted. It is technically safe, because complaints keep their own copy, but it adds a dialog, a route, an audit action and tests.

## 8. Defaults (used unless you object)

| ID | Default |
|---|---|
| D-1 | A name in `uk` and `en`, both required, 2 to 80 characters, cleaned like category names |
| D-2 | A name is unique in its city per language, ignoring case, disabled reasons included |
| D-3 | A new reason is enabled and stands last; the order cannot be changed, as for categories |
| D-4 | The code is made by the server in the form of C-1, never changes and is not shown |
| D-5 | A rename applies to new rejections. The form says that older ones keep the old name, and advises adding a new reason if the meaning changes |
| D-6 | Disabling asks for confirmation, enabling does not |
| D-7 | A stale version is refused with "changed in the meantime"; a save without changes records nothing |
| D-8 | Only published cities can be edited; staff of a switched-off city keep its reasons, as today |
| D-9 | Audit type `REJECTION_REASON`; actions `created`, `updated`, `disabled`, `enabled` |
| D-10 | A separate page `/cities/{cityId}/rejection-reasons` with a fifth link, not a part of "Settings", which saves all values at once |
| D-11 | Routes: `GET` and `POST /admin/cities/{cityId}/rejection-reasons`, `PUT /admin/rejection-reasons/{id}` |
| D-12 | One help article in `uk` and `en`; no limit on the number of reasons |

## 9. Lower-priority notes

- Stage 2 analytics will group by code. A reason whose meaning was changed by a rename would mix two meanings; D-5 only advises against it.
- `versionConflict`, `AuditEntry` and `AdminList` have closed lists of types to extend.

## 10. Not inspected

Rendering of an 80-character name in the portal's select and in emails; load; earlier slices' decisions in depth; `media`, `geo` and `identity` services; the running system.

## 11. Verdict

**MINOR QUESTIONS.** Q-1 to Q-3 have short answers, and none changes the architecture. C-1 must become a criterion with its own test.
