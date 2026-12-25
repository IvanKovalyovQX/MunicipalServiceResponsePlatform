# Acceptance test A, part 2 (screens): stage1-complaints

Date: 2026-12-25. Level: black-box, real headless Chromium against the running local acceptance copy `e`. Languages `uk` and `en`; 360 px, 1280 px, and 640x450 CSS px as a stand-in for 1280 px at 200% zoom.

**Verdict: ACCEPTED**, with one low-severity defect and one SPEC-ISSUE (AC-66) for the human.

Counts (18 criteria): PASS 14, PARTLY 2, SPEC-ISSUE 1, NOT RUN 1, FAIL 0.

## Results

| AC | Result | Evidence |
|---|---|---|
| AC-58 | PASS | Guest, `en` 1280 and `uk` 360: submit button, "Object history" selected, "Resolved" then "In progress and waiting", hidden-text note, no number or description, evidence loads on demand, rejected one absent. |
| AC-59 | PASS | Guest and empty texts exact; R1's own tab; error with retry after stopping `complaint-service`, retry works after restart; hidden object keeps both tabs without the submit button; history 50 then 60, no duplicates. |
| AC-60 | PASS | Sign-in path: form opens, CMP-07 sentence and number, close leads to the district map without a window, Back does not reopen the form, complaint in "My complaints". Registration path with email confirmation and sign-in also lands on the form (not sent a second time). |
| AC-61 | PASS | Disabled "Electrical problems" not offered; four categories with examples; exact errors, focus on the first; no `POST /complaints` for the empty form or 9 characters. |
| AC-62 | PASS | Limits shown; over-size, PDF, sixth photo and second video refused with the file named; damaged JPEG fails with its reason; text and good files stay; "Remove damaged.jpg to send the complaint."; sent after removal. |
| AC-63 | PASS | Send during a held upload refused naming the file (no POST); broken upload (aborted in the browser) completes with "Try again"; send accepted while processing (own scanner stopped). See D1. |
| AC-64 | PASS | Double click: one POST, one complaint. Answer lost by route interception: service-down text, same key on resend, one complaint, number shown. Changed text: `REUSED` text with "My complaints" link; the link asks to discard, then opens the list. |
| AC-65 | PASS | Daily limit ("26 грудня о 00:00"), `catalog`, `geo`, `media`, `complaint-service` stopped, category disabled, object hidden, file removed in another tab: exact 4.11 text, text and file kept, Send succeeds after the cause is removed (limit: complaint clock moved past midnight). |
| AC-66 | SPEC-ISSUE | Close, Escape, Back: dialog, "Keep editing" focused, Escape keeps, text intact, "Discard" leaves; reload and tab close show the browser warning; untouched form closes at once by Close, Escape, Back, and reloads without warning. **The header link cannot be used**: see S1. |
| AC-67 | PASS | Signed out in a second tab: 401 text with sign-in, password sign-in brings back text, category and file; sent. Local and session storage held only the language; the address held no text, link or upload field (checked at 401, at sign-in, after return). |
| AC-68 | PASS | A's file has Add and Remove, B's only Remove with the other-city text, failed one shows its reason and no Add; removal takes them off the list and the server. |
| AC-69 | PASS | Both listed, own one marked without a button, no text while unmoderated; join and unsubscribe kept after reload; other category shows no block; form still sends. |
| AC-70 | PASS | List with number, status, category, date, rejection reason, failed-files note; own pages show text, files, evidence, comment; guest asked to sign in and returns; R2 sees the not-found text. |
| AC-71 | PASS | Guest, R2, author see the public view; R2 joins and leaves; author gets the own-page link and no button; guest sign-in link returns to the page; rejected and unknown identical. |
| AC-72 | PASS | Dialog text equals 4.11 character for character, `uk` and `en`, R1 and R3. |
| AC-73 | PARTLY | All texts seen match 4.11, no keys or mixed language; with browser zone `America/New_York` a complaint made at 01:30 Kyiv time on 27 December shows 27 December. Not produced: `TOO_LONG`, `PROCESSING_FAILED`. "No categories" was produced with a faked answer in the browser. |
| AC-74 | NOT RUN | It is a Storybook test-suite run (`pnpm test:storybook`), a code-level suite that acceptance testers do not rerun; to be confirmed by Build & Test. |
| AC-NFR-06 | PARTLY | No horizontal scroll or overlap seen and controls reachable at 360 and 640 px: window, form with 2000 characters without spaces and a long file name, discard dialog, success, own list, own page, public page. Not viewed: a moderated (publicly visible) 2000-character description on the public page and in history (see "Not run"). 200% zoom was emulated by viewport size. |

## Defects

### D1 (Low): "Wait until {name} is uploaded" stays after the file is ready
Steps: open the form, choose a category and text, add a photo, press Send while it uploads, wait until it is "Ready".
Expected: the error disappears once the file is no longer uploading.
Actual: "Wait until one.png is uploaded, or remove it." / "Дочекайтеся завантаження файлу first.png або вилучіть його." stays in red above "Choose files" next to the file marked Ready. It was still there after further files were added, uploaded and removed, until the next Send. Seen in `uk` and `en`; Send itself then succeeds. The upload was held in the browser.

## SPEC-ISSUE

### S1: AC-66 names a header link that cannot be used while the form is open
The form is a modal window at 360 and 1280 px. At 1280 px the header links are visible beside it, but a real click on "My complaints" does nothing: no dialog, no navigation, text kept. The object window already blocks the header in the same way (stage1-map-objects spec records the window as modal). So "a header link ... each time choosing Keep editing, then Discard" cannot be performed. The only in-window link to another page that was tried (the `REUSED` "My complaints" link) does ask to discard. No text is lost. The human decides whether the criterion or the window should change.

## Exploratory (hurried resident)
Spaces-only text is refused; ten emoji count as 10; 2500 pasted characters are kept and counted "2500 of 2000"; removing a file during upload removes it; after reload the text is gone and the file is under "Your earlier files"; Escape pressed right after Send still ends in one complaint with the success message. Only D1 found.

Observation outside this scope (belongs to AC-NFR-05): after moving from the own list to an own page, the focused element was `body`, not the new heading.

## Not run
- AC-74: see above.
- Public page and history with an approved (visible) long description: the repository guard hook refused the shell command that set the moderation status (apparently a false match on the status word). It was not worked around.
- `TOO_LONG` and `PROCESSING_FAILED` texts.
- AC-60 registration path: not continued to sending.
- Screen reader and keyboard-only checks (AC-NFR-05) were not in scope.

## Method and stand-ins
- `take`, `close`, `reject` done with the complaint fixture (`k.staff`), not by a real executor.
- Category disabled, object hidden and restored by SQL in copy `e` only.
- Services of copy `e` and its own scanner were stopped and started; uploads and answers were held, aborted or faked by browser route interception where stated.
- Everything changed for a test was restored. Test residents and complaints remain in copy `e`.
- Scripts and screenshots: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/s5-a2/`.
