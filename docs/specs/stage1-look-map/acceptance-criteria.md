# Acceptance criteria: stage1-look-map (slice 10b-1)

The residents' header on a phone and the map page. Details and values: `spec.md`. Whether it looks good is judged by the human (`spec.md` section 7), not here.

Words used below:

- **Phone:** a browser window narrower than 768 px. **Computer:** 768 px wide or wider.
- **Panel:** the part of the map page with the heading, the search and the lists.
- **Window:** the box that opens over the page for one object.
- **Free part of the map:** on a computer, the map to the right of the panel. On a phone, the whole map.

"px" is the unit of screen size in a browser. A phone screen is about 360 to 430 px wide. A button or link 44 px high is comfortable to tap.

**AC-01** (P1) The header takes less room ← NFR-01, NFR-02, D-1

- Given a guest, and a signed-in resident, on any residents' page, in Ukrainian and in English
- When the window is 360 px wide
- Then the header is at most 115 px high (today up to 201 px) and has at most two rows. A signed-in resident sees the pin mark, the full application name and the language switch in the first row, and "Мої звернення" and "Обліковий запис" ("My complaints", "Account") as words without small pictures in the second. A guest sees the name, the language switch and "Увійти" ("Sign in"). Nothing is hidden in a menu, the current page and language are marked as today, and every link and button is at least 44 px high
- And at 320 px the header may take a third row and is at most 170 px high
- And with larger text spacing (as in AC-NFR-03), at 360 and 320 px, words may move to further rows and there is no height limit, but everything stays visible, and nothing is cut off or overlaps
- And at 1280 px the header is one row: name on the left; language switch and then the links, with their small pictures, on the right

**AC-02** (P1) First sight of the map page on a phone ← MAP-01, MAP-06, MAP-09, NFR-02, D-2

- Given a signed-in resident, in Ukrainian, in a window 360 × 640, on the page of Test City and on the page of "Західний район"
- When the page opens
- Then without scrolling one sees: the header; below it the map, half as high as the window; its zoom buttons and the OpenStreetMap credit; attached under the map the panel with rounded top corners, its page heading, and the whole search field with its visible label and the "Знайти" button beside it
- And nothing lies over the map, the credit or the zoom buttons; there is no button that opens or closes the panel; scrolling the page brings the rest of the panel

**AC-03** (P2) A floating panel on a computer ← MAP-07, NFR-02, D-2

- Given the page of "Західний район" in windows of 1280 × 800, 768 × 1024, 960 × 540 and 844 × 390
- When the page opens and a search for "центральна" returns results
- Then the map fills everything under the header, and the panel floats on its left side: 392 px wide, 16 px from the edge, with rounded corners and a visible edge. A short panel is only as high as its content; a long one stops 16 px above the bottom and scrolls inside itself, while the page does not scroll
- And the zoom buttons and the OpenStreetMap credit stay uncovered, and the map can be dragged, zoomed and clicked everywhere outside the panel, also below a short panel
- And with 200% browser zoom on a window 1280 px wide, the page takes the phone arrangement of AC-02

**AC-04** (P1) What is chosen is shown in the free part of the map ← MAP-02, MAP-04, MAP-06, D-2

- Given a window 1280 × 800, and again 768 × 1024
- When the city page opens; then the page of "Західний район"; then house "вулиця Центральна, 4" is chosen from the search or opened by its link; then the street "вулиця Центральна" is chosen
- Then each time the city, the district, the house, or all highlighted sections of the street in that district are wholly inside the free part of the map, not under the panel
- And when the window of the house is open, it covers the same left strip as the panel (408 px from the left edge, no part of the panel shows beside it) and does not cover the house
- And after two presses of the map's "+" button the chosen house is still in the free part; a map that the person has dragged stays where it is while they type in the search, switch the language, or, with no street chosen, open and close a window that hides nothing they clicked (with a street chosen, closing the window of one of its sections shows the whole street again, as today)
- And on a phone the same things are shown in the middle of the whole map, as today

**AC-05** (P2) A clicked object is not lost behind the window ← MAP-04, NFR-03, D-4

- Given a window 1280 × 800 on "Західний район", with the map dragged so that house "вулиця Центральна, 4" lies below a short panel, within 408 px of the left edge
- When the house is clicked
- Then its window opens and the map slides sideways, without zooming, until the left side of the house is 16 px to the right of the window
- And a clicked object that the window would not cover leaves the map where it is, as today

**AC-06** (P1) From the search to an object and back ← MAP-04, MAP-06, MAP-07, AUTH-05

- Given results for "центральна 4" on a phone 360 × 640 and on a computer 1280 × 800
- When the result "вулиця Центральна, 4" is chosen and its window is closed, once by tap or click and once by keyboard
- Then the window opens as today; after closing by tap or click the highlighted house is in sight and not covered; after closing by keyboard the focus is on the chosen result and that result is in sight
- And the browser's Back button, reloading the page, and signing in from the window lead to the same places as today, with the house in sight after the window closes

**AC-07** (P2) Nothing is missing, also when something goes wrong ← MAP-03, MAP-07, MAP-08, NFR-03

- Given one published city and then two, on a phone and on a computer
- When the city page, a district page and a street with several sections are opened
- Then the panel has: on the city page the search, the hint and the list of districts; on a district page the way back to the city, the search and the legend; for a street its sections, each opening its window; with two cities also the list of cities with the current one marked
- And while data is loading, when it fails, when no city is published and when the map cannot be opened, today's message and any "Спробувати ще раз" ("Try again") button are shown in the free part of the map (on a computer to the right of the place of the panel, also when no panel is drawn); with no map, the search, lists and object window still work; an empty floating panel is not drawn
- And for an unknown address, city or district, the sentence shown today that the page does not exist is the page's main heading

**AC-08** (P1) Everything else is as before ← CMP-01, HIS-06, NFR-01

- Given the object window, the complaint form, the complaint, account and sign-in pages of residents, and the staff portal and admin panel
- When the same actions are done as before this slice
- Then controls, texts, addresses and results are the same; this slice adds no new text; the headers of the portal and the panel, the small map on a portal complaint, and the map's drawing and colours look as before; on a phone the window and the form look as before, and on a computer they differ only in being as wide as described in AC-04

**AC-NFR-01** (P2) Contrast and high-contrast mode ← NFR-03

- Given the header and the map page
- When colours are measured, and when the system's forced-colours mode is on, dark and light
- Then text has a contrast of at least 4.5:1; the borders of the field and buttons, meaningful pictures, the focus frame and the edge of the panel against the plain map background have at least 3:1; in forced colours the panel, the search field and the buttons keep a visible edge, and the current page, city and language still differ from the others

**AC-NFR-02** (P1) Keyboard and screen reader ← NFR-03, MAP-07

- Given the header and the map page in Ukrainian and English, in windows 1280 × 800, 360 × 640 and 360 × 480
- When a person uses only the Tab, Enter and Escape keys, and the names given to a screen reader are read
- Then every visible link, button and field is reached; in the header in the order seen; on the map page the map, its zoom buttons and credit first and then the panel from top to bottom, as today; the focus frame is wholly visible on each, inside the scrolling panel too and at the lower edge of a low window; page headings, result counts, "nothing found" and errors are announced as today
- And the access request page of the staff portal at 1280 × 640 and the sign-in page at 360 × 480 also show the whole focus frame

**AC-NFR-03** (P2) Narrow, low and spaced-out pages ← NFR-02, NFR-03

- Given Ukrainian and English and the longest names in the test data
- When the header and map page are shown at 320 × 568, 360 × 640, 740 × 360 (a phone on its side), 1280 × 480, and at 320 px with larger text spacing (line height 1.5, paragraph spacing 2, letter spacing 0.12 and word spacing 0.16 of the text size)
- Then nothing scrolls sideways, and no text or control is cut off at any side or covered by another, apart from what is reached by scrolling the page or the panel

**AC-NFR-04** (P2) The application stays light ← NFR-05

- Given the built applications, compared with commit `9729226`
- When their sizes are compared and the map page is opened with network requests recorded
- Then the compressed code and styles of each application have grown by at most 10 kB, nothing new is loaded from another site, and no new library is added that the application needs to run
- And each of the ten measured Kyiv district maps still opens in 3.0 seconds or less, measured in the way `SPEED.md` describes

Real Safari, what a screen reader actually says, and a real phone are tried later, in slice 9e-2.
