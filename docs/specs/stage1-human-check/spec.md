# Specification: stage1-human-check (slice 9e-2)

**Goal.** A person has tried the main steps with real Safari, Firefox, a screen reader and an authenticator app, in Ukrainian, and what stops somebody is repaired.

Analysis and decisions H-1 to H-10: `reviews/reconcile.stage1-human-check.md`, `reviews/ba-business.stage1-human-check.md` (list 4, findings 5, privacy 6). Steps: `tests/human/checklist.md`. Tool: slice 9e-1.

**Tier:** Standard. No product change is planned. A repair that touches sign-in, cookies, permissions, a contract, a migration, a shared package or an approved text is asked first.

## How it goes

1. No test runs while the person works. An agent starts the system, writes the answers down and after each part compares them with what the system holds (counts and times in its own databases, `files`). It opens neither the private file nor the photos.
2. A step that the person reports and the system does not show is `not confirmed` until it is cleared up.
3. Sittings: Safari; Firefox; phone files; screen reader; texts. They may be on different days. The certificate is valid for 7 days.
4. Findings: severity by the person; repairs in one batch after the last sitting, or at once if a step stops the rest.
5. Removal together with the person, as in 9e-1.

## Taken over from 9e-1

A1, A2, B2, B7, C2 and the sign-in with a typed key, 2026-12-28, macOS 27.3, Safari 27.3, Firefox 162.0.2, Google Authenticator.

## Not in this slice

A real iPhone (exception until the first real resident); help articles (before launch, H-6); a person who uses a screen reader every day (before launch, H-5); real Google.

## As built

Filled in at Stage 9.
