# Backlog: stage1-help-portal

Findings that did not delay the slice.

| ID | From | Finding |
|---|---|---|
| B-01 | Review 1, m-1 | `packages/ui/src/help/markdown.ts`: the parser accepts some syntax that it should refuse (`~~x~~`, `(_x_)`, `## H ##`, `- - a`, `- # a`, `- > q`), and a line break made with two spaces at the end is lost. No present article has any of it. |
| B-02 | Review 1, m-2 | `markdown.ts`: in a paragraph of several lines an error names its first line, not the wrong one. No present article has such a paragraph. |
| B-03 | Review 1, m-3 | No story fails when the session warning is taken out of the public article (`help-pages.tsx`). The warning itself is there. |
| B-04 | Tester A R1, accessibility 1 | At 360 px every table is at least 544 px wide, so also a short table of two columns scrolls sideways in its area. On `settings` in `en` the first column fills the area, and nothing shows that more columns follow. |
| B-05 | Tester A R2 | `staff-access` is long: what to do after losing the phone starts about three screens down on a phone, and there is no list of sections. |
| B-06 | Accessibility 2 | With text at 200% on a screen 360 px wide the `uk` heading "Налаштування міста" breaks inside a word. Nothing is lost. |
| B-07 | Tester B U-1 | The `uk` text about the deadline (5.8) calls the same date "строк" and "термін". |
| B-08 | Tester B U-2, older than this slice | "Unrouted" tells controllers and platform admins "Send each one to a unit" (`queue.unroutedIntro`), which only the portal admin can do. The article behind its new help link says so. **Fixed on 2026-12-27** after the acceptance: the two roles read who sends them on. |
| B-09 | Tester B U-3, older than this slice | A tab that shows "Sign in" does not notice a sign-in in another tab, also after a reload. |
