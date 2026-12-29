# Pipeline: stage1-look-map (slice 10b-1)

## Current state

Stage: S5 · review 0/3 · acceptance 0/3
Open blocking: none
Next action: early look by the human (step 4 of the build order), then zoom checks, D-4, states, unknown address, window width, journeys
Waiting for human: yes, the early look

## Log

- Tier Standard. Analyses and Gate 1 are shared with 10b-2 and 10b-3: `reviews/reconcile.stage1-look-residents.md` (D-1 to D-8 agreed on 2026-12-29).
- S3, S4: 12 criteria (6 P1, 6 P2), accessibility pass required, no new journey. After the risk assessment: zoom, a dragged map and the 3 seconds added. Three wording fixes after the test plan.
- The human wrote "approve all, lock the criteria and start building" before the criteria had been shown. Not taken as Gate 2; the criteria were shown and the question asked again.
- Gate 2: "yep, approve all 12, lock them and start building" (2026-12-29).
- S5 steps 1 to 3 (2026-12-29): stricter runner checks were red on the old code in 13 stories, all for N-2 (focus frame outside the window), and one more kind for a text of several lines (N-5, left to 10b-2). Header, phone order, floating panel and framing built. Header 111 px at 360 px (157 before); the search field ends at 623 of 640 px on the real page. The framing already keeps the middle of the free part for the zoom buttons; its journey check comes with step 5.
