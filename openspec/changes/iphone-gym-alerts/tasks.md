# Tasks: iphone-gym-alerts (F444)

A medium-effort builder follows these with no decision. Read proposal.md "Decisions" questions and design.md D1-D13
first. Paths under apps/mobile/ start at apps/mobile/. "Test first" means: written first, pushed, red in CI, then the
fix. Nothing heavy on this laptop: tests run in GitHub Actions.

## 0. Start

- [ ] 0.1 Check: Gate: proposal.md has "Owner yes" with his words; questions 1 and 2 answered. If question 1 is B or question 2 is B, stop and ask the main chat for the changed tasks. Proof: the Gate lines quoted in the card.
- [ ] 0.2 Check: 1b (desk-adds-missing-member) has landed on main. Fresh worktree of origin/main. Proof: the 1b merge commit on main.
- [ ] 0.3 Card `docs/changes/R-1098.json` (or the build row the main chat names) with the gates as the other cards. Proof: the card passes CI.

## 1. Gym server (deploy/hq)

- [ ] 1.1 Probe first (D1). `.github/workflows/apns-probe.yml` (workflow_dispatch only): writes a 10-line Worker that does `fetch('https://api.sandbox.push.apple.com/3/device/' + '0'.repeat(64), {method:'POST', headers:{'apns-topic': 'com.mettleup.app','apns-push-type':'alert'}, body:'{"aps":{}}'})` and returns `status + ' ' + text`; runs `npx wrangler dev --remote` with the existing Cloudflare secret (nothing is deployed), curls it once, prints the answer. Pass: Apple's own answer (403 with `MissingProviderToken`, or 400 with a reason). Fail (a connection or protocol error): stop and report to the main chat (question 1, B). Proof: run id and the printed answer.
- [ ] 1.2 `deploy/hq/apns.js`: `isApnsAddress(t)` (D2), `apnsToken(env, now)` (D4, cached 40 min), `toApns(message)` (D3), `sendApns(env, address, message, {fetchImpl, now})` returning `{ok}` / `{dead:true}` / `{failed:true, status, reason}` (D5, one retry on 403 token reasons). Proof: the 1.4 tests.
- [ ] 1.3 push.js: where each address is sent, Apple addresses go to `sendApns`, the rest as today; dead Apple addresses join the same `dead` list for `hq_push_drop`; with `APNS_KEY_P8` or `APNS_KEY_ID` missing, Apple addresses are skipped and their notes stay open (D5). Proof: the 1.4 tests and push.test.mjs.
- [ ] 1.4 Test first `deploy/hq/apns.test.mjs`: shape routing (64 hex -> Apple; a Google address -> Google); the token header and claims, and its signature verifies with the public key of a P-256 key made in the test; `toApns` keeps title, line, tag (cut to 64 bytes), and the `body` dictionary; 200 -> ok; 410 -> dead; 400 BadDeviceToken -> dead; 403 ExpiredProviderToken -> one new token, one retry; 429 -> failed; missing secrets -> Apple skipped, Android sent. push.test.mjs Android cases unchanged and green. Proof: red then green run ids.

## 2. Member app (apps/mobile)

- [ ] 2.1 `src/tracker/services/workoutAlerts.ts`: `ensureGymNoticePermission()` (D6), sharing the iPhone once-per-run flag with `ensureRestAlertPermission()`; then the push save. Replace `ensureAlertPermission()` at `askGymMessages()` in `src/shop/gymMessagesAsk.ts` (1b task 8.2; 1b removed the 3 join asks: F450), and `src/components/settings/GymSettings.tsx:125` (not :167, the reminders switch: R5). Proof: the 2.4 tests.
- [ ] 2.2 `src/shop/pushToken.ts` (D7): load expo-notifications on iPhone, drop the 2 Android gates, Android channel setup stays Android-only, save with the platform; "allowed" on iPhone = `iphoneAlertPermission().granted === true`. Proof: the 2.4 tests.
- [ ] 2.3 Open-app banner (D8) in the iPhone handler (workoutAlerts.ts:275-292) and the tap route reader (D9) in `src/tracker/services/workoutAlerts.ts:645-648` (design R9) (accepts the `body` dictionary and the `body` string). Since change 1b (desk-adds-missing-member, W5) the tap passes `(route, data)` and `noteKindFromTap(data)` (src/shop/pushPlan.ts) reads the note kind: make it read the iPhone `body` dictionary too, so a tap on 'joined' or 'desk_added' opens the Workout tab with the "membership is verified" card on iPhone as on Android (F445). Proof: the 2.4 tests.
- [ ] 2.4 Tests first: `test/shop/pushTokenIphone.test.ts` (iPhone saves 'ios' when allowed + switch on + terms; not allowed -> no save; Android still 'android'); `test/tracker/gymNoticeAsk.test.ts` (Android -> ensureAlertPermission; iPhone -> one ask per run, none when already asked by rest alerts, save after); open-app handler shows gym notes on iPhone and still shows rest alerts; route reader both shapes. If an import breaks test collection, add it to the alias list in vitest.config.ts. Proof: red then green run ids.

## 3. iPhone build, notice, words, key tool

- [ ] 3.1 `.github/workflows/ios-release.yml`: remove the R-900 step (lines 104-115). `app.json`: expo-notifications plugin option `"mode": "production"`. Proof: the next signed run's export shows `aps-environment` production (only after his App ID step; until then, do not run the signed job).
- [ ] 3.2 Notice (D10): `docs/legal/privacy.body.html` line 95, the Apple processors row, "What changed"; the Hindi notice the same; `docs/legal/data-flows.json` "member-push-token". If 1b's notice update has not shipped, put the lines into it (no second date move); else move "Last updated" and TERMS_AGREED_VERSION to the deploy day. Keep test/shop/termsReask.test.ts green. Proof: run id.
- [ ] 3.3 Words: member What's new and ADMIN_NEWS (`apps/dashboard/src/crm/logic/whatsNew.ts`) exactly as design "Words"; help article `deploy/panel/helpArticles.js` 'member-messages' (or the article on replies) gets the "help article on replies" line from design "Words", word for word Proof: commit.
- [ ] 3.4 Key tool (D12, only with his yes on question 2 A): `D:/Brain/tools/keys/key-drop.ps1` "Pick a file" for multi-line keys; keys.json entries `APNS_KEY_P8` (file, forgeai-hq secret) and `APNS_KEY_ID` (line, forgeai-hq secret); HQ folder fixed. Dry run with a made-up file to a test secret name, then delete that test secret. Proof: the dry run output.

## 4. Tests and UAT (Full lane)

- [ ] 4.1 Regression: Android u1023 and the join flows (the ask shows once); push.test.mjs; ios-rest-alert flows. Proof: run ids.
- [ ] 4.2 Every UAT type (Full): allow, don't allow, allowed before (rest alert), switch on later, switch off, leave gym, app open banner, app closed tap, Monday and 1st of the month, his phone settings. Proof: run ids, pictures.
- [ ] 4.3 iPhone flow `apps/mobile/qa/ios-f444-gym-push.yaml`, its step in ios.yml beside the R-858 step: join the QA gym with messages on -> Apple's pop-up -> Allow; then `xcrun simctl push` an Apple-shaped gym reply (from `toApns` of a sample message) while the app is open -> banner shows; again with the app in the background -> tap -> the conversation opens. Pictures at each step, read. Proof: run id.
- [ ] 4.4 Fresh-eyes review (fresh-eyes-screens): iPhone member, moment "my gym replied and I want to see it". Pictures: the pop-up, the banner, the opened conversation. Proof: the report.

## 5. Live, preview and proof (all after his "release"; rule live-server-proof)

- [ ] 5.1 Apple setup. DONE 18 Dec 2026 in his simpleapps108 Chrome with his yes ("logged in.. YES", main chat): (a) Push Notifications ticked and saved on App ID com.mettleup.app (S65XBLXCHH). Apple said existing provisioning profiles must be made again; ios-release.yml signs automatically, so the next signed build makes new ones (builds before this change still drop `aps-environment` through the R-900 step, so they are not affected). (b) APNs key "MettleUp push" registered: Key ID 8PFVL4Y2F8 (not secret), Sandbox & Production, Team Scoped, Team 6LR22K4WZ9. Left for the build: (c) (only he: Apple allows one download) he downloads the key file; (d) after task 3.4 builds the "Pick a file" button, the file goes in through the "Add a key" box as `APNS_KEY_P8`, and `APNS_KEY_ID` = 8PFVL4Y2F8 goes in the same box as a one-line entry. Proof: `wrangler secret list --name forgeai-hq` shows both names.
- [ ] 5.2 In `deploy/hq/`: HQ Worker deploy (first, D13). Live read: none yet (no iPhone address). Proof: the `wrangler deploy` version id (R12).
- [ ] 5.3 TestFlight build (ios-release.yml). Proof: run id and the export's `aps-environment` production line.
- [ ] 5.4 In `apps/mobile/` on his iPhone: Timed live journeys on his iPhone (only he has it; they go in his "what to try" list). The build chat reads each answer in the Supabase SQL editor (his personal Chrome window) and writes the date, time and answer here (proof: the dated reads and his pictures):
  - L1 He opens his gym with "Messages from my gym" on and taps Allow. Read: `select platform, count(*) from
    member_push_tokens where gym_id = '7990a942-57f3-4154-bbaf-935bab0aa342' group by 1`. Pass: ios 1 or more.
  - L2 The owner replies to his iPhone member's message. Read: `select kind, created_at, done_at, why_done from
    member_push_notes where gym_id = '7990a942-57f3-4154-bbaf-935bab0aa342' and created_at > now() - interval '1 hour'
    order by created_at desc limit 3`. Pass: `gym_reply` `sent` within 120 s, AND his picture of the iPhone pop-up
    (`sent` is written before the send).
  - L3 He taps the pop-up. Pass: his picture of the opened conversation.
  - L4 Android regression: the owner replies to his Android member. Same read and picture. A miss is a finding: fix it before 5.6. Proof: each read with its date and time, and the pictures.
- [ ] 5.5 docs: system map rows in `docs/system-map/features.json` (member pop-ups: iPhone path), `wi` F444, `sources` ["openspec/changes/iphone-gym-alerts"]. Proof: the row.
- [ ] 5.6 openspec: a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario title, with proof and PASS; the live scenarios quote 5.4's dated reads.

## 6. Review fixes (18 Dec 2026; design R1-R15; do these with the section they touch)

- [ ] 6.1 R1 (with section 2): `src/shop/termsReask.ts` `shownFeatures` without the iPhone 'messages' filter; the terms-changed sheet starts from saved values; `src/components/settings/settingsLines.ts:101` shows "Reminders" on iPhone; `src/app/settings/notifications.tsx` on iPhone shows only `GymMessagesSwitch` and `NOT_ON_IPHONE_YET`. Flip `test/shop/termsSheetOnce.test.ts:194`; tests: iPhone join box shows Messages ON; terms sheet on iPhone starts OFF for a member saved OFF; Settings on iPhone lists Reminders; the page shows only the messages switch. Proof: run ids.
- [ ] 6.2 R2, R5, R6, R9 (with section 2): noticeTaskSync split; `getReady` Android-only task; GymSettings.tsx:125 only; the iPhone off hint; no sound during a live workout. Tests for each. Proof: run ids.
- [ ] 6.3 R3, R4, R8, R11 (with section 1): `deploy/hq/api.js` `sendOne` routes by shape; the Google path skips and never drops a 64-hex address; retries counted; Apple stops after a second token 403; aligned `iat`. Tests in apns.test.mjs and push.test.mjs (Google path given a 64-hex address -> not sent, not dropped; help reply to an iPhone -> Apple). Proof: run ids.
- [ ] 6.4 R7: update 1b's `test/shop/pushTokenAfterTerms.test.ts` iPhone case. Proof: run id.
- [ ] 6.5 In `.github/workflows/ios-release.yml` and `deploy/hq/`: R10, R12 (with 1.1, 3.1, 5.2, 5.3): probe pass rule; the exported-app entitlement step; the deploy version id. Proof: the run ids and the deploy version id.
- [ ] 6.6 In `apps/dashboard/src/crm/logic/whatsNew.ts` and `docs/legal/privacy.body.html`: R13: build the agreement part as his question 3 answer says (A: migration only with his yes naming it). DECIDED 18 Dec 2026: B. Build the ADMIN_NEWS line and the dated Apple line in the carrier list only; no migration. Proof: the commit and the CI run id.
- [ ] 6.7 R14, R15 (with 3.2, 3.3): every line named in R14 and R15, word for word; `python scripts/legal_pages.py`; data-flows test green. Proof: run id.

## Open from build
