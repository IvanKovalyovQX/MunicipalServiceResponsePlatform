# Acceptance criteria: stage2-help-statistics

Locked once the human approves. Section numbers refer to [spec.md](spec.md). Proven by unit and Storybook tests and `pnpm test:look`.

**AC-01** (P1) ← DOC-01, DOC-02, DOC-03, ROLE-01
- Given the help of the staff portal and of the admin panel, in `uk` and in `en`
- When a controller, portal admin or platform admin opens the list
- Then "Statistics" is in it, after the articles about complaints and before the one about managing staff, and opens with the whole approved text. An executor does not find it in the list or by its address.
- Observed by: unit; Storybook.

**AC-02** (P1) ← DOC-03
- Given the help list of a controller
- When they search for `threshold` or `XLSX` in `en`, or `поріг` or `XLSX` in `uk`
- Then the article is found.
- Observed by: unit.

**AC-03** (P1) ← DOC-04
- Given the page "Statistics" for a controller, a portal admin and a platform admin
- When it shows figures, is waiting for a city, is loading, says that statistics are being prepared, or shows an error
- Then there is one help link with the title of the article, and it opens the article in a new tab.
- Observed by: Storybook.

**AC-04** (P2) ← DOC-05
- Given the article in both languages
- When its words in bold and the names of its metrics are compared with the texts of the interface
- Then each of them is the present text of the interface, and all seven metrics are there. The name in front of a time ("Data as of") is compared without the time.
- Observed by: unit.

**AC-05** (P2) ← DOC-04
- Given the article "Overdue thresholds"
- When a platform admin reads it to the end
- Then "Statistics" is a related article there, and the other articles keep theirs.
- Observed by: unit; Storybook.

**AC-06** (P2) ← NFR-02
- Given the pictures of spec 4, taken again
- When `pnpm test:look` runs without an update
- Then it passes with 43 pages and 172 pictures, and every picture that changed was looked at and has a reason of spec 4.
- Observed by: `pnpm test:look`; the developer's list of changed pictures in the pipeline log.

**AC-NFR-01** (P2) ← NFR-01, NFR-02, NFR-03
- Given the page and the article at 320, 360 and 1280 px, in both languages
- When the checks of Storybook run
- Then there is no violation, nothing is cut off, and the new link is reached and opened with the keyboard.
- Observed by: Storybook.
