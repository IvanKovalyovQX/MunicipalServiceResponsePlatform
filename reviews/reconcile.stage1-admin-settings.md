# Reconcile: stage1-admin-settings (slice 8b-1)

Date: 2026-12-26. Inputs: `ba-business.stage1-admin-settings.md` (BB), `ba-technical.stage1-admin-settings.md` (BT), both MINOR QUESTIONS.

## Agreed by both

- All seven settings are stored for each city and already used by submission, closing, reopening and uploads. Missing: the page, the write, the ranges and the audit record.
- A new value works at once. Deadline: new and reopened complaints (SLA-05). Reopening window: complaints closed afterwards. Daily limit and file counts: the next submission; file counts also the next closing. File sizes: the next upload; uploads already allowed finish.
- Exception: complaints closed before 6b have no stored end of the window and follow the present setting.
- Zero does harm: without photos and videos nobody can submit or close a complaint; a daily limit of 0 shows a false "next one from" time.
- The overdue threshold has no reader; its alert and email are stage 2 (ANL-04, ANL-05, NOT-04).
- STF-06 is complete in the staff portal. Nothing required is missing.
- One page, one "Save", all or nothing; compared with the values the admin saw; audit row with old and new values. One small migration for the audit log. `catalog-service`, `api-gateway`, `admin-panel`; 10 to 11 criteria. Tier Standard.

## Contradictions

| Point | BB | BT | Proposed |
|---|---|---|---|
| Largest photo | 256 MB | 50 MB | 50 MB: conversion is tested up to 10 MB only |
| A form open while a file count is lowered can name the wrong file | fix here | backlog, two more applications | A separate small fix after this slice (Q-4). The server decides correctly in both cases |

## Decisions (Gate 1)

| ID | Question | Options | Recommended | Human answer |
|---|---|---|---|---|
| Q-1 | Split of 8b | A: 8b-1 numbers; 8b-2 rejection reasons, also in stage 1; STF-06 traced as built; threshold to stage 2. B: as A, but reasons in stage 3. C: one slice | A (both) | A, 2026-12-26 |
| Q-2 | Allowed values | A: deadline 1 to 365 days, reopening 1 to 90 days, 1 to 100 complaints a day, 1 to 20 photos of 1 to 50 MB, 1 to 5 videos of 1 to 256 MB; no zero. B: also 0 videos. C: also 0 complaints a day | A (both, photo size from BT) | as recommended, 2026-12-26 (S4) |
| Q-3 | Warning before saving | A: a fixed sentence at each group about whom the change affects, executors included. B: also a confirmation with old and new values | A (BB) | as recommended, 2026-12-26 (S4) |
| Q-4 | Wrong file named in an open form after a lowered count | A: a separate small fix after this slice. B: in this slice, with two more applications. C: backlog only | A | as recommended, 2026-12-26 (S4) |
| Q-5 | Wording: ADM-08 gets the ranges and "The overdue threshold is set as in ANL-04 (stage 2)"; SLA-01, LIF-09, CMP-03 and CMP-10 call their numbers initial values; `SLICES.md` gets the split | yes; other wording | yes | as recommended, 2026-12-26 (S4) |

## Defaults

Those of BB and BT, among them: platform admin only, published cities only; whole days and whole MB (1 MB = 1,048,576 bytes) on the page and accepted by the server; a save that meets somebody else's change is refused and nothing is overwritten; saving without a change records nothing; ranges are checked in the admin write, not by the database; help article "Settings" and all texts in `uk` and `en`; no screen for the history (stage 3). The test plan covers a photo and a video near the new upper limits, and API tests change settings only of a city of their own.

The human wrote "agree with the split, continue with 8b-1" on 2026-12-26. This answers Q-1. Q-2 to Q-5 and the defaults were not mentioned: the spec uses the recommendations, and S4 asks for them by name. `REQUIREMENTS.md` is not changed before that.

On 2026-12-26 the human approved the criteria, plan, risk, Q-2 to Q-5 and the limits ("aprrove").
