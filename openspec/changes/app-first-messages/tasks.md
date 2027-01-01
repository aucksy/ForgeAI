# Tasks: app-first-messages

Build starts only with "Owner yes" in the Gate. The words stand in design D6. The states stand in D2.

## 1. Database (supabase)
- [ ] 1.0 Read the parts that no critic read (end of review.md) and write in design.md what each means for this change. Proof: the list with one line each.
- [ ] 1.1 supabase/migrations/0242_app_first_messages.sql, one transaction, `lock_timeout` 3 s, re-runnable, undo text at the top: the columns of D1; `_notice_who` and `_notice_due_p` (D2); `_notice_place` (D4); `_notice_words` and `_notice_inr` (D6); `desk_notice_look`, `desk_notice_send`, `desk_notice_marks` (D3); the fixed titles of D6; `_notice_words_forget()` and the keep rule (D9). `_message_quiet`, `member_messages`, `owner_messages` and `owner_withdraw_message` are changed by counted text swaps of the newest live text (the way of 0198), never by a new whole body: the quiet rule (D4), the own words and the late `quiet` (D1), the keys `notice` and `byName` in the owner's list, the emptied words on take-back (D9). Close each helper for public, anon and authenticated; open only the three `desk_` calls. Proof: 1.2.
- [ ] 1.2 supabase/tests/0242_app_first_messages.sql ("RESULT PASS"), red before the file: each scenario of "Gets it in the app is true", "Nobody is told twice", "A fee message keeps the amount off the locked phone", "The limits of the gym hold", "Only the right people send"; each row of the word table of D6 with the exact words; a shared number with no sure person = no_app for both; a booked plan, money paid online and a cancelled plan in the due amount; the amount that changed between look and send; a list with p_text = INVALID; the 3rd single message to one member = NO_PLACE and the 10 untouched; a fee message of 25 hours ago and a paid one = quiet in `member_messages`; the answer of `hq_push_next` for a fee list has no digit in title; two sends in two sessions give one message for each member; 1,000 people in less than 3 seconds, look and send; the same answer as `_report_reach` and `_roster_app_members` for each person; a later pay-by day = later; a PT-only member has a date; the nightly job empties old words, also for a gym on hold; deleting the person empties them at once; the paid fee message says "Your fees are paid. Thank you."; the undo and the file again. Proof: cloud run id.
- [ ] 1.3 supabase/tests/0008, 0025, 0042, 0106, 0136, 0151, 0196, 0198 and security.sql run again; security.sql names the three new calls. Proof: same run.

## 2. Gym panel (apps/dashboard)
- [ ] 2.1 apps/dashboard/src/crm/logic/appNotice.ts (new, pure): the four groups, the reasons, the WhatsApp order, the mark line. apps/dashboard/src/crm/logic/appSends.ts: `autoToday` (D5); apps/dashboard/src/crm/shop/messages.ts: `calmNudge` leaves notices out (D4), `whatsAppLeft` and `sentFromRow` (D7). Proof: apps/dashboard/test/crm/appNotice.test.ts and appSends.test.ts; one test reads the phone's days from apps/mobile/src/shop/autoReminders.ts and compares 60 days with `autoToday`, with days on which two reminders fall together; one test reads AUTO_CASES from that file and compares the order.
- [ ] 2.2 apps/dashboard/src/crm/shop/appNoticeApi.ts (new): the three calls, the once key, "no such function" = null (D8). apps/dashboard/src/crm/shop/messageMarks.ts: reads `desk_notice_marks` beside the WhatsApp marks with its own try and its own off switch (D7), in the demo only those (D11). Proof: apps/dashboard/test/crm/appNoticeApi.test.ts.
- [ ] 2.3 apps/dashboard/src/crm/ui/AppNoticeSheet.tsx (new) and apps/dashboard/src/crm/ui/screens/Members.tsx (D7). Proof: 4.1.
- [ ] 2.4 apps/dashboard/src/crm/ui/MessageSheet.tsx (new) in apps/dashboard/src/crm/ui/screens/MemberDetail.tsx, ui/TodayNeeds.tsx, ui/OwnerNumbers.tsx and ui/screens/Attendance.tsx, in place of WhatsAppSheet. Proof: 4.1.
- [ ] 2.5 apps/dashboard/src/crm/shop/MessagesSection.tsx: the personal messages open AppNoticeSheet; the sentence "Sent on WhatsApp only, one member at a time…" becomes "Goes to the app first. WhatsApp is there for the members the app does not reach."; the Sent list shows D6's line. Proof: 4.1.
- [ ] 2.6 apps/dashboard/src/crm/ui/MessagedMark.tsx and logic/messageMarks.ts: the newer mark (D7). Proof: apps/dashboard/test/crm/messageMarks.test.ts.
- [ ] 2.7 apps/dashboard/src/crm/demo/demoServer.ts: D11. Proof: apps/dashboard/e2e/demo-showcase-uat.spec.mjs.
- [ ] 2.8 apps/dashboard/src/crm/lang/hinglish.ts: each new word of D6. Proof: apps/dashboard/test/crm/hinglish.test.ts.

## 3. Worker, help, papers (deploy/panel, docs)
- [ ] 3.1 deploy/panel/proxy.js: 'desk_notice_send' in PUSH_RPCS. Proof: deploy/panel/proxy.test.mjs.
- [ ] 3.2 deploy/panel/helpArticles.js and deploy/panel/assistCatalogue.js: each article that names "WhatsApp all", "WhatsApp" on a member, or "WhatsApp only" gets the new steps (with `unreleased` until the live day); apps/dashboard/src/crm/logic/whatsNew.ts waiting entry 'pending-app-first': "Message members in the app with one tap. Open Members, pick a list such as “Has dues”, and tap “Message all”. WhatsApp is still there for members without the app." with the button "Open Members"; docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md. Proof: deploy/panel/helpArticles.test.mjs and apps/dashboard/test/crm/whatsNew.test.ts.
- [ ] 3.3 docs/legal/data-flows.json `gym-messages-to-members`: the own words with the fee amount, who sent it, 90 days; docs/legal/privacy.body.html and privacy-hi.body.html the same sentence. Proof: apps/dashboard/test/legal/dataFlows.test.ts.

## 4. Tests and UAT
- [ ] 4.1 apps/dashboard/e2e/app-first-messages.spec.mjs (new) and e2e/support.mjs: each panel scenario; 360 wide and computer, dark and bright, Hinglish; owner, desk, trainer; old server; offline; lost answer. The test server answers only what the real functions answer. Proof: run id, pictures read.
- [ ] 4.2 The tests of the impact map run again: e2e/sent-whatsapp-uat, messages, assistant-uat, member-told-right, offline-money-said, not-twice-in-sight, desk-day-fixes, desk-money-true, desk-request-parts, launch-uat, numbers, onelink-uat, r448-uat, today-calm, today-calm-rest, trainers-uat; a test that names a changed button is changed in the same commit. Proof: same run.
- [ ] 4.3 One emulator with the real app: a fee list arrives; the picture of the locked phone has no amount; the inbox has it. Flow in the part "uat" of qa-device (try-out round first). Proof: run id, two pictures.
- [ ] 4.4 iPhone: the present inbox test runs with one such message. Proof: run id, picture.
- [ ] 4.5 Real pictures of the build on a try/ branch (MAIN, 1 Jan 2027: never lab/ for the panel); fresh-eyes-screens reads them; MAIN asks the owner. Proof: his words in the Gate.

## 5. Land and live
- [ ] 5.1 docs/system-map rows; docs/OWNER-INBOX.md row F687; land/app-first with the whole cloud run. Proof: run id.
- [ ] 5.2 openspec/changes/app-first-messages/verify.md by a fresh reader, one row for each scenario. Proof: PASS rows only.
- [ ] 5.3 Live with his yes that names the panel deploy and 0242: panel, then 0242, then a dated live read of the three functions and their rights, and one send to one member in Crispy Curves. Proof: docs/qa/live-db-changes.txt.
- [ ] 5.4 D:/Brain/Handoffs/2026-12-23-new-setup/ANSWERS.md: "APP NOTICE FIRST IS LIVE". Proof: the line with its time.

## Open from build
