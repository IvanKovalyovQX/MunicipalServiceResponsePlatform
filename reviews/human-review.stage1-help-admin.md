# Human review: stage1-help-admin (slice 8c-2)

**Built:** "Help" in the admin panel: link in the header, list, search and articles, one help link on each of the five city pages, the new article "First steps in the admin panel" (also in the staff portal), small corrections in four articles.

**Verdicts:** code review PASS (1 of 3 rounds); tester A, tester B and the accessibility pass ACCEPTED (1 of 3 rounds). 9 of 9 criteria passed. Regression green; API and integration suites not run, because no service changed. Details: `acceptance.stage1-help-admin.md`.

**Known issues:** four minor ones, `backlog.stage1-help-admin.md`. B-01 (the word "here") changes approved text and needs the human's decision.

**Not verified:** see the end of `acceptance.stage1-help-admin.md`; no native speaker has read the Ukrainian texts.

**Worth a look**
1. Read "Перші кроки в панелі адміністратора" beside the panel, above all the order in which a city is set up.
2. Change a value in the settings of a city, open the help link on the page, come back; then choose "Довідка" in the header and go back.
3. Open "Перегляд звернень" in the panel: is it clear that it is about the staff portal?

**Try it:** a disposable copy of the panel runs at http://localhost:8575 until this review ends (portal: http://localhost:8574). The control page http://localhost:8590 lists the people and the six-digit codes.
