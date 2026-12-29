# Tasks: server-gives-the-right-reason (R-1418)

## 1. deploy/panel
- [x] 1.1 usageHiccup.js, assist.js, aiMatch.js, voice.js (D1, D2). Proof: usageHiccup.test.mjs, assist.test.mjs and voice.test.mjs "R-1418".
- [x] 1.2 leads.js (D3). Proof: leads.test.mjs "limits".

## 2. apps/dashboard
- [x] 2.1 public/home/home.js (D3). Proof: e2e/landing-lead.spec.mjs L5b.
- [x] 2.2 assistant/api.ts, lang/hinglish.ts (D4). Proof: e2e/not-twice-in-sight.spec.mjs, the question test.

## 3. supabase/tests
- [x] 3.1 uat_limits_at_the_edge.sql (D5). Proof: the database run 52631454273, 30 Dec 2026: 21 of 21, and every older database test green.

- [x] 3.2 pay.test.mjs (amounts that are refused, and the two edges) and hosts.test.mjs (a demo request while the website is hidden). Proof: both green at home, 30 Dec 2026.

- [x] 3.3 The 10 points of the reader (D6 to D8, the voice words, Hinglish, the tests). Proof: review.md; pay.test.mjs, feeAsks.test.ts, voice.test.mjs, assist.test.mjs, aiMatch.test.mjs, limitsAtOnce.test.mjs, todayApiVoice.test.ts "R-1418", 30 Dec 2026.
- [x] 3.4 Three more tests of the list: the headers of the gym server's answers (proxy.test.mjs), the app file and the Google Play file (hosts.test.mjs), the 5 minutes to make a receipt (pay.test.mjs). Proof: green at home, 30 Dec 2026.

## 4. Check and land
- [x] 4.1 A fresh helper reads the plan and the code. Proof: review.md.
- [ ] 4.2 check/ run green, then land/. Proof: run ids.
- [ ] 4.3 Live with a panel deploy after his yes. Proof: dated look.
- [ ] 4.4 verify.md by a fresh agent, archive.
