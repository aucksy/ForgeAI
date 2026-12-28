# The owner sees every change, and a test link rings no phone (change id: owner-sees-every-change, card R-1368)

Read in the code of 27 Dec 2026 (6c3098e50). Nothing live was read. Source: audit finds D-58 (3) and A-13 (1).

## Mentor view

- **Right problem: yes.** (D-58) The card "MettleUp access" promises the owner every action of MettleUp on the gym. It left out 15 kinds: delete requests, payments, AI credits, the AI Assistant's limit and the web page. (A-13) A desk that tries a payment company in test mode sends a real "please pay" to a real phone, and nobody can pay it.
- **Simpler way:** change the words of the card to "some actions". Not good: the owner has a right to know, and the lines are kept already.
- **What not to build:** a second list, a filter, or alerts for each line.
- **My recommendation:** name the kinds in the list; hand over a reason only where HQ says that the owner reads it; hold the pop-up of a request that has only a test link.

## Owner summary

1. **Help and feedback, "MettleUp access".** You now also read when MettleUp confirmed or did not confirm your payment, wrote down or closed a delete request, changed your AI credits or limits, or switched your web page off or on.
2. **Test payments.** You try Razorpay, PhonePe, Paytm or Cashfree in test mode. The member's phone no longer rings with "please pay". When your gym has a UPI ID, the request can really be paid, so it rings as before.
3. **A changed UPI ID.** The desk asks again for the same dues. The member then sees the UPI ID that the gym has now, not the old one.
4. **HQ.** The Log page says that a look or a change made straight in the database is not in its list. HQ also reads which of its notes the gym owner sees.

**Cost.** Rs 0. One small database step (0221), one panel deploy and one HQ deploy, each on your yes. No app release.

**Questions for you:** none.

Who sees what, and the other side: design.md.

## Root cause

- **What was missed:** new kinds of HQ action came later (payments, credits, web page), and nobody added them to the owner's list; the feed of paid requests looked at the mode, the feed of open ones did not.
- **First stage that could have caught it:** the plan of each new HQ action, question "who else must see this?".
- **Type:** TWIN-NOT-UPDATED. Stage fix: hqAccess.test.ts holds the list of kinds, and the database test holds the same list.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Looks in HQ without support access are not in the owner's list, and the card says so (R-1250) | ForgeAccessCard.tsx | Kept |
| Only owners read the list | 0030 | Kept, tested |
| R-945: a payment in test mode is no money | deploy/hq/payFeed.js | Kept, and now for open requests too |
| R-528: the desk may ask without an online way to pay | deploy/panel/pay.js | Kept |

## Impact

supabase/migrations/0221_owner_sees_every_change.sql and its test; apps/dashboard/src/crm/auth/hqAccess.ts; apps/hq/public/app.js; deploy/hq/payFeed.js; deploy/panel/pay.js; deploy/panel/helpArticles.js; tests: hqAccess.test.ts, payFeed.test.mjs, pay.test.mjs.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel and HQ, not the Android app
- Critic review: done 27 Dec 2026, 8 points, all answered (review.md)
- No new design: more lines in a list that exists
- Needs his own yes later: database step 0221, the panel deploy and the HQ deploy
