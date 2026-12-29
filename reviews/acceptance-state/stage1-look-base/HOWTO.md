# Your disposable copy

Yours alone, with invented data. `localhost:<base>90` is the control page: a tool for testers, not a part of the product. Residents: `<base>73`, staff portal `<base>74`, admin panel `<base>75`, emails `<base>26`.

- Staff, password `Quiet-Meadow-2026`: `ex-w@example.test` = EX1 (executor of all West units of City A), `ex-e@` = EX3 (East, another unit), `pa-a@` = PA-A, `pa-a2@` = PA-A2, `co-a@` = CO-A, `ctrl-a@` = CTRL-A, `pa-b@` = PA-B (City B). `root@example.test` = PL, password `Root-Harbor-2026`; signs in on portal and admin panel. The six-digit codes are on the control page: 30 s, one use, reload for a fresh one.
- Residents, password `Sunny-Harbor-2026`: `r1@` (uk), `r2@` (en), `r3@example.test` (uk). Sign in yourself; "newResident" makes more (r4, r5...). At most 10 complaints a day each.
- One browser context per person. Cookies count for `localhost` without the port, so two people in one context sign each other out.
- Control calls ("call") use sessions of their own. r3's control session is ended; use r3 in the browser, or another resident.
- "files" uploads real photos and a video; "submitText" submits with your text; "decide", "close", "reopen", "reject" do it by API to prepare data. What a criterion tests, you do on the screen yourself.
- "clock" moves complaint-service only. File links use real time.
- "pauseProcessing", "submitProcessing", "resumeProcessing": a file that stays in processing.
- "loseAnswer": the request is carried out, but the web page gets a 502 instead of the answer.
- "endSessions": ends the sessions of a person, as if they had run out.
- Start again what you stopped, put clock, city and object back when done. "RESET" restores categories, reasons and settings, not complaints.
- Left by the preflight: complaints 100001 (rejected) and 100002.
- If the computer slept or an answer is a 500 about connections, it is a fault of the environment: note it and repeat.

## For stage1-look-base

- Ports: tester A 83xx, tester B 85xx, accessibility 87xx. Use only your own.
- Pages of the two-step set-up and the recovery codes: request access on the portal, approve as `root@` or `pa-a@`, open the link in the email, set a password, sign in.
- "Signed in without access" on the panel: sign in there as any staff member who is not `root@`.
- Pictures and notes go to your own folder: `reviews/acceptance-state/stage1-look-base/{a,b,nfr}`.
