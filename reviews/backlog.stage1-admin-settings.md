# Backlog: stage1-admin-settings

| ID | Source | Where | Remark |
|---|---|---|---|
| B-01 | Q-4, OI-5, accepted. **Done 2026-12-26** | `packages/ui/src/complaints/form-problem.ts`, `apps/service-portal/src/complaints/action-form.ts` | A form that was open while a file count was lowered can name the wrong file. A separate small fix after this slice |
| B-02 | OI-4, accepted | `media-service` | At the maxima only 5 spare places for files, a queued upload may outlast its 15 minutes, and one converter handles fewer videos a day than one resident may send |
| B-03 | Business analysis | `service-portal`, block window | It does not say that the complaints of the blocked person return to the queue |

## From code review round 1 (2026-12-26)

- **B-04 (M-1, also TA-1). Done 2026-12-26.** `apps/admin-panel/src/settings.tsx`: the message of the last save stays. When a later save fails, "Settings saved" still stands above the form beside the error, and "Try again" announces it once more. Proposal: remove it when the next save starts, with a story.
- **B-05 (M-2, also SI-1, SPEC-ISSUE). Done 2026-12-26.** A save that is stored but whose answer is lost: the next "Save" gets the text "Nothing of yours was saved", although it was. This follows the approved order of checks and text, so a change needs a decision of the human.
- **B-06 (M-3).** `tests/api/src/admin-settings.spec.ts`, AC-07: fails when midnight in the city passes between two submissions. `complaints.spec.ts` already waits in that case.
- **B-07 (regression).** `tests/api/src/complaint-lost-answer.spec.ts` does not notice that port 4020 is already in use: it then talks to an old gateway and fails with a misleading message. Proposal: fail at once when its own gateway ends early.

## From acceptance round 1 (2026-12-26)

- **B-08 (m-1).** At 200 % text size on 360 px the Ukrainian heading "Налаштування" breaks inside the word.
- **B-09 (m-2).** At 200 % text size on 360 x 640 the message "Settings saved" is only partly in the window after a save. It is announced, and fully visible at normal text size.
- **B-10 (U-1). Partly done 2026-12-26:** after a refusal for too many files the form shows the present limits; after a refused size it still shows the old ones. A form that was open while a limit was lowered refuses a file without naming the new limit. Belongs to the fix of B-01.
- **B-11 (U-2).** Older than this slice: a complaint closed before reopening existed still shows "Reopen" after its window; the author learns that it has ended only after typing a reason.
- **B-12 (charter 3).** Unsaved values on the settings page are lost without a question when the admin follows a link. The specification does not ask for one.
- **B-13 (charter 4).** 336 typed as the deadline (hours by mistake) is saved as 336 days. This is as specified: there is no confirmation.
- **B-14 (sign-off). Done 2026-12-26.** The pages for categories, departments and routes use the same sentence as B-05 after a lost answer. The human approved the correction for the settings page only.
