# Human review: stage1-help-portal (slice 8c-1)

**Built:** "Help" in the staff portal: articles by role, search, related articles, one help link on every working screen, `staff-access` without sign-in, corrected and new article texts.

**Verdicts:** code review PASS (2 of 3 rounds); tester A, tester B and the accessibility pass ACCEPTED (1 of 3 rounds). 11 of 11 criteria passed. Regression green; API and integration suites not run, because no service changed. Details: `acceptance.stage1-help-portal.md`.

**Known issues:** nine minor ones, `backlog.stage1-help-portal.md`.

**Not verified:** see the end of `acceptance.stage1-help-portal.md`; the Ukrainian texts of spec 5.7 and 5.8 were not read by a native speaker.

**Worth a look**
1. Read "Строк і пріоритет" and "Список звернень" beside the real "Звернення" page as portal admin.
2. Start a rejection, open "Довідка" from the menu, read two articles and go back: the text is still there.
3. Search in your own words for three things that you would want to know.
4. On a phone: "Увійти", the help link, and what to do after losing the phone.

**Try it:** a disposable copy runs at http://localhost:8574 until this review ends. The control page http://localhost:8590 lists the people and the six-digit codes.
