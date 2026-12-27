# Tasks: money that is not saved is said where the desk looks

Read proposal.md, design.md and the spec first. Copy each word of the table "Words" letter by letter. Nothing heavy on the laptop. One builder.

## 1. Data
- [x] 1.1 Test first: apps/dashboard/test/crm/offlineMoneySaid.test.ts, with the helpers of offlineReview.test.ts (lines 325-350): each scenario of the second requirement; `stuckIds` and `heldMoneyOf` for a refused payment, a refused sale with and without money, and money behind a refused new member (its name comes from the item); totals; the counts for sign out and branches; the words of "Clear offline copy"; the guard with an old copy (the second read finds the member: it is sent); `refresh()` returns true when an item was held. Proof: red on today's code, then green.
- [x] 1.2 src/crm/data/outbox.ts: `stuckIds`, `heldMoneyOf`, D1, the words of D4. src/crm/data/cloud.ts: D3, D4, D5, D6. Proof: 1.1, and offlineReview, offlineDesk, offlinePayments and removeTestMember tests with no change to them.

## 2. Screens
- [x] 2.1 src/crm/ui/offlineContext.ts, src/crm/store.tsx (D1); src/crm/auth/PeopleScreen.tsx and src/crm/branches/BranchSwitch.tsx read the new counts; src/crm/ui/offline.tsx: `HeldMoneyLine`, `HeldMoneyMark`, the bar's line, the question, no "Save as cancelled receipt" when `memberMissing`. The role comes from `useCan`, as the bar does today. Proof: 1.1 and 2.3.
- [x] 2.2 The seven places of D2. A source test in offlineMoneySaid.test.ts holds the list of D2: file, component, how many times; and the files with a reason. A file under src/crm/ui that reads `outstandingP` or `unpaidP`, or calls a fee message of logic/whatsapp.ts, and is not in the list fails. Proof: that test, red first.
- [x] 2.3 e2e/offline-money-said.spec.mjs, phone 390x844 and computer 1280x900, light and dark, in the style of e2e/offline3.spec.mjs (it has no refused case: add one with the fake server's refusal): take ₹2,000 offline, refuse it as too old, look at the seven places as staff and as owner; a refused renewal; a refused new member with money, "Sign out" works; remove it; "Clear offline copy". Pictures. Proof: CI and the pictures.

## 3. Words and records
- [x] 3.1 src/crm/logic/whatsNew.ts, deploy/panel/helpArticles.js. Proof: test/crm/whatsNew.test.ts, deploy/panel/helpArticles.test.mjs.
- [x] 3.2 docs/system-map: the offline desk rows. Proof: the diff.
- [x] 3.3 One read of the live database, numbers only and no member rows: how many live plans have a member id that is not on their gym's list. More than 0: tell the main manager. Proof: the number with its time in verify.md. Done 23 Dec 2026, 21:10: 0 of 29.

## 4. Check and go live
- [x] 4.1 Fresh code review, pictures read, land/ branch, CI green. Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.
- [x] (live since the panel of 24 Dec 2026; the live look is at the end of verify.md) 4.2 One line in READY-FOR-MY-YES.md for the panel deploy (together with request-done-by-hand). Proof: the line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md, and after his yes the picture of the live line.

## Open from build

- 2.3 is written, not run yet: the browser test needs CI (parses; e2e lint has 0 problems). Its pictures are still to be read.
  Answer: it ran in the cloud on 24 Dec 2026 and is green (run 51428461687).
- Added to D2, because the requirement says "every screen that starts a fee message": the short line also stands in "Money owed" (ui/OwnerNumbers.tsx, each row opens the fee message) and in the fee messages one by one (ui/WhatsAppSheet.tsx, the sheet covers the list). The source test lists 9 places, not 7.
- Added to D4: after a removal or "Clear offline copy" the bar no longer says "All sent. Everything saved on this device is now online." That was not true for removed money.
- Added to D5: a sale made offline from now on keeps the member's name with it, so the guard can name a person who is gone. A sale kept before this change says "A member".
- The bar with several payments behind a refused new member (no words in the table): "{money} taken in {n} payments waits with this member and is not saved."
- The bar's "Offline: n waiting to send" no longer counts what was refused (D1 says "never as waiting to send").
- Question: the new lines are English only, as all words of ui/offline.tsx are today, also when the panel is in Hinglish. Keep it so? Answer: yes (sub-manager, 23 Dec 2026). The whole offline part is English today, and half of it in Hinglish reads worse. All its words together are a later item, P4.
- Code review 23 Dec 20:30: all 8 findings repaired (review.md). 2.3 now plays the real refusals and still needs its first CI run.
- No browser picture yet of three places from that review: the assistant's card, a renewal request's row, and the "one by one" messages for plans ending. The source test proves the first two are in the code; the pictures belong to 4.1.
- 3.1: proof 23 Dec 2026, after the merge with request-done-by-hand: whatsNew.test.ts, helpArticles.test.mjs and deploy/hq/english.test.mjs green on the laptop. The help has no article on working without internet, and a new title does not fit (HQ's list of titles and names holds 9,000 letters). So the two sentences stand in "Renew a membership or collect a payment". The news waits in ADMIN_NEWS_PENDING as `pending-offline-money-said`.
- 3.2: docs/system-map/features.json, rows F-panel-1023 (the waiting list) and F-panel-502 (the bar and the lines).
- After the merge the list test of D2 ("no other file asks for money") failed once in the first run on the laptop and passed (51 of 51) in two later runs with no change. The reason was not seen; that run took 9.8 seconds in place of 0.5, so a slow disk and the 5 second limit is likely, not proven.
