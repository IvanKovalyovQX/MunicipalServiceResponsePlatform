# Acceptance report: stage1-admin-settings, Tester A, round 1

**Verdict: ACCEPTED. Blockers: 0. Majors: 0. Minor: 1 defect, 1 SPEC-ISSUE.**
All six criteria pass on what was checked. One part of AC-NFR-01 (help files) is not checked here, and the axe check of stories cannot be seen in the UI.

## 1. Environment

- Disposable copy: admin panel `http://localhost:8375`, staff portal `:8374`, control page `:8390`. No version or commit is shown. Date: 2026-12-26.
- Headless browser, one context per person or window. Roles: guest, R1, EX-W, CTRL-A, PA-A, PL (`root`).
- The round ran in two parts. The first had no sign-in details and covered the API parts only. The second, with the details from the coordinator, covered the pages.
- RESET was used before the criteria. It was not repeated between AC-02's two halves.
- The guard blocked reading the saved screenshot files in `.playwright-mcp/`. I did not work around it. The 360 px layout was checked by measurement and by one live capture from the screenshot tool.

## 2. Criteria

| AC | Priority | Result |
|---|---|---|
| AC-01 | P1 | PASS (the unpublished city is proven by an automated test) |
| AC-02 | P2 | PASS |
| AC-03 | P1 | PASS |
| AC-04 | P1 | PASS |
| AC-09 | P2 | PASS (the simultaneous case is proven by an automated test) |
| AC-NFR-01 | P2 | PASS, except help files: not checked here; axe on new stories: NOT UI-CHECKABLE |

### AC-01
- API: guest and R1 got 401 `UNAUTHENTICATED` on GET and PUT. EX-W, CTRL-A and PA-A got 403 `FORBIDDEN` on both. PL GET gave 200 with the initial values. PUT without `x-msrp-csrf` gave 403 `CSRF_REJECTED`. The unknown city gave 404 `NOT_FOUND` on GET and PUT. `GET /cities/{A}/settings` (guest, PL) gave 404. All six table fingerprints were equal before and after.
- Page: EX-W, CTRL-A and PA-A each opened the page address, signed in and saw "Немає доступу", with no fields, also on opening the address again. A signed-out PL went to `/sign-in?returnTo=...settings` and landed on the settings page after password and code.

### AC-02
- "Settings" from the categories opened the page with three groups and their sentences (as in 4.4), values 14, 7, 10, 5, 10, 1, 100, units in the labels and range hints, in `uk` and `en`. The link is marked as current. Reload stayed. Categories, Departments and Routes led to pages of the same city and back.
- Unknown city: "Такого міста немає." and "Усі міста".
- `catalog-service` stopped: "service temporarily unavailable" with "Try again". Pressing it while stopped kept the error. After the start it showed the page, focus on the heading.
- Rows set to 36, 1500000, 500: deadline and photo size fields empty, with "Зараз збережено 36 год..." and "...1500000 байтів..." (in `en` "Stored now: 36 hours, not a whole number of days. It stays until you enter a new value." and the bytes text). Daily limit showed 500. Changing only the window to 10 saved. Stored: `reopen_window_hours` 240, the others still 36, 1500000, 500. The audit row is `{"reopenWindowHours":168}` to `{"reopenWindowHours":240}`.

### AC-03
- Page: 365, 90, 100, 20, 50, 5, 256 saved with "Налаштування збережено: Тестове місто.". The API gave 8760, 2160, 100, 20, 52428800, 5, 268435456 and the reload showed the entered numbers.
- All ones saved with "Settings saved: Test City.". The API gave 24, 24, 1, 1, 1048576, 1, 1048576.
- A third save showed "Saved" and left fingerprints and City A rows unchanged. City B kept its initial values.

### AC-04
- API: every listed value got 400 `VALIDATION_FAILED` with `wanted.<field>` `INVALID` (0, 8784, 25; 0, 2184; 0, 101; photos 0, 21, -1, 2.5, "3", null; bytes 0, 53477376, 1572864; videos 0, 6; video bytes 0, 269484032). Missing `maxVideos` gave `REQUIRED`, absent `seen` gave `seen` `REQUIRED`. An extra field (top level or in `wanted`) gave 400 with a `detail` and no `errors`. Photos 21 with videos 6 named both. Nothing changed.
- Page, `en` and `uk`: 366, `7,5`, empty daily limit, 20 photos. "Enter a whole number from 1 to 365." and "... 1 to 90." at their fields, "Fill in this field." at the daily limit, focus on the deadline, typed values kept, no PUT sent, nothing changed.

### AC-09
- A saved 30 days. B, with 20 typed, left for another tab, returned and saved: 409, the exact conflict text, fingerprints unchanged, B showed 30 and daily limit 10, focus on the heading.
- B entered 20 again and saved: 200. Stored deadline 720 hours, daily limit 20.
- Repeated with a change of the window in A and 65 s wait: same 409, B's typed 33 dropped, current values shown.
- Limit of this check: no background GET was seen in B on return, neither after a tab switch nor after a simulated visibility change. So "a background re-read keeps the typed values and `seen`" was not exercised. The criterion's outcome does not depend on it.

### AC-NFR-01 (360 x 640, `uk` and `en`, keyboard)
- Page width 360 in every state measured, four city links included.
- Tab reached the header, "All cities", four city links, seven fields and "Save" in order, with a 3 px focus outline. Enter followed "Settings" and saved.
- Fields are named by their labels, hint and error are in `aria-describedby`, each group sentence describes its `fieldset`. Messages use `status` and `alert` roles (no real screen reader was used).
- After a save and after a 409: focus on the heading, message inside the window. Two wrong values: focus on the first wrong field. Service stopped: focus stayed on "Save", inside the window, typed value kept.
- Reading fails after a save, city found unknown by a save: focus on the heading. Both were arranged by intercepting the request in the browser (aborted GET; 404 answer to PUT). Successful "Try again": focus on the heading.
- Texts seen matched 4.4 in both languages.
- Help files (`settings.md`): not checked here (closed to this tester; the coordinator checks them).

## 3. Defects

**TA-1 (minor, AC-04 / AC-NFR-01 area): the old "Saved" message stays when the next save is refused by the page.**
1. Save a valid change (photos 6). "Settings saved: Test City." appears.
2. Without leaving the page, type 99 in "Most photos" and press "Save".
3. Actual: the field error appears and "Settings saved" is still on the screen above the form. At 360 px it is scrolled out of view.
4. Expected: no success message for an attempt that saved nothing. 4.4 does not say this in words.

## 4. SPEC-ISSUEs

**SI-1 (minor): after a lost answer the page says nothing was saved, although it was.** (charter 3)
- Arrangement: PL changes photos to 7 and presses "Save". The request reaches the server (200) and the answer is dropped in the browser.
- First press: "Cannot reach the server..." (`uk` shown), 7 kept in the field. The table already holds `max_photos=7`.
- Second press: 409 and "The settings have changed in the meantime. Nothing of yours was saved. Check the current values." The form shows 7.
- This follows D-10 and 4.4 as written, but the sentence "Nothing of yours was saved" is untrue here. No data is lost or overwritten. The human decides whether the text or the rule should change.

## 5. Charters

- **3 (two admins, two tabs, unsaved input):** a save from a second tab gives the second window the conflict, with no silent overwrite. Two clicks and Enter during a slow save sent one PUT. Unsaved input survives a language switch. It is dropped without warning on going to "Routes" and back (no criterion asks for a warning). Lost answer: SI-1.
- **4 (typing and pasting on a phone, 360 px):** `" 21 "`, `022` and a trailing non-breaking space save 21, 22, 23. `7,5`, `7.5`, `14.0`, `-1`, `+5`, `abc`, `1e1`, `1 4`, full-width digits, `0x10` and a 20-digit number get "Enter a whole number from 1 to 365."; spaces only get "Fill in this field.". None of these sends anything. `168` in the window and `10485760` or `10 МБ` in photo size are refused. Fields use the numeric keypad (`inputmode="numeric"`).
- **Observation, not a defect:** `336` (hours by mistake) in the deadline is inside 1 to 365 and is saved as 336 days without a question. The spec says there is no confirmation.

## 6. NOT RUN

- AC-NFR-01: help files (checked separately); axe A/AA on new stories (not UI-checkable).
- A real screen reader and a real phone keyboard or clipboard (values were filled by the browser tool).

## 7. Data left behind

City A settings are back at the initial values (last RESET confirmed in the table); City B was never changed. `catalog_audit_log` keeps the `SETTINGS` rows of the successful saves (RESET keeps the log).
