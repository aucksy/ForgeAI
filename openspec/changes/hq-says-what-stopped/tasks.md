# Tasks: hq-says-what-stopped (R-1416)

## 1. deploy/panel
- [x] 1.1 jobWatch.js, worker.js, help.js, assist.js (D1, D2). Proof: deploy/panel/jobWatch.test.mjs.
- [x] 1.2 gymPage.js (D5). Proof: gymPage.test.mjs "money words".
- [x] 1.3 razorpayTestMode.check.mjs (D6). Proof: jobWatch.test.mjs, last test.

## 2. deploy/hq and apps/hq
- [x] 2.1 panelWatch.js, billing.js, api.js, english.js (D1 to D4). Proof: panelWatch.test.mjs, english.test.mjs.
- [x] 2.2 apps/hq/public/logic.js: the 4 lines, the number, the sound, `rupees`. Proof: panelWatch.test.mjs.

## 3. scripts and .github
- [x] 3.1 library_look.py, library-accepted.json, library-look.yml (D7). Proof: test_library_look.py.

## 4. Check and land
- [x] 4.1 A fresh helper reads the plan and the code. Proof: review.md.
- [ ] 4.2 check/ run green, then land/. Proof: run ids.
- [ ] 4.3 Live after his yes: HQ first, then the panel. Then read the row 'job:pay' (a count) after 10 minutes. Proof: dated look.
- [ ] 4.4 verify.md by a fresh agent, archive.
