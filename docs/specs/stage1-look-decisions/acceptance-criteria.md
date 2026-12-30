# Acceptance criteria: stage1-look-decisions (slice 10c-4)

The moderation decision, access requests and staff. Details: `spec.md`. Whether it looks good is judged by the human, not here.

- **Computer:** a window 1024 px wide or wider. **Phone:** narrower.
- **Base:** the commit that ends 10c-3.
- PA portal administrator of "Тестове місто", PL platform administrator. Language `uk` unless said otherwise.

**AC-01** (P2) Access requests are readable at a glance ← STF-01, STF-02, D-03, D-06, D-07

- Given PA with two pending requests, the older one for an executor with two units
- When "Запити на доступ" is opened at 1280 × 800 and 360 × 640, and "Розглянути" is pressed on the first
- Then there is one card per request, in the order of the base, with name, email, role, city, units and request time in the city's time zone; on a computer the facts stand in at least two columns and the page is at most 1200 px wide; on a phone they stand in one column; the opened review stands under the facts, below a dividing line, at most 480 px wide, and "Згорнути" closes it; the facts keep saying what was asked for when a field of the review is changed, and nothing presents it as granted

**AC-02** (P1) Deciding a request works as before ← STF-02, STF-03, ROLE-02, D-02

- Given PA with a pending request of "Petro Koval" for an executor, and PL with a request for another city
- When PA changes the unit and presses "Схвалити"; in other runs rejects with a reason, cancels the rejection, approves an executor without a unit, decides a request that somebody else has already decided, and returns to the page after using the menu
- Then PA is offered only executor and controller and only their own city, PL all that the base offers; the same requests are sent as in the base and the messages "Запит схвалено: ...", "Запит відхилено: ..." and "Рішення щодо цього запиту вже ухвалено ..." appear with the focus as in the base; a missing unit is reported at the field; an unfinished review is still there with its choices

**AC-03** (P2) Staff accounts are readable at a glance ← STF-03, STF-06, D-03, D-05, D-06

- Given PL with these accounts: own, an active executor with two units, a blocked controller without two-step verification
- When "Працівники" is opened at 1280 × 800 and 360 × 640, in `uk` and `en`
- Then there is one card per account, in the order of the base; right under the name a badge with icon says "Активний доступ" or "Заблоковано" ("Active" or "Blocked") and no second status row exists; email, role, city, units and two-step verification are all shown, in at least two columns on a computer and one on a phone; the page is at most 1200 px wide; the own card says "Це ви" and has no button

**AC-04** (P1) Actions on staff work as before ← STF-06, ROLE-02, D-02

- Given PL and the accounts of AC-03
- When PL blocks, unblocks, resets two-step verification and changes a role, and in other runs cancels each window or the action fails
- Then each card has the buttons of the base ("Заблокувати" or "Розблокувати" by status, "Змінити роль", "Скинути двоетапну перевірку"); nothing is sent before the confirmation; the windows, their texts, the requests sent, the messages and the focus are those of the base; after a block the badge of that card says "Заблоковано"; a window that was open when the person had to sign in again comes back with its choices; a late answer about one person never closes or changes a window that was opened afterwards for another person or action, on this page and on "Запити на доступ" (repair agreed by the human, 2026-12-30)

**AC-05** (P2) The decision block shows each thing with its picture ← PRV-04, PRV-06, D-04, D-08

- Given PA on a resolved complaint with the description, two photos of the resident and one evidence photo, one of them in portrait format
- When the block "Що бачать усі" is shown at 1280 × 800, where it is at least 480 px wide, and at 360 × 640
- Then the order is description, resident's files under "Фото та відео", evidence under "Докази виконання" ("Photos and videos", "Evidence"), the note about old links, comment, "Зберегти рішення"; no choice is folded away and "Показувати все" sends nothing; rows are divided by lines; each picture is 160 × 120 px with its edge and shows the whole photo, nothing cut off; in the wide block the choice is to the right of its picture, at 360 px under it; a group without files has no subheading and a file without a preview no empty box; the page keeps the way to see a file large that it has in the base

**AC-06** (P1) Deciding what the public sees works as before ← PRV-04, PRV-06, LIF-10, D-02

- Given PA on a complaint that waits for moderation with two photos, and on a resolved one with evidence
- When PA saves with nothing chosen, then chooses "Показувати все", changes one photo to "Приховати" and saves; hides evidence without and then with a comment; and in other runs files are processing, somebody else has decided, the answer is lost, and PA leaves the page half-way and returns
- Then nothing is preselected for waiting content; missing choices are named at their rows and the first gets the focus; only the changes of the base are sent; the comment is required to hide evidence; while files are processed only evidence can be chosen; the messages and kept choices are those of the base, also what is left when the complaint can no longer be decided; nobody but PA of the city sees the block, as in the base

**AC-07** (P2) States and missing data ← STF-03, PRV-04, DOC-04

- Given PA and PL
- When requests and staff are loading, empty, or cannot be loaded; units of a person are inactive or could not be loaded; and the files of a complaint are unavailable for the decision
- Then the same messages with the same buttons as in the base are shown, an inactive or unknown unit says so in words, an unavailable "Схвалити" or "Зберегти рішення" keeps its stated reason, and each page keeps its one link to the same help article

**AC-NFR-01** (P1) Keyboard and screen reader ← NFR-03

- Given PA in `uk` and `en` at 1280 × 800 and 360 × 640, with the data of AC-01, AC-03 and AC-05
- When only the keyboard is used and names, roles and states given to a screen reader are read
- Then each card is read with the person's name; the badge is read as its word; buttons of a card are described by the name; "Розглянути" is read as opened or closed; each choice group is named by what it decides and says its present state; Tab goes in the order seen; windows return the focus as in the base; an automated WCAG 2.2 AA check reports no violation

**AC-NFR-02** (P2) Widths, long texts and colours ← NFR-01, NFR-02, NFR-03

- Given names, emails, unit and city names of 100 characters without spaces, and the data of AC-05
- When the three parts are shown at 320, 360, 768, 1023, 1024, 1280 and 1920 px, at 200% zoom of a 1280 px window, at 1280 × 400 and 360 × 400, with larger text spacing (line height 1.5, paragraph 2, letters 0.12, words 0.16), and in forced colours dark and light
- Then the page never scrolls sideways, nothing is cut off or covered and every control is reachable with a visible focus frame; text has contrast 4.5:1, edges of buttons and fields, icons and the focus frame 3:1; in forced colours cards, rows and badges stay told apart; when the width crosses 1024 px with a review, a window or a sending request open, typed text, choices and errors stay, one request is sent and the focus is not lost

**AC-NFR-03** (P2) Checks, weight and nothing else changed ← NFR-02, NFR-03, NFR-05, DOC-05, D-09

- Given the story checks of the three applications and the browser journeys, run locally
- When they run, and then with a fault seeded one at a time on a staff card and on a decision row: a text wider than its card, a button covered, a text of too low contrast
- Then all pass without the faults and each fault makes a check fail; no check is loosened and no story opts out; no interface text and no help article differs from the base; emails appear only as text of the pages, not in addresses, titles, button names, announcements or the console; the portal's compressed code and styles grow by at most 10 kB with no new dependency; the admin panel and the residents' site are as in the base
