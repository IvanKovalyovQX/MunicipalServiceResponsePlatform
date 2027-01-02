# Specification: stage3-boundary-preview (slice 12c-3b)

Stage 3, "The admin sees which objects a draft moves to another district, and what prevents publishing" (ADM-02, ADM-03, ADM-04, ADM-11, NFR-03). Base: `main` with 12c-3a. Sources: `reviews/reconcile.stage3-boundary-publish.md` (P-1 to P-14), the two `ba-*.stage3-boundary-publish.md`, [risk.md](risk.md) (G-1 to G-12, lane standard), `reviews/backlog.stage3-boundary-points.md`, `reviews/backlog.stage3-edited-borders.md`, `docs/specs/stage3-edited-borders/spec.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service/src`, `PANEL` is `apps/admin-panel/src`. Statements about the code come from reading it; nothing was run. Timings of Kyiv are those of the technical analysis.

## 1. Goal and user value

Before a saved draft of boundaries is published, a platform admin sees which objects would belong to another district, how many open complaints are on them, and what would prevent publishing, so that a mistake in a border is found while it changes nothing.

## 2. Scope

**In scope:** a read of what the saved draft would change; a section for it on the boundaries page; the assignment rule and the refusals as one piece of code for import, preview and the later publication; the number of new overlaps and gaps; backlog items 2 to 5, 7 and the texts of 10 of 12c-2c; item 6 of 12c-3a (test only); help, texts, documents.

**Out of scope:** publishing, any publish button, confirmation or tick, log entry, `manually_edited_at`, `data_release_id` (12c-3c); any change of the map, a district, an object, a complaint or the draft by the preview; colouring moved objects on the map; a list beyond 100; 12c-3a backlog items 1, 4, 5 (12c-3c); 12j-1 items.

Released only together with 12c-1 to 12c-3a and 12c-3c.

## 3. Decisions

`D-n` is `P-n` of the reconciliation, approved by the owner on 2027-01-02.

| ID | Decision | Here |
|---|---|---|
| D-01 | 12c-3 is 3a, 3b, 3c, released together | 2 |
| D-02 | Objects that would be in no district prevent publishing and are listed | 4.3 |
| D-03 | Overlaps and gaps without objects do not prevent publishing; new ones are listed and need a tick (the tick is 12c-3c). Nothing is publishable while the check has not finished | 4.3, 4.4 |
| D-04 | A district may not lose all its buildings | 4.3 |
| D-05 | Numbers by type and pair of districts, the first 100 objects by name with "Show on the map", open complaints on them | 4.2 |
| D-06 | Open complaints cannot be counted: "Try again", and later no "Publish" | 4.5 |
| D-07 | No undo; correct with a new draft | 12c-3c |
| D-08 | One log entry with outlines and numbers | 12c-3c |
| D-09 | Edited districts keep border and name in map updates | done in 12c-3a |
| D-10 | Numbered titles may repeat after a move until the next map update; the help says so | 8.3 |
| D-11 | Publishing is refused while another map job runs; a waiting report goes out of date | 12c-3c |
| D-12 | Any platform admin publishes, also a colleague's draft; no email | preview open to every platform admin |
| D-13 | An object in two districts goes to the larger share; wholly in both, it stays where it is | 4.1, 5.1 |
| D-14 | 12c-2c backlog: items 2 to 5, 7 and the texts of 10 are here; also item 6 of the 12c-3a backlog | 4.6, 5.5 |

## 4. Functional behaviour

### 4.1. Which district an object would be in

Every **shown** object of the city gets a district by the rule of the import (12c-3a, 4.3), applied to the map with the saved draft:

1. The district with the largest share of the object's area; one that covers it wholly counts with the whole area.
2. Equal shares: the district the object is in now, if it is among them.
3. Otherwise: a kept district before one that is not, then the smaller ID. **A district that the draft changes counts as kept**, because publishing will mark it so.
4. Intersecting no district: "in no district". As in the import, a district that only touches an object takes it before "no district" (O-3).

An object with its own edit mark keeps its district, as in an import (nothing sets that mark before 12d). **Moved** means a district other than the present one. Hidden objects are not counted. Looked at are all objects that touch the area changed by any drafted district, on both sides of the change; all others keep their shares.

### 4.2. The section "What publishing would change"

Shown on the boundaries page when the city has a saved draft with state `CURRENT`. Not shown, and not asked for, without a draft or with an out-of-date one. It holds:

- the number of moved objects, or "No object changes district";
- for each pair (present district, new district) the numbers of buildings, street sections and areas;
- the moved objects, at most 100, the first by Ukrainian name in the stored sort order, then ID, also in `en` (O-4): title, section text, present and new district, open complaints when above 0, **Show on the map**;
- "The first {shown} of {total} by name are shown" when there are more;
- open complaints (`OPEN` or `IN_PROGRESS`) on **all** moved objects as counted now, with the sentence that they keep their district and unit;
- what prevents publishing (4.3), and the new overlaps and gaps (4.4);
- **Count again**.

**Show on the map** marks the rectangle around the object and moves the map to it, as for a gap. It moves no point and keeps the chosen one. The mark goes away when the numbers are dropped. Without a map (no canvas) there is no such button. Titles are those given in the present district and may repeat; the buttons still have different names.

### 4.3. What prevents publishing

| Case | Shown |
|---|---|
| Objects in no district (D-02) | Their number, numbers by present district and type, and at most 100 of them by name with **Show on the map** |
| A district that has shown buildings now and would have none (D-04). Hidden buildings do not count; one with its own edit mark stays and counts | A line with its name |
| Overlaps and gaps not checked (D-03) | A line; **Check again** of the problems section asks again |

"Check not finished" is read from `problems` of the draft answer with the same version and `base` as the numbers; the preview does not run that search a second time.

**Unknown is never zero.** Numbers that were not counted, an unfinished check and uncounted complaints are each said to be unknown; none appears as 0, as an empty list or as "nothing prevents publishing". "Nothing prevents publishing this draft" is shown only when the changes were counted, open complaints were counted, overlaps and gaps were checked, and neither of the first two cases holds. There is no publish button.

### 4.4. Overlaps and gaps

- The problems answer gets `newTotal`: how many of all found places are not on the published map. The section shows "New overlaps and gaps: {count}" when it is above 0. They do not prevent publishing.
- When more than 100 places are found, the 100 listed are chosen new ones first, then by area; the list is still ordered by area (O-2).

### 4.5. Reading, waiting, failing, changes meanwhile

- The section is read when the page opens, after a save that leaves a draft, after **Check again**, and on **Count again** or **Try again**. At no other time, and **never repeated by itself**, also after a 503.
- The request names the draft version and `base` that the page shows. The server answers only for exactly these; otherwise 409, and the page reads the draft again once and then the changes. The answer also names the release it was counted on.
- All figures of one answer are of one moment. Numbers are dropped as soon as a save, discard or new reading of the draft begins.
- While it is read: "Counting the objects that change district…", announced; no earlier numbers stand. It is not read while a save runs, and it does not lock the saving controls.
- Failed (503, network, no answer, a server without this route): "The changes could not be counted…" with **Count again**. The rest of the page works.
- A colleague's draft, a discard or a map update is seen at the next reading, not by itself. A map update that changes only houses leaves the draft `CURRENT`, so older numbers can stand until **Count again**; 12c-3c refuses to publish for another version, `base` or release.
- With unsaved changes the section stays and says that they are not included.
- Open complaints unanswered: the rest is shown, with "Open complaints could not be counted" and **Try again** (reads the section again), and without the "Nothing prevents" sentence. With no moved object the number is 0 and no complaint answer is needed.

### 4.6. Backlog of 12c-2c

| Item | Behaviour |
|---|---|
| 2 | A save, discard or "Open the saved draft" releases its lock at the latest 30 seconds after the press (O-5), including any reading that belongs to it. A timeout means **may be stored**: the sent work stays marked as unanswered, the text does not say "not saved", and the next save or reading finds it stored rather than overwriting or reporting a colleague |
| 3 | The result of a save whose page was left is kept with the unsaved work, for its owner only (12c-3a, 4.7), is said once by the page that is open then, and makes that page read the draft again. The page that was left sends nothing more |
| 4 | A "Join" or far move confirmed after the map went out of date changes nothing and adds no step |
| 5 | An old refusal or note is removed when a question opens and when the draft is discarded |
| 7 | Tests only (5.5) |
| 10 | Texts 8.2 and the help order 8.3 |

### 4.7. Roles and errors

`GET /admin/cities/{cityId}/boundary-draft/changes?version=&base=`: `PLATFORM_ADMIN` only, also for a disabled or not open city; no session 401, any other role 403, before the city is read. Then: missing or malformed parameter 400; unknown city 404; no published map 409 `CONFLICT` (`map`, `REQUIRED`); another version 409 `VERSION_CONFLICT`; no draft 409 `CONFLICT` (`draft`, `REQUIRED`); out-of-date draft (`draft`, `INVALID`); other `base` (`base`, `INVALID`); too slow, too costly or database busy 503 `SERVICE_UNAVAILABLE`, never 500 and never a partial count. The answer holds totals and map objects only: no complaint identifier, text, status or author.

## 5. Technical design

### 5.1. One rule and one refusal function

- `GEO/infrastructure/district-assignment.ts`: rule 4.1 as **one SQL text** over a relation of districts (ID, outline, kept) and objects (ID, shape, present district). `map-import/stage.ts` uses it for staged rows; which district the import assigns does not change.
- `GEO/infrastructure/boundary-changes.ts`: one statement that yields (object, present district, new district or none) for a city and its draft, over the live tables. The preview counts and lists from it. **12c-3c writes `district_id` from the same text inside its transaction.**
- `GEO/domain`: one function of refusals (objects in no district, districts left without buildings). The preview and 12c-3c call it; its "emptied" predicate also replaces the one inside `map-import/count.ts`, with the same result.
- Area looked at: the symmetric difference of published and draft outline of each drafted district, cut into small parts (`ST_Dump`, `ST_Subdivide`) for the spatial index. Outlines of a draft have 7 decimals; a hairline difference along a border only widens the set that is looked at. An API test compares the result with an assignment of all objects.
- Use case `BoundaryChanges` in `GEO/application`; no NestJS or SQL there or in the domain. Data ownership and module boundaries do not change.

### 5.2. Limits

Nothing is stored or cached. One `REPEATABLE READ READ ONLY` transaction, no `FOR UPDATE`, `jit` off. Its **own pool of one connection**: wait 1 s, statement 3 s, transaction 3.5 s (O-1), so the two connections of other admin requests stay free and a second preview at the same time gets 503. The open complaints are asked **beside** the transaction, never inside it, through the existing `HttpComplaints` (limit 2 s), so the answer fits the gateway's 5 s (the session read of the gateway comes before). The page sets `retry: false` for this query; `PANEL/session.ts` would otherwise repeat a 503 twice. Errors of memory, limits and shapes map to 503 as in the boundary store. A draft too costly to count cannot be published by 12c-3c.

### 5.3. Contract, data, permissions

- `api.yaml` 0.27.0 to 0.28.0, only additions: the read of 4.7 with schema `BoundaryChanges` (`version`, `base`, `releaseId`; `moved` and `outside` with `total`, `groups`, at most 100 `items` with `objectId`, `type`, `title`, `detail?`, district IDs, `bbox`; `emptiedDistrictIds`; `openComplaints?`, also per moved item) and `problems.newTotal`. Types generated; consumer and provider tests.
- `CITY_ADMIN_ROUTES`, permission matrix (platform admin only). `Cache-Control: no-store`.
- `tests/perf/speed`: the path joins `NOT_READS` (the speed system has no draft), and the exact list in `contract-list.spec.ts` with it. This adds an expected entry and weakens no check.
- **No migration**, no new service, database, dependency, role, event, key or internal contract. `complaint-service` is unchanged. Logs get no outlines, titles or answers of `complaint-service`.
- Deploy the server before the panel. Going back leaves no data behind.

### 5.4. Panel

A section component beside `boundary-lists.tsx`, its query keyed by city, version and `base`, `gcTime` 0, `retry: false`, no refetch on focus. Items use the existing `WantedPlace` with the rectangle of `bbox`. The outcome of a save lives in `BoundaryWorks` with its owner token until a page says it; `clear` removes it. One 30 s deadline covers each save, discard and open task.

### 5.5. Tests owed

- 12c-2c item 7: a unit test of the saving flag; the second part of that slice's AC-08 test made able to fail without the rule; a story for the byte limit with new points.
- 12c-3a item 6: `tests/api/src/kept-districts.spec.ts` AC-01 reads the warnings in `READY`.

### 5.6. Not proven by the allowed tests

Time, memory and query plan on Kyiv (unmeasured, not met), real OpenStreetMap shapes, the real map picture, true races, agreement with a publication that does not exist yet (12c-3c proves it). The hand trial and timed run asked after 12c-3c include one preview of Kyiv.

### 5.7. Risk coverage

| Risk | Where |
|---|---|
| G-1 | 4.1, 5.1; AC-02, AC-03 |
| G-2 | 4.5, 5.2; AC-07 |
| G-3 | 4.3; AC-04, AC-05, AC-07 |
| G-4, G-5 | 5.2; AC-NFR-02, AC-07 |
| G-6 | 4.2, 5.2; AC-05 |
| G-7 | 4.7, 5.3; AC-08 |
| G-8, G-9 | 4.6; AC-09 |
| G-10 | 4.2; AC-01, AC-06, AC-NFR-01 |
| G-11 | 4.6, 5.5; AC-10 (backlog 7 is tests only, no criterion) |
| G-12 | 4.5, 5.3; AC-07 |

No risk is left out. Left unproven: the Kyiv time of NFR 1 and G-4 (5.6); real parallel load of G-5 is covered by limits and a unit test only.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Performance | Kyiv-sized city (10 districts, about 133,000 shown objects): a draft that touches up to 5,000 objects answers within 2 s; hard limit 3 s a statement, then 503; always within the gateway's 5 s. The Kyiv target is not testable here (5.6). NFR-04 (95% of reads under 500 ms) is not claimed for this read | AC-NFR-02 |
| Security | Platform admin only, server-checked; totals only about complaints | AC-08 |
| Accessibility, languages | WCAG 2.2 AA, no axe A or AA violation, 360 px, `en` and `uk` | AC-NFR-01 |

## 7. Open items (choices for the owner)

**Decided 2027-01-02:** the owner approved the 12 criteria, O-1 to O-5 as recommended, the ADM-11 sentence and the texts of section 8.

| ID | Question | Recommendation | Consequence |
|---|---|---|---|
| O-1 | How slow may the count be? A trial with about 51,000 moved objects took 2.1 s for the assignment alone; admin statements stop at 2 s | Count in the request, 3 s, own connection; no background job | A very large redraw may end "could not be counted" every time, and then cannot be published in 12c-3c. It is then split into smaller publications, or a job is added after the timed run |
| O-2 | "New ones are listed", but the list holds the 100 largest only | Choose new ones first, then by area; add `newTotal` | Changes an accepted rule of 12c-1 and the text `problems.largest`, only above 100 places. More than 100 new places are counted but not all listed |
| O-3 | When is an object "in no district"? | As the import: only when it intersects no district | A house almost wholly in a gap is moved or stays, and does not prevent publishing |
| O-4 | Order "by name" | By the Ukrainian name in both languages | In `en` the list is not in English alphabetical order |
| O-5 | Time limit of a save, discard or open (backlog item 2) | 30 s | A slower upload is reported as unanswered, and is found as stored at the next comparison |

## 8. New texts of the documents and the interface

Applied by the build after approval. `SLICES.md`: status at acceptance. `PROJECT-SPECIFICATION.md` by `ba-spec-update`.

### 8.1. Documents

**`REQUIREMENTS.md`, ADM-11**, at the end:

> The preview also shows what prevents publishing: an object that would be in no district, a district that would be left without buildings, and overlaps and gaps that have not been checked. Other overlaps and gaps do not prevent it; new ones are listed and are confirmed before publishing.

**`ARCHITECTURE.md`**, geo data, after drafts: "What a draft would change is computed when asked and not stored, by the same assignment rule as the city import; publishing uses the same statement."

### 8.2. Interface texts (`admin.boundary.*`)

| Key | `en` | `uk` |
|---|---|---|
| `changes.title` | What publishing would change | Що змінить публікація |
| `changes.notIncluded` | Your unsaved changes are not included. | Ваші незбережені зміни не враховано. |
| `changes.loading` | Counting the objects that change district… | Рахуємо об’єкти, які змінять район… |
| `changes.failed` | The changes could not be counted. Publishing is possible only after they are counted. | Не вдалося порахувати зміни. Опублікувати можна лише після того, як їх буде пораховано. |
| `changes.again` | Count again | Порахувати ще раз |
| `changes.moved` | Objects that change district: {{count}} | Об’єктів, які змінять район: {{count}} |
| `changes.none` | No object changes district. | Жоден об’єкт не змінить район. |
| `changes.pair` | From: {{from}}. To: {{to}}. | Зараз: {{from}}. Буде: {{to}}. |
| `changes.numbers` | Buildings: {{buildings}}, street sections: {{streets}}, areas: {{areas}} | Будівлі: {{buildings}}, ділянки вулиць: {{streets}}, території: {{areas}} |
| `changes.first` | The first {{shown}} of {{total}} by name are shown. | Показано перші за назвою: {{shown}} з {{total}}. |
| `changes.itemComplaints` | Open complaints: {{count}} | Відкритих звернень: {{count}} |
| `changes.complaints` | Open complaints on objects that change district: {{count}}. They keep their district and unit. | Відкритих звернень про об’єкти, які змінять район: {{count}}. Вони збережуть свій район і підрозділ. |
| `changes.uncounted` | Open complaints could not be counted. | Не вдалося порахувати відкриті звернення. |
| `changes.tryAgain` | Try again | Спробувати ще раз |
| `changes.prevents` | What prevents publishing | Що заважає публікації |
| `changes.outside` | Objects that would be in no district: {{count}}. Change the borders so that each of them is in a district. | Об’єктів, які не потраплять у жоден район: {{count}}. Змініть межі так, щоб кожен із них був у районі. |
| `changes.outsideFrom` | Now in: {{district}}. | Зараз: {{district}}. |
| `changes.emptied` | {{district}}: the district would have no buildings left. | {{district}}: у районі не залишиться будівель. |
| `changes.unchecked` | Overlaps and gaps were not checked. Publishing is possible only after the check. | Накладання та розриви не перевірено. Опублікувати можна лише після перевірки. |
| `changes.ready` | Nothing prevents publishing this draft. | Ніщо не заважає опублікувати цю чернетку. |
| `changes.newProblems` | New overlaps and gaps: {{count}}. They do not prevent publishing, but you will be asked to confirm them. In the list they are not marked "already on the published map". | Нових накладань і розривів: {{count}}. Вони не заважають публікації, але їх треба буде підтвердити. У списку вони не мають позначки «уже є на опублікованій мапі». |
| `problems.largest` (changed) | {{shown}} of {{total}} are shown: new ones first, then the largest. | Показано {{shown}} з {{total}}: спочатку нові, потім найбільші. |
| `edit.noAnswer` (new) | No answer came. The draft may or may not have been saved. Your changes are kept. | Відповіді немає. Чернетку, можливо, збережено, а можливо, ні. Ваші зміни не втрачено. |
| `discard.noAnswer` (new) | No answer came. The draft may or may not have been discarded. | Відповіді немає. Чернетку, можливо, відкинуто, а можливо, ні. |
| `edit.joinText` (`uk` changed) | unchanged | Точка переміститься на {{metres}} м, на точку, яку мають: {{districts}}. Після збереження це буде одна точка. |
| `edit.distanceNear` (new) | less than 1 m from the previous point | менше 1 м від попередньої точки |

`edit.distanceNear` replaces "0 m" for a distance under 0.5 m. The join dialog never says less than 1 m.

### 8.3. Help, article `district-boundaries` (DOC-05)

In "Changing points", remove "A point cannot be put onto another one." (`uk`: «Точку не можна поставити на іншу.») and, after the sentence about joining and "one point", add: "Moving a point onto another one is refused: use joining." / «Просто перемістити точку на іншу не можна: для цього є з’єднання.»

In "Overlaps and gaps", replace the sentence about more than 100 entries with: "Of more than 100 entries, 100 are shown: the new ones first, then the largest." / «Якщо записів понад 100, показано 100: спочатку нові, потім найбільші.»

New section after "Overlaps and gaps":

> **What publishing would change**
>
> With a saved draft the page counts the objects that would belong to another district: by district and type, and the first 100 by name. An object goes to the district that holds the larger part of it; one wholly in two districts stays where it is. Open complaints on these objects keep their district and unit. Unsaved changes are not counted, and the numbers do not change by themselves: choose **Count again**.
>
> A draft cannot be published while an object would be in no district, while a district would have no buildings left, or while overlaps and gaps are not checked. Other overlaps and gaps do not prevent it.
>
> After a move, two objects of one district can have the same name until the next map update.

> **Що змінить публікація**
>
> Для збереженої чернетки сторінка рахує об’єкти, які перейдуть до іншого району: за районами й типами, а також перші 100 за назвою. Об’єкт належить району, у якому його більша частина; об’єкт, що повністю лежить у двох районах, залишається в тому, де був. Відкриті звернення про ці об’єкти зберігають свій район і підрозділ. Незбережені зміни не враховуються, а числа не оновлюються самі: виберіть **Порахувати ще раз**.
>
> Чернетку не можна опублікувати, поки якийсь об’єкт не потрапляє в жоден район, поки в якомусь районі не залишиться будівель або поки накладання та розриви не перевірено. Інші накладання та розриви не заважають.
>
> Після перенесення два об’єкти одного району можуть мати однакову назву до наступного оновлення мапи.

## 9. As built

- **Equal numbers are new numbers.** "Count again" often gives the same answer. Without a setting of its own the page would have kept the old object, and the mark on the map would have come back. The query of the changes shares nothing between answers.
- **After a discard without an answer the page finds out by itself.** The changes are asked for again when the controls are free. If the draft is gone, the server refuses with 409, the page reads the draft once more and shows that there is none, below `discard.noAnswer`.
- **A save refused after its page was left** is not compared or sent again by that page. The page that is open next reads the draft, and says "not saved" only if the work is still unsaved and nothing else stands in its way.
- **The same person who signs in again** while a save is refused with 409 now gets that answer too. Before, the left page sent the work a second time by itself.
- The pool of the preview adds one connection: 126 of the 200 of PostgreSQL.
- The saving, opening and discarding sequences are in `boundary-tasks.ts`, outside React.
- The path of the changes joins the lists of the speed system and of the check that nobody goes around the gateway.
- **Not proven:** see 5.6. A slow count is proven by unit tests only (limits and the refusal), not on the running system.
