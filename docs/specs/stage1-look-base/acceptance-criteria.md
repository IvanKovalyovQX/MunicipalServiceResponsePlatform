# Acceptance criteria: stage1-look-base (slice 10a)

The new look of the three applications: residents' site, staff portal, admin panel. Details and values: `spec.md`. Whether it looks good is judged by the human (`spec.md` section 7), not here.

"Pages before sign-in" means: sign-in, registration, email check and confirmation, password recovery and new password, two-step set-up, recovery codes, code entry, access request, "set-up needed".

**AC-01** (P2) Type sizes ← NFR-03, D-2

- Given any page of the three applications, in Ukrainian
- When it is shown in a window 360 px wide and then 1280 px wide
- Then the page heading is 24 px at 360 px and 28 px at 1280 px; the heading in the panel beside the map stays 22 px; ordinary text and text typed in fields is at least 16 px; hints, notes and status words may be smaller, but no text is smaller than 14 px, including the two-step set-up key and the recovery codes (text belonging to the map drawing and its credit line is not counted)

**AC-02** (P2) Buttons and fields ← NFR-03, D-3, DEF-1

- Given main, secondary and dangerous buttons and the text, date, password, multi-line and list-choice fields in each application, including Safari's engine
- When each is shown normal, pointed at, focused by keyboard, and (buttons) waiting or unavailable, and (fields) with a hint and with an error
- Then buttons and fields are at least 44 px high and look the same in all three applications; main is white on dark teal, secondary dark text with a grey-green border, dangerous white on dark red; pointing at a button that can be pressed changes its background; waiting and unavailable buttons look paler, keep the focus and do nothing when pressed; every field has a visible label, and an error shows as a thicker red border and a red message, not by colour alone

**AC-03** (P1) Statuses ← NFR-03, SLA-03, HIS-06

- Given a resident and a portal executor looking at complaints in all four statuses, one of the rejected or waiting ones marked "Priority"
- When they open a list and a complaint, in Ukrainian and English
- Then "Очікує / Waiting" is amber with a clock, "У роботі / In progress" blue with a tool, "Вирішено / Resolved" green with a tick, "Відхилено / Rejected" red with a cross, each with its word, the same for resident and staff; "Пріоритет / Priority" keeps its flag and word without a coloured pill, so it cannot be taken for "Rejected"

**AC-04** (P1) Header ← NFR-01, NFR-02, ROLE-02, D-2, DEF-2

- Given each of: a resident not signed in and signed in; a portal executor, controller, portal administrator and platform administrator; a platform administrator in the admin panel, and a signed-in person without access to it
- When any of their pages is open at 360 px and at 1280 px, on the residents' map too
- Then the header shows the map-pin mark, the full application name, exactly the links that role has today, the language switch, and in the admin panel "Sign out"; all can be seen and used, none is hidden in a menu; the current page and the chosen language are marked by bold text as well as background; "Sign out" for residents stays on the account page and for staff on "My profile"

**AC-05** (P2) One card before sign-in ← AUTH-01, AUTH-02, AUTH-03, AUTH-04, STF-01, STF-04, STF-05

- Given any of the pages before sign-in, in any of its states listed in `spec.md` 3.1 (for example: empty, field error, refused password, waiting, sent, done, expired link)
- When it is shown at 1280 px and at 360 px
- Then its content stands in one centred card, at most 440 px wide, under the header; every notice, error, hint, button and link that the state has today is still there; each link on its own line is at least 44 px high; loading, unknown-address and no-access pages of signed-in areas do not show the card

**AC-06** (P2) Residents' sign-in page ← AUTH-01, AUTH-04, D-1, DEF-3, NFR-01

- Given a resident who is not signed in, with Google switched on and then off
- When the sign-in page opens
- Then with Google on the order is: "Увійти через Google", the words "або поштою" ("or by email" in English), email, password, "Увійти", "Увійти через Дію", "Створити обліковий запис", "Забули пароль?"; with Google off there is no Google button and no "або поштою", and the page starts with the email field; pressing Diia shows "Вхід через Дію незабаром з’явиться." directly under its button; if the Google button appears after the resident has started typing, the typed text and the focus stay

**AC-07** (P1) Everything else is unchanged and usable ← NFR-01, NFR-02, AUTH-05

- Given the pages that get a new layout only later (map and object window, complaint form and pages, staff lists and complaint card, moderation, admin categories, departments, routes, settings and reasons) and also help and account
- When a resident, a staff member and an administrator do the same actions as today
- Then every control is there and works, addresses, messages and texts are the same (the only new text is "або поштою / or by email"), a guest who signs in to submit returns to the same object, and no text, button or background keeps a colour of the old look; the exceptions are the map drawing and its legend, which keeps matching the map

**AC-NFR-01** (P1) Contrast ← NFR-03, D-3

- Given all three applications, including pointed-at, current and chosen states
- When colours are measured against the background they stand on
- Then text is at least 4.5:1, and field borders, secondary button borders, the border of the language switch, icons that carry meaning, the list arrow and the focus frame are at least 3:1; unavailable and waiting controls are exempt

**AC-NFR-02** (P1) Keyboard and screen reader ← NFR-03, D-1

- Given the headers and the pages before sign-in, in Ukrainian and English
- When a person uses only the keyboard and a screen reader
- Then the focus moves in the order seen on the screen; the focus frame is whole on every control, never cut off or covered; after moving to a new page the heading is announced; icons and the mark are not read; links, buttons and fields are read with the same names as today; a field's hint and error are read with it; a status is read as its word

**AC-NFR-03** (P1) Widths, languages, zoom and reflow ← NFR-01, NFR-02, NFR-03

- Given all three applications in Ukrainian and English
- When pages are shown at 360 and 1280 px, and at 200% browser zoom on a 1280 px window; and the headers and pages before sign-in also at 320 px with larger text spacing (line height 1.5, paragraph spacing 2, letter spacing 0.12 and word spacing 0.16 of the text size)
- Then no page scrolls sideways, no text or control is cut off or covered, and every header link works

**AC-NFR-04** (P2) High-contrast (forced colours) mode ← NFR-03

- Given the system's forced-colours mode, dark and light
- When the headers, the pages before sign-in, a list with statuses, a list-choice field and a tabbed admin page are shown
- Then every button, field and status badge has a visible edge (tabs are not buttons here: they keep their underline); the current page, chosen language and chosen tab differ from the others; the list arrow is visible; the focus frame is whole; the two-step QR code stays dark on light

**AC-NFR-05** (P2) Weight and origin ← NFR-05

- Given the built applications, compared with commit `bc5cff7`
- When each is built and its pages are opened with network requests recorded
- Then no font, icon, style or script is loaded from another site, no new runtime dependency is added, and compressed JavaScript plus CSS of each application has grown by at most 10 kB
