# BA technical review: stage1-moderation (delivery 6b)

**Verdict: MINOR CLARIFICATIONS.** Nothing in the architecture blocks 6b. Three questions change behaviour and need an answer before the criteria are locked (section 7).
**Tier: critical** (role permission, publication of personal data, public contract, migration, race with account deletion).

Paths: `CS` = `services/complaint-service/src`. "6a spec" = `docs/specs/stage1-queue/spec.md`. "S5 spec" = `docs/specs/stage1-complaints/spec.md`.

## 1. Inputs

**Read:** REQUIREMENTS (roles, history, privacy, lifecycle, SLA), ARCHITECTURE 5 and 7 to 11, TESTING (by search), PROJECT-SPECIFICATION (as of commit 9eb5557), the 6a and S5 specs, parts of their locked criteria, my own `reviews/ba-technical.stage1-queue.md`, and the code of complaint, media, catalog and gateway services, contracts, both apps, `packages/ui`, `packages/i18n`, API tests.

**Not read, and why it matters:**

- **`reviews/reconcile.stage1-queue.md`.** The guard hook refuses it to this agent. I used D-01 to D-10 as summarised in 6a spec 3.1, and the T defaults that D-10 accepts. The full text of Q-5, Q-6, Q-7, Q-9 and of B-15, B-19, B-20 is unknown to me. **The coordinator has to compare sections 5 and 7 with them.**
- `reviews/ba-business.*`, as required.

**Not inspected:** Storybook runs, notification and geo services, `infra`, the test plans. Nothing was run or measured.

## 2. What exists, and what nothing sets

| Item | Evidence | State |
|---|---|---|
| `moderation_status` `PENDING`, `APPROVED`, `TEXT_HIDDEN` | `drizzle/0000_complaint.sql:27`; set to `PENDING` in `CS/domain/submit.ts` | Read everywhere, **changed by nothing** |
| `complaint_media.is_hidden` | `0000_complaint.sql:65` | Read, **set by nothing** |
| Visibility rules | `CS/domain/visibility.ts` | Built for residents' files and evidence of the current closing |
| `reopen` in the domain, window end included | `CS/domain/transitions.ts:253-270` | Built, **called by nothing** |
| `resolution_no`, evidence stored per closing | `0000_complaint.sql:34, 62`; reopening keeps the number | Ready for rounds |
| `REOPEN_WINDOW_EXPIRED` | Domain error only; not in `ProblemCode`; `staffRefusal` would make it a 500 (`CS/application/problems.ts`, `default`) | Partial |
| Log action `reopen` | Contract enum has it (`api.yaml:2310`); the portal shows it as "Waiting" without the reason (`complaint-history.tsx:13`) | Partial |
| Reopening window setting | Catalog `submission-rules.reopenWindowHours` | Ready |
| `complaint_log.action` | Plain text, no CHECK | New actions need no migration |

## 3. Requirement to implementation

| Requirement | Status | Change |
|---|---|---|
| PRV-04, D-06 decision per text and file | NOT IMPLEMENTED | Domain command, own store method, route, portal form |
| PRV-02 | IMPLEMENTED (read side) | Public state of hidden content |
| PRV-06 hide evidence | PARTIAL (read rule) | Action; the card must show evidence of all rounds |
| LIF-10 decisions logged | PARTIAL | Action `moderate` |
| LIF-09, SLA-04 | PARTIAL (domain) | Route, unit, resident lock, repeat, event, button |
| D-07 earlier evidence public | **CONFLICT** with `visibility.ts` | C-2 |
| D-05, HIS-07 subscriber view | NOT IMPLEMENTED | Own route and DTO |
| "Your complaint" in the history | PARTIAL | Client-side only (section 4.4) |
| Link from the own page to the object | NOT IMPLEMENTED | `OwnComplaint` lacks `objectId` and `districtId` |
| D-09 old links | IMPLEMENTED | `LINK_SECONDS = 600`; help text only |

## 4. Design outline

### 4.1 Data (additions only; no log entry is read for change, rewritten or deleted)

- `complaint.moderation_version integer NOT NULL DEFAULT 0`.
- `complaint.reopen_until timestamptz(3) NULL`, written at closing (T-10). Closings made by 6a stay null: the own page then shows no end date and the server decides by the present setting. The setting lives in another database, so SQL cannot fill it in.
- Index `(city_id, created_at, id) WHERE moderation_status = 'PENDING' AND status <> 'REJECTED'`.
- No new table for rounds: the time and comment of earlier closings are in the `close` log entries, and evidence rows carry `resolution_no`.

### 4.2 Moderation

- `GET /staff/moderation`: portal admin only, own city, `OPEN`, `IN_PROGRESS` and `CLOSED`, oldest first, cursor bound to the caller. A separate route, because `/staff/complaints` is active-only by default and puts priority first.
- `POST /staff/complaints/{id}/moderation` (path from ARCHITECTURE): `{moderationVersion, text?, files: [{id, hidden}]}`. The first decision on the resident's content names the text and every ready file. Evidence can be hidden or shown alone, in any round, also while the text waits.
- Refused while any file of the resident is `PROCESSING` (C-1). Not for `REJECTED`, which is never public.
- Lock order as in 6a: staff member, access revision, complaint `FOR UPDATE`. It writes only its own columns, a log entry and no event.
- The staff card gets `moderationVersion`, `canModerate`, and a **new** `StaffComplaintFile` with `id` and `isHidden`. `OwnComplaintFile` is shared with residents and has no ID, so it must not be widened.

### 4.3 Reopening

- `POST /complaints/{id}/reopen`, resident. Order: one catalog call for the settings, then in one transaction `lockResident`, `isErased` (401), complaint `FOR UPDATE`, author (404), repeat, version, status, window, save, log, event.
- Reason: 1 to 1000 characters with the checks of `commentProblem`. The domain now only trims it (`transitions.ts:255`), so U+0000 would fail in the database.
- `Clock` and settings only (invariant 9). Catalog down: 502, nothing changes.
- Subscribers stay. The moderation decision stays. A disabled category does not prevent reopening.
- New `complaint.reopened.v1`: place, `version`, `resolutionNo`, `closedAt` of the closing that was undone, `slaStartedAt`, `dueAt`. This is enough for "Reopened, %" and the average time. Event schemas are closed, so a field forgotten now costs a new version later.

### 4.4 Reads and screens

- **Earlier evidence:** public page, own page and card get `earlierEvidence: [{closedAt, files}]`; `evidenceCount` counts all visible rounds. The author also keeps the earlier closing comments, which reopening clears from the row.
- **Subscriber:** `GET /me/followed-complaints/{id}` with its own DTO: `id`, `status`, `category`, `createdAt`, `rejectedAt` (from the log), `timeZone`, reason name. 404 unless the caller is subscribed and the complaint is rejected. The public page asks for it after its own 404, for a signed-in resident.
- **"Your complaint":** the browser marks history entries with the IDs from `/me/complaints?objectId=`. The public answer stays byte-identical (locked S5 AC-29).
- **Portal:** section "Moderation" for the portal admin (`access.ts`), a form on the card, the reopening reason in the history.

## 5. Conflicts and risks

| ID | Severity | Finding | Consequence |
|---|---|---|---|
| **C-1** | HIGH | `publicFiles` shows every `READY`, not hidden file once the state is not `PENDING` (`visibility.ts:30-33`). `applyFile` sets `READY` later without the complaint lock (`postgres-complaint-store.ts:120`) | A file still processing at the decision becomes public **unseen**. Refusing the decision while a file is processing closes this without a new column and keeps locked S5 AC-30 true. An "undecided" state per file would need a careful default to keep AC-30 |
| **C-2** | HIGH | `provesClosing` requires `CLOSED` and the current `resolutionNo` (`visibility.ts:20-24`); the unit test `visibility.spec.ts:57` fixes it | After reopening the evidence disappears, and after a second closing the first round stays invisible, against D-07. The test changes because of D-07, not to get green. Locked AC-32 stays true |
| **C-3** | HIGH | T-10: "if the current rules give none, the complaint becomes unrouted". The rules give no unit in a **switched-off city** as well (`postgres-catalog-reader.ts:61`, `c.published`) | Every reopening there would lose its unit. See Q-1 |
| **C-4** | HIGH | The 6a repeat lookup matches `actor_id` (`postgres-staff-actions.ts:143`); a resident's log entry has none (PRV-07). T-10 also asks no version from the resident, while ARCHITECTURE 8 requires one for status changes | The pattern cannot be reused as it is. Without a version, a late retry could reopen a **second** closing. See Q-2 |
| **C-5** | MEDIUM | The same lookup reads `payload.version` for any action of that person and takes the first row | A `moderate` entry must use another key (`moderationVersion`), or a portal admin's repeated transfer can be refused |
| **C-6** | MEDIUM | Locked 6a AC-11 and AC-53 fix `actions` of the portal admin to transfer and reject | Moderation must not be added to `actions` or `ROLE_ACTIONS`; hence `canModerate`. `allowedActions` also returns nothing for closed complaints |
| **C-7** | MEDIUM | Locked 6a AC-NFR-02: only the author sees the rejection comment | D-05's "reason" for a subscriber is the reason **name**, never the comment |
| **C-8** | MEDIUM | S5 spec 4.8 says the moderation state is never public; locked S5 AC-29 allows "only the fields of 4.8"; `public-answers.spec.ts:58` forbids names with `moderation` or `number` | Public notes need new neutral fields (`textState`, `hasHiddenFiles`), and spec 4.8 has to be superseded openly. Today a hidden text says "shown after moderation", which would be false (`complaint-view.tsx:51`, `complaint-lists.tsx:77`) |
| **C-9** | MEDIUM | `complaint-texts.spec.ts` requires every text of `complaint` and `queue` to be in the tables of the older specs | New texts go into new namespaces with a table in the 6b spec and a new test row. `hiddenText` stays for the waiting state |
| **C-10** | MEDIUM | `toChangeEvent` throws for `reopen` (`change-event.ts:34`); `updateComplaint` does not write `moderation_status` (`complaint-rows.ts:114`) | The first must be extended. The second is good: staff actions cannot overwrite a decision. Keep it, and give moderation its own update |

**Checked, no conflict:**

- **Caches:** the gateway sends `no-store` on complaint answers. An open page renews itself every 4 minutes (`complaint-data.ts:45`), and a link lives 10 minutes from its issue, which D-09 covers. media-service sets no cache header on files, so what a browser keeps after that was not checked.
- **Cursors:** moderation changes neither membership nor order of history, similar complaints or own lists. Reopening moves an entry to the other group, so a page can repeat or miss it, as S5 spec 4.8 already accepts.
- **Read order:** the public page reads the complaint before its files. With a decision saved in one transaction this never shows a file that the first decision hides. Keep this order.
- **Release job:** a spent number stays spent after reopening (`resolution_no >=`), and the next closing uses n + 1.
- **Account deletion:** the locks (resident, then complaint; staff, then complaint) do not cross. Moderation never writes `author_id`.
- **Map link after a transfer:** `correctedPath` repairs the district.
- **Service boundaries:** no new service, credential, pool or dependency.

## 6. Spec and implementation drift

PROJECT-SPECIFICATION matches the code in this area. Documents that 6b must change after approval:

- REQUIREMENTS: PRV-04, PRV-06, HIS-04, HIS-07, LIF-09.
- ARCHITECTURE 5 (columns), 8 (two new routes; `REOPEN_WINDOW_EXPIRED` says "7 days", but it is a setting), 9 (event fields).

### Regression risks for 6a

- Staff card schema, its stories and pacts; the shared `authorFiles`, used by card and own page.
- Closing also writes `reopen_until`; `ComplaintFixture` always acts as an executor and cannot reopen.
- Tests to extend: permission matrix (completeness test, plus a target "followed and rejected"), gateway route list, event snapshot, `access.spec.ts`, upgrade test.
- Step 7: `markOverdue` raises `version` but does not log it. The job must handle reopened complaints like new ones.

## 7. Questions for the human

| ID | Question | Options | Recommendation |
|---|---|---|---|
| **Q-1** | To which unit does a reopened complaint return? (corrects T-10) | (a) Its unit; unrouted only if the city is on and no active unit handles category and district. (b) Always its unit, also an inactive one. (c) T-10 as written | **(a)**. (b) can leave it in a unit without staff, seen only by the admins and the controller. (c) loses the unit in a switched-off city |
| **Q-2** | Does reopening send the version of the complaint that the author saw? (changes T-10) | (a) Yes; the own page gets `version`. (b) No | **(a)**. Invisible to the resident. A repeat answers success, and an old request cannot undo a later closing |
| **Q-3** | A file is still processing when the admin wants to decide | (a) No decision on the resident's content until all files are finished, at most about 24 hours; work goes on, evidence can be hidden. (b) Decide on the text now and on the file later | **(a)**, if Q-6 of 6a does not already say otherwise. (b) needs a state per file and a second round in the list |

## 8. Technical defaults (for approval with the specification)

| ID | Default |
|---|---|
| MT-1 | Moderation has its own version (T-4), so an executor who is closing never gets a conflict from it. Two admins: the second gets `VERSION_CONFLICT` |
| MT-2 | The same decision repeated by the same person answers success and logs nothing |
| MT-3 | A decision can be changed at any time but never returns to `PENDING` |
| MT-4 | The log holds the decision and file IDs, never the text. No event for moderation |
| MT-5 | The reopening reason is shown to the author and staff, never to the public or subscribers. The form warns that it cannot be deleted and should hold no personal data |
| MT-6 | The end of the window is fixed at closing; a later change of the setting applies to later closings. The last instant is included |
| MT-7 | The button is hidden after the end; the server decides. `REOPEN_WINDOW_EXPIRED` is 409 |
| MT-8 | The subscriber view is 404 in a switched-off city, like the public page |
| MT-9 | The waiting list has to stay under 500 ms p95 with 100,000 complaints **all** `PENDING`, which is the real state at the upgrade |

## 9. Parts and build order

One specification, one approval, one acceptance; two parts, reviewed separately, as in 6a.

- **Part A, service:** 1. contracts, event, pacts. 2. Domain: moderation, rounds in `visibility.ts`, reopening. 3. Migration and stores. 4. Routes, gateway, permission matrix. 5. Race and fault tests: decision against file event, decision against close, reopening against account deletion, lost answer, window limits. 6. Load check of the list.
- **Part B, screens:** 7. shared UI with stories. 8. Portal section, form, history. 9. Resident: reopening, earlier evidence, notes, subscriber view, mark, link. 10. Texts and help in `uk` and `en`. 11. Full gate and one upgrade from 6a.

If it has to be smaller, split by topic: moderation first (it blocks any public release), reopening and the resident items second.

## 10. Readiness

**MINOR CLARIFICATIONS.** Q-1 to Q-3 have a recommendation each. C-1, C-2 and C-4 belong in the specification as rules with tests.
