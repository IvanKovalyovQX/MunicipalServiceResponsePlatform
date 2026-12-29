# Acceptance criteria: stage1-look-object (slice 10b-2)

The object window and the complaint form of residents, and the result of a search. Details and values: `spec.md`. Whether it looks good is judged by the human (`spec.md` section 7), not here.

Words used below:

- **Phone:** a browser window narrower than 768 px. **Computer:** 768 px wide or wider.
- **Panel:** the part of the map page with the heading, the search and the lists.
- **Object window:** the box over the page for one object. **Form:** the box in which a complaint is written.
- **Strip:** on a phone, the part of the page left in sight above the object window.
- **In sight:** wholly inside the browser window and the scrolling part that holds it, and not covered.

Unless said otherwise the city is Test City, the district "Західний район", the house "вулиця Центральна, 4", the language Ukrainian, and the resident is signed in.

**AC-01** (P1) The result of a search is in sight ← MAP-06, MAP-07, NFR-02, NFR-03

- Given the district page just opened in a window 360 × 640
- When the person searches "центральна" with "Знайти" or Enter; then "центр-немає" (nothing found); then, with search requests blocked, "центральна" again; then one letter "ц"
- Then each time, without scrolling by hand, the search field is in sight, and under it: the number of results and the first result; the "nothing found" text; the error text and "Спробувати ще раз" ("Try again"); the field's own error. The focus stays where it is today, and the same texts are announced as today
- And the page or panel scrolls only if one of these was not already in sight, and only if the person has not moved the focus elsewhere while waiting
- And at every size, after a failed search the space between the field row and the message, and between the message and "Спробувати ще раз", is at most 24 px each (today the message stands in a box at least 192 px high)

**AC-02** (P1) The object window on a phone ← MAP-04, AUTH-05, NFR-02, D-7

- Given windows of 360 × 640 and 360 × 480
- When the house is chosen from the search, or opened by its link
- Then the object window stands at the lower edge, as wide as the screen, with rounded top corners and a visible top edge; it is 416 px high at 360 × 640 and 400 px high at 360 × 480, the same while loading and with a long history, and its content scrolls inside it
- And at 360 × 640 the strip is 224 px high, is not dimmed, and shows the map with the whole highlighted house
- And at 360 × 640, when a house low on the map is tapped, where the window would cover it, the map moves up just enough to show the whole house in the strip; when the tapped house is already wholly in the strip, the map does not move inside its frame
- And in a window 740 × 360 the object window fills the screen
- And it stays modal: nothing on the page behind can be pressed or focused, and a tap on the strip does nothing; "Закрити" ("Close"), Escape and Back close it as today, and the address is as today

**AC-03** (P2) The object window on a computer ← MAP-04, NFR-02, D-4

- Given windows of 1280 × 800 and 768 × 1024
- When the house is chosen
- Then the object window stands at the left edge, 408 px wide, from the very top of the page to the bottom, over the header and the panel, with a visible right edge; the rest of the page is not dimmed; the house is highlighted and wholly in sight right of the window

**AC-04** (P2) Order and look of the object window ← MAP-04, MAP-07, CMP-01, HIS-02, HIS-04, HIS-05

- Given the house with a resolved complaint with evidence, a waiting one and one of this resident
- When a guest and then the resident open its window at 360 × 640 and at 1280 × 800
- Then from top to bottom: the name with "Закрити" at its right; the section of the street, if any; one line with type and district ("Будівля · Західний район", without the words "Тип" and "Район" in sight; a screen reader still gets them); "Подати звернення" as the only filled button, as wide as the window's content; for a guest "Увійти" under it; the tabs "Історія об’єкта" (chosen) and "Мої звернення"; the chosen tab's content; "Поруч" ("Nearby")
- And at 360 × 640 everything from the name to both tab names is in sight without scrolling
- And "Resolved" comes before "In progress and waiting"; each complaint in history and "My complaints" is a card with its own edge and at least 8 px between cards, with the same texts, links and buttons as today
- And loading, error with "Спробувати ще раз", "not found", "no longer on the map" (no "Подати звернення"), empty lists and "Show more" show today's texts and work as today

**AC-05** (P1) The shape and order of the form ← CMP-02, CMP-05, CMP-07, CMP-08, NFR-02, D-7

- Given windows of 360 × 640 and 1280 × 800
- When "Подати звернення" is pressed
- Then on the phone the form fills the whole screen; on the computer it stands where the object window stood, 408 px wide and full height
- And from top to bottom: the heading with "Закрити" at its right; the object's name; the category choice; similar complaints, when there are any; the description with its hint and counter; "Photos and video" with the limits; earlier files, when there are any; "Надіслати" ("Send"), the last control. The parts are at least 24 px apart
- And each category is one row with its own edge, at least 44 px high, with the radio button, name and examples; a tap anywhere in the row chooses it; the chosen row is marked by the radio button and a thicker edge
- And "Надіслати" scrolls with the content (nothing is fixed to the bottom); on the phone it and the button for choosing files are as wide as the content
- And after sending, the message with the number has the same place and size as the form, and closing it shows the district map without a window

**AC-06** (P1) Errors, files and the draft ← CMP-02, CMP-03, CMP-04, CMP-09, CMP-10, CMP-11

- Given the form at 360 × 640
- When "Надіслати" is pressed with nothing filled; then a category is chosen, 30 characters typed, one photo of 1 MB and one of 10,485,761 bytes added; then the window is made 740 × 360, then 1280 × 800, then 360 × 640 again; then "Закрити", Escape and Back are used, each time answered "Keep editing"
- Then the errors stand at category, description and files with today's texts, the first faulty control takes the focus and it and its error message are in sight; the large file is refused by name; each accepted file's name, state (with its percentage while uploading) and buttons stand together in one card
- And category, text and files are still there after every change of size and every "Keep editing"; "Discard" leaves; sending, a double click and a failed request end as they do today, with the draft kept

**AC-07** (P2) The keyboard focus stays in sight ← NFR-03, MAP-07

- Given the map page, object window and form, in windows of 1280 × 800, 360 × 640 and 360 × 480, and the object window also 320 × 256
- When a person moves with Tab and Shift+Tab, and presses Enter on "Show more" (in search results and in a history of 60 complaints)
- Then every control that takes the focus is wholly in sight with its whole focus frame, at the lower edge too ("Nearby" links, "Закрити"); a text field of several lines that fits in the window is in sight whole, not only its first line; the content of a tab, when it is higher than the window, shows its focus frame at the sides
- And after "Show more" the focused button is scrolled back into sight; when the button disappears, the first new entry has the focus and is in sight, as today
- And after a tap or a mouse click on "Show more" nothing scrolls by itself

**AC-08** (P1) Nothing else changes ← CMP-01, HIS-06, AUTH-05, NFR-01

- Given residents' other pages, the staff portal and the admin panel
- When the same actions are done as before this slice
- Then texts, controls, addresses, requests and results are the same, and this slice adds no new text; staff windows, the moderation form, portal evidence files and staff headers look as before
- And the only effects outside the object window, form and map page: a text field of several lines focused by keyboard is scrolled into sight whole (also in the portal and on the reopening form), and "Show more" on residents' "My complaints" page keeps the focused button in sight

**AC-NFR-01** (P2) Contrast and high-contrast mode ← NFR-03

- Given the object window and the form, with cards, a chosen and an unchosen category, errors and a file in progress
- When colours are measured, and when forced-colours mode is on, dark and light
- Then text has a contrast of at least 4.5:1; the edges of fields, buttons and category rows, the edge of the window against the plain map background, and the focus frame at least 3:1; in forced colours the window, cards, category rows and buttons keep a visible edge, and the chosen category and tab still differ from the others

**AC-NFR-02** (P1) Keyboard and screen reader ← NFR-03, MAP-04, MAP-07

- Given the object window and the form in Ukrainian and English
- When only the keyboard is used and the names given to a screen reader are read
- Then an opened window has the focus on its heading; Tab goes through the controls in the order seen and never to the page behind; the tabs are one stop moved by the arrow keys; Escape closes (in a touched form it asks first); focus returns as today; names, roles, heading levels and announced messages are as today

**AC-NFR-03** (P2) Narrow, low and spaced-out pages ← NFR-02, NFR-03

- Given Ukrainian and English, the longest names in the test data, a file name of 200 characters and a description of 2000 characters without spaces
- When the object window and form are shown at 320 × 568, 360 × 640, 740 × 360, 768 × 1024, 1280 × 800, at 200% browser zoom on a window 1280 px wide, and at 320 px with larger text spacing (line height 1.5, paragraph spacing 2, letter spacing 0.12 and word spacing 0.16 of the text size)
- Then nothing scrolls sideways, and no text or control is cut off or covered, apart from what is reached by scrolling the window

**AC-NFR-04** (P2) The application stays light ← NFR-05

- Given the built applications, compared with commit `4777589`
- When their sizes are compared and the object window and form are opened with network requests recorded
- Then the compressed code and styles of each application have grown by at most 10 kB, nothing new is loaded from another site, and no new library is added that the application needs to run

Real Safari, what a screen reader actually says, and a real phone with its on-screen keyboard are tried later, in slice 9e-2.
