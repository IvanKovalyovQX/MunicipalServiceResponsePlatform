# Risk: stage3-disabled-city, slice 12a-2 (2027-01-01)

Basis: `reviews/reconcile.stage3-disabled-city.md` (E-01 to E-10), both BA reports, targeted code reading. `spec.md` did not exist. Nothing was run.

**Tier: critical.** No role gets a new right and there is no migration, but the slice adds three service credentials, a new internal route in `geo-service` with a new kind of caller, and widens which internal `catalog-service` data `complaint-service` may read and show to staff. The repository instructions put changes of authentication and permission rules in the critical lane. The approval must name the three credentials (ask-first). Keep both gates separate.

## 1. Risk labels

| Label | Evidence |
|---|---|
| `auth` | `geo-service/src/api/access.ts` knows only `AllowStaff` and `AllowEveryone`; it needs named callers with one token each (E-09). `GET /staff/complaints/units` grows (E-03). The catalog structure route admits `analytics` only |
| `data-integrity` | `savePublishedCities` (`postgres-complaint-store.ts`) sets `published = true` for every city it is given, and feeds whether public pages are open. No migration |
| `external-input` | Three services parse a new payload; an unchecked or failed answer must not be saved as fact |
| `ui` | Mark "(disabled)", city choice, filters, approval and role forms (E-01 to E-04) |
| `public-contract` | `internal.yaml`, additive `CityRef` and unit-filter fields in `api.yaml`, three new required settings, deployment order |

Not marked: `pii` (city names and zones only), `money`, `perf` (a few cities, existing pools and caches).

## 2. Specialist passes

Owner's rule: unit, contract, API and Storybook tests only. Each pass is a reading of code and tests. No browser, attack run or load run.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | Internal route refuses no token, a wrong one and another caller's or the gateway's; not routed by the gateway; default refusal kept; tokens distinct, required at start, not logged; city of the filter lists taken from the session except for a platform admin; public lists, forms and transfer unchanged |
| performance | no | none | Time limits of the new calls are a code review item |
| accessibility | yes | ui | Mark is text inside the accessible name of options and headings; reason for unavailable "Approve"/"Save" is announced and tied to the control; long marked names at 360 px; Storybook a11y with no opt-out |

## 3. NFR criteria needed

1. **Access.** The internal city list answers only the three named callers (401 otherwise, 404 through the gateway). The filter lists answer staff for their own city only (a platform admin for any), 401 without a session. Guests and residents still get no disabled city, district, category or map, and transfer and new complaints stay refused.
2. **Failure is not "no city".** When the internal list answers 404, an error, an invalid body or nothing, no service drops a remembered name, zone or `published` value; with nothing remembered, statistics say "temporarily unavailable" (E-07), never 404.
3. **Accessible state.** The mark, the choice and the blocked forms work by keyboard and screen reader, in `uk` and `en`, at 360 px, with stories passing the a11y check.

## 4. Gaps that need a criterion or a specification decision

| ID | Severity | Gap |
|---|---|---|
| G-1 | major | **`published` is not "disabled".** E-09 returns `published` = enabled and with a map release, so an enabled city without a map would be marked "(disabled)" and have role saving blocked. The mark (E-01, E-04) needs the enabled state as its own field in the internal answer and in `CityRef`, or a decision that both cases look the same. `GET /admin/cities` and `me.city` must mean the same by the mark |
| G-2 | major | **Sync must write the flag.** Criterion: after a sync that includes a disabled city, its public complaint pages stay closed and its zone is updated; a city absent from the list is unpublished, as now. Passing the new list to today's `savePublishedCities` would open them |
| G-3 | major | **Two readers in `identity-service`.** `city()` for decisions stays on the public list and today deletes the display entry on "not found" (`geo-directory.ts`). Criterion: after a refused role save in a disabled city, `/staff/me` still gives name and mark, also in a freshly started service. Decisions must never accept the display entry |
| G-4 | major | **Upgrade order.** `readUpstream` maps 404 to null, so a new `identity-service` beside an old `geo-service` would remove every staff member's city. Covered by NFR 2; also in the README upgrade note |
| G-5 | major | **Filter lists.** State which categories and districts they hold (inactive ones too, or not), and that an executor, controller and portal admin of another city cannot ask for this one. State whether open cities use the same source, so there are not two behaviours. The complaint filter must then keep working when `catalog-service` is down as far as it does now (units 502/503 must not empty the other filters silently) |
| G-6 | major | **Forms.** E-04 needs: a portal admin is offered no other city; "Reject", block, unblock and 2FA reset stay; a platform admin can approve for an open city (E-06); the server still answers 400 |
| G-7 | minor | **Times.** Enable and disable reach the mark and the forms after up to 5 min while the server refuses or accepts at once; zone reaches statistics in 5 min and the date filter in 1 min. State them; no text says "immediately" |
| G-8 | minor | **Platform admin's list.** `GET /admin/cities` is asked only by a platform admin, all pages, under its own cache key (never the public `['cities']` of transfer and access requests), and counts as session activity (`usesSession` counts `/staff/` only) |

## 5. What stays unproven with the allowed tests

- The 5 minutes on a running stack: unit tests with a set clock only.
- The upgrade order and going back one version.
- The deployed values of the three tokens outside the test stack.
- The portal as a whole in a real browser (reload, saved address, focus, 360 px, screen reader); Storybook mocks the answers.
- The SQL that tells `published` from enabled, unless an API test has a city without a map release.

These go on the release page as not proven. API tests that disable or rename use their own city (`ownCity()`), never a seeded one.

## 6. Exploratory charters for the final human review

1. Explore a disabled city as controller, executor and portal admin with open and overdue complaints to discover pages that still show a dash, an empty filter or a false reason.
2. Explore disable and enable while a role form and an approval are open to discover blocked or offered saves that disagree with the server.
3. Explore the platform admin's statistics and complaint filter with saved addresses of a disabled city to discover a dropped choice or a blank city field.
4. Explore a zone change of a disabled city to a zone on another date with date filters and statistics to discover days that disagree.
5. Explore the resident and guest pages of the disabled city by saved address to discover anything newly public.
