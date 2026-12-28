# Human review: stage1-browsers (slice 9d-2)

**Built:** `pnpm test:webkit` runs the 17 browser journeys in WebKit, the engine of Safari, over local `https`. `pnpm test:storybook` plays every story in Ukrainian and in English.

**Verdicts:** review PASS (round 1 of 3, 8 minors). Acceptance after 2 of 3 rounds: one major found, repaired and rechecked. Record: `reviews/checks.stage1-browsers.md`. Backlog: 13 minors.

**For your judgement:** the integration tests of complaint-service failed twice in different files, because a helper could not start another service. All their tests have passed, but not in one run of the whole command. Details in the record.

**You can try:** staff portal, queue, type a date into "from" and "to"; `pnpm test:webkit`.
