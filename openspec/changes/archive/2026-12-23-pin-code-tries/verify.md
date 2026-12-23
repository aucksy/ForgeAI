# Verify: pin-code-tries (R-1184), 23 Dec 2026

Written by the build chat from the green test run and its own live reads. The code itself had a review by a fresh reviewer (PASS, card R-1184). No screen changed, so there is no picture.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | many guesses in the same moment | phoneCode.test.mjs, "R-1184" tests: 41 guesses in the same moment, run 51371219482 | PASS |
| 2 | the fifth try is right | phoneCode.test.mjs, the fifth try right, run 51371219482 | PASS |
| 3 | a dead code stays dead | phoneCode.test.mjs, a dead code, run 51371219482 | PASS |
| 4 | a call to the old way | live-checks.md, rows 1 to 5; phoneCode.test.mjs, the closed way for each purpose, run 51371219482 | PASS |
| 5 | still works: verify with WhatsApp | phoneCode.test.mjs and phoneInbound.test.mjs, run 51371219482 | PASS |
| 6 | still works: the screens ask which way is on | phoneCode.test.mjs and phoneInbound.test.mjs, run 51371219482 | PASS |
| 7 | still works: the old way when "Verify with WhatsApp" is off | phoneCode.test.mjs and phoneInbound.test.mjs, run 51371219482 | PASS |
| 8 | the database cannot be read | phoneCode.test.mjs and phoneInbound.test.mjs, run 51371219482 | PASS |
| 9 | still works: ForgotPin.tsx in both ways | phoneCode.test.mjs and phoneInbound.test.mjs, run 51371219482 | PASS |
| 10 | still works: SignInForms.tsx in both ways | phoneCode.test.mjs and phoneInbound.test.mjs, run 51371219482 | PASS |
| 11 | many asks in the same moment | phoneCode.test.mjs and phoneInbound.test.mjs, run 51371219482 | PASS |
