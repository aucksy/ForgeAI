# Tasks: today-rows-end

## 1. apps/dashboard: rules

- [x] 1.1 src/crm/logic/messageMarks.ts: `wroteAbout(mark, kind, now)` (D2) and `writtenLast(list, idOf, written)` (D3); src/crm/shop/messageMarks.ts: `useWrittenOrder()`. Proof: test/crm/messageMarks.test.ts, new cases: same kind, 'other', another kind, 3 days old, none; both parts keep their order.
- [x] 1.2 src/crm/logic/needsYou.ts: kind 'call-today', `callsToday`, `callLine` (D1). Proof: test/crm/needsYou.test.ts, new cases: due today, late, later, no day, closed, a join request, a desk request, no number; 1 and 2 people; 0 gives null; `needsItems` never holds the kind.
- [x] 1.3 src/crm/logic/selfJoin.ts: `waitsOnToday(row, today, moneyIn)` (D4). Proof: test/crm/selfJoin.test.ts, new cases: later day, today, past day, no day, paid, money in, trial that runs, trial that ended.

## 2. apps/dashboard: screens

- [x] 2.1 src/crm/ui/NeedsYou.tsx, NeedsYouCard: the line of D1 as the last line, only with `canOpen(role, '/enquiries')`.
- [x] 2.2 src/crm/ui/screens/Today.tsx: MessageNudges with D2 and the words W3 to W6; `useWrittenOrder` and `writtenLast` for "Talk to these members" and "Losing the habit" (D3).
- [x] 2.3 src/crm/ui/screens/Enquiries.tsx: export `FollowUpSheet`; props `note`, `onSaved` and `onlyIfOpen` (D5).
- [x] 2.4 src/crm/ui/JoinedOnlineCard.tsx: D4 and D5 with W7 to W10; src/crm/ui/RequestLander.tsx: `onShow`.
- [x] 2.5 src/crm/lang/hinglish.ts: W3 to W10. src/crm/logic/whatsNew.ts: a new waiting entry for the next deploy after 26 Dec 2026. deploy/panel/helpArticles.js: one sentence in the article about joining online. docs/system-map/features.json: F-panel-507 and F-panel-508.

## 3. Browser tests: new apps/dashboard/e2e/today-rows-end.spec.mjs (pretend server, phone 360 x 780 and computer 1280 x 800, dark, with pictures)

- [x] 3.1 Join request: "Call later", "In 3 days": the row goes, the bar says W10, the server has the day; "Undo" brings the row back; again, then 3 days later the row is back. "Decline" with a reason: the row goes and the server has the reason. No internet: the buttons are off. On the day "Needs you" counts the request.
- [x] 3.2 Not on the row: "Call later" with a trial that runs; a request with a later day that is paid still shows; the alert of a request with a later day opens its form, and "Call later" on that row takes it away. Payments that cannot be read hide nobody and stop "Decline".
- [x] 3.3 "2 people to call today" with one late and one due today, beside one join request, one later and one with no number: a tap opens Enquiries with both names; the badge number does not count them; the front desk sees it.
- [x] 3.4 In e2e/member-told-right.spec.mjs with its pretend notes: three plans that end, one note of 'ending' and one notice to the whole gym: the line says "2 more members to remind before their plan ends"; people with a note stand last, also in "Losing the habit"; a tap on "Message" moves no row, a later reading does; only a member with no number left: no line; after 3 days it is back. Notes that come after the desk touched the page move no row.

## 4. Proof and landing

- [x] 4.1 (27 Dec 2026: whole run 51995607016 of the joined code, all green, 1,141 browser tests) Push to check/build/today-rows-end and read the whole run; these must stay green: selfjoin-uat, jointrial-uat, joinpay-uat, request-done-by-hand, r978-uat, r1124-see-request, r1189-desk-side, join-answer-bell, desk-day-fixes, r608-uat, launch-uat, messages.
- [x] 4.2 (review.md; 19 pictures and the 2 new pictures of the day box read) A fresh reviewer reads the code; the pictures are read with the design skills; repair each real find.
- [ ] 4.3 After the panel of 26 Dec 2026 is live: merge the newest main, push to land/today-rows-end and read the result.
- [x] 4.4a A fresh agent writes verify.md, one row for each scenario with its exact title (27 Dec 2026: 25 PASS).
- [ ] 4.4b verify.md, the live part: after the owner's yes and the deploy: a dated live look on the test gym. Then archive.

## Open from build
