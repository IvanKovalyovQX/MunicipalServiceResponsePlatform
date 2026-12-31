# Test plan: stage2-help-statistics

E2E budget: 0. All criteria are `automated`; the human reads the text before approval.

| AC | Layer | Test |
|---|---|---|
| AC-01 | unit; Storybook | `packages/ui/src/help/articles.spec.ts` (list of each role extended); `help.stories.tsx` new `Statistics`; portal and panel stories that list articles extended; portal `OtherRoleArticle` for an executor |
| AC-02 | unit | `articles.spec.ts` or the present search test |
| AC-03 | Storybook | `statistics-pages.stories.tsx`, `statistics-states.stories.tsx`: the help link in the listed states |
| AC-04 | unit | `articles.spec.ts`, as for the first steps of the panel |
| AC-05 | unit; Storybook | `articles.spec.ts` (related articles extended); `OverdueThresholds` |
| AC-06 | look | `pnpm test:look --update` once, then `pnpm test:look` |
| AC-NFR-01 | Storybook | automatic checks of these stories; present `Keyboard` stories of the page extended by one stop |

Present lists and Tab orders are extended, not loosened. **Before the review:** lint, types, all unit tests, full Storybook in both languages. **Not run:** integration, browser journeys, API and contract tests (no service or contract changes), `test:speed`.

No specialist pass: no permission, personal data, migration or service change.
