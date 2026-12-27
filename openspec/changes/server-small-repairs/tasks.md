# Tasks (deploy/hq, deploy/panel, apps/hq)

Each named test ran alone on the laptop on 24 Dec 2026, 18:38 to 18:44 IST: green on the new code, and the new tests red on the old code. The cloud run follows.

- [x] 1.1 `deploy/hq/web.js`, `deploy/hq/api.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`: the pop-up that can be tried again. Proof: `deploy/hq/hq.test.mjs`, three tests C-93.
- [x] 1.2 `deploy/hq/api.js`, `deploy/hq/alarmPhones.js`, `apps/hq/public/logic.js`: the line "Not saved" and three changes with a line of their own. Proof: `deploy/hq/hq.test.mjs`, two tests C-75; `deploy/hq/appPhone.test.mjs`, test R-1249; `apps/hq/test/logic.test.mjs`; `deploy/hq/signOutAll.test.mjs` stays green.
- [x] 1.3 `deploy/panel/assist.js`: the refusal before the speech; unsure is not "not paid". Proof: `deploy/panel/assistCredits.test.mjs`, four tests D-31 and one R-1249; `deploy/panel/assist.test.mjs` and `deploy/panel/assistPlan.test.mjs` stay green.
- [x] 1.4 `apps/hq/public/app.js`: true words. Proof: `deploy/hq/hq.test.mjs`, test D-43.
- [x] 1.5 `deploy/panel/razorpayTestMode.check.mjs`: 75 also after a throw. Proof: `deploy/panel/razorpayExit.test.mjs`, 2 tests.
- [x] 1.6 `deploy/panel/voice.js`, `deploy/panel/assist.js`, `deploy/panel/help.js`, `deploy/panel/aiMatch.js`, `deploy/hq/english.js`: the log keeps the status and a short code. Proof: `deploy/panel/brokenBody.test.mjs`, tests R-1249, and `deploy/panel/help.test.mjs`; `deploy/panel/voice.test.mjs`, `deploy/panel/aiMatch.test.mjs` and `deploy/hq/english.test.mjs` stay green.
- [x] 1.7 Red before: each new test of `deploy/hq/hq.test.mjs`, `deploy/hq/appPhone.test.mjs`, `apps/hq/test/logic.test.mjs`, `deploy/panel/assistCredits.test.mjs`, `deploy/panel/brokenBody.test.mjs`, `deploy/panel/help.test.mjs` and `deploy/panel/razorpayExit.test.mjs` run once against the old code, then green on the new code. The two tests named "still works" are green on both.
- [x] 1.8 `docs/changes/R-1249.json`; `docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md`; `docs/system-map/features.json`, rows F-server-119, F-server-206 and F-server-214.
- [x] 1.9 A fresh critic read the plan and the code; the finds are answered in `review.md`.

No news entry for gym owners: there is nothing new to use. An owner whose assistant is paused or at a limit reads the same words as before, only earlier.

## Open from build

None.
