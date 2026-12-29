# Record: a person tried the product

Written down from what the person said. An agent fills in no answer itself. Steps: `tests/human/checklist.md`.

Built: 2026-12-28T17:45:59.032Z, commit bc5cff7, no other changes

| What              | Version                    |
| ----------------- | -------------------------- |
| Date              | 2026-12-28                 |
| Mac, model        | Mac17,2                    |
| macOS             | 27.3 (26C62)               |
| Safari            | 27.3                       |
| Firefox           | 162.0.2                    |
| Phone, model      | iPhone 15 Pro Max          |
| iOS               | "latest", number not given |
| Authenticator app | Google Authenticator       |

Never here: names, the name of the Mac or of a network, passwords, keys, codes, links from emails, places, photos.

## Steps

`as expected`, `different` or `not done`.

| Step | Result      | One sentence                                                                                                                                                     |
| ---- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1  |             |                                                                                                                                                                  |
| 0.2  | as expected | "certificate trusted"                                                                                                                                            |
| 0.3  |             |                                                                                                                                                                  |
| 0.4  | as expected | Safari: "no certificate warnings"                                                                                                                                |
| 0.5  | as expected | "everything good for FF"                                                                                                                                         |
| 0.6  |             |                                                                                                                                                                  |
| A1   | as expected | Again on this system: scanned, code accepted                                                                                                                     |
| A2   | as expected | "everything is checked"; in the first system signed in with a new code                                                                                           |
| A3   | as expected | A recovery code signed in at 18:19 UTC, after five refused tries: see HC-1                                                                                       |
| A4   | as expected | A used code was refused, another one worked                                                                                                                      |
| E1   |             |                                                                                                                                                                  |
| E2   |             |                                                                                                                                                                  |
| E3   |             |                                                                                                                                                                  |
| E4   |             |                                                                                                                                                                  |
| B1   | as expected | "everything ok"; in the system: registered, confirmed, signed in                                                                                                 |
| B2   | as expected | "safari also": map drawn, video played. Two complaints: one with a picture (PNG), one with a video (MP4, h264). Sent as the Google resident, not as the resident |
| B3   | as expected | "everything else is working properly"; in the system: taken and resolved with a video as evidence. No photo was used as evidence; no request of a filter is seen |
| B4   | not done    | The complaint was not opened                                                                                                                                     |
| B5   | as expected | "everything ok"; in the system: platform admin signed in with 2FA                                                                                                |
| B6   | not done    | The complaint form was not opened                                                                                                                                |
| B7   | as expected | The sign-in through the stand-in is in the system, 15:58 UTC                                                                                                     |
| C1   |             |                                                                                                                                                                  |
| C2   | as expected | "everything good for FF"; photo (HEIC) and video (MP4, h264) ready in the system                                                                                 |
| C3   | not done    | The sign-in with the typed key worked ("everything good for FF"); filter, taking and resolving were left for 9e-2                                                |
| C4   |             |                                                                                                                                                                  |
| C5   |             |                                                                                                                                                                  |
| D1   |             |                                                                                                                                                                  |
| D2   |             |                                                                                                                                                                  |
| D3   |             |                                                                                                                                                                  |
| D4   |             |                                                                                                                                                                  |
| G1   |             |                                                                                                                                                                  |
| G2   |             |                                                                                                                                                                  |
| R1   | as expected | "done"                                                                                                                                                           |
| R2   | as expected | "done"; no certificate of the tool is in the keychain                                                                                                            |
| R3   | as expected | "done"; checked from outside: no program, port, container, volume, folder                                                                                        |
| R4   |             |                                                                                                                                                                  |
| R5   |             |                                                                                                                                                                  |
| R6   |             |                                                                                                                                                                  |

## Files

From `pnpm try:system files`.

| What was sent   | Copied original or picked on the phone | Format | Codec, HDR    | Size    | Location |
| --------------- | -------------------------------------- | ------ | ------------- | ------- | -------- |
| Picture, Safari | not said                               | PNG    | -             | 0.23 MB | absent   |
| Video, Safari   | not said                               | MP4    | h264, not HDR | 5.57 MB | absent   |
| Video, Firefox  | not said                               | MP4    | h264, not HDR | 5.57 MB | absent   |
| Photo, Firefox  | not said                               | HEIC   | -             | 1.29 MB | absent   |

## Ukrainian texts

| Screen or email | Text now | Proposal | Approved |
| --------------- | -------- | -------- | -------- |
|                 |          |          |          |

## Remarks of the person

| ID  | Remark                                                                                                     | State                                                                                                                                                |
| --- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| P-1 | Who is signed in to the staff portal also gets into the residents' site; the applications must be separate | Withdrawn by the person: another account was still signed in. The gateway test of the rule passes; a try in a real browser follows on a fresh system |

## Findings of 9e-2

| ID   | Step | What                                                                                                                                                                                                                            | Proposed severity | Decision of the person                  |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------- |
| HC-1 | A3   | Five tries with a recovery code ended with status 400. The person had put in two codes at once; the field takes one, and by the code the page says only "Something went wrong. Try again." "Copy" copies all ten codes together | minor             | backlog: "we can skip recovery testing" |
| HC-2 | all  | "ui is terrible right now": all three applications look unfinished                                                                                                                                                              | to be decided     | slices of its own proposed              |
