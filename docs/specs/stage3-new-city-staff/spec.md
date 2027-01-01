# Specification: stage3-new-city-staff (slice 12b-2c)

Stage 3, "Staff can be given to a city before it is opened" (ADM-01, STF-01 to STF-03). Base: `main` at `3f3a99f` with slices 12b-2a and 12b-2b. Sources: `reviews/reconcile.stage3-new-city-staff.md` (decisions D-1 to D-7, which win over both analyses), `reviews/ba-business.stage3-new-city-staff.md`, `reviews/ba-technical.stage3-new-city-staff.md`, the [12b-2a](../stage3-new-city/spec.md) and [12b-2b](../stage3-new-city-catalog/spec.md) specifications, `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: critical (permission rules change).

`IDS` is `services/identity-service`, `CAT` is `services/catalog-service`, `GEO` is `services/geo-service`, `SP` is `apps/service-portal`. A **waiting** city has a published first map and was never opened. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin puts executors, controllers and a portal admin into a new city before residents come, so that the first complaint reaches people who can work on it. The staff can sign in and set up their access before the opening. Residents and anonymous callers learn nothing of the city.

## 2. Scope

**In scope:** approving a request with a waiting city and changing a role to it; who may do that before the opening; two internal reads for `identity-service`; the role forms, the city mark and the changed texts of the portal and panel; help and documents.

**Out of scope:**

| Not here | Where |
|---|---|
| A waiting city on the public access request form, or a request without a city | not built (D-1) |
| A portal admin of a waiting city giving or changing roles | not before the opening (D-2) |
| Counts of missing executors, routes and disabled categories in the opening dialog | 12b-2e (D-6) |
| A dialog that warns about moving a person out of a working city | help sentence only (D-7) |
| Unit, district, department or category names in filters and statistics of a waiting city | from the opening (D-4) |
| Keeping the map data of a panel city for a new application version | 12b-2d |
| Emails that tell staff of an opening | not requested |

## 3. Decisions

The human answered "agree" to all seven on 2027-01-01.

| ID | Decision | Here |
|---|---|---|
| D-01 | (D-1) Only the platform admin puts a person into a waiting city, by approving a request with that city or by a role change. The public form neither offers nor accepts it and answers as for an unknown city. Changes ADM-01 | 4.1, 4.2 |
| D-02 | (D-2) Before the opening only a platform admin gives or changes roles there, checked on the server; executor, controller and portal admin can all be given. After the opening everything works as in any open city | 4.1, 4.3 |
| D-03 | (D-3) From the first published map; executors once the units of the catalog exist | 4.1, 4.4 |
| D-04 | (D-4) `identity-service` alone may read the waiting cities and their units, with its present tokens. Everyone else gets what an unknown city gets, also structure and filters. Staff sign in, lists are empty, the city is marked "(not open yet)" | 4.5, 4.6 |
| D-05 | (D-5) A changed map and a disabled city follow the present rules. A city that was opened and then disabled is not waiting | 4.7 |
| D-06 | (D-6) No counts in the opening dialog, only its text. Counts are slice 12b-2e | 4.10 |
| D-07 | (D-7) One sentence in the help about moving a person from a working city. No dialog | 4.11 |

## 4. Functional behavior

### 4.1. Putting a person into a waiting city

- Two actions, both only for a platform admin: approving a pending access request with `cityId` of the waiting city (the request was made for an open city), and `PUT /staff/accounts/{id}/role` with that city.
- Roles: `EXECUTOR` (with one or more active units of that city), `CONTROLLER`, `PORTAL_ADMIN`. A platform admin has no city, as now.
- Everything else is as for an open city: account, email with the link (it names no city, works 72 hours, and "Forgot your password?" replaces it), audit row, events, revision. A person has one city: moving an executor out of a working city returns their complaints in progress to the queue at once (STF-06).
- A city without a published map is refused as now: 400 `VALIDATION_FAILED`, `cityId` `INVALID`.

### 4.2. The public access request form

- `POST /staff/access-requests` checks the city against the public list only, for all four roles. For a waiting city the status, code and field errors are exactly those for an unknown city, also when the units in the request are real units of the waiting city. Nothing is stored and no email is sent.
- The form lists the public cities only, as now. Public `categories`, `units`, `limits`, `rejection-reasons` and `districts` of a waiting city answer 404, and the public city list does not hold it.
- A person who will work there asks for an open city, and the platform admin changes the city while approving. Consequences, accepted with D-01: at least one city has to be open; an executor ticks units of that other city; its portal admin sees an executor's or controller's request and can decide it first, as for any request of that city.

### 4.3. Who may do what before the opening (server checks, ROLE-02)

| Action on staff of the waiting city | Platform admin | Portal admin of that city |
|---|---|---|
| List its staff accounts | all | executors and controllers only (present rule) |
| Block, unblock, reset two-step verification | yes | executors and controllers only (present rule) |
| Give or change a role or units, also for a person who already has one there | **yes** | **no: 403 `FORBIDDEN`**, nothing saved (new) |
| Approve a request into the city | yes | no: 403 `FORBIDDEN`. No pending request can exist for the city, so its list is empty |
| Move a person to another city, manage a portal admin, change their own account | as now | no, as now |

A portal admin of another city gets 403 before any city is looked up, as now. An executor and a controller manage nobody, as now. Nothing is widened. **From the moment the city is on the public list** its portal admin has every right of a portal admin of an open city.

### 4.4. From when, and the minute before the units exist

- From the publication of the first map, controllers and portal admins can be given at once.
- The units appear when `catalog-service` has read the city, within `CATALOG_SYNC_SECONDS` (60; DF-02: at most 2 minutes). Until then the role form of an executor shows `unitsNotReady` with "Try again", and saving an executor is unavailable. Through the API such a save gets 400 `unitIds` `INVALID` and nothing is saved.

### 4.5. Who reads what

"404" is the present answer for an unknown city.

| Read, for a waiting city that the catalog has read | `identity-service` | Every other caller |
|---|---|---|
| `GET /internal/prepared-cities` (`GEO`) | **200** (new) | `catalog-service` 200 as now; all others 401 |
| `GET /internal/cities/{id}/units` (`CAT`) | **200, `active` as in an open city** (new) | `complaint-service`, `notification-service`: 404 |
| `structure`, `filters`, `file-limits`, `submission-rules` | 401, as now | their callers: 404 |
| Public `categories`, `units`, `limits`, `rejection-reasons` | | 404 |
| Admin pages of the catalog | | platform admin 200, as in 12b-2b |

For `identity-service` a unit is active when its district is active, its department is not deleted and the city is published or waiting. Open and disabled cities answer every caller as now.

### 4.6. What staff of a waiting city see

| Place | Shown |
|---|---|
| Sign-in, two-step verification, profile, language | As for an open city |
| City name: header, home, staff cards, requests, city fields, filters, statistics | "{name} (not open yet)", not "(disabled)" |
| Units on staff cards, requests and the profile | Their names; active or inactive as in 4.5 |
| Complaint lists, "Unrouted", moderation | Empty |
| Complaint filters (`GET /staff/complaints/units`) | 200 with three empty lists: no units, districts or categories |
| Statistics | 200, zeros. No district and department fields or tables; the present texts "Districts and departments are temporarily unavailable." with "Try again" and "Overdue thresholds are temporarily unavailable. …". Export works as with those texts on screen |
| Statistics with a district or department typed into the address | 503, present behaviour. The page offers no such field |
| Emails | None about this city, except the account emails |

Nothing fails: no page ends in an error screen because the city waits. Statistics and filters have names from the opening (analytics may need up to 30 seconds more).

The mark comes from `CityRef.awaitsOpening` (own city, cards, requests) or `AdminCity.awaitsOpening` (city choices of a platform admin). `CityRef` values are remembered up to 5 minutes, so the mark can stay that long after the opening. If `identity-service` cannot read the waiting cities for a screen, the field is absent, the city reads "(disabled)" until the next reading, and the request does not fail.

### 4.7. Map changes, opening, disabling

- A second publication before the opening (D-05): the catalog follows as in 12b-2b. A unit of a vanished district becomes inactive; its executors keep it, and it cannot be given to anyone else. A unit of a new district can be given once the catalog has read it. A save made before the catalog has read the change can still give a unit that then becomes inactive, as in an open city. Publishing twice adds no city and no unit a second time.
- Opening changes no role, unit or account.
- **Around the opening:** the server accepts a role in the city before, during and after the minute in which the catalog does not yet count it open (for `identity-service` the units stay active throughout). One exception: if the city is opened between the two readings of a single save (public list, then waiting list), that save gets 400 `cityId` and succeeds when repeated. No lock is added.
- A city that was opened and then disabled is not waiting: no role can be saved there, for any role and approver, and it reads "(disabled)".

### 4.8. Failures during a save

A save is a role change or an approval. The checks happen before the transaction, so a failure saves nothing: no account, role, audit row, email or event; a request stays pending.

| What fails | Answer |
|---|---|
| Reading the public city list of `GEO` | 502 `UPSTREAM_UNAVAILABLE`, as now |
| Reading the waiting cities, asked only when the city is not public: unreachable, timeout of 3 s, redirect, any status but 200 (404 too), wrong shape | 502 `UPSTREAM_UNAVAILABLE`. Never "unknown city". Saves for open cities do not ask and are not affected; the public form never asks |
| Reading the units of `CAT` (executor only, DF-09) | 502 `UPSTREAM_UNAVAILABLE`, as now |

All readings of one save together end within 4 seconds, before the gateway gives up after 5: an admin is never told that a save failed which then succeeds because the readings were slow (G-5).

The portal shows the present text `problem.temporary` ("The service is temporarily unavailable. Try again a little later.") and keeps what was typed.

### 4.9. The role forms of the portal

- Platform admin, "Change role" and the review of a request: the city field offers the public cities and, from `GET /admin/cities` (all pages), every city that is not enabled, has `awaitsOpening` and `hasMap`, marked "(not open yet)". A city on the public list is open, whatever another answer says. A disabled city stays offered only as the present value, as now.
- While that admin list cannot be loaded, the field offers the public cities and the person's present city, and `waitingCitiesUnknown` with "Try again" stands under it.
- Units of a waiting city: `GET /admin/cities/{id}/units` and `/departments` (all pages). The form offers the units of active districts, each named "{department}, {district}" in the reader's language, and the person's own inactive units as now. While the catalog answers 404: `unitsNotReady` with "Try again". Other failures: the present `unitsUnknown`.
- Units of an open city: the public route, as now. A form opened fresh in the minute after an opening can therefore show the present "units could not be loaded" until the catalog counts the city open (O-3).
- Portal admin whose city has `awaitsOpening` and is not on the public list: "Change role" and the review show `noRoleWaiting` instead of units; "Save changes" and "Approve" are unavailable; "Reject", block, unblock and reset work. Once the city is on the public list the forms work as in any open city.
- The waiting cities are kept apart from the public city list that the access request page reads, so they cannot appear there (G-8).
- The forms of the access request page do not change.

### 4.10. Texts

Both languages together, in `packages/i18n`. The four `admin.*` rows replace texts of 12b-2b 4.7; the four `portal.*` rows are new. All other texts stay.

| Use (key) | `uk` | `en` |
|---|---|---|
| `admin.newCity.openText` | {{city}}: мешканці одразу побачать місто, а приблизно за хвилину зможуть надсилати звернення. Спочатку перевірте категорії, маршрути, налаштування та працівників міста: кожному підрозділу, який отримує звернення, потрібні виконавці. Доки в підрозділу немає виконавців, над його зверненнями ніхто в місті не працює, а строки тривають. Звернення, надіслане в першу хвилину, може з’явитися на своїй сторінці з затримкою. | {{city}}: residents will see the city at once and can send complaints within about a minute. Check its categories, routes, settings and staff first: every unit that gets complaints needs executors. Until a unit has executors, nobody in the city works on its complaints, while their deadlines run. A complaint sent in the first minute can take a moment to appear on its page. |
| `admin.newCity.opened` | Місто відкрито: {{city}}. Перевірте в порталі працівників, чи кожен підрозділ має виконавців. | City opened: {{city}}. Check in the staff portal that every unit has executors. |
| `admin.newCity.pageNotice` | Місто ще не відкрите: мешканці його не бачать. Працівників до його підрозділів уже можна призначати в порталі працівників. | The city is not open yet: residents do not see it. Staff can already be given to its units in the staff portal. |
| `admin.departments.addedNotOpen` | Службу додано: {{name}}. Її підрозділи ще не мають виконавців. Призначте їх у порталі працівників. | Department added: {{name}}. Its units have no executors yet. Give them executors in the staff portal. |
| `portal.city.awaitsOpening` | {{name}} (ще не відкрите) | {{name}} (not open yet) |
| `portal.city.noRoleWaiting` | Доки місто не відкрите, призначати та змінювати ролі в ньому може лише адміністратор платформи. | Until the city is opened, only a platform administrator can give and change roles there. |
| `portal.field.unitsNotReady` | Підрозділи цього міста ще не готові. Спробуйте за хвилину. | The units of this city are not ready yet. Try again in a minute. |
| `portal.field.waitingCitiesUnknown` | Не вдалося завантажити ще не відкриті міста. | Cities that are not open yet could not be loaded. |

### 4.11. Help (DOC-05)

Both languages. Help checks that compare these articles with earlier approved texts apply these changes on top; no other expectation is removed. No `see` changes. Names in bold are interface texts.

**`new-city`.** In "Check the city" / "Перевірте місто" the last sentence ("Staff cannot be given to the city yet." / "Призначити працівників у місто ще не можна.") is removed. A new section follows it.

- en, "## Give staff": "A platform administrator can give staff to the city once its first map is published. The city is not in the access request form, so ask new people to send a request for a city that is open; an executor chooses any unit there. On **Access requests** choose this city, the role and the units before you approve. Do it soon: the portal administrator of the city they chose also sees an executor's or a controller's request and can decide it first. For a person who already has access, use **Change role** on **Staff**. The units are ready within about 2 minutes of the first map. Until the city is opened, only a platform administrator can give and change roles there. Give executors to every unit that gets complaints."
- uk, "## Призначте працівників": "Адміністратор платформи може призначати працівників у місто після публікації його першої мапи. Цього міста немає у формі запиту на доступ, тому попросіть нових людей надіслати запит для відкритого міста; виконавець обирає там будь-який підрозділ. На сторінці **Запити на доступ** перед схваленням оберіть це місто, роль і підрозділи. Не зволікайте: адміністратор порталу обраного ними міста теж бачить запит виконавця чи контролера й може вирішити його першим. Тому, хто вже має доступ, змініть роль кнопкою **Змінити роль** на сторінці **Працівники**. Підрозділи готові приблизно за 2 хвилини після першої мапи. Доки місто не відкрите, призначати та змінювати ролі в ньому може лише адміністратор платформи. Призначте виконавців кожному підрозділу, який отримує звернення."

The sections "Open the city" and "After the opening" become:

- en, "## Open the city": "Check the city first: it can be opened also with a missing route, without an enabled category or with a unit without executors. On **Cities** choose **Open** beside the city and confirm. Residents see the city at once and can send complaints within about a minute."
- en, "## After the opening": "Staff keep their roles, and a portal administrator of the city can now manage its executors and controllers. The mark "(not open yet)" disappears within 5 minutes. Check that every unit has executors, as described in "First steps in the admin panel"."
- uk, "## Відкрийте місто": "Спочатку перевірте місто: його можна відкрити і з відсутнім маршрутом, і без жодної ввімкненої категорії, і з підрозділом без виконавців. На сторінці **Міста** натисніть **Відкрити** біля міста та підтвердьте. Мешканці одразу побачать місто, а приблизно за хвилину зможуть надсилати звернення."
- uk, "## Після відкриття": "Працівники зберігають свої ролі, а адміністратор порталу міста відтепер може керувати його виконавцями та контролерами. Позначка «(ще не відкрите)» зникає протягом 5 хвилин. Перевірте, чи кожен підрозділ має виконавців, як описано в статті «Перші кроки в панелі адміністратора»."

**`panel-first-steps`**, the sentence "A new city is different: …" / "З новим містом інакше: …" becomes:

- en: "A new city is different: once its first map is published, its pages work and staff can be given to it before it is opened, so follow these steps before you open it. Until then only a platform administrator can give roles there, see "Adding a city"."
- uk: "З новим містом інакше: після публікації першої мапи його сторінки працюють і працівників можна призначати ще до відкриття, тому пройдіть ці кроки, перш ніж його відкрити. До відкриття ролі в ньому призначає лише адміністратор платформи, див. статтю «Додавання міста»."

**`departments`**, the paragraph "In a city that is not open yet, …" / "У місті, яке ще не відкрите, …" becomes:

- en: "In a city that is not open yet, only a platform administrator can give units to executors, and the city is not in the access request form."
- uk: "У місті, яке ще не відкрите, призначати підрозділи виконавцям може лише адміністратор платформи, а у формі запиту на доступ цього міста немає."

**`map-update`**, the last sentence under "After publishing" / "Після публікації" becomes:

- en: "In a city that is not open yet, new districts get units and routes within about a minute, and a platform administrator can give people to these units before the opening."
- uk: "У місті, яке ще не відкрите, нові райони отримують підрозділи та маршрути приблизно за хвилину, а адміністратор платформи може призначити людей у ці підрозділи ще до відкриття."

**`staff-management`.** A new section before "Inactive units" / "Неактивні підрозділи". Its third point is the sentence of D-07.

en, "## A city that is not open yet":

- "Only a platform administrator can give and change roles there: by choosing the city while approving a request, or with **Change role**. The city needs a published map; an executor also needs its units, which are ready within about 2 minutes of the first map."
- "A portal administrator of such a city sees its executors and controllers, and can block and unblock them and reset their two-step verification, but cannot change their role or units until the city is opened."
- "A person has one city: whoever you move from a working city to a city that is not open yet leaves the present city at once and their complaints in progress return to the queue, so move them shortly before the opening."

uk, "## Місто, яке ще не відкрите":

- "Призначати та змінювати ролі в ньому може лише адміністратор платформи: обравши це місто під час схвалення запиту або кнопкою **Змінити роль**. Місто повинно мати опубліковану мапу; виконавцю потрібні ще й підрозділи, які готові приблизно за 2 хвилини після першої мапи."
- "Адміністратор порталу такого міста бачить його виконавців і контролерів, може блокувати та розблоковувати їх і скидати їм двоетапну перевірку, але не може змінювати їхню роль чи підрозділи, доки місто не відкрите."
- "У людини одне місто: той, кого ви переводите з міста, що працює, до ще не відкритого, одразу залишає теперішнє місто, а звернення, з якими він працював, повертаються в чергу, тому переводьте людей незадовго до відкриття."

In the same article, the last sentence of the point about a disabled city becomes:

- en: "A platform administrator can also approve a request for another city that is open, or for one that is not open yet and has a published map."
- uk: "Адміністратор платформи може також схвалити запит для іншого міста: увімкненого або ще не відкритого, але з опублікованою мапою."

**`staff-access`**, after the paragraph about sending the form again, two new paragraphs:

- en: "A city that is not open yet is not in the list. If you will work there, choose a city from the list, and any unit if you are an executor, and tell your administrator: they choose your city when they approve the request."
- en: "You can sign in before your city is opened. It is marked "(not open yet)", and its lists of complaints are empty. Until the opening the filters offer no units, districts or categories, and the statistics show districts, departments and overdue thresholds as temporarily unavailable."
- uk: "Ще не відкритого міста немає у списку. Якщо ви працюватимете в ньому, оберіть місто зі списку, а виконавцю також будь-який підрозділ, і скажіть про це своєму адміністраторові: він обере ваше місто, коли схвалюватиме запит."
- uk: "Увійти можна ще до відкриття вашого міста. Воно позначене «(ще не відкрите)», а списки звернень порожні. До відкриття фільтри не пропонують підрозділів, районів і категорій, а статистика показує райони, служби та пороги прострочення як тимчасово недоступні."

## 5. Technical design

### 5.1. Decision (ADR, short)

`identity-service` asks `geo-service` for waiting cities (`GET /internal/prepared-cities`, `GEO_IDENTITY_TOKEN`) and `catalog-service` for their units (the present route, `CATALOG_IDENTITY_TOKEN`). Rejected: a new field on `GET /internal/cities` (a closed schema with three consumers); a query parameter on `units` (the caller must be checked anyway); a new units route for `identity` (an older catalog would answer 404 for every city, read as "no units"); a staff route that lists units for portal admins (not needed with D-02). No new service, route, token, setting, event, dependency or migration.

### 5.2. Changes by module

| Where | Change |
|---|---|
| `GEO` | `identity` is an allowed caller of `prepared-cities`; the comment in `domain/map.ts` about who knows a waiting city is corrected |
| `CAT` | The guard passes the matched caller to `GET internal/cities/{id}/units`. `identity` gets an audience that sees published, waiting and disabled cities and counts `active` as in 4.5. The other callers and the other four internal reads keep theirs |
| `IDS` directory | A read "is this city waiting" (timeout 3 s, redirects refused, the token never logged, failures as 4.8). For names on screens: a city that is not enabled is looked up in the same list, kept with the names for 5 minutes; only then is `awaitsOpening: true` set |
| `IDS` decisions | The public path (`create`) is unchanged and cannot accept a waiting city. `decide` and `changeRole`: public list first; if the city is not there and the approver is a platform admin, a waiting city is accepted; if the approver is the portal admin of that city and it is waiting, 403; otherwise 400 `cityId` as now. Inside the transaction a city accepted only as waiting still requires a platform admin |
| `SP` | 4.6, 4.9: city choices and units of the platform admin, marks (`enabled` false with `awaitsOpening` is not "disabled"), the block for a portal admin. The note at `queries.ts` "Never for a form of a role" no longer holds |
| `AP` | Texts only |
| `packages/i18n`, `docs/help` | 4.10, 4.11 |

`api-gateway`, `complaint-service`, `analytics-service`, `notification-service`, `media-service` and `citizen-web` are unchanged. No endpoint is new. The permission tests gain the cases of 4.3 for the two present routes.

### 5.3. Contracts

Update `packages/contracts` first. All changes are compatible.

- `api.yaml` 0.22.0 to 0.23.0: `CityRef` gets the optional boolean `awaitsOpening`, "True for a city that was added in the panel and never opened. Absent otherwise, or when it is not known".
- `internal.yaml` 0.13.0 to 0.14.0, descriptions only: `listPreparedCities` is called by `catalog-service` and `identity-service`; `listCityUnits` also answers `identity-service` for a waiting city, and 404 for the other callers.

### 5.4. Update, going back, backup

- **Update:** `geo-service`, then `catalog-service`, then `identity-service`, then the staff portal and admin panel. No migration, variable or token. A new `identity-service` with an old `geo-service` answers 502 to a save for a waiting or disabled city (instead of 400 for the disabled one) and shows no mark; open cities are not affected. With an old catalog, executors of a waiting city are refused with 400 `unitIds`.
- **Going back:** the reverse order. Saved roles stay, staff can sign in, and the roles work after the opening. Until then the older version refuses changes of them, marks the city "(disabled)" and shows their units as inactive without names.
- **Backup:** no new table or column; roles of a waiting city are ordinary rows of `identity-service`. `tools/backup` was not inspected; the developer checks that nothing in it assumes that a staff city is open.

### 5.5. Tests

Unit, contract, API and Storybook only.

- Unit: the three directory cases and their failures; `create` refusing a waiting city; approver against city state; the catalog audience and `active`; the mark.
- Contract: `identity-service` to `geo-service` for the waiting list; `identity-service` to `catalog-service` for a waiting city with active units. The provider test of `geo-service` for this route sends the token of the consumer under test.
- API: new cases for approval, role change, refusals and reads. Changed: `gateway-bypass.spec.ts` (the identity token now gets 200 on the waiting list) and `fixtures/hidden-city.ts` (the identity token gets 200 on `units`; the other four internal reads stay 404).
- Storybook: 4.9, 4.6 and the changed panel texts; the stories of the disabled city stay green.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security | Only `identity-service` gains two reads; only a platform admin saves a role in a waiting city; the public form answers identically for waiting and unknown | AC-02, AC-03, AC-04 |
| Reliability | A failed reading saves nothing; saves for open cities do not depend on the new read | AC-06 |
| Accessibility (NFR-02, NFR-03) | 360 px and 1280 px without sideways scrolling, keyboard only, no axe A or AA violation | AC-NFR-01 |

No new log content and no performance target: the new read happens only for a city that is not public.

## 7. Open items

The decisions do not settle these. The criteria are written with the recommendation.

| ID | Point for the human | Recommendation |
|---|---|---|
| O-1 | Answer to a portal admin of the waiting city who saves a role: 403 `FORBIDDEN` or 400 `cityId` (D-02 says only "checked on the server") | 403: it is a permission refusal. Used in 4.3 and AC-02 |
| O-2 | Statistics of a waiting city say "temporarily unavailable" with "Try again", which is misleading for up to as long as the city waits (D-04 says only that there are no names) | Keep the present texts now; a better text goes to the backlog |
| O-3 | In the minute after an opening, a freshly opened form of an executor can say that the units could not be loaded, although the server would accept the save | Accept; it is the present behaviour of the minute after an opening |

**Not proven** by the allowed tests: true races, the real one-minute interval, the update order, going back, backup and restore, a real second city, a screen reader.

## 8. As built

Built on 2027-01-01 as specified, with these points:

- **The reason under the city field.** The role forms read `GET /admin/cities` as soon as a platform admin opens "Staff" or "Access requests", not first when a form is opened, so the choice is complete at once.
- **The unit list of a waiting city skips a unit whose department is not in the answer of `/departments`.** The two are read apart, and a department can be deleted between them; such a unit is inactive by then.
- **Two present help checks follow the approved articles.** The article about a new city names three more interface texts in bold, and a search for "threshold" also finds the access article, which names the overdue thresholds.

Not proven: a failed, slow or invalid reading between the real services (units with stand-ins only), true races, the real one-minute interval and the five minutes of the mark, an approval by the portal admin of a waiting city from a real request (no such request can exist), the update order, going back to an older version, backup and restore, a real second city, a screen reader. Integration tests, browser journeys, look and speed runs were not run. The look picture of the access article (`help--staff-access`) is out of date.

## 9. New texts of the requirements and documents

Applied by the build after approval; this specification edits none of them.

### 9.1. `REQUIREMENTS.md`, ADM-01

In the paragraph "A platform admin adds a city …", the sentence "A new city is not open yet: residents do not see it, no role can be requested or saved there, and the panel shows it apart from a disabled city." becomes:

> A new city is not open yet: residents do not see it, and the panel shows it apart from a disabled city.

The last sentence, "Residents and other services see nothing of them until the city is opened, and opening keeps what was changed.", becomes:

> Residents see nothing of them until the city is opened, and of the other services only the one that manages staff reads its units. Opening keeps what was changed. Once its first map is published, a platform admin can also put staff into it, by approving an access request with that city or by changing a role; an executor gets units of it. Until the city is opened, only a platform admin gives or changes roles there, and the access request form neither offers nor accepts it: it answers as for an unknown city. Staff of such a city can sign in; they see no complaints, and the staff portal marks the city as not open yet.

STF-01 to STF-03 and the role table do not change. The paragraph about a disabled city does not change.

### 9.2. `SLICES.md`

The rows 12b-2c (`in progress` during the build, `done` at acceptance) and 12b-2e keep the text they have in the working tree.

### 9.3. `ARCHITECTURE.md`

In the paragraph "`GET /internal/cities` answers …", the last sentence becomes:

> Decisions about new complaints and requests for access use the public list. A platform admin's decision about a role also accepts a city that is waiting to be opened.

The paragraph "`GET /internal/prepared-cities` …" becomes:

> `GET /internal/prepared-cities` of `geo-service` answers `catalog-service` (`GEO_CATALOG_TOKEN`) and `identity-service` (`GEO_IDENTITY_TOKEN`): every city that has a map and is not open yet, with its active districts. `identity-service` asks it only about a city that is not public, and saves nothing when it fails.

In the paragraph "`catalog-service` learns cities …", the sentence "Only the routes of the platform admin serve a city that is not open; every other read answers as for an unknown city." becomes:

> A city that is not open yet is served by the routes of the platform admin, and its units also to `identity-service`; every other read answers as for an unknown city.

In the paragraph "`GET /internal/cities/{id}/structure` …", after "also answers `notification-service`." add:

> For a city that is not open yet, `units` answers `identity-service` only.

### 9.4. `README.md`

Root, paragraph "A new city is added on **Cities** …": "then **Open**." becomes "its staff in the staff portal, then **Open**." (the words before it stay).

Root, at the end of the paragraph "Local credentials are in `.env` …":

> For staff in a city that is not open yet, start `geo-service`, then `catalog-service`, then `identity-service`, then the staff portal and the admin panel; there is no new variable or migration.

### 9.5. `ROLLBACK.md`, section 6

A new point after the one about the catalog of a city that has a map and is not open:

> - Roles given in a city that is not open stay. Go back with the admin panel and staff portal first, then `identity-service`, then `catalog-service`, then `geo-service`. The older version lets these people sign in, refuses changes of their roles until the city is opened, marks the city "(disabled)" and shows their units as inactive without names.

`PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`.
