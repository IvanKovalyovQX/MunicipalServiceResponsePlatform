# Acceptance criteria: stage1-look-frame (slice 10c-1)

The new frame of the staff portal, "My profile" and the help pages. Details and values: `spec.md`; the tables it names are part of the criterion. Whether it looks good is judged by the human, not here.

- **Computer:** a window 1024 px wide or wider. **Phone:** narrower.
- **Menu:** the navigation "Розділи порталу" ("Portal sections") with the person's name, role and city. **Links of a role:** the table in `spec.md` 4.2.
- EX executor, CT controller, PA portal administrator ("Андрій Бондар", "Тестове місто"), PL platform administrator. Language `uk` unless said otherwise.
- For the signed-in pages of the portal only, these criteria replace "the header shows ... the links" and "none is hidden in a menu" of the locked AC-04 of `stage1-look-base` (decision of the human, D-02).

**AC-01** (P1) Side menu on a computer ← NFR-02, ROLE-02, D-03, D-04, D-05

- Given EX, CT, PA and PL, in `uk` and `en`, at 1280 × 800 and at 1024 × 768
- When each opens every section of the role, a complaint and a help article, and scrolls a long page to its end
- Then at the left is a column with the pin mark and the full application name, the language switch, the links of the role, each with a small picture and its present words, and at its lower end the person's name, role and city (PL: no city); there is no "Меню" button and no header above the content; the column stays in sight while the page scrolls, and the page stands to its right; the last link is "Довідка", and "Sign out" is only on "My profile"

**AC-02** (P2) Short header on a phone ← NFR-02, D-02, T-B-3

- Given EX and PL, in `uk` and `en`
- When a signed-in page is open at 360 × 640, at 320 × 640 and at 1023 × 768
- Then the header has the pin mark, the full name, the language switch and the button "Меню" ("Menu"), and shows no section link and no name of the person; at 360 px it takes at most two rows and 115 px, at 320 px at most three rows and 170 px; each control is at least 44 px high; the header scrolls away with the page

**AC-03** (P1) The menu on a phone ← NFR-02, NFR-03, D-02, D-08, D-12, D-13

- Given PA on "Complaints" at 360 × 640
- When "Меню" is pressed; and then, in separate runs: "Меню" is pressed again; Escape is pressed; "Staff" is chosen; "Complaints" is chosen on the unfiltered list; "Complaints" is chosen on a list filtered to resolved ones; the language is changed; the browser's Back is used; the page outside the menu is pressed
- Then the menu opens under the header, moves the content down, shows all seven links and the person, and the focus stays on "Меню"; "Меню" and Escape close it; "Staff" opens with the menu closed; "Complaints" leaves the unfiltered list as it was, and from the filtered list drops the filters as the header link does today, both with the menu closed; a language change keeps it open with the focus on the language button; after Back it is closed; a press outside leaves it open

**AC-04** (P1) Links and current page by role ← ROLE-01, ROLE-02

- Given EX, CT, PA and PL, at 1280 px and at 360 px with the menu open
- When they look at the menu, open each of their sections, a complaint and a help article, and type the address of a section they lack (EX: `/complaints/unrouted`, `/moderation`, `/requests`, `/staff`; CT: the last three; PL: `/moderation`)
- Then the menu has exactly the links of the role in their order; on a section its link alone is marked as current by background and bold text; a complaint and an article mark none; a typed address the role lacks shows "Розділ недоступний" with the menu, no link marked and no data of that section

**AC-05** (P2) When there is no menu ← DOC-01, STF-04, D-10, D-12

- Given a visitor who is not signed in; a session that is still being checked; a check that fails; and PA signed in
- When they open a portal page, the sign-in pages, `/help/staff-access` and the address `/no-such-page` at 360 and 1280 px; and, with a signed-in page open, another tab signs out, or signs in as EX
- Then without a known session there is no menu, no "Меню" and no person's name: the header, the loading message, the error with "Try again", the sign-in cards, the guest's article and "Сторінку не знайдено" look and work as at `9b57cd7`; PA's `/no-such-page` is also as at `9b57cd7`, without a menu, and causes no request for the session; after the sign-out in the other tab the sign-in page has no menu; after EX signs in, only EX's name and links are shown, with the menu closed

**AC-06** (P2) "My profile" ← ROLE-03, STF-04, D-06

- Given EX with three units, one of them inactive, and a name of 100 characters without spaces
- When EX signs in, looks at "My profile" at 360 and 1280 px, and presses "Sign out", once while the server does not answer
- Then "My profile" opens first; name, role, city and all three units are readable in one block with a visible edge, the inactive one said in words; "Sign out" stands under it, ends the session and opens sign-in; without an answer today's error is shown and EX stays on the page

**AC-07** (P2) Help pages ← DOC-01, DOC-02, DOC-03, DOC-04

- Given PL in `uk` and `en`, at 360 and 1280 px
- When PL opens `/help`, types a word with results and then one without, opens "Налаштування міста", `platform-admin-setup` and `/help/no-such-article`, and `/help/staff-access`
- Then the list has the same articles in the same order as at `9b57cd7`, each line at least 44 px high; the number found or "nothing found" is shown and announced, and the address stays `/help`; list and article stand in one column at most 672 px wide inside a block with a visible edge; "All help articles" is above an article and the related ones at its end; a wide table or command scrolls inside its own frame, also by keyboard, and the page does not; the unknown article shows today's message

**AC-08** (P1) Everything else works as before, and nothing typed is lost ← PRT-01, PRT-03, STF-04, NFR-05, D-07, D-09, D-11

- Given the lists, a complaint, moderation, access requests and staff in the new frame at 1280, 1024 and 360 px; a rejection comment typed by PA on a complaint; a closing by EX with a comment and a chosen photo; a staff window of PA with something chosen in it
- When the actions of today are done by the roles that may do them; the person opens "Help" through the menu and returns; and, with the staff window open, uses the browser's Back and then Forward
- Then addresses, filters, messages, results and the one help link under each heading are as at `9b57cd7`; the comment, the photo and the window are as they were and the browser asks nothing; an open staff window covers the menu, as today; the only new words are "Меню" / "Menu"; the residents' site and the admin panel look and work as at `9b57cd7`; the portal's compressed code and styles grow by at most 10 kB, no library is added and nothing is loaded from another site

**AC-NFR-01** (P1) Keyboard, screen reader, layers and focus ← NFR-03, D-12, D-13

- Given PA, in `uk` and `en`, at 1280 × 800 and 360 × 640, using only Tab, Shift+Tab, Enter, Space and Escape
- When PA goes through the page with the menu closed and open, chooses a page, closes the menu; and the session warning appears over the open phone menu, is closed once with Escape and once with "Stay signed in"
- Then every visible link and button is reached in the order seen; links of a closed menu are not reached; "Меню" is read as opened or closed; the menu is a navigation area named "Розділи порталу"; pictures are not read; after a page is chosen its heading has the focus, and after closing without a page change "Меню" has it; the warning lies over everything and has the focus; one Escape acts on the warning only and the menu stays open; afterwards the focus is on the visible element that had it

**AC-NFR-02** (P1) Low windows and across 1024 px ← NFR-02, NFR-03, D-03, D-11

- Given PA with a name of 100 characters without spaces, at 1280 × 400, 1280 × 480, 360 × 400 and 320 × 256; and EX with a typed closing comment, a chosen photo and the focus in turn in the comment field, on a menu link (computer) and on "Меню" (phone)
- When all seven links, the name and the language switch are visited; and the window is turned 1280 → 1023 → 1024 → 360
- Then each of them is reached with a wholly visible focus frame and the page scrolls to its end (the side menu scrolls by itself where the window is lower than it); after each turn the comment and the photo are there, there is exactly one menu and one language switch, also for a screen reader, and the focus is never on the page body: from "Меню" it goes to the first link when widening, from a menu link to "Меню" when narrowing, and otherwise stays; after narrowing the menu is closed

**AC-NFR-03** (P2) The shared look checks see the new frame ← NFR-02, NFR-03

- Given the story checks of the three applications, run locally in Chromium, and the browser journeys, run locally in Chromium and WebKit
- When they run on the side menu at 1280 and 1024 px, the closed and open phone menu at 1023 and 360 px, and the low windows; and, one at a time, a fault is seeded that each extended check of `spec.md` 5 must catch (a Tab order that goes back, a menu entry cut off or covered, a part of the menu wider than its place, a focus frame hidden in the scrolling column)
- Then all stories and journeys pass without the faults and each fault makes a check fail; no check is loosened and no story opts out of one

**AC-NFR-04** (P2) Widths, zoom, long texts, contrast and forced colours ← NFR-01, NFR-02, NFR-03

- Given `uk` and `en`, a person's name and a city name of 100 characters each
- When the menu (side and open), "My profile", the help pages, "Розділ недоступний" and "Сторінку не знайдено" are shown at 320, 360, 768, 1023, 1024 and 1280 px, at 200% zoom of a 1280 px window, and at 320 and 1024 px with larger text spacing (line height 1.5, paragraph spacing 2, letters 0.12, words 0.16 of the text size), in normal colours and in forced colours, dark and light
- Then the page does not scroll sideways and nothing is cut off or covered (with larger spacing the header may be higher than in AC-02); text has a contrast of at least 4.5:1, borders, meaningful pictures and the focus frame at least 3:1; in forced colours the side menu, "Меню" and the language switch have a visible edge, and the current page and chosen language differ from the others
