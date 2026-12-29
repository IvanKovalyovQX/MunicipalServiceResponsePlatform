# How to use the held stack

- Residents https://localhost:5373, staff portal https://localhost:5374, admin panel https://localhost:5375, files https://localhost:5379. Emails: Mailpit http://localhost:8025 (shared: only read, never delete).
- Kit: /private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts (WebKit, fixtures for accounts and complaints, `window()` gives a page with a session). Example: smoke.mts beside it.
- Run a script (.mts, kept in /private/tmp/claude-501/s/779546237886/scratchpad/hold92):
  `cd /private/tmp/claude-501/s/779546237886/scratchpad/hold92; NODE_EXTRA_CA_CERTS=$(grep -oE "/var.*pem" hold.log) node --import /Users/ivn/Documents/github/mspr/tests/api/node_modules/tsx/dist/loader.mjs my.mts`
- The journeys in tests/e2e/src show how data is made and which steps there are.
- Do not stop the stack. If it does not answer: say so.
