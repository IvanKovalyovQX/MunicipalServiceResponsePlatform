# Code review: stage1-admin-reasons (slice 8b-2), round 1

**Verdict: CHANGES REQUESTED.** Blockers 0, majors 1, minors 1.

Scope: the uncommitted change against `176750b`, tracked and untracked, without `reviews/acceptance-state`. The review is by reading, plus the checks listed at the end. Items of `backlog.stage1-admin-reasons.md` are not repeated.

## Major

### M-1. A finished "Enable" closes a dialog that was opened in the meantime

- **Where:** `apps/admin-panel/src/reasons.tsx:105` (`setDialog(undefined)` in `run`), reached from `enable` (lines 114-123).
- **Confidence:** high for the behaviour, by reading; not reproduced in a browser.
- **Defect:** `run` is shared by the dialogs and by "Enable", which has no dialog. At its end it closes whatever dialog is open. While an enabling runs, only its own button is blocked, so any other dialog can be opened.
- **Scenario 1:** on a slow connection the admin presses "Enable" on "Duplicate", then "Add reason", and types. When the answer and the new list arrive, the form disappears with everything typed. The page says only "Reason enabled: Duplicate."
- **Scenario 2:** the admin has already pressed "Save" in that form when the enabling ends. If the server then refuses the name (400 or 409 `REUSED`), or the answer is lost, the form that would show it is gone. The admin never learns that nothing was saved.
- **Contradicts:** spec 4.2 (a failure keeps the dialog open with everything typed; a later reading of the list does not replace what was typed) and AC-04 ("everything typed stays").
- **Suggested change:** let an action close only the dialog that started it. For example, move `setDialog(undefined)` out of `run` into the dialog actions, or compare: `setDialog((now) => (now === started ? undefined : now))`, where "Enable" has no `started`. Add a story: hold the answer of `changeReason`, press "Enable", open "Add reason", type, release the answer, and expect the dialog and the text to be there.
- **Note:** `categories.tsx:113` has the same older code. It is outside this slice; a backlog item is enough.

## Minor (does not affect the verdict)

### m-1. Only one reason can be marked as being enabled

`apps/admin-panel/src/reasons.tsx:75, 115, 121`. With "Enable" pressed on A and then on B, the end of A clears the mark of B while B is still running. A second press on B sends the old version again and can show "The reason has changed in the meantime. Nothing was saved this time." although B was enabled by this admin. This is B-01 of `stage1-admin-categories` in the new page. Suggestion: keep a set of IDs, or clear the mark only if it is still that of the same reason.

## What was looked at and found in order

| Area | Result |
|---|---|
| Migration `0004` | Additive. `gen_random_uuid()` gives each existing row its own ID, `version` is 1. The insert of `giveInitialData`, unchanged from the previous version, needs neither column. The journal time is later than that of `0003`. The code check also refuses a line break at the end |
| One reason stays enabled | Read inside the transaction after the city is locked `FOR UPDATE`, over all reasons of the city. The second of two requests sees the saved state of the first |
| Version check | Inside the same lock, before the duplicate, last-enabled and "nothing changed" checks, as in spec 5.2 |
| Audit records | Same transaction; old and new `{name, enabled}`; none for refused or unchanged requests; append-only triggers still apply |
| Code of an added reason | `ADDED_` and a UUID with `_`: 42 characters, accepted by `complaint.rejected.v1` and by the database check |
| Access | `AllowStaff('PLATFORM_ADMIN')` on all three operations; the gateway uses its existing session, CSRF and ID checks; no change in `access.ts` |
| Public answers | The public query and schema are unchanged: `code` and `name` of enabled reasons. The admin answer has no code |
| Shared dialog and form | `ConfirmDialog` and `NameForm` give the categories and departments pages the same texts, refusals and focus as before |
| Lost answers and refusals | Dialogs keep the text and the version that was seen. 409 and 404 close the dialog over a new list. The exception is M-1 |
| Texts and help | Equal to spec 4.3 in both languages (test run); both articles have the content of spec 5.8 |
| Locked criteria | `guard.mjs verify`: intact |

## Traceability

"Can fail" is judged by reading the test. Paths: CIT = `services/catalog-service/test/integration`, API = `tests/api/src`, AP = `apps/admin-panel/src`.

| AC | Planned layer | Test found | Can fail if the behaviour breaks |
|---|---|---|---|
| AC-01 (P1) | api | `API/permissions/matrix.ts:223-225`, `API/gateway-bypass.spec.ts:138`; `CIT/admin-reason-reads.spec.ts` (three `AC-01` tests); `AP/session.spec.ts:72-73`; stories `NoAccess`, `AfterSignIn` | Yes; valid bodies in `reads`, and the same requests then succeed |
| AC-02 (P2) | integration | Stories `Shown`, `Loading`, `Empty`, `Failed`, `UnknownCity`, `Links`; `reads` (order, pages); `AP/api.spec.ts:39` | Yes |
| AC-03 (P1) | api | `API/admin-reasons.spec.ts`, test `AC-03`; `rejection-reason.spec.ts`, test `AC-03` | Yes; it needs the follower's email and the parsed event |
| AC-04 (P2) | integration | `CIT/admin-reason-change.spec.ts`, two `AC-04` tests; stories `FieldErrors`, `ShortAndInvalid`, `UsedNames`, `ExactLimits` | Yes for the server and a single dialog; no test covers M-1 |
| AC-05 (P2) | api | `API/admin-reasons.spec.ts`, test `AC-05 AC-06`; story `Renamed` | Yes. The delayed emails are left to `tester-b`, as the plan says |
| AC-06 (P2) | api | The same API test; stories `DisableCancelled`, `Disabled`, `Enabled`, `EnableFailed` | Yes |
| AC-07 (P1) | integration | `change`, two `AC-07` tests; `CIT/admin-reason-races.spec.ts`, test `AC-07`; unit `AC-07`; story `LastEnabled` | Yes; the race waits until both requests are blocked |
| AC-08 (P2) | integration | `change`, test `AC-08`; `races`, two `AC-08` tests; stories `ReadAgainUnderDialog`, `SavedUnchanged`, `ChangedMeanwhile`, `MessageGoesOnNextAttempt`, `LostAnswer` | Yes |
| AC-09 (P1) | integration | `CIT/upgrade-rows.spec.ts`, test `AC-09`; `CIT/initial-data.spec.ts`, test `AC-09` | Yes; the old insert is written out as text |
| AC-10 (P2) | integration | `change`, two `AC-10` tests; `upgrade-rows`, test `AC-10` | Yes |
| AC-NFR-01 (P2) | integration | Stories `KeyboardOnly`, `LongNames`, `FocusWhenButtonGone`; `complaint-texts.spec.ts`; `scripts/help.spec.mjs` | Yes |

No assertion was removed or loosened and no skip was added. The changed counts and link lists follow from the three new operations and the fifth link. No UI E2E test was added, as the plan says.

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-admin-reasons` | exit 0 |
| `catalog-service`: `src/domain/rejection-reason.spec.ts` | 4 passed, exit 0 |
| `packages/i18n`: `src/complaint-texts.spec.ts` | 8 passed, exit 0 |
| `admin-panel`: `src/api.spec.ts`, `src/session.spec.ts` | 35 passed, exit 0 |
| `scripts/help.spec.mjs` | 8 passed, 0 failed |
| `tsc --noEmit` in `admin-panel` and `catalog-service` | exit 0 for both |

Not run, as asked: integration, API, E2E, contract and Storybook suites, and builds. Lint was not run either.

**CHANGES REQUESTED**: blockers 0, majors 1, minors 1.

---

# Round 2

**Verdict: PASS.** Blockers 0, majors 0, new minors 0.

Scope: finding M-1, the changed lines of `run` in `apps/admin-panel/src/reasons.tsx`, the story `EnabledUnderDialog`, and B-04 and B-05 of the backlog. `reasons.tsx` and its stories are untracked, so there is no git diff between the rounds; the current text was compared with the lines cited in round 1.

## M-1: FIXED

`reasons.tsx:106` now closes a dialog only if it is still the one that was open when the action started. Judged by reading; not run in a browser by the reviewer.

- **Scenario 1 (typing while "Enable" runs):** "Enable" is pressed with no dialog open, so its `run` holds `undefined`. A dialog opened later is a different value and stays, with its text.
- **Scenario 2 ("Save" already pressed when "Enable" ends):** the form stays mounted, so a refusal or a lost answer is shown in it. If the save succeeds, its own `run` holds that dialog and closes it.

## Other ways a dialog closes

| Way | Result |
|---|---|
| Add, edit, disable succeed | The action comes from the open dialog, so `run` holds that same object and closes it |
| 409 `VERSION_CONFLICT`, 404 | Same path; closes over the new list |
| Last enabled, other refusals, lost answer | `run` rejects before line 106; the dialog stays, as before |
| Cancel, Escape | `close` is unchanged. Both forms ignore it while saving, so the dialog cannot be replaced by another during its own action |
| A second dialog of the same kind | Every opening creates a new object, so two openings are never taken for one |
| Focus after "Enable" ends | `goToHeading` runs only if nothing has the focus; a field in the dialog keeps it |

## Story `EnabledUnderDialog`

It can fail. It waits until the request is held, opens "Add reason", types both names, releases the answer and waits for the success message. The message and the closing are set together, so with the old `setDialog(undefined)` the dialog is already gone when the fields are looked up. It also checks both values and the focus. It covers scenario 1; scenario 2 has no story of its own but depends on the same line.

## Backlog

B-04 is correct: `categories.tsx` still has the unconditional `setDialog(undefined)`. B-05 describes m-1 correctly.

## Checks

| Check | Result |
|---|---|
| `node .claude/hooks/guard.mjs verify stage1-admin-reasons` | exit 0 |
| `tsc --noEmit` in `admin-panel` | exit 0 |
| `eslint` on `reasons.tsx` and `reasons.stories.tsx` | exit 0 |

Not run, as asked: integration, API, E2E, contract and Storybook suites, and builds. The 154 passing stories, and the failure of exactly this story without the fix, are the orchestrator's result.

**PASS**: blockers 0, majors 0, open minors 1 (m-1, in the backlog as B-05).
