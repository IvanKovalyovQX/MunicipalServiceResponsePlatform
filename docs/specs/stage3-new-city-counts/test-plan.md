# Test plan: stage3-new-city-counts (slice 12b-2e)

Base: `main` at `df2c3ea`. Inputs: `spec.md`, `acceptance-criteria.md` (10, locked), `risk.md` (standard). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test, no browser tester, no CI.** E2E budget 0. Nothing was run for this plan. The code is being written at the same time, so new file and function names may differ.

`AP` = `apps/admin-panel/src`. Every new title starts with `stage3-new-city-counts AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets.

## 1. Layer map

Where a row names two layers, each proves a different behaviour.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Units without executors, N of M | unit | A pure rule | new `AP/opening-readiness.spec.ts` | automated |
| AC-02 | Missing routes, disabled categories | unit | A pure rule | same | automated |
| AC-03 | Checking, then all three lines at once, `uk` and `en` | storybook | What the dialog shows | new `AP/opening-readiness.stories.tsx` | automated |
| AC-04 | No category enabled | unit; storybook | The state is decided without the staff list; the line replaces three | both | automated |
| AC-05 | Opening works in every state and is unchanged | storybook | Dialog behaviour | new stories; `AP/new-city.stories.tsx` | automated |
| AC-06 | Failures, 10 s limit, one request | unit; storybook | Limit and requests need a controlled clock; the states are shown | both | automated |
| AC-07 | Every opening reads again, all pages, nothing kept | unit; storybook | Paging and the result are code; reopening is page behaviour | `AP/api.spec.ts`, readiness spec; new stories | automated |
| AC-08 | A platform admin reads both for a waiting city; the panel's contract | api; contract | Real permissions and data; the shape of a new client call | `tests/api/src/new-city-staff.spec.ts`; `apps/admin-panel/test/contract/consumer.spec.ts` | automated |
| AC-09 | Texts, help, the note on "Routes" | unit; storybook | Text checks; the page shows the note | `packages/i18n/src/complaint-texts.spec.ts`, `scripts/help.spec.mjs`; `AP/routing.stories.tsx` | automated |
| AC-NFR-01 | axe, 360 and 1280 px, keyboard, live region, focus | storybook | They run there | new stories | automated |

**Placement rules applied:** the counting rule, the state choice, the limit and the reading are unit; what the admin sees and does is Storybook; only permissions and real data go to API.

## 2. Tests

Titles are after `stage3-new-city-counts`.

### Unit

The developer keeps the reading a function without React (spec 5): it takes the API and an abort signal and returns state and figures. Without that, AC-06 and AC-07 have no unit layer.

| # | File | Title | Content |
|---|---|---|---|
| 1 | `AP/opening-readiness.spec.ts` | `AC-01 ADM-01 D-02: units that get complaints and have no executor` | The example answers, written once as a fixture with an inactive U4, the hidden H3 and the disabled C3: 1 of 2. Table: executor added to U2 (also `twoFactorEnabled` false, state `UNCHECKED`, no name); one person with U1 and U2; second executor of U1; `BLOCKED`, controller and portal admin never count; no shown district, and every route of C1 and C2 missing: 0 of 0 |
| 2 | same | `AC-02 ADM-06 D-02: missing routes as on "Routes", and disabled categories` | 1 and 1 of 3, and the first equals `countMissing` of the same answer; nothing missing or disabled: 0 and 0 of 2 |
| 3 | same | `AC-04 (the choice of state) D-04: no category enabled does not wait for staff` | All disabled, and `[]`, with the staff read answering, rejecting and never settling: no category, no figure, the function has already resolved |
| 4 | same | `AC-06 (the reading only) ADM-01 D-03: a failed or late reading is never a number` | Routing 404, 503, 502, network: all unknown, at once, with staff still pending. Staff rejects: missing routes, categories, units unknown, no M or N. Fake timers: at 9999 ms still pending, at 10 000 ms the signal is aborted; with routing answered the result is units unknown, without it all unknown; a later resolve changes nothing. Each method called once; no unhandled rejection from a staff read that fails after a routing failure |
| 5 | same | `AC-07 (the result only) D-05: figures only, and nothing is kept` | The serialised result holds no name, email or account ID; a second call reads both again and gives the new figures; an abort from outside reaches both reads |
| 6 | `AP/api.spec.ts` | `AC-07 AC-06 (the client only) D-05: every page of the staff list` | Two pages by `nextCursor`, the executor on the second; `signal` passed to both; a 503 on page two rejects the whole list, and `fetch` was called twice, so no repeat |
| 7 | `packages/i18n/src/complaint-texts.spec.ts` | `AC-09 (the texts only) NFR-01` | The rows `ready.*` of spec 4.6 join the `stage3-new-city` group (`admin.newCity`); the row `admin.routes.executors` replaces "Note on executors" in `ROUTE_TEXTS`. **The spec table is key, uk, en; the groups expect key, en, uk: swap.** No `uk` or `en` text says the panel does not know about executors |
| 8 | `scripts/help.spec.mjs` | `AC-09 (the help only) DOC-05` | Both languages: "Open the city" of `new-city` and the one sentence of `routes` word for word from spec 4.7; old sentences absent; the rest of both articles as approved before. The present exact check of `new-city.md` gets this change on top |

### Contract

One interaction in `consumer.spec.ts`, own title `AC-08 (the contract only) ADM-01: the staff list for the opening dialog`: `GET /staff/accounts` with the session cookie, answer with only `items[].role`, `status`, `units[].id` and `nextCursor`, run through `api.listStaffAccounts()`. Regenerates `pacts/admin-panel-api-gateway.json`; the gateway provider test verifies it against `identity-stub.ts`, which already answers the path (check that its account has a unit, else the `units[].id` matcher fails). No OpenAPI change.

### API

`new-city-staff.spec.ts` already proves **part** of AC-08: for W, not opened, an executor's account has role `EXECUTOR`, `city.awaitsOpening` and the given unit ID (tests "AC-01" and "AC-05" of 12b-2c, read by `root`). Not proven: the `routing-rules` read of W there, that the unit is one a route leads to, and `status: ACTIVE`.

Extend that file, no new project. One new test just before `stage3-new-city-staff AC-07`, which opens W and first gives the executor other units, so the change here does not disturb it:

`stage3-new-city-counts AC-08 ADM-01 D-05: a platform admin reads the routes and the staff of a city that waits`. `listAll` of `/admin/cities/{W}/routing-rules` by `admin`; take the ID of an active unit on a rule; `give` it to the executor; `listAll` of `/staff/accounts` by `admin`: the account has `role: 'EXECUTOR'`, `status: 'ACTIVE'` and that ID in `units`; W is still `awaitsOpening`. `listAll` fails on any status but 200.

### Storybook

New `AP/opening-readiness.stories.tsx`, `uk` and `en`, on `CitiesPage` with `fakeCities`, which gets `listRouting` and `listStaffAccounts` (the example answers, invented people). Figures and the new sentences are written out in the story for at least one state per language, not only taken from `t()`.

| Story | Criteria | Asserts |
|---|---|---|
| `Checking` then released; `NothingMissing` | AC-03, NFR-01 | Before release: title, `openText`, heading, checking, both buttons. Release routing first: still only checking. Then staff: the three lines; in the other story all with 0. No unit or person name. The `status` node is the same element before and after; focus has not moved |
| `NoCategory` (staff fails or never answers) | AC-04 | The one line, no figure |
| `RoutingFails` (404, 503, 502) | AC-06 | `ready.unknown` only, no digit in the region, no "Try again", no `alert` role |
| `UnitsUnknown` | AC-06 | Missing routes, `ready.unitsUnknown`, categories |
| `OpenInEveryState` (five states) | AC-05 | One `changeCity` with `enabled: true` and the version seen; message; dialog gone; signals of held reads aborted; call counts of both reads unchanged; a release afterwards announces nothing |
| `RefusedKeepsLines` (503) | AC-05 | The alert and the lines stay; reads not repeated |
| `EnableReadsNothing` | AC-05 | "Enable" and "Disable" call neither read |
| `Reopened` (cancel, then Escape) | AC-07 | Each opening calls both again; a held read of the first is aborted and its late answer shows nothing; only checking until the new answers; new figures |
| `LongName` for each of the five states | AC-NFR-01 | 80 characters, 360 and 1280 px, no sideways scrolling, "Cancel" and "Open city" by Tab, axe without opt-out |
| `FocusStays` | AC-NFR-01 | Tab to "Cancel", release: "Cancel" still holds the focus |

## 3. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `new-city.stories.tsx`, `Open` | "asks for nothing new" becomes: exactly `listRouting` for this city and `listStaffAccounts`, once each, and no write before confirming | Spec 3 replaces D-06 of 12b-2c; the assertion is replaced, not removed |
| `cities-story-kit.tsx` | Two fakes | Additive |
| `routing.stories.tsx` | None expected: it uses the key | The new note is shown |
| `complaint-texts.spec.ts`, `help.spec.mjs` | Units 7, 8 | The approved text is replaced; no other expectation goes |
| `consumer.spec.ts`, the pact | One interaction | Additive |

Any other red test is a finding.

## 4. Deliberate breaks

Each once by hand, seen red, reverted.

| AC | Break | Must turn red |
|---|---|---|
| AC-01 | A `BLOCKED` executor counts | unit 1 |
| AC-01 | M counts routes, not different units | unit 1 |
| AC-01, 02 | Hidden districts or disabled categories are not filtered out | units 1, 2 |
| AC-03 | Each line is shown as its read arrives | `Checking` |
| AC-04 | The staff list is awaited before "no category" | unit 3; `NoCategory` |
| AC-05 | "Open city" is disabled while checking | `OpenInEveryState` |
| AC-05 | No abort on unmount | `OpenInEveryState`, `Reopened` |
| AC-06 | A failed staff read becomes `[]` | unit 4; `UnitsUnknown` |
| AC-06 | No 10 s limit; a second attempt | unit 4 (unit 6 for a repeat in the client) |
| AC-07 | The client reads the first page only | unit 6 |
| AC-07 | The result is cached between openings | `Reopened` |
| AC-08 | The client sends the read to another path | contract |
| AC-08 | The executor is blocked in the API test before the read | the API test (`status`) |
| AC-09 | Old note left in `en` | unit 7 |
| AC-NFR-01 | The `status` region is mounted with the result | `Checking` |

## 5. Regression scope

- Stories that open the dialog: `new-city.stories.tsx` (`Open`, `OpenDismissed`, `OpenRefusedNoMap`, `OpenBusy`, `LongNamesNew`). Other users of `CitiesPage`: `cities`, `city-dialogs`, `city-language`, `prepared-city` stories.
- `routing.stories.tsx` for the note.
- Other confirmations: `confirm-dialog.tsx` gets an optional prop. Their stories (disable a city and the other confirmations of the panel) stay unchanged and green, so run all admin-panel stories.
- `AP/route-state.spec.ts`, `AP/api.spec.ts`; all text checks of `@msrp/i18n`; all help checks and `packages/ui` help articles and search.
- Contracts: consumer (admin-panel) and provider (api-gateway). `api.yaml`, `internal.yaml` and the permission matrix are unchanged; a diff in them is a finding.

```bash
pnpm turbo run test:unit --filter=admin-panel --filter=@msrp/i18n --filter=@msrp/ui
node --test scripts/*.spec.mjs
pnpm lint && pnpm typecheck
pnpm test:contract
pnpm test:storybook
# pnpm infra:up, pnpm dev stopped, caffeinate -u -i -s
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=new-city-staff --no-deps --workers=1 root.setup new-city-staff
```

The full `pnpm test:api` is not planned: no service changes. Name as not run: it, and `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Data and environment:** stories and unit tests use fakes; the API test uses the local disposable stack and the data that `new-city-staff` makes and removes itself. No new credential, setting or stub. **Specialist passes** (`risk.md` 2), by reading: security, accessibility.

## 6. What stays unproven

| What | Why |
|---|---|
| Real duration with many staff, a really slow or dead service behind the gateway, the limit in a real browser | Speed runs and browser tests are out |
| "Nothing of either reading stays" in the running panel (query cache, memory) | Unit 5 holds the result only; that the reads bypass the cache is checked by the security pass |
| A session that ends during the reading leading to sign-in (spec 4.4) | Story fakes bypass the client; no criterion asks for it. The client calls `onSessionEnded` on its own, by reading |
| What a screen reader says | Stories hold the region and its identity only |
| A button moving under a finger (spec 4.5 height) | No look run |
| Units or districts of a map published moments before; a change between reading and confirming | Accepted lag (risk G-10, D-07) |
| The figures agreeing with the server for one city | API proves the two answers, unit proves the rule; no allowed test joins them in the page |

## 7. SPEC-ISSUE

One, in AC-05: "when the opening is refused, its message and the lines of the dialog both stay". Today a refusal for `VERSION_CONFLICT`, 404 or "no map" closes the dialog and shows the message on the list (`AP/cities.tsx`, `change`), and the spec keeps that ("the same messages"). The sentence can hold only for refusals shown inside the dialog (503 busy and other failures). The plan tests it with 503; `OpenRefusedNoMap` keeps holding the closing case. For the human; the locked file is not touched.

## 8. Counts

- Primary layer per criterion (10), the first named in the table: unit 6 (AC-01, 02, 04, 06, 07, 09), storybook 3 (AC-03, 05, NFR-01), api 1 (AC-08); contract is the second layer of AC-08; integration, e2e, acceptance-only 0.
- New, about: 8 unit entries (1 new spec file), 1 pact interaction, 1 API test in a present file, 10 story groups in 1 new file.
- Acceptance check: `ui` 0, `automated` 10 (owner's rule: no browser testers).
- **E2E budget: 0.** Nothing for the Playwright agents.
