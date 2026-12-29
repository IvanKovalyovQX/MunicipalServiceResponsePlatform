# Acceptance criteria: stage1-look-complaints (slice 10b-3)

"My complaints", the own, public and followed complaint pages, reopening, the account page and the "account deleted" page. Details and values: `spec.md`. Whether it looks good is judged by the human (`spec.md` section 7), not here.

Words used below:

- **Phone:** a browser window narrower than 768 px. **Computer:** 768 px wide or wider.
- **Own page:** the page of a complaint for its author. **Public page:** the page of a complaint for everybody. **Followed page:** what a follower sees of another resident's rejected complaint.
- **Block:** a part of a page with its own visible edge. The blocks are: the reason of a rejection, the facts (category, object, district), "Докази виконання", "Опис" and the dates; on the account pages the one block that AC-06 names. "Попередні докази виконання" is not a block and keeps today's look.
- **Earlier closing:** a time the complaint was resolved before it was reopened.
- **Dates block:** the list of dates, one line each: "Подано …", "Вирішено …", "Повторно відкрито …".
- **In sight:** wholly inside the browser window and not covered.

Unless said otherwise the city is Test City, the district "Західний район", the house "вулиця Центральна, 4", the language Ukrainian, and resident R is signed in. R's complaints: **W** waiting, **P** in progress, **C** resolved (comment "Яму засипано", two photos of the result, can still be reopened), **J** rejected (reason "Спам", comment "Повторне повідомлення"), **T** resolved once, reopened, now waiting.

**AC-01** (P1) The order of the own page ← HIS-06, PRV-04, D-5, D-6

- Given W, P, C, J and T
- When R opens each at 360 × 640 and at 1280 × 800
- Then from top to bottom: the heading "Звернення № …"; the link "Мої звернення"; the status; for J a block with "Причина відхилення: Спам" and "Коментар"; category, object and district; for C the block "Докази виконання" with the comment and both photos; for C the reopening part; a block headed "Опис" with the text and R's files; the dates block; for T "Попередні докази виконання"
- And the dates block lists, oldest first, only submitted, resolved and reopened dates ("Подано", then "Вирішено" and "Повторно відкрито" for each time it happened); there is no date of taking into work or of rejection, and no dates under the status
- And W and P show no "Докази виконання" and no reopening part; T shows its old result only under "Попередні докази виконання"
- And the content is one centred column, 328 px wide at 360 px and at most 640 px at 1280 px; the blocks are at least 16 px apart; the "Докази виконання" block of C has a 2 px green edge; at 360 × 640 its heading is in sight without scrolling

**AC-02** (P1) Reopening keeps its place, message and focus ← LIF-09, D-5

- Given C on a phone 360 × 640
- When R presses "Відкрити повторно"; sends an empty reason; types "Яма з'явилася знову" and sends; and, on fresh copies of C, sends when the complaint was meanwhile reopened elsewhere, when the time to reopen has just ended, and when the service is down; and presses "Скасувати"
- Then the empty send shows "Напишіть, чому ви повторно відкриваєте звернення." with the focus in the field
- And after success "Ваше звернення відкрито повторно." is shown above "Опис", has the focus and is in sight; the status is "Очікує"; the old result and the reason are under "Попередні докази виконання"
- And in the other three cases the message ("Це звернення змінилося. Перевірте його стан і за потреби спробуйте ще раз.", "Строк для повторного відкриття цього звернення минув.", "Звернення не відкрито повторно. Ваш текст збережено. Спробуйте трохи пізніше.") stays on screen with the focus and the typed reason, also when the status of the page has changed
- And after "Скасувати" the focus is on "Відкрити повторно", or on the page heading when the complaint can no longer be reopened and the button is gone

**AC-03** (P1) The public page ← PRV-01, PRV-02, PRV-06, HIS-04, CMP-06, D-5, D-6

- Given public pages of: a waiting complaint; C; C with all evidence hidden; a complaint resolved twice with one earlier photo hidden
- When a guest, another resident and the author open them
- Then from top to bottom: "Звернення"; status; category, object and district; for a resolved one "Докази виконання"; the joining part; the block "Опис" (text, or today's note that stands for it, and the "not shown" notes); the dates block; "Попередні докази виконання", if any
- And the joining part is, as today: for a guest on a waiting one "Увійдіть, щоб стежити за цим зверненням."; for another resident "У мене та сама проблема", which after pressing stays in its place, keeps the focus and reads "Не стежити", with "Ви стежите за цим зверненням." above it; for the author the link "Ваше звернення"
- And the dates block has only "Подано" and "Вирішено", never "Повторно відкрито"; an earlier closing whose evidence is all hidden is not listed, because the public answer does not contain it
- And with all evidence hidden the block "Докази виконання" holds "Докази виконання не показуються." and no files; on the complaint resolved twice, whose present result is shown, "Частина доказів виконання не показується." stands after the earlier evidence
- And no page shows a number, the author, a staff comment or a reopening reason

**AC-04** (P2) The followed page, and pages that cannot show a complaint ← HIS-07, NFR-03

- Given a follower of another resident's rejected complaint, and addresses of complaint pages that are slow, failing, unknown, or cannot read the files
- When each is opened on a phone and on a computer
- Then the followed page shows only, in this order: "Звернення", "Відхилено", the reason block, the category, "Подано …" and "Відхилено …", "Якщо ви припините стежити, то більше не зможете відкрити цю сторінку." and "Не стежити"; after pressing it the not-found text is shown and the focus is on the heading
- And loading, failure with "Спробувати ще раз", and "Такого звернення немає або воно не є публічним." (for a guest also "Якщо ви стежите за цим зверненням, увійдіть.") are shown and work as today
- And when files cannot be read, "Зараз неможливо показати файли." stands directly under the status

**AC-05** (P2) "My complaints" ← HIS-06, NFR-02

- Given R with more complaints than one page of the list shows, among them a resolved one, a rejected one and one with failed files; a resident with none; and a guest
- When "Мої звернення" is opened at 360 × 640 and 1280 × 800
- Then each complaint is a card with its own edge, at least 8 px apart, with, as today: the number link, category, object, status, dates, rejection reason and failed-files note; the column is as in AC-01
- And the number link opens the own page; "Показати ще" works as today, also with the focus
- And the empty list says "Ви ще не подавали звернень."; loading and failure are as today; a guest sees "Увійдіть, щоб побачити свої звернення." and "Увійти", without a block, and returns to the same page after signing in

**AC-06** (P2) The account and "account deleted" ← PRV-07, NFR-02, D-8

- Given R, on a phone and on a computer
- When the account page is opened, "Видалити обліковий запис" pressed and cancelled, then confirmed
- Then one block holds "Електронна пошта" with R's address, "Стан адреси" with "Адресу підтверджено", and "Вийти"; "Видалити обліковий запис" stands below the block, at least 32 px from it; the column is at most 448 px wide
- And the question, its text, its two buttons and their order are as today, and the focus does not start on the delete button; after "Скасувати" the focus is on "Видалити обліковий запис"
- And after deletion "Обліковий запис видалено" has the focus, and one block holds "Ваші дані видалено. За бажання ви можете зареєструватися знову." and the link "До карти міста"
- And on a phone "Вийти" and "Видалити обліковий запис" are as wide as the content that holds them

**AC-07** (P1) Nothing else changes ← PRV-01, HIS-06, AUTH-05, NFR-01

- Given residents' pages, the staff portal and the admin panel
- When the same actions are done as before this slice
- Then apart from the addition below, actions, addresses, requests, permissions and results are the same; no text is new or reworded (existing words also appear where AC-01, AC-03 and the addition below name them); public answers hold no author data
- And there is one addition: the message after sending a complaint has the link "Мої звернення" above "Закрити", at least 44 px high; it opens the page "Мої звернення", where the new complaint is listed
- And the staff complaint card, waiting list, moderation form, evidence files, staff windows and headers look as before; the object window with its "Мої звернення" tab looks as accepted in 10b-2, except the colour of one link (AC-NFR-01)

**AC-NFR-01** (P2) Contrast and high-contrast mode ← NFR-03

- Given these pages with statuses, blocks, "Не показується публічно" marks, the reopening form with an error, and the account page
- When colours are measured, and when forced-colours mode is on, dark and light
- Then text has a contrast of at least 4.5:1; edges of fields and buttons and the focus frame at least 3:1; in forced colours every block, card, button and field keeps a visible edge
- And the link "Увійти" in the message about an ended session in the form of a new complaint is dark teal (#0b5c66) like other links, not the browser's blue; the same link that a guest sees in the "Мої звернення" tab of the object window gets the same colour

**AC-NFR-02** (P1) Order, keyboard and screen reader ← NFR-03

- Given the pages of AC-01 to AC-06 in Ukrainian and English
- When only the keyboard is used and the page is read with a screen reader's names
- Then the reading order and the Tab order are the order seen on the screen; the page heading is level 1, "Докази виконання", "Опис" and "Попередні докази виконання" are level 2, each earlier closing level 3; names and announced messages are as today
- And after reopening, a refused reopening, cancelling, joining, leaving, a failed or cancelled deletion and a deletion, the focus is on the message, button or heading named above or on the control that was used, never on the page as a whole; when "Не стежити" disappears after use (a resolved complaint), the focus is on the page heading

**AC-NFR-03** (P2) Narrow, low and long content ← NFR-02, NFR-03

- Given an e-mail of 100 characters, a description of 2000 and a reopening reason of 1000 characters without spaces, the longest category and object names of the test data, 5 files and 3 earlier closings
- When these pages are shown in Ukrainian and English at 360 × 640, 320 × 568, 320 × 256, 1280 × 800, at 200% browser zoom on a window 1280 px wide, and at 320 px with larger text spacing (line height 1.5, paragraph spacing 2, letter spacing 0.12 and word spacing 0.16 of the text size)
- Then nothing scrolls sideways, no text or control is cut off or covered apart from what is reached by scrolling, every focus frame is whole, and every button, field and link standing on its own line is at least 44 px high

**AC-NFR-04** (P2) A change of size loses nothing ← NFR-02, LIF-09

- Given, one after another: the reopening form with a typed reason and its error; a refusal message; the success message; a playing video; the open question about deletion
- When the window goes from 360 × 640 to 640 × 360, then 1280 × 800, then back
- Then the typed text, form, message and question are still there, and the video goes on playing

**AC-NFR-05** (P2) The application stays light ← NFR-05

- Given the built applications, compared with commit `98693f0`
- When their sizes are compared and these pages are opened with network requests recorded
- Then the compressed code and styles of each application have grown by at most 10 kB, nothing is loaded from a new site, and no new library is added that the application needs to run

Real Safari, what a screen reader actually says, and a real phone are tried later, in slice 9e-2.
