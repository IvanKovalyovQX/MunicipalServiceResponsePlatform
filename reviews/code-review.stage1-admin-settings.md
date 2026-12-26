# Code review: stage1-admin-settings (slice 8b-1), round 1

Date: 2026-12-26. Target: everything uncommitted against `b86b514`, with the untracked files; `reviews/acceptance-state/` and `.claude/` excluded. B-01 to B-03 of the backlog and the known untested `revealFocus` are not counted as findings.

**Verdict: PASS.** Blockers 0, majors 0, minors 3.

## Blockers and majors

None found.

## Minors (for the backlog; they do not affect the verdict)

### M-1. "Settings saved" stays on the page when the next save fails
- **Where:** `apps/admin-panel/src/settings.tsx:47,57,85-87`. `outcome` is set by a finished save and never cleared. Confidence: high (read, not run).
- **Scenario:** the admin saves the deadline and sees the green "Settings saved". They then type another number and save while `catalog-service` is down. The red "temporarily unavailable" appears above the form, and the green "Settings saved" still stands above it. The same happens with a wrong value; after a 409, "Nothing of yours was saved" stays in the same way. "Try again" after a failed reading also changes the ID of the notice, so "Settings saved" is announced again.
- **Why minor:** the new error is shown, announced and in the window, typed values stay, and nothing is saved wrongly. The spec does not say when the message goes.
- **Suggested:** clear `outcome` when the next save starts, also one that the page itself refuses, and give the notice an ID that only a finished save changes. Add a story: saved, then refused, and no "saved" text is left.

### M-2. A lost answer leads to "Nothing of yours was saved", although it was
- **Where:** `services/catalog-service/src/application/settings-admin.ts` (`seen` is compared before "same values"), `apps/admin-panel/src/settings.tsx` (`save`). Confidence: high for the mechanism, not run.
- **Scenario:** the change is committed, but the answer is lost (connection drops, or the gateway gives up). The form keeps the old `seen`, the admin selects "Save" again and gets 409 with "Nothing of yours was saved". The values shown below are their own.
- **Why minor:** the order of checks is the approved one (spec 5.2), the text is approved too, and the current values are shown. It is no divergence of the code. A change needs a decision by the human.
- **Suggested:** nothing in this slice. A later option: the page treats a 409 as saved when the values read afterwards equal what it wanted.

### M-3. The API test of the daily limit can fail around midnight
- **Where:** `tests/api/src/admin-settings.spec.ts:159` (AC-07). Confidence: high for the mechanism; the chance is small.
- **Scenario:** R1's two complaints are saved before midnight of the city and the third is sent after it. The count starts again, so the expected 429 is a 201. `tests/api/src/complaints.spec.ts:86-88` waits in this case; the new test does not.
- **Suggested:** move `secondsLeft` to a fixture and wait in the same way before R1's first complaint.

## Acceptance criteria and tests

By reading; no test was run in this review. "Can fail" says whether the test would notice that the behaviour is gone.

| AC | Planned layer | Test found | Can fail |
|---|---|---|---|
| AC-01 (P1) | api | `permissions/matrix.ts:221-222` (all roles), `cookies-csrf.spec.ts:54` (every changing operation of the matrix), `gateway-bypass.spec.ts:136`, `admin-settings.spec.ts:123` (public 404); parts: `admin-settings-change.spec.ts:65` (nothing changes, unknown and unpublished city), `session.spec.ts:69`, story `NoAccess` | yes |
| AC-02 (P2) | integration | `admin-settings-reads.spec.ts:19,35`, `admin-settings-change.spec.ts:163` (`xmin` of the other rows); stories `Shown`, `ReadFailed`, `UnknownCity`, `UnpublishedCity`, `OddValues`, `Links`; unit `settings-form.spec.ts` | yes |
| AC-03 (P1) | integration | `admin-settings-change.spec.ts:88` (both ends, three readers in the next request, city B, unchanged save); stories `Saved`, `Saving` | yes |
| AC-04 (P1) | integration | `admin-settings-change.spec.ts:128` (every call of the criterion with a valid change beside it); unit `city-settings.spec.ts` with literal numbers, `settings-form.spec.ts`; stories `WrongValues`, `RefusedByServer` | yes |
| AC-05 (P1) | api | `admin-settings.spec.ts:123` (N0, N, transferred W1, reopened W2) | yes |
| AC-06 (P2) | api | `admin-settings.spec.ts:123` (C1, C2); C0 by the existing `complaint-service/test/integration/service/moderation/reopen-window.spec.ts:42`, as planned | yes |
| AC-07 (P2) | api | `admin-settings.spec.ts:159` | yes, see M-3 |
| AC-08 (P2) | api | `admin-settings.spec.ts:196` (the sizes are permitted before the change) | yes |
| AC-09 (P2) | integration | `admin-settings-change.spec.ts:192`, `admin-settings-races.spec.ts:16`; story `ChangedMeanwhile` | yes |
| AC-10 (P2) | integration | `admin-settings-change.spec.ts:205,226`, `upgrade-rows.spec.ts:74` | yes |
| AC-NFR-01 (P2) | integration | stories (names, descriptions, focus, 360 x 640), `complaint-texts.spec.ts:91`, `scripts/help.spec.mjs:119` | yes, except for the call of `revealFocus` (known) |
| AC-NFR-02 (P2) | acceptance-only | none, as planned: performance pass | not applicable |

No E2E test was added (budget 0). No assertion was removed or loosened: the count of admin operations goes from 11 to 13, and `admin.settings` moves from the text check of 8a-1 to its own. No skip, retry or fixed wait was added.

## What was checked in the code

| Point | Result |
|---|---|
| Order of checks | As spec 5.2: ID and shape, city, seven rows, `seen`, same values, ranges of the changed fields, write |
| Transaction | Rows are read after the city `FOR UPDATE`; values and record are written in the same transaction. Only changed rows are updated |
| Invariants 2 to 8 | No status, author data or other database is touched. Access is checked by `AllowStaff('PLATFORM_ADMIN')` on both operations. The audit log only gets a row |
| Migration `0003` | Only widens the check; its journal time follows `0002` |
| New maxima in other services | 20 photos and 5 videos stay below the 30 files of a request and of `media-service`; 256 MB equals the ceiling. `complaint-service` and `media-service` have no lower limit of their own for the seven values |
| `seen` on the page | Fixed when the form is filled. A later reading changes neither it nor the typed values. A new visit does not start with an old reading (`gcTime: 0`, story `Links` with the real client) |
| Reading in the background | In the real panel it does not happen on window focus (`session.ts`, `refetchOnWindowFocus: false`). The story uses a client that does it, which is the harder case |
| Contract, texts, documents | `api.yaml` 0.11.0 only adds. Requirement wording as in spec 3.2; help has the ten points of 5.7 in both languages |

Beyond the plan: `FieldGroup` in `packages/ui` with a story, and the sticky failure message. Spec section 2 says "no change of `packages/ui`", but `app.md` asks to put a missing shared component there. No objection.

## Checks

- Run: `node .claude/hooks/guard.mjs verify stage1-admin-settings`, exit 0, criteria intact.
- Not run, as asked: tests, lint, type check, build, services. The results in the pipeline report were not repeated here.

**Counts:** blockers 0, majors 0, minors 3. **PASS.**
