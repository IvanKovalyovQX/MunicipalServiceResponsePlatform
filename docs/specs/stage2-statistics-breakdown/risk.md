# Risk triage: stage2-statistics-breakdown (11c)

2026-12-31. Base `e5af790`. **Tier: Standard, confirmed.** No migration, no personal data, no money, no published event, additive contract, no change in who may read the figures.

The one near case is the new caller of `catalog-service` with its own credential (D-8). It adds a route and a `Caller` value in `catalog-service/src/api/access.ts`; approved by the human, and no existing route or role changes. So the Critical condition "rules of auth or permissions" is read as not met, and the security pass is mandatory. **Raise to Critical** if the build lets the new token open anything else, changes the callers of an existing route, the staff roles, `identity-service`, the schema or an event.

No test was run. Findings come from reading code and the reports.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | New internal read and `CATALOG_ANALYTICS_TOKEN` (D-8); filter IDs of another city must be refused |
| `pii` | no | District and department IDs and names, and totals. A unit with one executor shows that person's work, which controllers can already see |
| `money` | no | Nothing of the kind |
| `data-integrity` | yes | No schema change. Figures can be silently wrong: a different column per metric (S2-2), parts that must add up (D-3), remembered names (D-5) |
| `external-input` | yes | New query parameters for district and department, also in the page address; a new service answer to validate |
| `perf` | yes | Grouped statement over all facts of a city (`postgres-summary-store.ts`); lists with no upper bound; one more call with each cold read |
| `ui` | yes | Two filters, two tables, a note, inactive marks, a new unavailable state (D-1 to D-5) |
| `public-contract` | yes | `GET /staff/analytics/summary` grows; new required setting of `catalog-service` and `analytics-service` |

## 2. Specialist passes

No pass runs integration tests, browser journeys or browser testers.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes | auth, external-input | See below |
| performance | yes, narrow | perf | See below. No speed run: that stays in 11h |
| accessibility | yes | ui | Code and Storybook only. See below |

**Security focus**

- The new read admits only the new token. The gateway, identity, media and complaint tokens get 401 there, and the new token gets 401 on `units`, `file-limits`, `submission-rules` and the admin routes.
- The gateway opens no path to it. The token is in `gateway-bypass.spec.ts` and `log-scan.spec.ts`, never logged, sent only to `catalog-service`.
- Start is refused when tokens are equal: five in `catalog-service`, and the three of `analytics-service` (backlog S-3).
- The answer holds IDs, names and flags of one city only: no executor, no staff data. Each of its three lists is filtered by city.
- Filters: another city's ID is answered like an unknown one; malformed, repeated and odd values of "No department" give 400, never 500. A controller still gets 400 for `cityId`; an executor 403 also with filters.
- The remembered structure and any shared request in flight are keyed by city. `CityZones` shares one question for all cities; copying that would give one city another's names.
- The page's query key holds both filters, with account, city and period (`queries.ts`).

**Performance focus**

- Run the read-time API test with the 100,000 complaints spread over the 10 real units (today one unknown unit, so it would measure nothing), unfiltered and with both filters.
- One statement and one connection per request; grouping does not spill into a slow sort.
- `geo-service` and `catalog-service` are asked at the same time. A hanging or failing one is remembered for a short while (backlog M-3, P-2).
- An unknown unit causes at most one re-read a minute per city; simultaneous requests share it.

**Accessibility focus**

- Each table has a name; metric and row headers are tied to cells; 8 columns at 360 px and 320 px scroll inside a named region reachable by keyboard.
- Choosing by the name in a row removes that table: focus must go somewhere stated, and the change be announced.
- "Inactive" and "No department" are text, not colour or style; `uk` agrees in gender; two rows of one name can be told apart.
- Filters by keyboard, with a choice made by key (M-6); "unavailable", loading and `Try again` announced.
- The new stories opt into 320 px, text spacing and forced colours (backlog A-6).

## 3. Main risks and the cheap test that catches each

| ID | Risk | Cheap proof | Stays unproven |
|---|---|---|---|
| R-1 | **Wrong column for a metric or a filter** (first, rejection, closing or present district and unit). Figures look believable | API: every row of dataset 5.3 to 5.8 and of the new pairs and "No department", cities A and B | Cases outside the dataset. It has no unrouted complaint moved to another district: add one |
| R-2 | **Parts do not add up.** In `GROUPING SETS` a missing unit and the city total are both `NULL`; rounding units before adding to a department; a closing or rejection with no unit | API: sum of districts, and of departments with "No department", equals the city for each count. Unit: add then round | Large uneven data |
| R-3 | **Filter applied to city-wide values**: first day of the city, update time, the list of inactive ones (D-4 means any time, not the shown periods) | API: filtered read keeps `firstDay`; an inactive department with old complaints only is listed. Unit: listing rule | The second needs a deleted department in the API stack; feasibility not checked |
| R-4 | **False figures without names**: `catalog-service` down or not synced gives zero tables, everything under "No department", or city figures under a filter. An empty or 404 answer remembered as the structure | Unit: each failure with a fake reader and set clock. Contract: new pact and provider check | A real outage against a cold cache in a running system |
| R-5 | **Unit or district the catalog does not know** disappears from the sums. Not decided by D-1 to D-8: the analyses propose an "Unknown" row, or "Some data are missing" | Unit with a structure that lacks one unit; Storybook | Cannot be produced through the API. The spec must choose one |
| R-6 | **Page drops the wrong value.** It takes any 400 with a period as "future period" and removes it (`statistics-page.tsx`); a bad district would cost the period. A 503 must remove nothing | Unit on the rule taken out of the page; Storybook for each error field; unit of `toPortalPath` with four values | Sign-in return and reload in a real browser |
| R-7 | **Upgrade.** Without the new token `catalog-service` does not start: no categories, no submission. `pnpm dev` alone does not add the line | Unit: settings of both services, `env-file.spec.mjs`; `facts:rebuild` needs no new setting; README and release note | An existing installation upgraded by hand |
| R-8 | **The catalog SQL** hides inactive districts or deleted departments, or mixes cities | Contract provider verification with a state holding one of each and a second city (it uses a real database) | The pact proves shape and the states given, not all data |
| R-9 | **Old figures or names under a new choice** | Unit: query key. Storybook: switching filters and city; city change clears both filters | Timing of late answers in a real browser |

Contract tests prove shapes and parameters only. Storybook proves page states with stand-in data. Only the API tests prove the analytics SQL.

## 4. NFR criteria needed

The orchestrator should check that the AC have these three.

- **N-1. Read time (NFR-04).** With 100,000 complaints of one city over its real units, 95 of 100 reads of a year, 5 at a time, finish under 500 ms, both without a filter and with both.
- **N-2. Missing names (D-5).** When the structure cannot be read, an unfiltered read still answers with the city figures within the gateway's 5 s; a filtered one is an error with `Try again` and keeps the address. Never zeros for unavailable parts, never city figures under a filter. State how long last known names are fresh (proposed 5 minutes).
- **N-3. Nothing lost (ADM-04).** For every count, districts add up to the city, and departments with "No department" do too, including units the catalog does not know, in the way the spec chooses (R-5).

**Record as "not in this slice"**

- No paging or upper limit for the department and district lists: no requirement bounds them.
- No rate limit on reads that share 5 connections with the events (backlog S-1), and no index by city (P-1).
- No load mix or speed run with filters (11h).
- Names, marks and new units may be late by the freshness time; unit thresholds (11d) and export of the filtered view (11f, 11g) are not built.

**Not proven anywhere in this slice** (no integration tests, journeys or browser testers): real outages and a broker or database lost mid-request, upgrade of an existing installation, backup and restore with the new settings (helpers type-checked only), sign-in return, reload and back in a browser, layout and screen reader behaviour in the real application, a hidden district end to end unless the API stack can hide one.

## 5. Exploratory charters

For the human, by hand on the local stack.

1. Explore October 2025 to March 2026 with the staff complaint lists beside the page, filtering by one department and district, to discover figures a controller would read as wrong although they follow S2-2 (Resolved above Submitted, a past month that grows, a note that fails to explain it).
2. Explore admin panel changes (delete a department with open complaints, reuse its name, rename, add a unit and send a complaint to it) with `/statistics` open, to discover rows that vanish, two that cannot be told apart, or late names that mislead.
3. Explore the page with `catalog-service` stopped before and after `analytics-service` starts, then started again, with a filter in the address, to discover city figures under a filter, a lost choice or a page that does not recover.
4. Explore an installation upgraded from `e5af790`, with and without the new line in `.env`, to discover what residents and staff see when a service does not start.
5. Explore both tables at 360 px and 200% zoom in Ukrainian with a screen reader, choosing by row and by filter, to discover lost focus or a value whose metric and row can no longer be told.
