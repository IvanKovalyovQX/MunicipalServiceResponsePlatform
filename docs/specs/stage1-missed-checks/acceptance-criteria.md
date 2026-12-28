# Acceptance criteria: stage1-missed-checks (slice 9d-1)

Locked once the human approves the slice. Priority: P1 blocks release, P2, P3. "D-" and "OI-" refer to `spec.md`. "6b" means the criteria of `stage1-moderation`, "8b-2" those of `stage1-admin-reasons`, "7b" `stage1-deadline`, "8c-1" `stage1-help-portal`, "8c-2" `stage1-help-admin`. Their criteria are not restated or changed here: a referenced check passes only if its Given, When and Then hold as written there, together with the later criteria of `spec.md` section 4.3.

## Test conditions

- The test system of `spec.md` section 4.2: disposable copies with own databases, accounts and data. The test conditions of 6b apply to 6b checks and those of 8b-2 to 8b-2 checks; "local environment" means such a copy.
- Each criterion lists its single checks. Each single check gets its own result. A criterion passes when every listed check is `passed`, `repaired`, or `backlog` or `exception` as `spec.md` sections 4.4 and 4.5 allow.
- The priority in brackets after a single check is that of the original criterion and decides how a failure is classified.
- "On the screens" means in the running applications in a browser (Chromium), not in Storybook and not by an API call alone.

## Criteria

**AC-01** (P1) ← PRV-04, ROLE-02, HIS-04, D-02

- Given a copy with EX1, CO-A, PA-A and PL; in city A two complaints waiting for moderation, submitted 3 and 72 hours ago by test clock, one with a file processing; a new complaint W (description `Яма біля під'їзду, MARKER-4471`, photos f1 and f2); and a complaint closed with evidence e1 that has one resident photo still processing
- When the staff do on the screens what the listed criteria say
- Then every check below holds:

| Check         | What is checked                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------ |
| 6b AC-43 (P1) | "Moderation" only for PA-A; the waiting list, its waiting times, processing mark and empty state |
| 6b AC-44 (P1) | Decision form: nothing preselected, missing choice, "Show everything", saving                    |
| 6b AC-45 (P1) | Processing file; hiding evidence with and without a comment; both hints                          |

**AC-02** (P1) ← PRV-02, PRV-04, PRV-06, LIF-09, HIS-04, HIS-07, D-02

- Given a copy with R1 (author), R2 (follower), R3, EX1 and PA-A, and complaints of R1 brought through the applications into the states each listed criterion names, among them C closed with e1 at test-clock time `2027-05-03T08:15:42Z` and a followed complaint rejected as `DUPLICATE` with the comment `MARKER-7777`
- When guest, R1, R2, R3 and EX1 do on the screens what the listed criteria say
- Then every check below holds:

| Check         | What is checked                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| 6b AC-47 (P1) | Public notes in `uk` and `en` for each decision, and no reason                                            |
| 6b AC-48 (P1) | Author's own page: hidden text, file and evidence are shown and marked                                    |
| 6b AC-49 (P1) | Reopening at 360 px with browser time zone `America/New_York`: end date, errors, result, after the window |
| 6b AC-50 (P1) | Reopening with a double click, a lost answer, `catalog-service` stopped, an old page, an ended session    |
| 6b AC-51 (P1) | "Earlier evidence" for guest, author and executor                                                         |
| 6b AC-52 (P1) | Followed rejected complaint for subscriber, guest and another resident; unsubscribing                     |

**AC-03** (P2) ← LIF-09, LIF-10, HIS-05, HIS-07, D-02

- Given the same kind of copy with PA-A and PA-A2, object O1 with complaints of R1 and R2, and a complaint of R1 reopened and waiting
- When the listed criteria are done on the screens
- Then every check below holds:

| Check             | What is checked                                                                                                                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6b AC-46 (P2)     | Two admins on one complaint, a lost answer, `media-service` stopped, the admin's session ending                                                                                                                                                                                           |
| 6b AC-53 (P2)     | "Your complaint" mark, link to the object, hidden object, switched-off city, account deletion, second resident in the tab                                                                                                                                                                 |
| 6b AC-54 (P2)     | "Reopened" on list and card; history entries of reopening and decision                                                                                                                                                                                                                    |
| 6b AC-NFR-06 (P2) | The texts of the screens of AC-01 to AC-03 in `uk` and `en`; dates in the city's time zone                                                                                                                                                                                                |
| S-EXPLORE (P2)    | Charters 1 and 2 of the 6b risk triage (pages left open while items are hidden and shown; several closings with different files) and charter 4 of 8b-2 (odd names of 80 characters at 360 px), each walked once: no criterion of 6b or 8b-2 is broken, and what was tried is written down |

**AC-04** (P2) ← DOC-02, DOC-03, DOC-05, D-02

- Given PA-A, EX1 and CO-A in the staff portal, in `uk` and in `en`
- When each opens "Help" and follows, on the running screens and step by step, what the article of the role says about moderation and reopening (6b AC-56 (P2), 6b spec 5.7): `complaints-portal-admin`, `complaints-executor`, `complaints-view`
- Then every described step can be done as written and every control it names is on the screen under that name in that language; each article and language has its own result (6 results).

**AC-05** (P1) ← PRV-01, PRV-02, PRV-03, PRV-04, PRV-06, LIF-07, LIF-09, HIS-07, ROLE-02, D-02

- Given in one copy, made through the applications, with real decisions of PA-A: (s1) a waiting complaint; (s2) text and f1 hidden, f2 shown; (s3) closed with e1, e1 hidden with the comment `MARKER-5150`; (s4) closed and reopened with `MARKER-9001`, so often that two earlier closings exist, the last reason also containing `<b>MARKER-9003</b><img src=x>`; (s5) followed by R2, closed, reopened, then rejected with the comment `MARKER-7777`; the texts of s1 to s5 contain `MARKER-4471`
- When (a) guest, R1, R2, R3, EX1, EX3, CO-A, PA-A, PA-B and PL each open the pages of their application for s1 to s5 and the answers those pages receive are read (public history, public page, similar list, own page, staff card, subscriber view); and (b) in one tab, R1 types a reopening reason `MARKER-9002`, the session ends and R2 signs in; R1 opens the own list and history, signs out, R2 signs in and goes back; PA-A types choices and a hiding comment `MARKER-5151`, the session ends and EX1 signs in; and R1 signs out in one of two open tabs, R2 signs in there and the other tab is used again
- Then every check below holds:
  - S-MARKUP (P2): R1 and the staff see the last reason of s4 as the typed characters, and no element is made from it;
  - S-ROLES: guest, R2 and R3 get no hidden or undecided text, file, link, comment, reason of reopening or person, as 6b AC-32 (P1) and AC-35 (P1) say; s5 is for them as an unknown address, except R2's subscriber view (6b AC-36, P1); R1 sees what 6b AC-33 and AC-34 (P1) give the author; EX1, CO-A, PA-A and PL see the full complaint as PRV-03 says; EX3 and PA-B get the same answer for the card as for an unknown ID. One result in the record, with a table of every viewer and state as its evidence.
  - S-TAB: the second person sees none of `MARKER-9002` and `MARKER-5151`, no mark "Your complaint" and no page of the first person (6b AC-53 (P2), 6b spec rule W-08); browser storage holds neither marker.

**AC-06** (P1) ← PRV-02, PRV-04, PRV-06, HIS-07, D-02

- Given (1) a complaint with the photo f1 and a video shown and (2) a complaint closed with e1, followed by R2 and reopened; a guest has a link to f1 and to e1, each of which downloads
- When PA-A hides f1, EX1 rejects (2), and more than 10 minutes and 30 seconds of real time pass since each link was made; the response headers of each file download and of each API answer that carried a link are recorded
- Then every check below holds:
  - 6b AC-16 (P1): the old link of f1 is refused to a client without a cached copy, no new public answer links f1, and R1 and EX1 get new working links;
  - 6b AC-35 (P1): the same for e1 after the rejection, with new links only for R1 and staff;
  - S-CACHE (P2): every recorded API answer that carries a file link has `Cache-Control: no-store`, and so has every download of a photo, a preview and a video; the old links, opened again after the 10 minutes by address and by Back in the same browser that loaded them before, do not show the file (D-09).

**AC-07** (P1) ← ADM-08, ROLE-01, ROLE-02, LIF-07, NOT-03, D-02

- Given the admin panel on a fresh seed with PL, PA-A, CTRL-A and EX-W, and an `OPEN` complaint of R1, made visible and followed by R2 (`en`)
- When the listed criteria are done on the reasons page, in the portal and in the email stub
- Then the on-screen part of every check below holds (their parts marked "By an automated test" are already covered and are not repeated):

| Check           | What is checked                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| 8b-2 AC-01 (P1) | "No access" for EX-W, CTRL-A and PA-A; PL lands on the page after sign-in                                   |
| 8b-2 AC-03 (P1) | Added reason "Приватна територія" / "Private property" used in a rejection; both emails and all three pages |
| 8b-2 AC-07 (P1) | The last enabled reason cannot be disabled; the page with all four disabled, and enabling one               |

**AC-08** (P2) ← ADM-08, ADM-10, LIF-07, NOT-03, HIS-06, HIS-07, D-02

- Given the admin panel on a fresh seed with two PL windows A and B, staff with a rejection form open in the portal, and the email stub
- When the listed criteria are done on the screens
- Then every check below holds:

| Check                      | What is checked                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| 8b-2 AC-02 (P2)            | The page, its links, states, unknown city, stopped service                                 |
| 8b-2 AC-04 (P2)            | Adding and renaming with wrong and exact-limit names                                       |
| 8b-2 AC-05 (P2), open form | Form open while the chosen reason is renamed, then sent                                    |
| 8b-2 AC-05 (P2), email     | Emails sent after the rename: new name for the new rejection, old name for the earlier one |
| 8b-2 AC-06 (P2), open form | Form open while the chosen reason is disabled, then sent; the comment stays                |
| 8b-2 AC-08 (P2)            | Two admins: stale save, unchanged save, stopped service                                    |

**AC-09** (P2) ← NFR-01, NFR-02, NFR-03, PRV-02, D-02, D-03, D-04

- Given the single checks listed in `spec.md` section 4.1
- When the slice is handed over for sign-off
- Then `reviews/checks.stage1-missed-checks.md` has for each of them exactly one result, `passed`, `repaired`, `backlog` or `exception`, with date, commit, who did it and evidence (`spec.md` section 4.4); every `repaired` names the fix, the test that failed without it and the recheck result; every `backlog` has its ID in `reviews/backlog.stage1-missed-checks.md`; 6b AC-41 is `exception` with the human's words; 6b AC-NFR-04 is named as still open for 9e; no result is missing, no blocker or major is open without a decision of the human, and no evidence holds a password, token, code or signed link.

## Non-functional

**AC-NFR-01** (P1) ← NFR-03, D-02

- Given the screens of 6b AC-43 to AC-53 in the running applications, in `uk`, with the data of AC-01 to AC-03
- When each screen and each of its actions is used by keyboard only
- Then 6b AC-NFR-03 (P1) holds; one result for each of: waiting list, decision form, staff card, own page, reopening form, public page, subscriber view, history window of an object.

**AC-NFR-02** (P2) ← NFR-02, NFR-03, D-02

- Given the screens and states of 6b spec 4.9 in the running applications, with a reopening reason and a hiding comment of 1000 characters without spaces
- When each is viewed in `uk` in a 1280 px window at 200% zoom, and each is checked with axe (WCAG 2.2 A and AA rules) in `uk` and `en`
- Then nothing needs horizontal scrolling, nothing overlaps and every control can be used (6b AC-NFR-05 (P2), zoom part), and axe reports no violation; each result and error of a decision and a reopening appears once as an announcement in the accessibility tree (6b AC-NFR-04, the part that needs no screen reader). The record lists every screen and state that was checked.

**AC-NFR-03** (P2) ← NFR-01, NFR-02, NFR-03, D-02

- Given the running reasons page of City A in `uk` and `en`, its dialogs and the link to it, and a reason name of 80 characters without a space
- When it is used as 8b-2 AC-NFR-01 (P2) says: at 360 px, by keyboard only, with a field error, the last-enabled refusal and a conflict
- Then 8b-2 AC-NFR-01 holds on the running page, and axe (WCAG 2.2 A and AA) reports no violation on the page and its dialogs.
