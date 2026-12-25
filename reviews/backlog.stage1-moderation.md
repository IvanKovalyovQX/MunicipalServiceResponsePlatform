# Backlog: stage1-moderation (6b)

Open points that fail no P1 or P2 criterion, lose no data and expose nobody's data. None is planned; the human decides.

| ID | What | Who it affects | Criterion | Suggested next step |
|---|---|---|---|---|
| B-1 (R3-2) | A repeated decision answered with 429 or `CSRF_REJECTED` ends the state "not confirmed", so the comment is called "unsent". Nothing answers 429 for this route today | Portal admin, after a lost answer and a rejection together | none | Use `isBeforeComplaint` in `use-decision.ts:114` |
| B-2 (A1-3) | The gateway takes request bodies up to 16 kB, so one decision can name about 265 files. The form sends only what was changed | Portal admin, only on a complaint with hundreds of evidence files | none | Bound the files of a complaint in step 8 |
| B-3 | Storybook's own accessibility panel reports `heading-order` in four history stories (`complaint-wiring`). It is a best-practice rule, not WCAG 2.2 AA. The stories show the history without the window that has the heading above it | Nobody known; not checked in the real window | none | Render the stories inside the window |
| B-4 (B1-5) | No test changes the language while a reopening error is shown. The code was fixed and reviewed | Residents who switch the language at that moment | AC-NFR-06 is met by the code; the test is missing | One story |
| B-5 | Three story runs at once overload this computer and stories run out of time. Two at once pass | Developers | none | Keep two at a time |
| B-6 | Proposal for the `developer` skill: "After a request without a clear answer, every later state of the screen keeps the outcome unknown until the server has confirmed it, with one story per later state. A second form with the same kind of request uses the existing rule." The same kind of mistake happened three times (B1-1, R2-1, R3-1) | Developers | none | The human approves or declines |
