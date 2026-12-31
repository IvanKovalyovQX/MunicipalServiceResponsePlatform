# MSRP Testing Strategy

## 1. Levels

| Level | What it checks | Tool | Location |
|---|---|---|---|
| Unit | Domain rules, calculations, hooks | Vitest | Next to the code, `*.spec.ts` |
| Contract | Compatibility of services and events | Pact | `test/contract` in the service or application |
| API | System behaviour through the gateway | Playwright Test (`request`) | `tests/api` |
| Storybook | Components, states, accessibility, appearance | Storybook, test-runner, axe | `packages/ui`, `apps/*` |

**Choosing a level:** test at the lowest level that can catch the defect. Do not repeat the same check at different levels.

Browser E2E tests are not part of the required set. Recommendation: add 2–3 scenarios for the main path, because these four levels do not fully cover the "map → form → portal" chain.

## 2. Unit

- The domain is tested without a database, network or NestJS.
- Time is passed through `Clock`. Real time and `sleep` are forbidden.
- Target for `domain/`: 90% branch coverage. There is no overall target for other code, to avoid tests written only for the percentage.
- Mutation testing (Stryker) runs weekly for transition and deadline rules.

### Status transitions

A parameterised test checks every combination, including the forbidden ones.

| From \ Action | take | release | transfer | reject | close | reopen |
|---|---|---|---|---|---|---|
| `OPEN` | `IN_PROGRESS` | ✗ | `OPEN` | `REJECTED` | ✗ | ✗ |
| `IN_PROGRESS` | ✗ | `OPEN` | `OPEN` | `REJECTED` | `CLOSED` | ✗ |
| `CLOSED` | ✗ | ✗ | ✗ | ✗ | ✗ | `OPEN` |
| `REJECTED` | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |

### Boundary values

| Rule | Points to check |
|---|---|
| 14-day deadline | 1 s before, exactly at the deadline (already overdue), 1 s after |
| 7-day reopening window | 1 s before the end stored at closing, exactly the end (still allowed), 1 s after; a setting changed after closing; a closing without a stored end |
| Description | 9, 10, 2000, 2001 characters |
| Photos | 0, 1, 5, 6 files; 10 MB and 10 MB + 1 byte |
| Video | 0, 1, 2 files; 100 MB and 100 MB + 1 byte |
| Complaints per day | The 10th is accepted, the 11th is refused |
| 20% threshold | 19.9%, 20% (no alert), 20.1% |
| Metrics | Zero denominator, month boundary, clock change |

## 3. Contract

### HTTP (consumer-driven)

| Consumer | Provider |
|---|---|
| `citizen-web`, `service-portal`, `admin-panel` | `api-gateway` |
| `api-gateway` | Every service it calls |
| `complaint-service` | `geo-service`, `catalog-service`, `media-service` |
| `identity-service` | `geo-service`, `catalog-service` |
| `catalog-service` | `geo-service`, `complaint-service` |
| `media-service` | `catalog-service` |
| `notification-service` | `identity-service`, `complaint-service`, `catalog-service` |
| `analytics-service` | `complaint-service`, `geo-service`, `catalog-service` |

### Events

- Every pair in the event table in [ARCHITECTURE.md](ARCHITECTURE.md#9-events) has a message pact.
- Event schemas are also checked for backward compatibility.

### Rules

- A consumer describes only the fields it uses.
- Contracts are stored in Pact Broker.
- `can-i-deploy` blocks an incompatible deployment.
- A contract test does not check business rules.

## 4. API

These tests run in a Docker Compose environment with real PostgreSQL, RabbitMQ and MinIO. Google and email are replaced with test doubles.

### Required scenarios

| ID | Scenario | Requirements |
|---|---|---|
| API-01 | Full path: submit → take → evidence → close → email with a link | LIF-01, LIF-03, LIF-05, NOT-02 |
| API-02 | Closing with no evidence, or with someone else's, an unprocessed or a corrupted file, is refused | LIF-05, LIF-06 |
| API-03 | Two executors take a complaint at the same time; only one succeeds | LIF-04 |
| API-04 | Resubmitting with the same `Idempotency-Key` does not create a duplicate | CMP-09 |
| API-05 | Public responses contain no author data, and no text before moderation | PRV-01, PRV-02 |
| API-06 | An executor cannot see or change another unit's complaints | ROLE-02 |
| API-07 | A controller cannot change a complaint | ROLE-01 |
| API-08 | An overdue complaint becomes a priority and moves up the queue | SLA-02, PRT-02 |
| API-09 | A transfer changes the unit and does not reset the deadline | LIF-08 |
| API-10 | Reopening starts a new deadline and keeps the old evidence | LIF-09, SLA-04 |
| API-11 | A complaint without a route goes to a separate queue | LIF-02 |
| API-12 | History order: resolved, then unresolved, newest first in each group | HIS-02, HIS-03 |
| API-13 | A boundary change does not alter the district of old complaints | ADM-04 |
| API-14 | A disabled category is unavailable; old complaints are preserved | ADM-07 |
| API-15 | A staff member without approval or 2FA gets no access | STF-02, STF-04 |
| API-16 | An email failure does not prevent closing; the email is sent later, once | NOT-07 |
| API-17 | Not an API test: the CSV, XLSX and PDF export is made in the staff portal. Unit and Storybook tests of `service-portal` prove that each file matches the page and holds no resident data; the access and content tests of the summary stay | ANL-06, ANL-07 |
| API-18 | A processed file contains no geotags | PRV-05 |
| API-19 | Subscribing to a complaint again does not create a duplicate | CMP-06 |
| API-20 | Deleting an account unlinks its complaints from the resident | PRV-07 |
| API-21 | The threshold email is sent once to each controller until the figure returns to normal | ANL-05, NOT-04 |
| API-22 | Nothing that the portal admin has not decided on is public; hidden text and files are in no public answer | PRV-02, PRV-04, PRV-06 |
| API-23 | A subscriber sees only status, category, dates and reason of a rejected complaint; a guest cannot tell it from an unknown one | HIS-07, PRV-01 |

Tests that change the catalog, such as API-14, use a city of their own (`tests/api/src/fixtures/own-city.ts`) and run in the project `catalog-sync`, after `api`: other tests compare the categories of the seeded cities.

### Permission matrix

A separate parameterised suite covers every role × every protected endpoint × own and other city or unit. The source is the role table in `REQUIREMENTS.md`. A new endpoint without a matrix entry breaks the build. Resident routes of a rejected complaint also have the target 'followed and rejected'.

### Rules

- Each test creates its own data through the API or factories and does not depend on run order.
- Asynchronous results are awaited with `expect.poll` and a timeout, without fixed pauses.
- Time is shifted with a test clock. This mechanism is not included in the production build.
- The API tests share one clock of `complaint-service`, so none of them moves it past a deadline: every active complaint would become a priority for good. API-08 moves `due_at` of its own complaint in the database, and the job of the stack runs every second.
- `analytics-service` has a clock of its own. Only `analytics-breakdown.spec.ts`, `analytics-alerts.spec.ts` and `analytics-statistics.spec.ts` move it, each in a project that nothing runs beside. After it is set back, what the service remembers of a city does not age, so a test changes the catalog of its city before the first reading. A city with active complaints is the exception: each check of the thresholds reads its structure again. In the API tests `analytics-service` checks the thresholds every 5 s, for the cities of all tests, so a test reads only the events of its own city and waits for them.
- Responses are validated against OpenAPI.

## 5. Storybook

Every component in `packages/ui` and every composite block in the applications has stories.

| Block | Required states |
|---|---|
| Object modal window | Loading, empty history, both complaint groups, error, guest |
| Complaint form | Empty, field errors, file upload, one failed file, similar complaints, submitting, success |
| Complaint card | All statuses, awaiting moderation, priority, reopened |
| Closing a complaint | No evidence (button disabled, reason visible), processing, ready, version conflict |
| Queue | Loading, empty, with priority complaints, unrouted |
| Moderation | Waiting list: loading, empty, processing. Decision: nothing chosen, processing, hiding evidence, somebody was faster |
| Dashboard | Data, no data, being prepared, incomplete, stale data, time unknown, error; threshold exceeded, thresholds unknown |
| Boundary editor | View, draft, self-intersection, gap between districts |

Checks:

- **Interaction:** `play` functions for forms and dialogs, including keyboard use. `pnpm test:storybook` plays every story once in Ukrainian and once in English, so a `play` takes the expected text from the language of the story.
- **Accessibility:** axe on every story; level A and AA violations block the merge. Automation does not find everything, so a manual screen reader check is required before release.
- **Appearance:** snapshots of a chosen set of about 40 pages and key states at 360 and 1280 px, in Ukrainian and English. `pnpm test:look` compares them with the committed pictures in `tests/look/pictures`; the list is `tests/look/src/stories.ts`. After an intended change of the look, run `pnpm test:look --update`, look at every changed picture and commit it with the change. The pictures count on macOS only; elsewhere the command ends with `LOOK: NOT RUN`.
- **Network:** mocked with MSW, without a real backend.

In snapshots, the map is replaced with a static background; otherwise the tests are unstable.

## 6. Test data

- A small fictional city: 2 districts, 20 buildings, 10 street segments, 3 areas. It is faster than Kyiv and does not change.
- For OSM import: a saved fragment of real Kyiv data, with checks on the number and validity of geometries.
- For analytics: a [reference dataset](../specs/stage2-facts/reference-dataset.md) with facts and metrics calculated by hand. The tests read it from this document: those of `analytics-service` and the API compare the answer of the server with it, and those of `service-portal` (`src/statistics/reference`) the page and the CSV, XLSX and PDF files. A change to it needs the owner.
- Real personal data is forbidden in tests.

## 7. CI

There is no CI now, by decision of the owner (2026-12-29). Until it exists, a person runs the blocking checks of this table locally before each hand-off, and the release page of the stage says what was run ([stage 1](../specs/stage1-close/release.md)).

| When | What runs | Blocking |
|---|---|:-:|
| Pull request | Linter, types, unit, contract, Storybook, API tests of affected services | Yes |
| Merge to `main` | All API tests, provider contract verification | Yes |
| Nightly | Full run, OSM import, dependency check | No, creates a task |
| Before release, and after a change of the look | `pnpm test:look` | Yes |
| Before release | `can-i-deploy`, load test for NFR-04, manual accessibility check | Yes |

The person who prepares a release runs `pnpm test:speed` by hand before each release, for NFR-04 (all reads) and NFR-05 (district maps), and records the result in [SPEED.md](SPEED.md). Only `SPEED: PASSED` counts: a run of one part does not. CI does not run it, because its result depends on the computer.

That person also runs `pnpm test:webkit` before each release, and it is run after changes to the map, sign-in or dialogs. It runs the browser journeys in WebKit; the nine tagged `@main` have to pass. `NOT RUN` is not a pass. CI and `pnpm test:e2e` use Chromium only.

A flaky test is quarantined with a task and an owner, and must be fixed within 5 working days. One automatic retry is allowed in CI, and every retry appears in the report.

## 8. Traceability

- The test title or annotation contains the requirement ID: `LIF-06: close without evidence returns 422`.
- CI builds a "requirement → tests" report.
- Requirements in the `LIF`, `SLA`, `PRV`, `ROLE` and `STF` groups must have an automated test before merge.

## 9. Release criteria

- All blocking checks have passed.
- There are no open Critical or High defects.
- All requirements of the stage are covered or have a recorded exception.
- Documentation is updated in both languages.
- Rollback and database migrations have been tested.
