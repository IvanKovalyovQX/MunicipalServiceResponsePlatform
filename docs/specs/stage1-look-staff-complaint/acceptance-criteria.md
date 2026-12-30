# Acceptance criteria: stage1-look-staff-complaint (slice 10c-3)

The complaint page of the staff portal and its actions. Details and values: `spec.md`; the tables it names are part of the criterion. Whether it looks good is judged by the human, not here.

- **Phone:** a window narrower than 768 px. **Computer:** 768 px or wider.
- EX executor, CT controller, PA portal administrator, PL platform administrator, all of "Тестове місто" except PL. Language `uk` unless said otherwise.
- **Base:** the portal with 10c-2 accepted, before this slice.

**AC-01** (P1) Order on an active complaint ← PRT-03, D-03, D-05

- Given a waiting complaint with a description and two photos, seen by EX of its unit; the same complaint in progress taken by EX; and a waiting one that PA has not yet moderated
- When each is opened at 360 × 640 and 1280 × 800, in `uk` and `en`
- Then the heading is "Звернення № N" and from top to bottom stand: "До списку" and "Оновити"; status, deadline and facts; description and files; the actions ("Взяти в роботу" first on the waiting one for EX); for PA "Що бачать усі" ("What the public sees" in the `en` catalogue) below the actions; the map; the history; there is one column and no empty block

**AC-02** (P2) Resolved, rejected and reopened ← PRT-03, LIF-09, D-03, D-07

- Given a resolved complaint with a closing comment and two evidence files; a rejected one with a reason and a comment; a reopened one in progress with one earlier closing
- When EX and CT open them at 360 and 1280 px
- Then on the resolved one "Докази виконання" follows the description and files, in a block with a green 2 px edge; on the rejected one the reason and comment stand between the facts and the description; on the reopened one "Відкрито повторно" is in the state block, the earlier evidence follows the actions, and no block is shown as the present result

**AC-03** (P1) Every fact stays, for every role ← PRT-03, PRV-03, PRV-04, PRV-06, D-06

- Given a priority complaint with a hidden description, a hidden file, two subscribers and a history of take, return, transfer and moderation decision
- When EX, CT, PA and PL open it
- Then each sees status, "Пріоритет" with its icon, submission date, deadline with time, category, object, district, unit, assignee, moderation state, subscribers, description, files with "Приховано" marks, the object on the map and the whole history oldest first, as at the base; each "Приховано" stays at its own text or file, also in earlier evidence, and each comment field keeps its hint of who reads it; a missing or inactive unit is named as at the base; the help link is there and "До списку" returns to the list with its filters; no words say by how much the complaint is overdue (they are only in the lists); no resident is named; CT and PL have no action button, and only PA has "Що бачать усі"

**AC-04** (P1) Actions work as before ← PRT-02, LIF-03, LIF-05 to LIF-08, D-06

- Given EX with a waiting complaint, and PA with an unrouted one and one in progress
- When EX takes it, opens "Mark as resolved" without a file, then with a ready photo and confirms; in other runs returns and transfers; PA sends to a unit, returns with a comment and rejects with a reason and a comment
- Then each form opens under its own button, one at a time, with "Скасувати" returning the focus to that button; resolving stays unavailable with its reason until every file is ready; progress, a failed upload with its retry, a file still processing, a file no longer there, too many files and "Your earlier files" are shown at the files as at the base, and choosing a file does not rebuild the field; resolving and rejecting ask in the same window as at the base; one press, double press or Enter sends one request, and a second press at the same place after "Взяти в роботу" sends nothing that cannot be undone without its window; the requests sent, the result messages and the state shown afterwards are those of the base

**AC-05** (P2) Faster colleague, lost answer and lost access ← LIF-04, PRT-02, D-06

- Given EX with a comment typed in "Transfer"
- When a colleague changes the complaint first; in another run the answer is lost; in another the complaint becomes unavailable to EX; and in each case the status changes on "Оновити"
- Then the message of the base is shown and takes the focus, the typed text and chosen files stay, also after going to the list and back and when the action is no longer offered; the same request can be sent again after a lost answer; an unavailable complaint shows "Такого звернення немає або воно вам недоступне." with "До списку", the unsent text, a request that may have been saved and a left public-view decision, and nothing else of what was read before

**AC-06** (P2) Column, blocks and buttons ← NFR-02, D-04, D-07

- Given EX on a complaint in progress with "Mark as resolved" open, and PA with the confirmation window of "Reject"
- When shown at 360, 767, 768, 1024 and 1280 px
- Then the content is at most 640 px wide; description with files, evidence and history are separate blocks with a visible edge; every button of the page, other than those of the map, and "До списку" is at least 44 px high; on a phone these buttons are as wide as what holds them, on a computer and in the window they keep their own width

**AC-07** (P3) Loading and partial failures ← PRT-03, D-06

- Given a complaint whose names cannot be read; files cannot be read; the map fails to load; the object is gone from the map; and a page that loads slowly or fails
- When each is opened at 360 and 1280 px, and "Спробувати ще раз" or "Оновити" is used
- Then the text of the base for that case is shown in the part it is about, the other parts are shown, and a failed refresh keeps what was on screen; there is one map, not created anew when the window is turned, and its own buttons look as at the base

**AC-08** (P2) The public-view decision in its new place ← PRV-04, PRV-06, D-02, D-03

- Given PA on a complaint waiting for moderation with a description and two photos, a choice made and not saved
- When PA opens and closes "Transfer", presses "Оновити", crosses the width 768 px, then saves the decision
- Then the choice stays throughout, the form has the fields, texts and controls of the base (only its place, the width of the column and full-width buttons on a phone differ), "Рішення збережено." takes the focus, and the history gets the entry

**AC-NFR-01** (P1) Keyboard and screen reader ← NFR-03, D-03, D-04

- Given EX and PA, in `uk` and `en`, at 1280 × 800 and 360 × 640, on complaints in progress, resolved and rejected
- When only the keyboard is used and what a screen reader is given (names, roles, states) is read
- Then Tab goes in the order seen; one level 1 heading is followed by level 2 headings of the parts that have a heading at the base; opening from a list puts the focus on the heading; each action button says opened or closed; messages and windows take the focus as at the base; the focus is never left on the page body; an automated WCAG 2.2 AA check reports no violation

**AC-NFR-02** (P2) Widths, long texts, colours and low windows ← NFR-01, NFR-02, NFR-03

- Given category, object, district, unit and person names of 100 characters without spaces, a description of 2000 characters, a comment of 1000 characters and 30 history entries, with each action form open in turn
- When shown at 320, 360, 767, 768, 1023, 1024 and 1280 px, at 200% zoom of a 1280 px window, at 1280 × 400 and 360 × 400, with larger text spacing (line height 1.5, paragraph 2, letters 0.12, words 0.16) and in forced colours dark and light; and the window is turned 1280 → 360 → 1280 with text typed, a file chosen or a confirmation window open
- Then the page never scrolls sideways and nothing is cut off or covered; text has contrast 4.5:1, edges of buttons and fields, icons and the focus frame 3:1; in forced colours blocks stay separated; a comment field reached with Tab in a low window has its whole focus frame in sight; after turning, text, file, window and focus are as before

**AC-NFR-03** (P2) Checks, weight and nothing else changed ← NFR-03, NFR-05, DOC-05, D-06

- Given the story checks of the three applications (Chromium), the complaint stories also in WebKit, the browser journeys (Chromium and WebKit) and `scripts/help.spec.mjs`, all run locally
- When they run, and then with a fault seeded one at a time on the complaint page: a content wider than its block, a button covered, a text of too low contrast
- Then all pass without the faults and each fault makes a check fail; no check is loosened and no story opts out; the portal's compressed code and styles grow by at most 10 kB with no new dependency; no text in `uk` or `en` and no help article has changed; the lists, the admin panel and the residents' site are as at the base
