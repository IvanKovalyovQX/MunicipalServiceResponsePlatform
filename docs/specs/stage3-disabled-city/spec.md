# Specification: stage3-disabled-city (slice 12a-2)

Stage 3, "The statistics and the staff portal keep working for a disabled city" (ANL-01, ADM-01). Base: commit `3cd195c`. Sources: `reviews/reconcile.stage3-disabled-city.md` (E-01 to E-10; it wins over both analyses), `reviews/ba-business.stage3-disabled-city.md`, `reviews/ba-technical.stage3-disabled-city.md`, [risk.md](risk.md) (tier critical, gaps G-1 to G-8), `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service`, `CAT` is `services/catalog-service`, `CS` is `services/complaint-service`, `AS` is `services/analytics-service`, `IDS` is `services/identity-service`, `GW` is `services/api-gateway`, `SP` is `apps/service-portal`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

The staff of a disabled city still have to finish its open complaints, and they and the platform admin still need its statistics. After this slice they see the city's name, that it is disabled, its time zone, filters and figures, also after a restart of `analytics-service`. Residents and guests learn nothing new.

## 2. Scope

**In scope:** statistics of a disabled city; name, mark and time zone in the staff portal; the platform admin's city choice in statistics and in the complaint filter; category, district and unit filters for staff; approval and role forms; the copy of time zones in `CS`; one internal route in `GEO` with three credentials; one internal route in `CAT`; texts, help, documents.

**Out of scope:**

- The default language and the text for residents when no city is enabled (12a-3); map import and new cities (12b).
- The card text "The object is no longer on the map" (E-10, backlog).
- File limits not shown to an executor who closes a complaint in a disabled city (the server checks them, as now); thresholds of a disabled city cannot be changed (D-05 of 12a-1).
- Public pages, `citizen-web`, the access request form, the transfer form and rule, roles and permissions, statuses, events, the outbox, `notification-service`, `media-service`, database migrations.

**Release:** 12a-1, 12a-2 and 12a-3 are released together.

## 3. Decisions

Answered by the human on 2027-01-01: "go with your recommendations for 12a-2".

| ID | Decision | Here |
|---|---|---|
| E-01 | Staff are told: the mark "(disabled)" beside the name; consequences in the help | 4.2, 4.7 |
| E-02 | Platform admin chooses a disabled city from the same list, marked, in statistics and the complaint filter, from `GET /admin/cities` | 4.3 |
| E-03 | Category and district filters work for staff only, by extending `GET /staff/complaints/units` | 4.4 |
| E-04 | Approval and role forms: "No role can be saved while the city is disabled"; saving unavailable | 4.5 |
| E-05 | A zone changed while disabled reaches the statistics and the staff date filter within about 5 minutes | 4.6 |
| E-06 | A platform admin may approve a request of a disabled city for another, open city, as the server does now; ADM-01 is made exact | 4.5, 9.1 |
| E-07 | `analytics-service` restarts while `geo-service` is down: "temporarily unavailable", as for an open city; the zone is not stored | 4.1 |
| E-08 | Exported files carry the plain city name | 4.1 |
| E-09 | Internal `GET /internal/cities` of `GEO`, one token per caller (analytics, identity, complaint): id, name, time zone, `published` | 5.2 (plus `enabled`, O-1) |
| E-10 | "The object is no longer on the map" goes to the backlog | 2 |

D-05 of 12a-1 ("disabled" is as already built) stays.

## 4. Functional behavior

### 4.1. Statistics (ANL-01)

| Who, in or for a disabled city | Result |
|---|---|
| Controller, portal admin of the city | 200 with figures, districts, departments and alerts, also after a restart of `AS` |
| Platform admin who chooses it | The same |
| Executor | 403 `FORBIDDEN`, as now |
| Platform admin, a city ID that does not exist | 404 `NOT_FOUND`, as now |
| `GEO` does not answer and `AS` has no zone yet | 503 `SERVICE_UNAVAILABLE`, never 404 (E-07) |

Exports work and name the city without the mark (E-08).

### 4.2. Name, mark and time zone in the portal (E-01)

The mark follows `enabled: false`, never `published: false`. An enabled city without a map is not marked and its forms are not blocked (O-1).

A disabled city is shown as "{name} (disabled)" in: the header, the first page, the city line of staff accounts and of access requests, the platform admin's city lists in statistics and in the complaint filter, and the city field of a role or approval form. The time of an access request is shown in the zone of the request's city, not of the browser; the browser's zone is used only while that zone is not known.

The portal takes name, state and zone of the signed-in person and of listed accounts and requests from `IDS`. `IDS` reads them from the internal list and keeps them up to 5 minutes. While `GEO` cannot be asked, the last known values stay; with none, the name is "—" without a mark, as now.

Decisions in `IDS` (role change, approval, access request) keep reading the public list and never accept the remembered display entry. A "not found" there no longer deletes the entry: it only makes the next display read the internal list again (O-2).

### 4.3. Platform admin's city choice (E-02)

In statistics and in the complaint filter the platform admin's list holds every city of `GET /admin/cities` (all pages), ordered by name in the current language, disabled ones marked. A saved address with `cityId` of a disabled city keeps the choice and shows the name. The list has its own cache key, never the public `['cities']` that transfer and access requests use, and asking for it counts as session activity. Loading and failure behave as the public list does now (loading state; error with "Try again").

Nobody else asks `GET /admin/cities`. The transfer form and the access request form keep the public list.

### 4.4. Filters (E-03)

`GET /staff/complaints/units` also returns the categories and districts by which the caller can filter.

| Item | Rule |
|---|---|
| Categories | Every category of the city that is not deleted, disabled ones included, with `enabled`, in the order of the public list |
| Districts | The districts of the city that are on the map (active), as the public list gives; inactive ones are not listed |
| Units | As now: an executor only their own, others all of the city, with `active` |
| City | From the session. Only a platform admin names `cityId`; from anyone else it is 400 `VALIDATION_FAILED`, as now |
| Guest, resident | 401 `UNAUTHENTICATED` |
| `CAT` not reached | 502 `UPSTREAM_UNAVAILABLE` for the whole answer, as for units now |

The portal uses this source for open and disabled cities alike (O-4): the filter fields, including "Unrouted", and the district names in the list. A failed read shows the existing error with "Try again" above the filters; the chosen values stay and show as "Name not available", and the list of complaints itself is not affected. The district name of a row falls back to the object's district, as now. The transfer form keeps the public lists.

### 4.5. Approval and role forms (E-04, E-06)

| Case | Form |
|---|---|
| Any guest | The access request form never offers a disabled city |
| Portal admin of a disabled city | The city choice holds only the own city, marked. No other city is offered |
| Platform admin, request or account whose city is disabled | The choice holds the open cities and, as the present value only, that city, marked (O-3) |
| Platform admin, any other request or account | Open cities only |
| A disabled city chosen, role with a city | Text "No role can be saved while the city is disabled."; "Approve" / "Save role" unavailable, described by the text; no unit checkboxes, no "Try again", its units are not read |
| Platform admin then chooses an open city | Saving available; units of that city as now (E-06) |
| Role "Platform admin" chosen | No city, saving available as now |

"Reject", block, unblock and the 2FA reset stay. The server rules are unchanged: a role in a disabled city is 400 `VALIDATION_FAILED` with `cityId` `INVALID`. Transfer stays refused (409 `NO_DEPARTMENT`, and the present text in the form).

### 4.6. Times

No text says "immediately" about the portal.

| Change | Reaches | Within about |
|---|---|---|
| Disable or enable | Public list, decisions of `IDS`, new complaints | at once (as now) |
| Disable or enable | Mark and forms of the portal | 5 minutes |
| New name | Every staff screen | 5 minutes |
| New time zone | Statistics, time of access requests | 5 minutes |
| New time zone | Date filter of staff | 1 minute (the promise of E-05 is 5) |

So for up to 5 minutes a form can offer a save that the server refuses (after disabling), or keep saving unavailable although the server would accept it (after enabling). A role change refused for the city makes the next read of that city fresh.

The `CS` sync writes, for every city of the internal list, its `published` value and present time zone; a city absent from the list becomes unpublished, as now. A disabled city stays unpublished: its public complaint pages stay closed.

### 4.7. Texts

New, both languages together:

| Use | `uk` | `en` |
|---|---|---|
| Name with the mark | {{name}} (вимкнене) | {{name}} (disabled) |
| Role and approval forms | Поки місто вимкнене, зберегти роль у ньому не можна. | No role can be saved while the city is disabled. |

Changed (texts of 12a-1, E-06):

| Use | `uk` | `en` |
|---|---|---|
| `admin.cityEdit`, disable text: the sentence on access requests | Запити на доступ у це місто можна лише відхилити або схвалити для іншого міста. | Access requests for this city can only be rejected or approved for another city. |
| Help "First steps", sentence on deadlines | Строки та листи авторам тривають, а запити на доступ можна лише відхилити або схвалити для іншого міста. | Deadlines and emails to authors go on, and access requests can only be rejected or approved for another city. |

Help sentences, no new article or help link:

| Article | `uk` | `en` |
|---|---|---|
| `statistics` | Статистика вимкненого міста зберігається. Адміністратор платформи знаходить його в списку міст із позначкою «(вимкнене)». У вивантажених файлах позначки немає. | A disabled city keeps its statistics. A platform administrator finds it in the list of cities, marked "(disabled)". Exported files do not carry the mark. |
| `complaints-view`, `complaints-executor`, `complaints-portal-admin` | Вимкнене місто позначене «(вимкнене)». Нових звернень воно не приймає, а відкриті треба завершити без переміщення. Фільтри працюють як і раніше. | A disabled city is marked "(disabled)". It takes no new complaints, and its open ones still have to be finished, without transfer. The filters work as before. |
| `staff-management` (replaces the bullet "While a city is switched off, no role can be saved...") | Поки місто вимкнене, зберегти роль у ньому не можна. Запит можна відхилити, а працівників блокувати, розблоковувати та скидати їм двоетапну перевірку. Адміністратор платформи може також схвалити запит для іншого, увімкненого міста. | While a city is disabled, no role can be saved in it. You can reject a request, block and unblock staff and reset their two-step verification. A platform administrator can also approve a request for another, enabled city. |

In the English help sentences about a city that already exist in `staff-management` (Inactive units) and `complaints-portal-admin` (followers, transfer), "switched off" becomes "disabled". The Ukrainian ones stay.

## 5. Technical design

### 5.1. Owners, order

`GEO` owns cities; no service reads its database. No new service, database, dependency, event, migration or connection pool (the sum stays 122). No role gets a new right. Order of work: contracts, domain tests, `GEO`, `CAT`, `CS`, `IDS`, `AS`, `SP`.

| Where | Change |
|---|---|
| `packages/contracts` | 5.2 |
| `GEO` | `GET /internal/cities`; guard with named service callers (as `AllowCaller` of `CAT`); the refusal of undeclared routes stays |
| `CAT` | `GET /internal/cities/{cityId}/filters` for caller `complaint` (existing token), also for an unpublished city |
| `CS` | Sync reads the internal list and saves `published` and `timezone` per city (the store must not set `published` true for every listed city); units answer gets categories and districts. New complaints keep the public list |
| `IDS` | Display from the internal list (name, `enabled`, zone); remember every city of one answer; decisions keep the public list (4.2). The internal read must treat 404 as a failure: the present `readUpstream` maps it to "no city" |
| `AS` | `HttpCities` reads the internal list; `CityZones` and `Summaries` keep their rules |
| `SP` | 4.2 to 4.5; `usesSession` counts `/admin/cities` |
| `GW` | No new route; `/internal` stays unrouted |
| `packages/i18n`, `docs/help` | 4.7 |
| `.env.example`, `tests/api/stack/env.ts`, `pnpm infra:up`, other starters | Three tokens |

### 5.2. API and contracts, all additive

**`internal.yaml` 0.10.0 to 0.11.0**

- `GET /internal/cities` (`GEO`), not paged: `{ "items": [{ "id", "name": {uk, en}, "timezone", "enabled", "published" }] }`, every city. `enabled`: not disabled. `published`: exactly on the public list (enabled and with a map release). 401 without the token of one of the three callers.
- `GET /internal/cities/{cityId}/filters` (`CAT`), caller `complaint`: `{ "categories": [{id, name, enabled}], "districts": [{id, name}] }`; 404 unknown city; 503 not ready, as the other internal reads.

**`api.yaml` 0.17.0 to 0.18.0**

- `StaffComplaintUnits`: optional `categories` (`{id, name, enabled}`) and `districts` (`{id, name}`); the server always sends both.
- `CityRef`: optional `enabled` (boolean) and `timezone` (string), sent whenever `IDS` knows the city. Used by `StaffMe`, staff accounts and access requests.

No new problem code, operation on the gateway, or permission matrix row.

**Pacts:** `analytics-service`, `identity-service` and `complaint-service` to `geo-service`; `complaint-service` to `catalog-service`; `service-portal` to `api-gateway` (units with lists, `CityRef`, `/admin/cities`); gateway to the services as for the changed answers.

### 5.3. Credentials

| Setting | Held by | Opens |
|---|---|---|
| `GEO_ANALYTICS_TOKEN` | `GEO`, `AS` | `GET /internal/cities` only |
| `GEO_IDENTITY_TOKEN` | `GEO`, `IDS` | the same |
| `GEO_COMPLAINT_TOKEN` | `GEO`, `CS` | the same |

Required at start, without a default; each differs from `GEO_GATEWAY_TOKEN`, from the other two and from the other tokens of the service that holds it; never logged. The gateway token does not open the internal route, and these do not open the admin routes. The human's approval of this specification covers these three credentials (an ask-first change to authentication).

### 5.4. Failure

For all three callers: a 404, another error status, an invalid body, a timeout or no connection is a failure. It never means "no such city": nothing remembered or stored is dropped or changed. A valid answer that does not list a city is the only "no city".

### 5.5. Upgrade and going back

- **Upgrade:** `pnpm infra:up` adds the three tokens to `.env`; then `GEO` first, then `CAT`, then `CS`, `IDS`, `AS`, then the portal. The `README.md` upgrade note says this order.
- **Going back:** reverse order: portal, `AS`/`IDS`/`CS`, `CAT`, `GEO` last. No migration. The gaps of 12a-1 return; rows that `CS` added for cities that are not published do no harm. The note of `ROLLBACK.md` from 12a-1 still applies.
- Older clients ignore the new optional fields.

### 5.6. Earlier locked criteria that are replaced

| Criterion | Replaced part |
|---|---|
| `stage2-city-statistics` AC-05 | "The public list" is replaced by the internal list of all cities. In (b), "the list has no such city" no longer covers a city that is only missing from the public list (disabled, or without a map): it answers 200, also after a start. 503 stays when there is no answer. The contract test of `analytics-service` to `geo-service` changes with it |
| `stage3-cities` AC-06 | The disable text of its spec 4.5: the sentence on access requests is that of 4.7 |
| `stage3-cities` AC-11 | The sentence "...access requests can only be rejected" is that of 4.7 |

No other locked criterion was found that changes. Their other parts stay valid.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | Internal routes answer only the named callers; staff see filter lists of their own city only; nothing new is public | AC-NFR-01 |
| Reliability | A failed answer drops or changes nothing; with nothing known, 503 and never 404 | AC-NFR-02 |
| Accessibility and languages (NFR-01 to NFR-03) | `uk` and `en`; 360 px without sideways scrolling; keyboard; no axe A or AA violation | AC-NFR-03 |

No performance target of its own. The new calls have time limits like the calls they replace; that is checked in code review.

## 7. Open items

Nothing is unsettled. 7.1 needs the human's confirmation with the approval.

### 7.1. Choices made here

| ID | Choice | Reason |
|---|---|---|
| O-1 | The internal answer and `CityRef` carry `enabled` apart from `published`; the mark and the blocked forms follow `enabled` | G-1. E-09 named `published` only |
| O-2 | A "not found" of a decision marks the remembered name stale instead of deleting it | The name survives a failed read, and the mark comes at once after a refused save |
| O-3 | A disabled city stands in a form only as the present city of that request or account (or as the portal admin's own city) | Without it the form could not show what it is about; it is never offered to anyone else |
| O-4 | Open and disabled cities take categories and districts from the staff answer. When `catalog-service` is down, the district filter is now unavailable too (today it comes from `geo-service`), with a visible error | One behaviour (G-5) |
| O-5 | Category list includes disabled ones, district list active ones only | As the public lists that the portal shows today |
| O-6 | A new `CAT` route instead of widening the units or structure route | `units` also answers `identity-service` and `notification-service`; `structure` belongs to `analytics-service` |
| O-7 | Exact texts of 4.7; the transfer text "...switched off." in the portal stays | Not given by the decisions; it is not part of this change |
| O-8 | A platform admin's list shows cities without a map too, unmarked; choosing one shows zeros and empty filters | `GET /admin/cities` lists them; no such city exists before 12b |
| O-9 | `GET /admin/cities` is unchanged; its `enabled` has the same meaning as `CityRef.enabled` | G-8 |

### 7.2. Not proven

Only unit, contract, API and Storybook tests; no integration test, browser journey, look or speed run.

| Point | What is shown | What is not verified |
|---|---|---|
| The 5 minutes of memory | Unit tests with a set clock | A running stack |
| Upgrade order, going back one version | Failure handling (unit) | The upgrade and going back themselves |
| Token values outside the test stack | Start-up checks (unit) | Deployed values |
| The portal in a real browser (reload, saved address, focus, 360 px, screen reader) | Storybook with mocked answers | A real browser |
| Approval by a platform admin for another city | Storybook; the server code is unchanged | Nothing further |

## 8. As built

Filled in at Stage 9 (spec sync).

## 9. New texts of the requirements and the architecture

To be applied by the build after approval; this specification edits neither file.

### 9.1. `REQUIREMENTS.md`

In ADM-01, the second paragraph becomes:

> A disabled city has no map and no public pages and accepts no new complaints. Authors still see their complaints. Staff finish the open ones and cannot transfer them; the staff portal shows the city's name marked as disabled and keeps its time zone and filters. Deadlines, overdue alerts and emails to authors go on. No role can be requested or saved there; a pending request can only be rejected or approved for another city. Its settings in the panel are closed. Enabling it brings back everything. The last enabled city can be disabled.

ANL-01 becomes:

> - **ANL-01.** Statistics are available by city, district and department, also for a disabled city to its staff and the platform admin.

### 9.2. `ARCHITECTURE.md`

- After "`geo-service` checks the service token and the session assertion of its admin routes...": "`GET /internal/cities` answers `analytics-service`, `identity-service` and `complaint-service`, each with its own token: every city with `id`, `name`, `timezone`, `enabled` and `published` (on the public list). The three keep what they know when it fails. Decisions about roles and new complaints use the public list."
- Data of `complaint-service`: "`city`: id, published, timezone, synced_at. A copy of the cities of `geo-service`, disabled ones too; `published` says that the city is on the public list".
- "Statistics of a city": "Its time zone comes from `GET /internal/cities` of `geo-service`, which lists disabled cities too, read again after five minutes; the last known one is kept, and none is guessed."
- Staff API table: "| GET | `/staff/complaints/units` | Units, categories and districts by which the caller can filter, also in a disabled city |".
- Internal reads: "`GET /internal/cities/{id}/filters` of `catalog-service` answers `complaint-service` only: the categories of a city and its districts on the map."
