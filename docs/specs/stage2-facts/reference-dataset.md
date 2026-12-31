# Reference dataset: analytics

Part of `stage2-facts` (slice 11a-1). The human approves it together with [acceptance-criteria.md](acceptance-criteria.md). Slices 11b to 11h reuse it. All data is invented.

11a-1 tests the facts (sections 3 and 4). No code calculates the metrics yet; 11b to 11h test the figures of section 5 and later.

## Summary for the owner

One invented city (Kyiv time) with two districts, North and South, and three departments: Roads, Lighting and Parks. Parks never gets a complaint. 26 complaints of this city and 1 of a second city. "Now" is **30 March 2026, 15:00 in Kyiv**.

Things you can check without any technical knowledge:

| Story | What it must give |
|---|---|
| C03 was submitted at 00:00 on 1 January 2025 and closed exactly 14 days later, at the deadline | Counted in 2025, not 2024. Closed, but **late** |
| C02 was submitted at 23:59:59 on 31 December 2024 and rejected on 2 January 2025 | Submitted in 2024, rejected in 2025 |
| C04 was closed by Roads (North) on 30 September, reopened in October, moved to Lighting (South), closed again | Two closings. Q3: Roads North, reopened later. Q4: Lighting South |
| C07 was closed twice in December | December counts 2 closings for this one complaint, 1 of them reopened |
| C08 was closed on 31 December, reopened and then rejected in January | December: 1 closed (reopened later). January: 1 rejected |
| C09 had no department and was rejected | Counts for the city and North, for no department |
| C10 had no department, was sent to Lighting two months later and closed | Submitted counts for Lighting, in November 2025 |
| C14 was submitted in Lighting, moved twice, became overdue, moved to Roads | Submitted: Lighting. Overdue now: Roads |
| C19 was overdue and then rejected | Not in "overdue now" |

The city in short (every figure is worked out in section 5):

| Period | Submitted | Closed | Rejected | Closed on time | Reopened later |
|---|---|---|---|---|---|
| January 2026 | 3 | 3 | 1 of 4 | 1 of 3 | 0 of 3 |
| December 2025 (before it) | 3 | 3 | 1 of 4 | 3 of 3 | 2 of 3 |
| Q4 2025 | 6 | 5 | 2 of 7 | 5 of 5 | 2 of 5 |
| Q3 2025 (before it) | 1 | 1 | 0 of 1 | 0 of 1 | 1 of 1 |
| Year 2025 | 10 | 9 | 3 of 12 | 7 of 9 | 3 of 9 |
| Year 2024 (before it) | 2 | 1 | 0 of 1 | 1 of 1 | 0 of 1 |

Overdue now: **3 of 10** active complaints (North 2 of 4, South 1 of 6, Roads 1 of 5, Lighting 1 of 4).

## 1. Fixed data

Now: `2026-03-30T12:00:00Z`. Kyiv is UTC+2 in winter and UTC+3 in summer. Summer time in the data: 30 March to 26 October 2025, and from 29 March 2026.

| Code | What | ID |
|---|---|---|
| City A | `Europe/Kyiv` | `a0000000-0000-4000-8000-00000000000a` |
| City B | `Europe/London` | `a0000000-0000-4000-8000-00000000000b` |
| N, S, B | North and South of A; the district of B | `d0000000-0000-4000-8000-000000000001`, `…002`, `…003` |
| RN, RS | Units of Roads (R) in N and S | `b0000000-0000-4000-8000-000000000011`, `…012` |
| LN, LS | Units of Lighting (L) in N and S | `b0000000-0000-4000-8000-000000000021`, `…022` |
| PN, PS | Units of Parks (P); no complaint | `b0000000-0000-4000-8000-000000000031`, `…032` |
| BU | The unit of B | `b0000000-0000-4000-8000-000000000041` |
| Categories | For R, L, no route, B | `c0000000-0000-4000-8000-000000000001`, `…002`, `…003`, `…004` |

- Complaint `Cnn`: ID `cc000000-0000-4000-8000-0000000000nn`; `B1` uses `nn = 99`.
- Event ID: `e0000000-0000-4000-8000-000000nnvvkk`, where `vv` is the version with two digits and `kk` is `01` for `overdue` and `00` otherwise. The correlation ID is the same with `f` in place of `e`.
- `categoryId` follows the unit of the event (no unit: "no route").
- The unit-to-department table above is not part of the facts. It is used only to group units into departments.

## 2. Events

In order of the story. Times are UTC. "-" means no unit (`unitId` null). The `created` event has no `version` field; it stands for version 1. `closed`: `closedAt` equals `occurredAt`. `reopened`: `slaStartedAt` equals `occurredAt`.

| Complaint | v | Type | occurredAt | District | Unit | Other data |
|---|---|---|---|---|---|---|
| C01 | 1 | created | 2024-02-29T10:00:00Z | N | RN | |
| C01 | 2 | taken | 2024-03-01T08:00:00Z | N | RN | |
| C01 | 3 | closed | 2024-03-04T10:00:00Z | N | RN | resolutionNo 1; sla 2024-02-29T10:00:00Z; due 2024-03-14T10:00:00Z |
| C02 | 1 | created | 2024-12-31T21:59:59Z | S | LS | |
| C02 | 2 | rejected | 2025-01-02T09:00:00Z | S | LS | SPAM |
| C03 | 1 | created | 2024-12-31T22:00:00Z | N | LN | |
| C03 | 2 | taken | 2025-01-09T08:00:00Z | N | LN | |
| C03 | 3 | closed | 2025-01-14T22:00:00Z | N | LN | resolutionNo 1; sla 2024-12-31T22:00:00Z; due 2025-01-14T22:00:00Z |
| C04 | 1 | created | 2025-08-05T09:00:00Z | N | RN | |
| C04 | 2 | taken | 2025-08-06T09:00:00Z | N | RN | |
| C04 | 2 | overdue | 2025-08-19T09:00:40Z | N | RN | sla 2025-08-05T09:00:00Z; due 2025-08-19T09:00:00Z |
| C04 | 3 | closed | 2025-09-30T20:59:59Z | N | RN | resolutionNo 1; sla 2025-08-05T09:00:00Z; due 2025-08-19T09:00:00Z |
| C04 | 4 | reopened | 2025-10-02T10:00:00Z | N | RN | resolutionNo 1; closedAt 2025-09-30T20:59:59Z; due 2025-10-16T10:00:00Z |
| C04 | 5 | transferred | 2025-10-03T09:00:00Z | S | LS | |
| C04 | 6 | taken | 2025-10-06T09:00:00Z | S | LS | |
| C04 | 7 | closed | 2025-10-10T10:00:00Z | S | LS | resolutionNo 2; sla 2025-10-02T10:00:00Z; due 2025-10-16T10:00:00Z |
| C05 | 1 | created | 2025-09-30T21:00:00Z | S | RS | |
| C05 | 2 | transferred | 2025-10-01T07:00:00Z | S | LS | |
| C05 | 3 | taken | 2025-10-01T08:00:00Z | S | LS | |
| C05 | 4 | released | 2025-10-01T09:00:00Z | S | LS | |
| C05 | 5 | taken | 2025-10-02T08:00:00Z | S | LS | |
| C05 | 6 | closed | 2025-10-05T09:00:00Z | S | LS | resolutionNo 1; sla 2025-09-30T21:00:00Z; due 2025-10-14T21:00:00Z |
| C06 | 1 | created | 2025-11-10T09:00:00Z | N | LN | |
| C06 | 2 | taken | 2025-11-10T10:00:00Z | N | LN | |
| C06 | 3 | transferred | 2025-11-11T09:00:00Z | N | RN | |
| C06 | 4 | taken | 2025-11-11T10:00:00Z | N | RN | |
| C06 | 5 | rejected | 2025-11-12T09:00:00Z | N | RN | DUPLICATE |
| C07 | 1 | created | 2025-12-01T08:00:00Z | N | RN | |
| C07 | 2 | taken | 2025-12-02T08:00:00Z | N | RN | |
| C07 | 3 | closed | 2025-12-03T08:00:00Z | N | RN | resolutionNo 1; sla 2025-12-01T08:00:00Z; due 2025-12-15T08:00:00Z |
| C07 | 4 | reopened | 2025-12-05T08:00:00Z | N | RN | resolutionNo 1; closedAt 2025-12-03T08:00:00Z; due 2025-12-19T08:00:00Z |
| C07 | 5 | taken | 2025-12-06T08:00:00Z | N | RN | |
| C07 | 6 | closed | 2025-12-08T08:00:00Z | N | RN | resolutionNo 2; sla 2025-12-05T08:00:00Z; due 2025-12-19T08:00:00Z |
| C08 | 1 | created | 2025-12-20T10:00:00Z | S | RS | |
| C08 | 2 | taken | 2025-12-22T10:00:00Z | S | RS | |
| C08 | 3 | closed | 2025-12-31T21:59:59Z | S | RS | resolutionNo 1; sla 2025-12-20T10:00:00Z; due 2026-01-03T10:00:00Z |
| C08 | 4 | reopened | 2026-01-03T09:00:00Z | S | RS | resolutionNo 1; closedAt 2025-12-31T21:59:59Z; due 2026-01-17T09:00:00Z |
| C08 | 5 | rejected | 2026-01-05T09:00:00Z | S | RS | SPAM |
| C09 | 1 | created | 2025-12-15T09:00:00Z | N | - | |
| C09 | 2 | rejected | 2025-12-16T09:00:00Z | N | - | SPAM |
| C10 | 1 | created | 2025-11-25T09:00:00Z | S | - | |
| C10 | 1 | overdue | 2025-12-09T09:00:40Z | S | - | sla 2025-11-25T09:00:00Z; due 2025-12-09T09:00:00Z |
| C10 | 2 | transferred | 2026-01-12T09:00:00Z | S | LS | |
| C10 | 3 | taken | 2026-01-13T09:00:00Z | S | LS | |
| C10 | 4 | closed | 2026-01-20T09:00:00Z | S | LS | resolutionNo 1; sla 2025-11-25T09:00:00Z; due 2025-12-09T09:00:00Z |
| C11 | 1 | created | 2026-01-02T08:00:00Z | N | RN | |
| C11 | 2 | taken | 2026-01-03T08:00:00Z | N | RN | |
| C11 | 3 | closed | 2026-01-16T08:00:30Z | N | RN | resolutionNo 1; sla 2026-01-02T08:00:00Z; due 2026-01-16T08:00:00Z |
| C12 | 1 | created | 2026-01-05T08:00:00Z | S | RS | |
| C12 | 2 | taken | 2026-01-06T08:00:00Z | S | RS | |
| C12 | 3 | closed | 2026-01-12T07:59:59Z | S | RS | resolutionNo 1; sla 2026-01-05T08:00:00Z; due 2026-01-12T08:00:00Z |
| C13 | 1 | created | 2026-01-31T21:59:59Z | N | LN | |
| C13 | 2 | taken | 2026-02-02T10:00:00Z | N | LN | |
| C13 | 3 | closed | 2026-02-03T10:00:00Z | N | LN | resolutionNo 1; sla 2026-01-31T21:59:59Z; due 2026-02-14T21:59:59Z |
| C14 | 1 | created | 2026-01-31T22:00:00Z | S | LS | |
| C14 | 2 | transferred | 2026-02-02T08:00:00Z | N | RN | |
| C14 | 3 | transferred | 2026-02-04T08:00:00Z | S | LS | |
| C14 | 3 | overdue | 2026-02-14T22:00:40Z | S | LS | sla 2026-01-31T22:00:00Z; due 2026-02-14T22:00:00Z |
| C14 | 4 | transferred | 2026-02-20T08:00:00Z | S | RS | |
| C15 | 1 | created | 2026-02-28T22:00:00Z | N | LN | |
| C15 | 2 | taken | 2026-03-02T08:00:00Z | N | LN | |
| C15 | 2 | overdue | 2026-03-14T22:00:40Z | N | LN | sla 2026-02-28T22:00:00Z; due 2026-03-14T22:00:00Z |
| C16 | 1 | created | 2025-03-20T10:00:00Z | N | RN | |
| C16 | 2 | taken | 2025-03-21T10:00:00Z | N | RN | |
| C16 | 3 | closed | 2025-03-30T20:59:59Z | N | RN | resolutionNo 1; sla 2025-03-20T10:00:00Z; due 2025-04-03T10:00:00Z |
| C17 | 1 | created | 2025-03-21T10:00:00Z | S | LS | |
| C17 | 2 | taken | 2025-03-24T10:00:00Z | S | LS | |
| C17 | 3 | closed | 2025-03-30T21:00:00Z | S | LS | resolutionNo 1; sla 2025-03-21T10:00:00Z; due 2025-04-04T10:00:00Z |
| C18 | 1 | created | 2026-03-05T09:00:00Z | N | - | |
| C18 | 1 | overdue | 2026-03-19T09:00:40Z | N | - | sla 2026-03-05T09:00:00Z; due 2026-03-19T09:00:00Z |
| C19 | 1 | created | 2026-02-02T09:00:00Z | N | RN | |
| C19 | 1 | overdue | 2026-02-16T09:00:40Z | N | RN | sla 2026-02-02T09:00:00Z; due 2026-02-16T09:00:00Z |
| C19 | 2 | rejected | 2026-02-20T09:00:00Z | N | RN | DUPLICATE |
| C20 | 1 | created | 2026-02-03T09:00:00Z | S | LS | |
| C20 | 1 | overdue | 2026-02-17T09:00:40Z | S | LS | sla 2026-02-03T09:00:00Z; due 2026-02-17T09:00:00Z |
| C20 | 2 | taken | 2026-03-20T09:00:00Z | S | LS | |
| C20 | 3 | closed | 2026-03-25T09:00:00Z | S | LS | resolutionNo 1; sla 2026-02-03T09:00:00Z; due 2026-02-17T09:00:00Z |
| C20 | 4 | reopened | 2026-03-27T09:00:00Z | S | LS | resolutionNo 1; closedAt 2026-03-25T09:00:00Z; due 2026-04-10T09:00:00Z |
| C21 | 1 | created | 2026-03-20T09:00:00Z | N | RN | |
| C21 | 2 | taken | 2026-03-21T09:00:00Z | N | RN | |
| C22 | 1 | created | 2026-03-28T09:00:00Z | N | LN | |
| C23 | 1 | created | 2026-03-29T01:00:00Z | S | RS | |
| C24 | 1 | created | 2026-03-30T08:00:00Z | S | LS | |
| C25 | 1 | created | 2026-03-17T09:00:00Z | S | RS | |
| C26 | 1 | created | 2026-03-18T09:00:00Z | S | RS | |
| B1 | 1 | created | 2025-12-31T23:00:00Z | B | BU | |
| B1 | 2 | taken | 2026-01-01T10:00:00Z | B | BU | |
| B1 | 3 | closed | 2026-01-02T10:00:00Z | B | BU | resolutionNo 1; sla 2025-12-31T23:00:00Z; due 2026-01-14T23:00:00Z |

88 events, all eight kinds.

### Disordered delivery

The same facts must result when (a) all events are delivered in the reverse of the table order, and (b) after that every event is delivered a second time.

## 3. Expected facts

### 3.1. Complaints

Columns as in spec 5.4. "Over" = the overdue mark of an active complaint. Submitted times are the `occurredAt` of `created`.

| Complaint | Submitted (UTC) | First unit | First district | State | Unit now | District now | Version | Over |
|---|---|---|---|---|---|---|---|---|
| C01 | 2024-02-29T10:00:00Z | RN | N | CLOSED | RN | N | 3 | no |
| C02 | 2024-12-31T21:59:59Z | LS | S | REJECTED | LS | S | 2 | no |
| C03 | 2024-12-31T22:00:00Z | LN | N | CLOSED | LN | N | 3 | no |
| C04 | 2025-08-05T09:00:00Z | RN | N | CLOSED | LS | S | 7 | no |
| C05 | 2025-09-30T21:00:00Z | RS | S | CLOSED | LS | S | 6 | no |
| C06 | 2025-11-10T09:00:00Z | LN | N | REJECTED | RN | N | 5 | no |
| C07 | 2025-12-01T08:00:00Z | RN | N | CLOSED | RN | N | 6 | no |
| C08 | 2025-12-20T10:00:00Z | RS | S | REJECTED | RS | S | 5 | no |
| C09 | 2025-12-15T09:00:00Z | - | N | REJECTED | - | N | 2 | no |
| C10 | 2025-11-25T09:00:00Z | LS | S | CLOSED | LS | S | 4 | no |
| C11 | 2026-01-02T08:00:00Z | RN | N | CLOSED | RN | N | 3 | no |
| C12 | 2026-01-05T08:00:00Z | RS | S | CLOSED | RS | S | 3 | no |
| C13 | 2026-01-31T21:59:59Z | LN | N | CLOSED | LN | N | 3 | no |
| C14 | 2026-01-31T22:00:00Z | LS | S | OPEN | RS | S | 4 | **yes** |
| C15 | 2026-02-28T22:00:00Z | LN | N | IN_PROGRESS | LN | N | 2 | **yes** |
| C16 | 2025-03-20T10:00:00Z | RN | N | CLOSED | RN | N | 3 | no |
| C17 | 2025-03-21T10:00:00Z | LS | S | CLOSED | LS | S | 3 | no |
| C18 | 2026-03-05T09:00:00Z | - | N | OPEN | - | N | 1 | **yes** |
| C19 | 2026-02-02T09:00:00Z | RN | N | REJECTED | RN | N | 2 | no |
| C20 | 2026-02-03T09:00:00Z | LS | S | OPEN | LS | S | 4 | no |
| C21 | 2026-03-20T09:00:00Z | RN | N | IN_PROGRESS | RN | N | 2 | no |
| C22 | 2026-03-28T09:00:00Z | LN | N | OPEN | LN | N | 1 | no |
| C23 | 2026-03-29T01:00:00Z | RS | S | OPEN | RS | S | 1 | no |
| C24 | 2026-03-30T08:00:00Z | LS | S | OPEN | LS | S | 1 | no |
| C25 | 2026-03-17T09:00:00Z | RS | S | OPEN | RS | S | 1 | no |
| C26 | 2026-03-18T09:00:00Z | RS | S | OPEN | RS | S | 1 | no |
| B1 | 2025-12-31T23:00:00Z | BU | B | CLOSED | BU | B | 3 | no |

### 3.2. Closings

`Cnn.r` = closing number r of complaint Cnn. Time = `closedAt` - `slaStartedAt`, in seconds. On time = `closedAt` earlier than `dueAt`.

| Closing | slaStartedAt | closedAt | dueAt | Unit | District | Seconds | On time | Reopened later (at) |
|---|---|---|---|---|---|---|---|---|
| C01.1 | 2024-02-29T10:00:00Z | 2024-03-04T10:00:00Z | 2024-03-14T10:00:00Z | RN | N | 345600 | yes | no |
| C03.1 | 2024-12-31T22:00:00Z | 2025-01-14T22:00:00Z | 2025-01-14T22:00:00Z | LN | N | 1209600 | **no** (exactly) | no |
| C16.1 | 2025-03-20T10:00:00Z | 2025-03-30T20:59:59Z | 2025-04-03T10:00:00Z | RN | N | 903599 | yes | no |
| C17.1 | 2025-03-21T10:00:00Z | 2025-03-30T21:00:00Z | 2025-04-04T10:00:00Z | LS | S | 817200 | yes | no |
| C04.1 | 2025-08-05T09:00:00Z | 2025-09-30T20:59:59Z | 2025-08-19T09:00:00Z | RN | N | 4881599 | no | 2025-10-02T10:00:00Z |
| C05.1 | 2025-09-30T21:00:00Z | 2025-10-05T09:00:00Z | 2025-10-14T21:00:00Z | LS | S | 388800 | yes | no |
| C04.2 | 2025-10-02T10:00:00Z | 2025-10-10T10:00:00Z | 2025-10-16T10:00:00Z | LS | S | 691200 | yes | no |
| C07.1 | 2025-12-01T08:00:00Z | 2025-12-03T08:00:00Z | 2025-12-15T08:00:00Z | RN | N | 172800 | yes | 2025-12-05T08:00:00Z |
| C07.2 | 2025-12-05T08:00:00Z | 2025-12-08T08:00:00Z | 2025-12-19T08:00:00Z | RN | N | 259200 | yes | no |
| C08.1 | 2025-12-20T10:00:00Z | 2025-12-31T21:59:59Z | 2026-01-03T10:00:00Z | RS | S | 993599 | yes | 2026-01-03T09:00:00Z |
| C11.1 | 2026-01-02T08:00:00Z | 2026-01-16T08:00:30Z | 2026-01-16T08:00:00Z | RN | N | 1209630 | no | no |
| C12.1 | 2026-01-05T08:00:00Z | 2026-01-12T07:59:59Z | 2026-01-12T08:00:00Z | RS | S | 604799 | yes | no |
| C10.1 | 2025-11-25T09:00:00Z | 2026-01-20T09:00:00Z | 2025-12-09T09:00:00Z | LS | S | 4838400 | no | no |
| C13.1 | 2026-01-31T21:59:59Z | 2026-02-03T10:00:00Z | 2026-02-14T21:59:59Z | LN | N | 216001 | yes | no |
| C20.1 | 2026-02-03T09:00:00Z | 2026-03-25T09:00:00Z | 2026-02-17T09:00:00Z | LS | S | 4320000 | no | 2026-03-27T09:00:00Z |
| B1.1 | 2025-12-31T23:00:00Z | 2026-01-02T10:00:00Z | 2026-01-14T23:00:00Z | BU | B | 126000 | yes | no |

### 3.3. Rejections

| Complaint | Rejected at | Unit | District |
|---|---|---|---|
| C02 | 2025-01-02T09:00:00Z | LS | S |
| C06 | 2025-11-12T09:00:00Z | RN | N |
| C09 | 2025-12-16T09:00:00Z | - | N |
| C08 | 2026-01-05T09:00:00Z | RS | S |
| C19 | 2026-02-20T09:00:00Z | RN | N |

## 4. What the data covers

Month, quarter and year boundaries one second before and exactly at the start (C02, C03, C05, C04.1, C08.1, C13, C14); summer time and winter time (C04.1, C05, C16.1, C17.1); leap day (C01); closing one second before, exactly at and after the deadline (C12, C03, C11); a 7-day deadline (C12); closed after the deadline with no `overdue` event (C03, C11); two closings in one period (C07); reopening in another period (C04, C08); transfers before taking, in progress, to another district, twice and back (C05, C06, C04, C14); release (C05); unrouted: waiting, rejected, sent on later, overdue (C09, C10, C18); rejection from waiting, from in progress, after reopening, after being overdue (C02, C06, C08, C19); overdue waiting, in progress, transferred, then reopened (C18, C15, C14, C20, C04); a department with no complaints (P); a second city in another time zone (B1); an unfinished period with a shorter earlier one, and with a longer one (section 5).

Not here: the alert threshold at its boundary (19.9%, 20%, 20.1%), which is 11d's own test data.

## 5. Metrics of city A

### 5.1. Rules used

- A period starts at 00:00 Kyiv time of its first day and ends before 00:00 of the day after its last one.
- **Submitted:** submission time in the period; city, first district, department of the first unit.
- **Closed:** closings with `closedAt` in the period; district and unit of the closing.
- **Rejected:** rejections in the period ÷ (closings + rejections).
- **Average time:** sum of seconds of the closings ÷ their number. Rounding and display belong to 11b.
- **On time:** closings on time ÷ closings.
- **Reopened:** closings of the period that were reopened at any later time ÷ closings.
- **Zero denominator:** a dash (`-`), never 0%.
- **Department:** the sum of its units. A complaint without a unit counts for city and district only, so R + L can be less than the city.
- **Unfinished period:** ends now. It is compared with the same number of days, today included, from the start of the period before. If that period is shorter, all of it.
- **Parks (P):** in every period Submitted 0, Closed 0, and every other figure `-`.

### 5.2. Periods

| Period | From (UTC, included) | To (UTC, excluded) | Compared with |
|---|---|---|---|
| January 2026 | 2025-12-31T22:00 | 2026-01-31T22:00 | December 2025 |
| December 2025 | 2025-11-30T22:00 | 2025-12-31T22:00 | |
| Q4 2025 | 2025-09-30T21:00 | 2025-12-31T22:00 | Q3 2025 |
| Q3 2025 | 2025-06-30T21:00 | 2025-09-30T21:00 | |
| Year 2025 | 2024-12-31T22:00 | 2025-12-31T22:00 | Year 2024 |
| Year 2024 | 2023-12-31T22:00 | 2024-12-31T22:00 | |
| March 2026, unfinished (30 days) | 2026-02-28T22:00 | now (the month ends 2026-03-31T21:00) | all of February 2026 (28 days) |
| February 2026 | 2026-01-31T22:00 | 2026-02-28T22:00 | |
| Q1 2026, unfinished (89 days) | 2025-12-31T22:00 | now | first 89 days of Q4 2025 |
| Year 2026, unfinished (89 days) | 2025-12-31T22:00 | now | first 89 days of 2025 |
| First 89 days of Q4 2025 (1 October to 28 December) | 2025-09-30T21:00 | 2025-12-28T22:00 | |
| First 89 days of 2025 (1 January to 30 March) | 2024-12-31T22:00 | 2025-03-30T21:00 | |

Other boundaries for 11b: February 2024 (leap) 2024-01-31T22:00 to 2024-02-29T22:00; October 2025 (clocks go back) 2025-09-30T21:00 to 2025-10-31T22:00; March 2025 (clocks go forward) 2025-02-28T22:00 to 2025-03-31T21:00.

### 5.3. January 2026 and December 2025

**January 2026**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 3: C11 C12 C13 | 3: C10.1 C11.1 C12.1 | 1/4: C08 | 6652829/3 = 4838400+1209630+604799 | 1/3: C12.1 | 0/3 |
| North | 2: C11 C13 | 1: C11.1 | 0/1 | 1209630/1 | 0/1 | 0/1 |
| South | 1: C12 | 2: C10.1 C12.1 | 1/3: C08 | 5443199/2 = 4838400+604799 | 1/2: C12.1 | 0/2 |
| Roads | 2: C11 C12 | 2: C11.1 C12.1 | 1/3: C08 | 1814429/2 = 1209630+604799 | 1/2: C12.1 | 0/2 |
| Lighting | 1: C13 | 1: C10.1 | 0/1 | 4838400/1 | 0/1 | 0/1 |

**December 2025**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 3: C07 C08 C09 | 3: C07.1 C07.2 C08.1 | 1/4: C09 | 1425599/3 = 172800+259200+993599 | 3/3 | 2/3: C07.1 C08.1 |
| North | 2: C07 C09 | 2: C07.1 C07.2 | 1/3: C09 | 432000/2 = 172800+259200 | 2/2 | 1/2: C07.1 |
| South | 1: C08 | 1: C08.1 | 0/1 | 993599/1 | 1/1 | 1/1: C08.1 |
| Roads | 2: C07 C08 | 3: C07.1 C07.2 C08.1 | 0/3 | 1425599/3 = 172800+259200+993599 | 3/3 | 2/3: C07.1 C08.1 |
| Lighting | 0 | 0 | - | - | - | - |

### 5.4. Q4 2025 and Q3 2025

**Q4 2025**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 6: C05 C06 C07 C08 C09 C10 | 5: C04.2 C05.1 C07.1 C07.2 C08.1 | 2/7: C06 C09 | 2505599/5 = 691200+388800+172800+259200+993599 | 5/5 | 2/5: C07.1 C08.1 |
| North | 3: C06 C07 C09 | 2: C07.1 C07.2 | 2/4: C06 C09 | 432000/2 = 172800+259200 | 2/2 | 1/2: C07.1 |
| South | 3: C05 C08 C10 | 3: C04.2 C05.1 C08.1 | 0/3 | 2073599/3 = 691200+388800+993599 | 3/3 | 1/3: C08.1 |
| Roads | 3: C05 C07 C08 | 3: C07.1 C07.2 C08.1 | 1/4: C06 | 1425599/3 = 172800+259200+993599 | 3/3 | 2/3: C07.1 C08.1 |
| Lighting | 2: C06 C10 | 2: C04.2 C05.1 | 0/2 | 1080000/2 = 691200+388800 | 2/2 | 0/2 |

**Q3 2025**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 1: C04 | 1: C04.1 | 0/1 | 4881599/1 | 0/1 | 1/1: C04.1 |
| North | 1: C04 | 1: C04.1 | 0/1 | 4881599/1 | 0/1 | 1/1: C04.1 |
| South | 0 | 0 | - | - | - | - |
| Roads | 1: C04 | 1: C04.1 | 0/1 | 4881599/1 | 0/1 | 1/1: C04.1 |
| Lighting | 0 | 0 | - | - | - | - |

### 5.5. Year 2025 and year 2024

**Year 2025**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 10: C03 C04 C05 C06 C07 C08 C09 C10 C16 C17 | 9: C03.1 C16.1 C17.1 C04.1 C05.1 C04.2 C07.1 C07.2 C08.1 | 3/12: C02 C06 C09 | 10317597/9 = 1209600+903599+817200+4881599+388800+691200+172800+259200+993599 | 7/9: all but C03.1 C04.1 | 3/9: C04.1 C07.1 C08.1 |
| North | 6: C03 C04 C06 C07 C09 C16 | 5: C03.1 C16.1 C04.1 C07.1 C07.2 | 2/7: C06 C09 | 7426798/5 = 1209600+903599+4881599+172800+259200 | 3/5: C16.1 C07.1 C07.2 | 2/5: C04.1 C07.1 |
| South | 4: C05 C08 C10 C17 | 4: C17.1 C05.1 C04.2 C08.1 | 1/5: C02 | 2890799/4 = 817200+388800+691200+993599 | 4/4 | 1/4: C08.1 |
| Roads | 5: C04 C05 C07 C08 C16 | 5: C16.1 C04.1 C07.1 C07.2 C08.1 | 1/6: C06 | 7210797/5 = 903599+4881599+172800+259200+993599 | 4/5: all but C04.1 | 3/5: C04.1 C07.1 C08.1 |
| Lighting | 4: C03 C06 C10 C17 | 4: C03.1 C17.1 C05.1 C04.2 | 1/5: C02 | 3106800/4 = 1209600+817200+388800+691200 | 3/4: all but C03.1 | 0/4 |

**Year 2024**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 2: C01 C02 | 1: C01.1 | 0/1 | 345600/1 | 1/1 | 0/1 |
| North | 1: C01 | 1: C01.1 | 0/1 | 345600/1 | 1/1 | 0/1 |
| South | 1: C02 | 0 | - | - | - | - |
| Roads | 1: C01 | 1: C01.1 | 0/1 | 345600/1 | 1/1 | 0/1 |
| Lighting | 1: C02 | 0 | - | - | - | - |

### 5.6. March 2026 (unfinished) and February 2026

**March 2026**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 8: C15 C18 C21 C22 C23 C24 C25 C26 | 1: C20.1 | 0/1 | 4320000/1 | 0/1 | 1/1: C20.1 |
| North | 4: C15 C18 C21 C22 | 0 | - | - | - | - |
| South | 4: C23 C24 C25 C26 | 1: C20.1 | 0/1 | 4320000/1 | 0/1 | 1/1: C20.1 |
| Roads | 4: C21 C23 C25 C26 | 0 | - | - | - | - |
| Lighting | 3: C15 C22 C24 | 1: C20.1 | 0/1 | 4320000/1 | 0/1 | 1/1: C20.1 |

**February 2026**

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 3: C14 C19 C20 | 1: C13.1 | 1/2: C19 | 216001/1 | 1/1 | 0/1 |
| North | 1: C19 | 1: C13.1 | 1/2: C19 | 216001/1 | 1/1 | 0/1 |
| South | 2: C14 C20 | 0 | - | - | - | - |
| Roads | 1: C19 | 0 | 1/1: C19 | - | - | - |
| Lighting | 2: C14 C20 | 1: C13.1 | 0/1 | 216001/1 | 1/1 | 0/1 |

### 5.7. Q1 2026 and year 2026 (unfinished), with their earlier periods

**Q1 2026 and year 2026** (the same range, so the same figures)

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 14: C11 C12 C13 C14 C15 C18 C19 C20 C21 C22 C23 C24 C25 C26 | 5: C10.1 C11.1 C12.1 C13.1 C20.1 | 2/7: C08 C19 | 11188830/5 = 4838400+1209630+604799+216001+4320000 | 2/5: C12.1 C13.1 | 1/5: C20.1 |
| North | 7: C11 C13 C15 C18 C19 C21 C22 | 2: C11.1 C13.1 | 1/3: C19 | 1425631/2 = 1209630+216001 | 1/2: C13.1 | 0/2 |
| South | 7: C12 C14 C20 C23 C24 C25 C26 | 3: C10.1 C12.1 C20.1 | 1/4: C08 | 9763199/3 = 4838400+604799+4320000 | 1/3: C12.1 | 1/3: C20.1 |
| Roads | 7: C11 C12 C19 C21 C23 C25 C26 | 2: C11.1 C12.1 | 2/4: C08 C19 | 1814429/2 = 1209630+604799 | 1/2: C12.1 | 0/2 |
| Lighting | 6: C13 C14 C15 C20 C22 C24 | 3: C10.1 C13.1 C20.1 | 0/3 | 9374401/3 = 4838400+216001+4320000 | 1/3: C13.1 | 1/3: C20.1 |

**First 89 days of Q4 2025** (C08.1, on 31 December, is outside)

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 6: C05 C06 C07 C08 C09 C10 | 4: C04.2 C05.1 C07.1 C07.2 | 2/6: C06 C09 | 1512000/4 = 691200+388800+172800+259200 | 4/4 | 1/4: C07.1 |
| North | 3: C06 C07 C09 | 2: C07.1 C07.2 | 2/4: C06 C09 | 432000/2 = 172800+259200 | 2/2 | 1/2: C07.1 |
| South | 3: C05 C08 C10 | 2: C04.2 C05.1 | 0/2 | 1080000/2 = 691200+388800 | 2/2 | 0/2 |
| Roads | 3: C05 C07 C08 | 2: C07.1 C07.2 | 1/3: C06 | 432000/2 = 172800+259200 | 2/2 | 1/2: C07.1 |
| Lighting | 2: C06 C10 | 2: C04.2 C05.1 | 0/2 | 1080000/2 = 691200+388800 | 2/2 | 0/2 |

**First 89 days of 2025** (C17.1, at 00:00 on 31 March, is outside)

| Scope | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| City | 3: C03 C16 C17 | 2: C03.1 C16.1 | 1/3: C02 | 2113199/2 = 1209600+903599 | 1/2: C16.1 | 0/2 |
| North | 2: C03 C16 | 2: C03.1 C16.1 | 0/2 | 2113199/2 = 1209600+903599 | 1/2: C16.1 | 0/2 |
| South | 1: C17 | 0 | 1/1: C02 | - | - | - |
| Roads | 1: C16 | 1: C16.1 | 0/1 | 903599/1 | 1/1 | 0/1 |
| Lighting | 2: C03 C17 | 1: C03.1 | 1/2: C02 | 1209600/1 | 0/1 | 0/1 |

### 5.8. Overdue now

At the fixed "now". It does not depend on the chosen period and has no comparison with an earlier one.

| Scope | Active | Overdue | Share |
|---|---|---|---|
| City | C14 C15 C18 C20 C21 C22 C23 C24 C25 C26 | C14 C15 C18 | 3/10 |
| North | C15 C18 C21 C22 | C15 C18 | 2/4 |
| South | C14 C20 C23 C24 C25 C26 | C14 | 1/6 |
| Roads | C14 C21 C23 C25 C26 | C14 | 1/5 |
| Lighting | C15 C20 C22 C24 | C15 | 1/4 |
| Parks | none | none | - |

### 5.9. Without a department, and a district with a department

Added on 2026-12-31 for slice 11c, approved by the human (D-7 of `stage2-statistics-breakdown`). It follows from sections 2 and 3; no event was changed.

**No department**

| Period | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| January 2026 | 0 | 0 | - | - | - | - |
| December 2025 | 1: C09 | 0 | 1/1: C09 | - | - | - |
| Q4 2025 | 1: C09 | 0 | 1/1: C09 | - | - | - |
| Q3 2025 | 0 | 0 | - | - | - | - |
| Year 2025 | 1: C09 | 0 | 1/1: C09 | - | - | - |
| Year 2024 | 0 | 0 | - | - | - | - |
| March 2026 | 1: C18 | 0 | - | - | - | - |
| February 2026 | 0 | 0 | - | - | - | - |
| Q1 2026 and year 2026 | 1: C18 | 0 | - | - | - | - |
| First 89 days of Q4 2025 | 1: C09 | 0 | 1/1: C09 | - | - | - |
| First 89 days of 2025 | 0 | 0 | - | - | - | - |

**Pairs in January 2026**

| Pair | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| North, Roads | 1: C11 | 1: C11.1 | 0/1 | 1209630/1 | 0/1 | 0/1 |
| South, Roads | 1: C12 | 1: C12.1 | 1/2: C08 | 604799/1 | 1/1 | 0/1 |
| North, Lighting | 1: C13 | 0 | - | - | - | - |
| South, Lighting | 0 | 1: C10.1 | 0/1 | 4838400/1 | 0/1 | 0/1 |
| North, No department | 0 | 0 | - | - | - | - |

**Pairs in March 2026**

| Pair | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| North, Roads | 1: C21 | 0 | - | - | - | - |
| South, Roads | 3: C23 C25 C26 | 0 | - | - | - | - |
| North, Lighting | 2: C15 C22 | 0 | - | - | - | - |
| South, Lighting | 1: C24 | 1: C20.1 | 0/1 | 4320000/1 | 0/1 | 1/1: C20.1 |
| North, No department | 1: C18 | 0 | - | - | - | - |

**Overdue now**

| Scope | Active | Overdue | Share |
|---|---|---|---|
| No department | C18 | C18 | 1/1 |
| North, Roads | C21 | none | 0/1 |
| South, Roads | C14 C23 C25 C26 | C14 | 1/4 |
| North, Lighting | C15 C22 | C15 | 1/2 |
| South, Lighting | C20 C24 | none | 0/2 |
| North, No department | C18 | C18 | 1/1 |

South without a department, and Parks with either district, have nothing in these tables.

## 6. City B

It shows that a period belongs to the city's time zone and that cities do not mix. B1 was submitted at 23:00 UTC on 31 December 2025: still December in London, already January in Kyiv. None of it is in the figures of section 5.

| Period (London) | Submitted | Closed | Rejected | Average time (s) | On time | Reopened |
|---|---|---|---|---|---|---|
| December 2025 | 1: B1 | 0 | - | - | - | - |
| January 2026 | 0 | 1: B1.1 | 0/1 | 126000/1 | 1/1 | 0/1 |

Overdue now in city B: `-` (no active complaint).
