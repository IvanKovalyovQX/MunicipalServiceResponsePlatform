# Checklist: a person tries the product

For the product owner. Everything in the test system is invented and disappears with it.

**How to answer.** Each step is `as expected`, `different` (one sentence) or `not done`. An agent may prepare things and writes your answers into `reviews/human-check.stage1-human-check.md`. It never answers a step marked **you**.

**A step has failed when** it cannot be finished, something personal or hidden is visible, typed text or a file is lost, or the page says something untrue. Something only ugly or awkward is written down, but is not a failure.

## What is left

The first try (2026-12-28, before the new look) is kept in `reviews/human-check.stage1-human-check.2026-12-28.md`. A new system has new accounts and new keys, so delete the old "MSRP" entries of the authenticator app first.

| Sitting                 | Steps to do             | Already done on 2026-12-28, repeat only if you like   |
| ----------------------- | ----------------------- | ----------------------------------------------------- |
| 1. Safari               | 0, B3, B4, B6, L1 to L7 | A1 to A4, B1, B2, B5, B7                              |
| 2. Firefox              | C3, C4                  | C2, and the first sign-in; C1 and C5 are not required |
| 3. Files from the phone | E1 to E4                |                                                       |
| 4. Screen reader        | D1 to D5                |                                                       |
| 5. Texts                | G1, G2                  |                                                       |
| 6. Removal              | R1 to R6                |                                                       |

The sittings may be on different days, but the certificate is valid for 7 days from the start. Keep the order: B4 needs the complaint that D4 opens again.

## Before you begin

- Run no tests while you work: they make everything slow.
- Install Firefox (mozilla.org) and an authenticator app from their official pages.
- Stay in a network that you trust. The services of the test system can be reached from it, with or without a phone.
- Use only the accounts of the private file. Never your own email, password or phone number, and do not let the browser save passwords.
- Photos and videos: a wall, a bench, a tree. No people, number plates, documents, and not at home or at work.
- **Never write down or photograph for the record:** passwords, keys, picture codes, six-digit or recovery codes, links from emails, places, your name, the name of this Mac or of a network. Take a screenshot only of a failed step, of the page alone. It is not committed.

**Known, not a failure**

- Safari goes through links with Option+Tab, not with Tab.
- Staff are signed out after 30 minutes without a request, and after 12 hours.
- After five wrong passwords an account waits 15 minutes. Use the spare one.
- In a window about 1024 px wide the "Status" filter cuts off its first value.
- The field for a recovery code takes one code. "Copy" copies all ten; pasted together they give only "Something went wrong" (HC-1).
- A category can be deleted only 10 seconds after it was disabled.
- A two-digit year in a date filter is taken as year 26 when you leave the field (W-11). Type four digits.
- With a screen reader: some messages are heard twice, and the message after "Refresh" on the staff card joins two parts without a pause.

## 0. Start

| No  | Device | Do                                                                                                                                                                                                                                                                                                             | Expected                                                    | Failed when                                             |
| --- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| 0.1 | Mac    | Run `pnpm try:system start`. It takes about two minutes                                                                                                                                                                                                                                                        | The last line is `TRY SYSTEM: RUNNING`                      | Another last line                                       |
| 0.2 | Mac    | **you:** run the printed command after "To trust it" and give your Mac password to macOS                                                                                                                                                                                                                       | No message                                                  | An error                                                |
| 0.3 | Mac    | **you:** open the file after "People, private": type `open -e` and a space in the terminal, then the printed path. It has the accounts, the password, the building and the complaints                                                                                                                          | You can read it                                             |                                                         |
| 0.4 | Mac    | **you:** open the three addresses in Safari                                                                                                                                                                                                                                                                    | Three pages, no warning                                     | A warning. **Do not continue past it**, stop and say so |
| 0.5 | Mac    | **you:** open them in Firefox. If it warns: Settings, "Certificates", "View Certificates", "Authorities", import the certificate file (it is in the hidden folder `.cache`: press Command+Shift+G in the file window and paste the path that the command after "To trust it" ends with), trust it for websites | Three pages, no warning. Write down if you had to import it | The warning stays                                       |
| 0.6 | Mac    | Write the versions of macOS, Safari, Firefox and the name of the authenticator app into the record                                                                                                                                                                                                             |                                                             |                                                         |

## A. Authenticator app

Staff portal, any browser. Account: **new executor**.

| No  | Device     | Do                                                                                                             | Expected                                       | Failed when                    |
| --- | ---------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------ |
| A1  | Mac, phone | **you:** sign in, scan the picture code with the app, type its code                                            | The app shows "MSRP" and the address; accepted | The app does not take the code |
| A2  | Mac        | **you:** save the recovery codes in a file of your own, continue, sign out, sign in with a new code of the app | Signed in                                      | A correct code is refused      |
| A3  | Mac        | **you:** sign out, sign in with a recovery code                                                                | Signed in                                      | It is refused                  |
| A4  | Mac        | **you:** sign out, use the same recovery code again                                                            | Refused                                        | Accepted                       |

## E. Files from the phone

Resident application, account **resident**.

Copy the originals with AirDrop. On the iPhone, open "Options" at the top of the share window and switch on "All Photos Data"; otherwise the phone converts them.

| No  | Device     | Do                                                                                                | Expected                                              | Failed when                                             |
| --- | ---------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------- |
| E1  | Phone, Mac | **you:** copy a HEIC photo, one taken with the phone turned, and an HDR video of 10 to 20 seconds | Three files on the Mac                                |                                                         |
| E2  | Mac        | **you:** submit a complaint about the building of the private file with all three                 | All three become ready                                | A file is refused although it keeps the limits          |
| E3  | Mac        | **you:** open the complaint under "My complaints" and look at the results                         | Right way up, whole, natural colours; the video plays | Turned, cut off, clearly wrong in colour, does not play |
| E4  | Mac        | Run `pnpm try:system files` and copy its lines into the record                                    | `HEIC` and `HDR` are there                            | The browser has sent something else                     |

## B. Safari

Resident application with the **resident**, staff portal with the **executor** (its key can be typed into the app). Emails are in the test mailbox.

| No  | Device | Do                                                                                                                                                                           | Expected                                               | Failed when                                |
| --- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------ |
| B1  | Mac    | **you:** register an invented address ending in `@example.test`, confirm it from the mailbox, sign in, reload the page                                                       | Still signed in                                        | The sign-in does not hold                  |
| B2  | Mac    | **you:** type the building of the private file into the search field, choose the entry with its district, look at it on the map, submit a complaint with a photo and a video | The map is drawn; a complaint number is shown          | The map stays empty, or a file does not go |
| B3  | Mac    | **you:** staff portal: press "Filters" ("Фільтри"), choose a date with the calendar and a unit with the arrow keys, take a complaint, resolve it with a **photo**            | Every step ends                                        | A step cannot be finished                  |
| B4  | Mac    | **you:** sign out; open the address of the resident application followed by `/complaints/` and the ID of the complaint that the private file calls `CLOSED`; play its video  | Evidence is shown, the video plays                     | It does not play, or an author can be seen |
| B5  | Mac    | **you:** sign in to the admin panel as platform admin and open one page                                                                                                      | The page opens                                         |                                            |
| B6  | Mac    | **you:** zoom to 200% on the complaint form, on the staff card and on "Categories" of the admin panel                                                                        | Nothing needs scrolling sideways                       | Something is cut off or needs it           |
| B7  | Mac    | **you:** resident application: "Sign in with Google"                                                                                                                         | The stand-in opens; after "Continue" you are signed in | A warning, or no way back                  |

## L. The new look in Safari

New since the first try on 2026-12-28. "Narrower" and "wider" mean dragging the edge of the Safari window; a wide window is at least 1100 px, about three quarters of the screen of a MacBook. Whether it looks good is your opinion: write it down, it is not a failure.

| No  | Device | Do                                                                                                                                                                                                                                                                    | Expected                                                                                                                            | Failed when                                                                     |
| --- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| L1  | Mac    | **you:** resident application, wide window: click a building near the left edge of the map. Make the window as narrow as Safari allows, then wide again. Close the building                                                                                           | The building stays in sight beside its window, on a narrow page above it                                                            | The building is hidden, or the map is empty or stays shifted                    |
| L2  | Mac    | **you:** staff portal, **executor**, "Complaints" in a wide window: open "Filters" ("Фільтри"), choose a first date. Make the window narrower until cards replace the table, open "Menu" ("Меню"), then make it wide again                                            | A table with a menu at the left; then cards and a "Menu" button; the date stays                                                     | The date is lost, something is covered or cut off, or the page scrolls sideways |
| L3  | Mac    | **you:** the same list: compare the height of a select list with the date field beside it. Press anywhere on a row, then go Back                                                                                                                                      | The same height, one arrow; the complaint opens; Back shows the list with the same filters                                          | No complaint opens, or the filters are lost                                     |
| L4  | Mac    | **you:** **portal admin**: open the waiting complaint under "Moderation" and look at the choice beside each file. **Do not save**, D4 needs it. Then open "Staff"                                                                                                     | It is clear which choice belongs to which file; the picture is whole; each person has a badge "Active" or "Blocked"                 | A choice seems to belong to another file, or a button to another person         |
| L5  | Mac    | **you:** admin panel, **platform admin**, Kyiv, "Categories", wide window: add an invented category, disable it, wait 10 seconds. Press "Edit" on it, change the name without saving, make the window narrower until cards appear, then "Cancel". Delete the category | A table, then cards; the badge changes to "Disabled"; the typed name stays while the width changes; the category is gone at the end | Typed text is lost, a button acts on another category, or a message is untrue   |
| L6  | Mac    | **you:** look through the tabs "Departments", "Routes", "Settings" and "Rejection reasons", wide and narrow. Save nothing                                                                                                                                             | The present tab is marked; badges have a word; nothing is cut off                                                                   | Something cannot be read or reached                                             |
| L7  | Mac    | **you:** "Categories", keyboard only: Option+Tab to "Edit" of the second category, press Space, then Escape                                                                                                                                                           | A frame shows where you are at each step; after Escape it is on the same "Edit"                                                     | The frame disappears or is on another category                                  |

## C. Firefox

Steps B1 to B5 again as C1 to C5, with other accounts: **spare resident** and **spare executor**, and in C1 another invented address than in B1. Expected and failed as in B.

## D. Screen reader

VoiceOver in Safari, with the pages in Ukrainian. Before: System Settings, "Accessibility", "Spoken Content" or "VoiceOver", add a Ukrainian voice.

**Keys.** On and off: Command+F5. Next and previous: Control+Option+Right or Left. Press: Control+Option+Space. Stop talking: Control. List of headings, links and fields: Control+Option+U. Take five minutes to get used to it.

If a step fails and you are not sure whether it is you, try it once more with a hint of the agent. Only then it counts.

| No  | Device | Do                                                                                                                                                                                                                                          | Expected: you hear                                                                                                                     | Failed when                                     |
| --- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| D1  | Mac    | **you:** staff portal: sign in with a code, once with a wrong one                                                                                                                                                                           | The names of the fields; the error                                                                                                     | A field without a name, an error not heard      |
| D2  | Mac    | **you:** resident: search for something that does not exist, then for a street; open an object; fill in the form with one text file renamed to `.jpg` (refused) and one photo; leave the text empty; correct it; send; open "My complaints" | "Nothing found"; the number of results; the state of each file; the error with its field; the success; the status as a word            | A result or an error is not heard, or no way on |
| D3  | Mac    | **you:** executor: "Complaints" in a wide window, take, resolve with a photo; try to resolve once without a photo                                                                                                                           | The column headers of the table; buttons that differ by the complaint number; "priority" as a word; why it is refused; the result once | The same                                        |
| D4  | Mac    | **you:** portal admin: decide the complaint that waits for moderation. Resident: reopen the resolved complaint                                                                                                                              | What "show" and "hide" belong to; "hidden" and "reopened" as words; the result once                                                    | The same                                        |
| D5  | Mac    | **you:** platform admin, wide window: "Categories" of Kyiv; go through the table, then disable and enable one category                                                                                                                      | The name of the table and its column headers; the state as a word; buttons that name their category; the result once                   | The same                                        |

## F. iPhone

**Not part of this check.** The system cannot be opened to a phone: that slice (9e-1b) was cancelled. A check on a real iPhone (camera, map with fingers, keyboard on the screen, turning) stays open until the first real resident.

## G. Ukrainian texts

| No  | Device | Do                                                                                                                                                                                                               | Expected                                              | Failed when                             |
| --- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------- |
| G1  | Mac    | **you:** read the screens that you pass in B, C, D and L in Ukrainian                                                                                                                                            | Correct, one word for one thing, clear for a resident | A text is wrong or cannot be understood |
| G2  | Mac    | **you:** ask for a new password of the second resident ("Forgot your password?"), then read the emails in the test mailbox: registration, new password, complaint received, resolved, rejected, staff invitation | The same                                              | The same                                |

Write down the screen, the text and your proposal. Nothing is changed before you have approved the whole list. The help articles are read before launch.

## R. Removal

| No  | Device | Do                                                                            | Expected                                                               | Failed when                        |
| --- | ------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------- |
| R1  | Mac    | Run `pnpm try:system remove`                                                  | `TRY SYSTEM: NOT CLEAN`, with the command that removes the certificate | `REMOVED` while you still trust it |
| R2  | Mac    | **you:** run the printed command                                              | No message                                                             | An error                           |
| R3  | Mac    | Run `pnpm try:system remove` again                                            | `TRY SYSTEM: REMOVED`                                                  | Another last line                  |
| R4  | Mac    | **you:** if you imported the certificate into Firefox, delete it there        |                                                                        |                                    |
| R5  | Phone  | **you:** delete the "MSRP" entries of the authenticator app                   |                                                                        |                                    |
| R6  | Mac    | **you:** delete the copied photos, the video and the file with recovery codes |                                                                        |                                    |
