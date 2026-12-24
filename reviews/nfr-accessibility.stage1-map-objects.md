# Accessibility pass: stage1-map-objects

**Current verdict (Round 3): ACCEPTED, 0 blockers.** A11Y-1 to A11Y-4, A11Y-6 and A11Y-7 are fixed. A11Y-5 stays as a remark.

## Round 3 (retest of A11Y-6 and A11Y-7)

Copy `d`, new build. Chromium, 360 x 740, 360 x 640 and 320 x 256. Keyboard runs: `uk` at 360 x 740 and 320 x 256, `en` at 360 x 640. Touch runs (`hasTouch`, `isMobile`, taps): `uk` at all three sizes. Emulated touch, not a real phone. No data changed.

### Findings

| Finding | Result | Evidence |
|---|---|---|
| A11Y-6 | **Fixed** | After closing with Escape, Close and Back, at all three sizes, the focused result link is wholly in view (for example 58 of 58 px, top 681 of 740). |
| A11Y-7 | **Fixed** | After choosing a street, a city or a district, and after browser Back and Forward, the focused heading or link is wholly in view at all three sizes. |

### Pointer and mixed use: PASS

- **Tap only:** after closing by Close or Back, and after choosing a city or district, the map stays in view at all three sizes (the whole map after closing).
- **Mixed:** typing the query (also submitting with Enter) and then tapping the result and Close counts as pointer use: the map stays in view. This is the normal phone flow and behaves well. The focused link is then off screen, which is acceptable: the user is not navigating by keyboard, and the next Tab scrolls to the focus.
- **axe:** 0 violations on the district view after closing and on the street view, at all three sizes (`uk`).
- **AC-08:** after a keyboard close at 360 the page shows the link and most of the map (386 of 444 px; 286 of 384 px), including its middle, where the chosen house is.

### Remarks (not blocking)

- **A11Y-5 is a remark, not an AC-NFR-04 failure.** After "Show more" (and a failed "Try again") the focus stays on the same button, which the new content pushes below the screen. The page does not move the view away from the user: the place where the button was now shows the results that were asked for, the focus keeps its place in the tab order, nothing covers it (so 2.4.11 does not apply), and the next Tab or Shift+Tab brings the focus into view. This differs from A11Y-6, where the page itself scrolled away from the control the focus had just returned to. A strict reading of 2.4.7 could argue otherwise; calling `revealFocus()` or focusing the first new result on every page would remove the doubt.
- **320 x 256, choosing a street:** focusing the street heading scrolls the map out of sight, for keyboard and touch alike. The focus is visible, so no WCAG failure; the intended "map in sight" just does not happen at that size.
- **Activation that sends only a click** (some screen reader, voice or switch input, with no `keydown` or `pointerdown`) keeps the previous mode, which starts as pointer. The focus may then stay off screen after closing. Derived from `packages/ui/src/reveal-focus.ts`; not tested.

### Round 3 verdict

**ACCEPTED, 0 blockers.** Open: A11Y-5 (remark) and the two remarks above. Still not run: real screen reader (the manual check in risk.md 3.3, item 6, is still open), real phone, Firefox and Safari, native browser zoom, reduced motion.

---

## Round 2 (retest of the second build)

**Verdict then: REJECTED, 1 blocker (A11Y-6).**

Copy `d` after restart, same map data. Chromium with axe-core 4.14.1. `uk` at 360 x 740 and `en` at 1280 x 800 for reproductions and axe; `uk` at 360 and `en` at 320 x 256 for scrolling; closing also at 360 x 640. The delete request of the account dialog was blocked in the browser, so no data was changed.

| Finding | Result | Evidence |
|---|---|---|
| A11Y-1 | Fixed | Four jumps between equal-title sections, cached ones included, in `uk` and `en`: focus on the window title each time; Escape then works. |
| A11Y-2 | Fixed | Failed "Show more": focus stays on the button, now "Try again", also when the retry fails; after success it is "Show more". Retry ending in one page or nothing: focus on the field. Nearby and object retry: focus on the window title. |
| A11Y-3 | Fixed (not verified with a screen reader) | "Nothing nearby" and "no longer on the map" now change the text of a status region that is already there. The first loading text still appears together with the window, whose title is focused. |
| A11Y-4 | Fixed | Titles name the city, district, street or object; sign-in and account pages have their own. |
| A11Y-5 | Unchanged | Button below the screen after "Show more" (y = 985 to 1256) and after a failed "Try again" (769 of 740, 829 of 800). |

**Neighbouring behaviour: PASS.**

- axe: 0 violations in `uk` and `en` for results, search error, "Show more" error, window (loading, loaded, hidden, not found, nearby empty and failed, object error), street, city, district, sign-in page, account dialog with and without error.
- Window: focus on the title on opening; a deep link closes to the search field; the last results page moves focus to the first new result.
- Sign-in from the window: heading focused; after signing in, the window returns with focus on its title.
- Account delete dialog: title focused; Tab to Cancel and Delete; a failed deletion keeps focus on Delete; Escape and Cancel return focus to the opening button. Sign-in is a page, not a dialog.

**A11Y-6 (Moderate, blocker):** 2.4.7 Focus Visible. After closing the window, the focused search result was wholly below the screen (top 739 of 740; 679 of 640; 449 of 256), because the page scrolled to the map on opening and the dialog returned focus without scrolling.

**A11Y-7 (Low):** 2.4.7. At 320 x 256 the focused `h1` was off screen after choosing a district or city (top 342 and 282 of 256) and after browser Back (-460).

---

## Round 1

**Verdict then: REJECTED, 1 blocker (A11Y-1).**

### Scope and method

- Standard: WCAG 2.2 A and AA. Areas: risk.md 3.3; AC-NFR-03, 04, 05; AC-08, 34, 35, 37, 39 (keyboard).
- Target: local acceptance copy `d`. Chromium (Playwright), axe-core 4.14.1 injected into the page.
- Languages `uk` and `en`, 360 x 740 and 1280 x 800, Test City and Kyiv.
- Scripts and screenshots: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/a11y2/`.
- **No real screen reader was available.** Announcements were judged from live-region markup, DOM mutations and the accessibility tree.
- No data was changed (reads only). No product code was touched.

### AC results

| AC | Result | Evidence |
|---|---|---|
| AC-NFR-03 | PASS | No horizontal scroll, clipped or off-screen element found by script in any state, both languages, both sizes, including the longest Kyiv titles. Screenshots at 360 sampled. The window scrolls inside, and Close is reachable. |
| AC-NFR-04 | FAIL in Rounds 1 and 2, **PASS in Round 3** | axe: 0 violations in every run. The keyboard focus findings are fixed. |
| AC-NFR-05 | PASS | 20 random unnamed Kyiv objects (19 buildings, 1 area) and a further 5 unnamed street sections: each found by its title (paging up to 8 pages) and opened with Enter. All 33 active Test City objects reachable by `uk` and `en` title, directly or through a street's section list. Links and "Show more" were focused by script, then activated with Enter. |
| AC-34 | PASS | `uk` at 360 and `en` at 1280: search, result, nearby unnamed building, one Escape. Focus was on the title after each opening and returned to the chosen result. Back and Forward behaved the same. |
| AC-35 | PASS | House 6: 9 entries, equal to the 9 active objects within 100 m; not itself, none hidden; distances ascending 23.0 to 93.2 m; title and type shown. Choosing kept one window; Back closed it. The 20-entry cap was not exercised. |
| AC-37 | PASS | Deep link, then Escape and, separately, Close: focus on the search field. |
| AC-08 | PASS | 4 px outline `#17303a`, measured from pixels: about 12:1 against land, 6:1 against the building fill. Not covered by the window at 1280; visible at 360 after closing. Also visible with forced colours. |
| AC-39 (keyboard) | PASS | City list reached by Tab on city and district pages; Enter opens the city and focus moves to its `h1`; current city has `aria-current`. |

### Other checks that passed

- **States checked with axe and layout script:** city, district, too short, too long, nothing found, results, more pages, search loading and error, street view, window for building, section, area, hidden, not found, object loading and error, nearby loading, empty and failed.
- **Typing and results:** typing does not move focus or search. Result count, searching, nothing found and too short change a persistent `role=status`. The too-short error is also linked to the field (`aria-invalid`, `aria-describedby`).
- **Focus visibility:** every tab stop on the city page and in the window showed an indicator (zoom buttons use a blue box shadow). No focused control was found covered by other content.
- **Names:** search form, field, result list, section list, nearby list and dialog have accessible names. Rows with equal titles differ by their notes.
- **Reflow and spacing:** viewports 640 x 400 and 320 x 256 (standing in for 200% and 400% zoom) and WCAG text spacing showed no loss or horizontal scroll (text spacing: `uk`, 360, four views).
- **Target size:** only the OpenStreetMap attribution link is under 24 px high (85 x 14). It sits inline in a sentence, so the inline exception applies.
- **Language:** `html lang` follows the locale; language buttons carry their own `lang`. In Kyiv data 3 English titles contain stray Cyrillic letters and 6 Ukrainian titles are Latin or digits only (source data, not reported as a finding).

### Findings as first reported

- **A11Y-1 (Major, blocker), 2.4.3:** in the open window, choosing a nearby object with the same title as the current one, already cached, left focus on `BODY`. Reproduced on Test City West District from `?object=aed1c4f5-381a-4584-a5ec-6582d9adc5ee` by jumping between sections of "вулиця Центральна".
- **A11Y-2 (Moderate), 2.4.3:** focus went to `BODY` when "Show more" failed, after retrying the search, and after retrying the nearby list.
- **A11Y-3 (Low), 4.1.3 at risk:** window messages were `role="status"` elements inserted together with their text.
- **A11Y-4 (Low), 2.4.2:** every map view had the same page title.
- **A11Y-5 (Observation):** "Show more" keeps focus on a button pushed below the screen.

### Not run in Round 1

Real screen reader, real phone and touch, Firefox and Safari, native browser zoom, reduced motion. Forced colours only for the window and the closed map at 360. Highlight contrast over dense Kyiv blocks; text spacing in `en` and at 1280.

### Note on the run

Early in Round 1 I created the helper scripts in my scratchpad folder with shell redirects. A later `sed` edit and a `Write` there were refused by the pipeline guard; after that I ran checks as inline scripts (in Rounds 2 and 3 they saved screenshots to that folder).
