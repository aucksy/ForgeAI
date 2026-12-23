# Tasks (deploy/panel only)

## 1. The limit
- [x] 1.1 Test first: deploy/panel/phoneCode.test.mjs, five tests named "R-1184": 41 guesses in the same moment; the fifth try right and a dead code; asks in the same moment; a try that cannot be counted; the closed way for each purpose, also with an unreadable table. Proof: red on the code before (the right code accepted after 40 wrong ones).
- [x] 1.2 deploy/panel/phoneCode.js: the try and the ask are taken in one statement; the two routes closed while the inbound way is set up. Proof: phoneCode.test.mjs and phoneInbound.test.mjs, 49 of 49.

## 2. Landing (this folder goes to main only after 2.3: our code is public)
- [x] 2.1 Push land/pin-code-limit; ci.yml green. Proof: run 51371219482, all green; on main as 477dec4f1.
- [x] 2.2 The gym panel deploy from that commit. Proof: gym panel deploy 1, live 23 Dec 2026, 22:20 IST (Websites chat).
- [x] 2.3 Live check, no real number: an empty code for the made-up number 6000000000 to /api/phone-code/verify and a body with purpose "x" to /send must both answer 503 NOT_AVAILABLE, and /status must still say "inbound"; an old preview address without a sign-in must lead to the Cloudflare sign-in. Before the change /verify answered 400 WRONG_CODE (23 Dec 2026, 20:32). Proof: live-checks.md.
