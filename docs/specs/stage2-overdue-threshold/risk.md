# Risk triage: stage2-overdue-threshold (11d)

2026-12-31. Base `50a94e2`. **Tier: Standard, confirmed.** A new setting under the existing platform admin role, an additive contract, no personal data, no money, no event.

The one near case is the migration of `catalog-service`. It adds a column that existing rows receive with its default; it rewrites, moves and deletes nothing that is stored. So the Critical condition "migrates existing data" is read as not met. **Raise to Critical** if the build updates or deletes existing rows in a migration, changes an existing constraint (also the `entity_type` check of the audit log), changes a staff role or the callers of an existing route, or changes a published event or an internal contract.

No test was run. Findings come from reading code and the reports.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | yes | One new admin write (`PUT /admin/units/{id}/overdue-threshold`), `PLATFORM_ADMIN` only; a new entry in `CATALOG_ADMIN_ROUTES` of the gateway. No rule changes |
| `pii` | no | A number, unit and district IDs and names. The audit entry holds the actor ID, as other entries do |
| `money` | no | Nothing of the kind |
| `data-integrity` | yes | New column by migration; lost-update rule between two admins; audit entry in the same transaction |
| `external-input` | yes | Two numbers in a request body; a typed value in a dialog |
| `perf` | no | The units read is paged and already joins `district` (`postgres-route-store.ts`); no new read, list or call |
| `ui` | yes | New page, sixth tab, dialog, help article (D-3) |
| `public-contract` | yes | `AdminUnit` gains required fields, one new operation. The only consumer is the admin panel, released with it |

## 2. Specialist passes

No pass runs integration tests, browser journeys or browser testers. Each works from the diff, the contract, and unit, contract, API and Storybook tests.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | yes, narrow | auth, external-input | See below |
| performance | no | none | No new query or unbounded list. Any speed run stays in 11h |
| accessibility | yes | ui | Code and Storybook only. See below |

**Security focus**

- The new operation is in `ADMIN_PATHS` of `gateway-bypass.spec.ts` (17 operations) and in the permission matrix: every role but the platform admin is refused, also without a signed assertion and with another service's token.
- The route has `AllowStaff('PLATFORM_ADMIN')`; the gateway forwards this method and path only; the unit ID must be a UUID before it becomes part of an upstream path.
- The global CSRF guard applies to the new `PUT`.
- A unit of a deleted department or an unpublished city is 404, checked inside the city lock. A unit of a hidden district stays editable.
- Refused with 400, never 500: a string, decimal, `null`, missing, 0, 100, negative or huge number, an unknown field, a body that is not an object. SQL takes parameters only.
- The actor comes from the assertion, never from the body.

**Accessibility focus**

- Every "Change" button has a name that says which department and district; up to about 50 look alike in Kyiv.
- The field has a label, the range as a hint, and an error tied to it; `%` is read with the value.
- Focus returns to a stated place after save, cancel and a unit that is gone; "saved" and "changed in the meantime" are announced.
- "Hidden district" is text, not colour or style.
- Six tabs: one line from 1024 px, wrapping without sideways scroll at 360 px and 320 px, `uk` first (`city-tabs.stories.tsx`).
- New stories cover 320 px, text spacing and forced colours.

## 3. Main risks and the cheap test that catches each

| ID | Risk | Cheap proof | Stays unproven |
|---|---|---|---|
| R-1 | **The migration is skipped on an existing database.** Drizzle applies an entry only if its `when` is above the last applied one. A wrong `when` in `_journal.json` still works on a new database, so the API tests stay green, and the units read fails after an upgrade. No test of the order was found | Unit: `when` of the journal rises strictly | A real upgrade (charter 1) |
| R-2 | **A unit without 20.** Two insert paths: synchronisation and adding a department | API: read after each. Both run on a migrated database | That units which existed before the migration get 20: review of the SQL (`NOT NULL DEFAULT 20`, no `UPDATE`) and charter 1 |
| R-3 | **Lost update.** The value is read outside the transaction, or the dialog sends the value of a later re-read instead of the one shown when it opened. The units query is shared with "Routes" and can be read again behind the dialog | Unit on the application class: stale is refused first, also when the wanted value is the present one. API: stale `seenPercent` gets 409 and changes nothing. Storybook: data changes while the dialog is open, the `seen` sent is the old one | Two truly simultaneous saves (the lock is shown by review only) |
| R-4 | **Audit missing, doubled or wrong**, or written outside the transaction | Unit with a fake store: one entry with old and new value, unit and district for a change; none for a same, stale or refused save | The stored row: the API suite does not read the audit log. Review |
| R-5 | **Page shows or sends something else than typed**: `20.5` or `2e1` accepted as 20, spaces, `%`, a value kept after a refusal, the wrong row changed among like names | Unit on the parsing rule; Storybook for each state, asserting the unit ID and both numbers sent | Behaviour in the real application |
| R-6 | **The range differs** between database, server, contract and page | Unit and API at 0, 1, 99, 100; contract `minimum`/`maximum`; database check. Keep one shared constant for the range, as `SETTING_RANGES` does | - |
| R-7 | **Regression of "Routes"**, which reads the same units with new required fields | Existing route stories and API tests, fixtures and pacts extended | - |
| R-8 | **New page is not a known address**: `paths.ts` lists them, a new sign-in would land on the first page | Unit of `toPanelPath` | Sign-in return in a browser |
| R-9 | **An admin believes alerts are sent**, if 11d is released without 11e | Help in `uk` and `en` says they are not sent yet; release note | Nothing enforces the joint release |

The integration helper `withoutReasonAdmin` (`upgrade-rows.spec.ts`) has to drop the new column too. It is type-checked only, and no other check would show that it was forgotten.

## 4. NFR criteria needed

- **N-1. Upgrade keeps everything.** On a database of the previous version the migration only adds: every existing unit has 20, no other stored value changes, a value outside 1 to 99 is refused by the database, and the migration is newer in the journal than all before it.
- **N-2. No silent overwrite, complete record (ADM-10).** A change that names a value no longer stored is refused and saves nothing. Each actual change writes exactly one audit entry in the same transaction; other requests write none.
- **N-3. Usable for a long list.** Each control is told apart by name from the others, the page works by keyboard, and has no sideways scroll at 320 px in `uk` and `en`.

**Record as "not in this slice"**

- No speed criterion or run for the write or the longer units read (11h).
- No bulk change, search or filter on the page (D-1).
- No screen to read the audit log (stage 3).
- Comparison with the share, the boundary 19.9 / 20 / 20.1, `threshold_state`, the value for `analytics-service` (11e).

**Not proven anywhere in this slice** (no integration tests, journeys or browser testers): the upgrade of an existing installation, restore of an older backup (expected: 20 everywhere), rollback to older code, simultaneous saves, the stored audit row, screen reader and layout in the real application.

## 5. Exploratory charters

For the human, by hand on the local stack.

1. Explore an installation upgraded from `50a94e2`, with units, routes and a deleted department already there, to discover a missing column, a unit without 20 or a "Routes" page that no longer loads.
2. Explore the new page in two windows of two admins, changing one unit in both and deleting its department meanwhile, to discover a silent overwrite, a misleading message or a dialog that cannot be left.
3. Explore the page of a city like Kyiv with about 50 units in Ukrainian, by keyboard and screen reader at 320 px and 200% zoom, to discover that one cannot tell which unit is being changed or loses the place after saving.
4. Explore values typed as a person would (`20%`, `20,5`, pasted spaces, full-width digits, Enter pressed twice) to discover a saved value that differs from what was meant.
5. Explore the help article and page texts as a new platform admin, in both languages, also from the staff portal's Help, to discover a promise of alerts or emails that do not exist yet.
