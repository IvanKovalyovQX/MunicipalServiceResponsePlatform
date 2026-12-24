# Request: stage1-catalog (Stage 1, step 3)

The approved Stage 1 plan names step 3 "catalog-service". Steps 1 (sign-in) and 2 (objects on the map, search) are accepted and committed.

**Goal:** a `catalog-service` that owns categories, departments, units, routes and settings, as `ARCHITECTURE.md` describes, so that step 5 (complaints) can show categories, route a complaint and read its limits.

**Requirements concerned:** ADM-06, ADM-07, ADM-08 (settings of this stage: resolution deadline, reopening window, file and complaint limits, rejection reasons), LIF-01, LIF-02, LIF-07, SLA-05, CMP-02, CMP-03, CMP-10, section 7.3 (initial categories, assumption A9), ROLE-03, STF-01, STF-03, NFR-01, and invariant 9 of `app.md`.

**Known constraints**
- `identity-service` serves the units until this service exists. Unit IDs are permanent (decision D-02 of `stage1-sign-in`): staff roles refer to them.
- A service does not read another service's database. Events go only through the outbox.
- `complaint-service` has only its domain model (`src/domain`), including its settings type.

**Later steps, not in this one:** complaints (5), queue (6), emails and the 14-day rule (7), the admin panel screens and help articles (8). The overdue threshold (ANL-04) belongs to stage 2 and email templates to stage 3.
