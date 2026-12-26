# Backlog: stage1-admin-departments

| ID | Source | Where | Remark |
|---|---|---|---|
| B-01 | Gate 1, Q-5 | LIF-08, `complaint-service` | Allow moving an open complaint out of an inactive unit without changing its category or district |
| B-02 | OI-1, accepted | `service-portal`, request form | A form opened before a deletion says "Untick the inactive unit", though the unit has just left the list |
| B-03 | OI-2, accepted | `admin-panel`, category form | Open while its department is deleted: "Check this value." and old choices until it is opened again |
| B-04 | OI-3, accepted | `identity-service`, request form | At most 200 units for a person, no limit of departments, a flat list of checkboxes |
| B-05 | OI-4, accepted | `identity-service` | An approval or role change beside a deletion can still give somebody a closed unit |
| B-06 | Review 1, M-1 | `docs/app-core/ARCHITECTURE.md`, catalog paragraph | "as the synchronisation does" is too broad: it locks a city only when it publishes it or inserts a district (spec 5.6) |
| B-07 | Review 1, M-2 | `admin-panel`, `departments.tsx` | If the background reading fails while a dialog is open, the cards behind it are replaced by the error, and "Cancel" has no button to give the focus back to |
| B-08 | Review 1, M-3 | `departments.stories.tsx`, `department-form.stories.tsx` | No story proves at 360 x 640 that the focused button stays in the window after a failed save or deletion; to be tried by hand in acceptance |
| B-09 | Accessibility 1 | `packages/ui`, shared form | At 200 % text on 360 x 640, the general error after a failed save is above the window; it is announced and the button stays visible. Put it next to the buttons |
| B-10 | Accessibility 1 | `packages/ui`, dialog | At 200 % text on 360 px, short words in buttons and titles break in the middle. Smaller dialog padding on narrow windows |
| B-11 | `tester-a`, A-01 | `admin-panel` | At 360 x 640 in `en`, after an edit of the first card the focused heading was just above the window (seen once); the message was in the window |
| B-12 (fixed) | `tester-b`, TB-1 | `docs/help/{uk,en}/departments.md` | "Nobody sees the complaints of a unit without executors" is wrong: the portal administrator sees them. Say "No executor sees them or can take them" |
| B-13 | `tester-b`, wording | AC-08, spec 4.5, `service-portal` | An executor with exactly one unit sees no unit in the queue, so "(inactive)" is only on the card. Unchanged by this slice |
| B-14 | `tester-b`, usability | `service-portal`, `admin-panel` | Nothing on a complaint says that its closed unit has no executors; the delete dialog does not say whether such complaints exist; "no executors yet" is shown only once after adding |
| B-15 | `tester-b`, usability | `service-portal`, filter | Units of every deleted department stay in the complaint filter |
| B-16 | `tester-b`, seen once | `complaint-service` | A card came without the unit name right after submission; the next 15 readings had it. The contract allows this when the catalog does not answer; cause not looked for |
| B-17 | `tester-a`, charter 5 | D-07 | A department may be named like a unit, such as "Road service — West District (inactive)", and then reads as one in lists |
| B-18 | `ba-spec-update` | `docs/help/{uk,en}/departments.md`, product specification 3.3 | The article says a new district gets its unit within about a minute; the specification says 2 minutes for changes of districts. Make them agree |
