# Verify: signed-out-browser-keeps-nothing (F555, R-1226)

Fresh verifier, 24 Dec 2026, 05:10 IST, on commit 298ce97c1. Each named test was opened and read. Not live. No scenario needs the live server; after the panel deploy the version page is enough (task 2.1).

Short names for the proof:

- **CI** = run 51460357725, on commit b65e07d1b; no code of this plan changed after it. Its two red jobs are not from this plan (see records-stay-guarded/verify.md).
- **unit** = apps/dashboard/test/crm/signOutClean.test.ts, 14 of 14.
- **page** = apps/dashboard/test/crm/r950Join.test.ts, 8 of 8 (runs the real `forgetPerson` from the page's source).
- **J20, J21** = apps/dashboard/e2e/online.spec.mjs. **selfjoin**, **joinpay**, **r950** = the join page's browser tests in the same folder. All green, on stand-in servers.
- **gone** = `expectJoinerGone` (e2e/joinerGone.mjs): reads the tab's store, the hidden boxes, ticks, photo, errors and the page text. `expectJoinerHeld` runs before it, so it can fail.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | Put a gym online, then sign out | J20: no key of the browser holds a member, the server has the record; unit "Put a gym online, then sign out". In full: apps/dashboard/e2e/online.spec.mjs, apps/dashboard/test/crm/signOutClean.test.ts; green in run 51501110120 | PASS |
| 2 | A save during the copy | unit "A save during the copy": the later text stays as an only copy, also after sign-out. In full: apps/dashboard/test/crm/signOutClean.test.ts; green in run 51501110120 | PASS |
| 3 | A save at the end of the copy | unit "a payment saved in another tab while the old key is retired" and "that last send fails" (every record still here). The card's words: J21, the same error path of GoOnlineCard.tsx, "Nothing in this browser was lost. Tap the button again to continue.". In full: apps/dashboard/test/crm/signOutClean.test.ts, apps/dashboard/e2e/online.spec.mjs; green in run 51501110120 | PASS |
| 4 | Sign in to a gym over a gym that was never sent | unit, for 7 lists, among them enquiries, expenses and workout plans; the sign-in forms never pass `sentText`. In full: apps/dashboard/test/crm/signOutClean.test.ts; green in run 51501110120 | PASS |
| 5 | A copy that was set aside earlier | unit "sign-out and page open leave every set-aside copy"; J20 (page open with nobody signed in, and after going online); a dead key runs the same clean-up (source test). In full: apps/dashboard/test/crm/signOutClean.test.ts, apps/dashboard/e2e/online.spec.mjs; green in run 51501110120 | PASS |
| 6 | Unsent payment at sign-out | unit: the clean-up never opens that store; offlinePayments.test "signed out and in again": the payment is sent. In full: apps/dashboard/test/crm/signOutClean.test.ts, apps/dashboard/test/crm/offlinePayments.test.ts; green in run 51501110120 | PASS |
| 7 | Demo gym | demo.spec "J-DEMO": the browser's whole store is the same before and after. In full: apps/dashboard/e2e/demo.spec.mjs; green in run 51501110120 | PASS |
| 8 | Join sent | selfjoin "a reload half-way": held before, gone after, also after a reload; r950 with a photo | PASS |
| 9 | Join online with a payment | joinpay "online on (test mode)": after a reload the plan, "Pay ₹2,000 now" and its link show, nothing of the person. In full: apps/dashboard/e2e/joinpay-uat.spec.mjs; green in run 51501110120 | PASS |
| 10 | A tab from before this fix | selfjoin: the person is written back into the finished tab, a reload empties it. In full: apps/dashboard/e2e/selfjoin-uat.spec.mjs; green in run 51501110120 | PASS |
| 11 | Join as a member already | selfjoin "already a member here": the words, and gone. In full: apps/dashboard/e2e/selfjoin-uat.spec.mjs; green in run 51501110120 | PASS |
| 12 | Join sent twice | selfjoin: two clicks on "Send", one request. In full: apps/dashboard/e2e/selfjoin-uat.spec.mjs; green in run 51501110120 | PASS |
| 13 | Join refused | selfjoin R-946 (English and Hindi): lost answer and STILL_SAVING, every box stays. The other refusals (BAD_NAME, BAD_PLAN, TOO_MANY ...) are read in the page, not tapped; page counts exactly 6 calls of `forgetPerson`. In full: apps/dashboard/e2e/selfjoin-uat.spec.mjs, apps/dashboard/test/crm/r950Join.test.ts; green in run 51501110120 | PASS |
| 14 | Join at a closed gym | selfjoin "R-1226 page": CLOSED and NO_GYM, held before, gone after, also after a reload. In full: apps/dashboard/e2e/selfjoin-uat.spec.mjs; green in run 51501110120 | PASS |
| 15 | Join from the app | r950 "R-1055: from a new app": "Back to MettleUp" shows, gone, also after a reload. In full: apps/dashboard/e2e/r950-join-uat.spec.mjs; green in run 51501110120 | PASS |

PASS 15, NOT PROVEN 0, LIVE LATER 0.

## Finds

1. Small. tasks.md 1.1b and 1.2 are still open ("Browser part: CI"). The browser tests ran and passed in CI, so they can be ticked.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- gym panel version faa8c9e3 (24 Dec 2026, 11:49 IST), the live files are the same as the tested build of 3358059ff

## Full test names (24 Dec 2026, Websites chat)

- "In full" in a row writes out the short name of the list at the top; the judgement of the fresh verifier is not changed. Run 51501110120 is the full green run of 3358059ff, the build that is live. In its log I found each of these test files, or for deploy/hq and scripts the titles of their tests.
