# ForgeAI progress

## Waiting for release (R-266: tag only when the owner says "release")
Cleaned 16 Nov 2026 (R-597): every line whose work is inside tag v0.78.0 (checked with git: each R-number's
commits are ancestors of v0.78.0, none after) moved to "## Done", block "0.73.0 to 0.78.0 RELEASED". Below: only what
is on main after v0.78.0.
R-667 (D-01, 29 Nov 2026): a tag or an upload is NOT shipped. A version moves to "## Done ... RELEASED" only when
docs/release/store-truth.json (the 6-hourly machine read of Google Play, store-truth.yml) shows it live; until then it
stays here, marked "tagged, not live yet". A release run's last step prints what each Play track really holds.

### 0.79.0, phone + watch (APPROVED: his "release", 15 Nov 2026 ~22:20 IST, R-592; 16 Nov: "Take best decisions
yourself to release whatever is pending", R-594b). What's new written (apps/mobile/src/lib/whatsNew.ts, entry 0.79.0
dated 16 Nov, 6 lines, 493 of 500 Play characters, R-597); the release commit only sets app.json to 0.79.0.
- R-598 MEMBER APP: the Workout tab's "Coming from Hevy or Strong?" card says "Everything stays on this phone." only to members NOT signed in (a signed-in member's workouts are copied to the MettleUp account; same check as the copy, useAccount account != null). Words unchanged. Test switcherLine. No What's new line.
- R-596 MEMBER APP: THE WATCH UPDATE POP-UP WAITS FOR A WATCH THAT IS OUT OF REACH (owner, 16 Nov 2026: "I do want
  the watch app new update pop issue fixed"; review G4; notes R-596). It showed for a paired watch out of reach,
  whose one button could only say "Your watch is not connected". Now it waits, reads again (20 s, then every 2 min
  for ~30 min, and on every return to the app) and shows once the watch is connected. Tests watchUpdate /
  watchUpdateCard; phone part u438 (flow uat-rel-r438-a step 1b). No What's new line (it fixes the 0.79.0 pop-up).
- R-586 MEMBER APP: "MESSAGE YOUR GYM" ASKS "WHO SHOULD READ IT?" (owner, 15 Nov 2026, "yes messages"; notes R-586).
  Question: "Gym owner" or one trainer by name (the member's own trainer first); Feedback and Complaint: "Gym owner"
  or "Gym admin" (owner + front desk, never trainers). Each message shows "To: ...". Only on a server with 0096
  (APPLIED LIVE 15 Nov, R-591); without it the page is R-549's. A question to a trainer no longer needs a running paid
  plan (R-505 lifted, owner asked for "any" trainer). 0f0ba3a8; phone UAT ed888aef (part ugym), 5128f5dc (flow 14).
  Panel words ("To: ...", desk lines): the next panel deploy (panel block below). What's new 0.79.0 line 1.
- R-590 MEMBER APP: GYM MESSAGES AND "REST IS OVER" RING ON PHONES THAT STRIP THE CHANNEL'S SOUND (his OPPO CPH2873,
  ColorOS; notes R-590). Native AlertRing (forge-rest) plays the phone's notification sound once after a gym message,
  and the member's own "Rest sound" after "Rest is over", only when the phone took the channel's sound; never on a
  phone that kept it (Pixel, Samsung, the emulator), never on silent, vibrate or Do Not Disturb, never twice in 4 s.
  No app can give the pop-up (banner) back. 9be93756, 5bcd48fe, 74fd779a. NOT PROVEN on his OPPO: after release, a gym
  reply with the app closed should ring, and a rest that ends with the phone locked should play the rest sound.
  What's new 0.79.0 line 3.
- R-583 MEMBER APP: A TAPPED NOTIFICATION OPENS ITS PAGE (15 Nov 2026; notes R-583). Before, only the Workout tab, the
  Gym tab, the inbox and Ask opened; a gym reply, the MettleUp team's reply, orders, diet and measures opened nothing.
  lib/alertRoute.ts, test test/lib/alertRoute.test.ts. 10e4b902. What's new 0.79.0 line 4.
- R-575 PHONE + WATCH: "YOUR WATCH APP HAS AN UPDATE" FINDS THE WATCH APP ON EVERY BRAND (15 Nov 2026; notes R-575).
  The phone reads several signals with retries and says why in the watch log (WatchSignalRead, WearWire); the watch
  app advertises itself again (its capability had been shrunk away). e2f60223, fa963d98. Needs both new apps. No
  What's new line (0.77.0 announced the pop-up).
- R-577 WATCH: THE LARGEST TEXT NO LONGER SHRINKS THE BIG NUMBERS (owner "Option 1", 15 Nov 2026; notes R-577). At
  font 1.3 the rest countdown was 23 % smaller and weight/reps 10 %; now Density.toSp. Render gate on 9 watch sizes
  (Pixel, Galaxy, OnePlus, TicWatch) plus a small-round emulator UAT leg. 8a381e30, b82a5f0b, e9e6b8fb, 83ebbfb1.
  What's new 0.79.0 line 6 (starts "Your watch", so the phone's watch update card lists it too).
- R-587 MEMBER APP: NEW WELCOME SCREENS AND PHONE-NUMBER-FIRST SIGN-IN (owner, 15 Nov 2026; notes R-587). 2 welcome
  screens, 3 with a Wear OS watch; the first sign-in screen shows only "Continue with your phone number" and "Try
  another way"; a member found by the number goes straight in, and the number is not kept (G5, a83c3372). 0093 APPLIED
  LIVE (R-582). 3d5a2bdd .. a83c3372; part A flow f7e0ef90. No What's new line (only a new install sees it).
- R-581 MEMBER APP: NO NEW-FEATURE DOTS ON A FIRST INSTALL (15 Nov 2026; notes R-581). 99812f62. No What's new line.
- F217 + F218 MEMBER APP (0.78.0 review, 26d2a2d6, 64a2d548): Plus pages stay shut while Plus is off; trainers' charts
  use the member's start date from the gym's own list once 0092 is live (NOT LIVE; until then the app reads it as
  missing and keeps the old date). No What's new line.
- R-561 item 6 MEMBER APP: a check-in challenge shows "5 of 12 visits" (e5b9cbdb). Hidden until 0091 is live (NOT
  LIVE; older apps show no card for one). No What's new line.
- R-580 EVERY MOBILE NUMBER BOX KEEPS ONLY THE 10 DIGITS (owner, 15 Nov 2026; notes R-580). A keyboard's own-number
  suggestion, an autofill or a paste ("+91 98765 43210", "0091 ...", "(+91) 98765-43210", Hindi digits) becomes
  9876543210; typing one key at a time is unchanged (an 11th key is ignored). One shared rule,
  packages/theme/src/indianMobile.ts; no length limit on any phone box (it cut long autofills first). MEMBER APP:
  welcome sign-in by phone, Find my gym, Check in, Staff door, the welcome and Profile mobile (any country kept).
  PANEL (deploy): every admin-app mobile box; join-online, friend, home and gym pages; panel + HQ Workers.
  Tests: apps/mobile/test/lib/indianMobile.test.ts, apps/dashboard/test/crm/mobileNumber.test.ts,
  deploy/panel/mobileRule.test.mjs, e2e mobile-number-uat.spec.mjs, phone flow u203 step 5b (rel-f203-5b).
  What's new: left out of 0.79.0 (6-line limit; members rarely notice it).
- R-572 MEMBER APP: "NEW EXERCISE" / "EDIT EXERCISE" REDESIGNED (owner, 15 Nov 2026, "Yes go with A"; notes R-572).
  The name on top, one "Details" card of rows (tap a row, a sheet changes that one thing), one "Add photo or video"
  card whose + opens gallery / photo / video, and Save pinned at the bottom. Every old rule kept. No database change.
  src/app/library/new.tsx, src/tracker/components/exerciseForm/*; test test/tracker/exerciseFormChoices.test.ts;
  phone flows phase2-c (part c), v0280-j (j), uat-g (ug), uat-rel-look (ulook), sub-exercise-pick.yaml.
  What's new 0.79.0 line 5: '"New exercise" is simpler: tap a row, like "Main muscle", to change it.'
- R-576 MEMBER APP: THE TARGET BOX ALWAYS BEATS THE PREVIOUS TOTAL, AND AN UNUSUAL TARGET SAYS WHY (owner, 15 Nov
  2026; notes R-576). Previous = every working set last time; the target = exactly what the rows suggest; not above
  it -> 1 rep at a time on the first sets (at most 2 a set). Only a 6+ week break aims lower. Any unusual target gets a
  plain reason in the box, a standing-out "i", and a small "i" on the rows it is about. His Hip Thrust after 29 days:
  380 kg against 360 (was 310). R1's 21-41 day cut removed. No database change. Phone part u576 (+ u454 flow b).
  What's new 0.79.0 line 2: 'In a workout, "Today's target" now always beats your previous workout. If it can't, tap "i" to see why.'
- RELEASE STEP, PUBLIC BETA (owner #96 "A = now", 14 Nov 2026): every version goes to Play open testing first and to production about 3 days later. Done at 0.78.0 (R-560): set up the open-testing track in Play Console (countries, feedback email) and make play-upload send the AAB to it; the watch follows the phone tracks.

### Next phone release after 0.81.0 (next Sunday; he approves on Saturday)
- R-698 MEMBER APP: THE NEXT SET'S SUGGESTION ALWAYS BEATS LAST TIME, OR SAYS WHY IT HOLDS (F227, repeat bug; owner
  H1/H2/H3 = a, 5 Dec ~23:15 IST). Body-weight exercises at the top of their reps now ask for one more rep on each
  set (holds +5 s) plus "or try a harder version"; workouts started without a routine and exercises added mid-workout
  now get a suggestion when there is history (never done = none; correcting a past workout = none); assisted lifts
  count "no help" only at exactly 0. Commits e1a087920, fbc9c27b8, 386cc17d1, 78cf9a6fd, a1625b62f, c5a0d38f1; UAT
  part u698. Card docs/changes/R-698.json. Suggested What's new (member English, for his top-5 pick):
  W4 "When every set of a body-weight exercise reaches its top reps, the app now asks for one more rep on each set,
  or 5 more seconds on a hold, and suggests a harder version."
  W5 "Workouts you start without a routine, and exercises you add during a workout, now get a suggested weight and
  reps if you have done those exercises before."
- R-910 follow-up MEMBER APP (Android): NO PHONE NOTIFICATION SAVES A SET (owner, 5 Dec 2026 chat: "during the rest,
  it should just show the minus 15, plus 15 and skip button ... remove this button [Complete set] altogether"). Rest
  card: only "−15 s", "+15 s", "Skip"; its line drops "Next: " (G5 A1: cut off at his text size). "Rest is over" and
  the live workout card: no buttons; a tap opens the app (unlock first). Watch unchanged (keeps Complete set). Also the
  owner-approved trainer-sharing line on "What my gym can see" ("Yes to new line", 5 Dec): "...MettleUp deletes what
  your trainers can see as soon as your phone is online." Card docs/changes/R-910.json. Suggested What's new (member
  English, for his top-5 pick): "The rest timer notification now has only −15 s, +15 s and Skip. When rest ends, tap
  it to log your set in the app."
- R-910 more (5 Dec 2026): the opened-out rest notification puts the time, the full exercise name and the rest
  line on their own lines (largest text cut the name; runs 47528894016, 47528896481). Gym-mates caption ("Yes, use
  it", ~20:05 IST): "If you switch this off or leave the gym, MettleUp deletes what your gym mates can see as soon
  as your phone is online." (run 47530089305). Privacy notice (website, goes live with the next admin-site deploy;
  "Yes, same wording", ~21:10 IST): gym mates, trainer summary, questions to a trainer and machine use now say
  MettleUp deletes it as soon as your phone is online (English + Hindi).
- R-908 MEMBER APP: short "We've updated our terms" sheet (owner board 5 Dec 2026, "Yes to both" ~10:15 IST, words
  "Yes, approve" ~10:40): one title and line, "Optional features" (3 switches, Learn more each; news hidden on iPhone,
  busy machines only when the gym has it on), the agree box with its Learn more, Continue dimmed until ticked, no
  "Not now". Bug fix: after Agree the sheet came back (Android 0.81.0): the start-up check runs once per open, never
  over itself, and Continue/back close only the sheet's copies. Commits 57d790428 (tests first), 85c9b1050. Card
  docs/changes/R-908.json. Suggested What's new (member English, for his top-5 pick): "The terms screen is now short
  and simple, and it closes for good when you agree."

### Next phone release after 0.80.0 (What's new draft 0.81.0; nothing tagged)
- R-638 MEMBER APP: "ADD DROP SET" (owner items 4b, 8a, 8c, 29 Nov 2026; notes R-638, card docs/changes/R-638.json).
  Exercise ⋯ menu "Add drop set" (under "Add warm-up sets") adds one drop row after the last set. No rest before a drop
  set; the line under the set says "Drop set next · no rest". Watch + notification: "Set 4 of 4 · drop". Superset: stays
  on A's drop set, then B. 8b (Rest button on the line) not built. Phone part u638; test test/tracker/r638DropSet.test.ts.
  What's new 0.81.0: 'In a workout, tap ⋯ on an exercise, then “Add drop set”. No rest timer runs before it.'

### Panel and server only (a deploy or a live step, NOT the phone release)
- NEXT PANEL + HQ DEPLOY (his "yes panel deploy", 15 Nov 2026; coordinator plan R-592 / R-594b; must be live before
  or with the phone release, review blocker 2 in R-594): R-586 panel words ("To: ...", desk lines, Complaints button),
  R-593 Today (handled alerts leave Today and show "Done" in the bell; AI card fits every phone; "Not seen for 10+
  days" no longer counts a member who joined today; idea rows name members and have "See who"), and ADMIN_NEWS_PENDING
  'pending-today-handled' moved into ADMIN_NEWS. The live panel is d2928aaa (R-589).
- R-844 NIGHTLY BACKUP (9 Dec 2026, card docs/changes/R-844.json): code built, NOT LIVE. 0135_backup_one_moment.sql
  (one-moment read, bytea as base64; needs "yes 0135"), deploy/hq backup.js (parts written as they arrive, web database
  copy, R2 in the SECOND Cloudflare account via r2s3.js, old days deleted), backupWatch.js (one HQ "Needs you" line:
  60% / 80% full, restore check late or never run or failed), restore.mjs (--r2, --web, format 2). Live order: his
  click "Add R2 subscription" in the second account -> Claude makes the bucket + token + secrets -> his yes for 0135
  and an HQ deploy. First real restore drill (staging) right after; row in docs/BACKUP-RESTORE.md.
- R-595 DIRECT-READ RECORD: 0097 NOT LIVE (needs "yes 0097") plus a scoped Supabase logs token as HQ secret
  SUPABASE_LOGS_TOKEN, then an HQ deploy (notes R-595).
- SWITCHED OFF, waiting for his word (no phone release needed): gym web pages (switch GYM_PAGES; editor R-529, admin
  news 'pending-gym-web-pages'), the web page AI chat (F208, 0094 NOT LIVE, PAGE_AI off), pay now online when joining
  (JOIN_PAY off), MettleUp Plus (F56, MEMBER_PLAN_GATE_ON false, admin news 'pending-plus-lock'), check-in challenges
  (0091 NOT LIVE), member start day (0092 NOT LIVE).
- OPS + WEBSITES, launch audit 3 Nov (ops #1, #3, #5, #7, #10; owner #3). The backup is live; the other parts were not re-checked on 16 Nov (R-597):
  - Nightly backup (ac9e5b29, 15fb7016): migration 0052 hq_backup_snapshot() (APPLIED LIVE 4 Nov, HQ deployed d158fba5) + deploy/hq/backup.js inside HQ's 03:00 cron (before the clean-up) -> Cloudflare KV binding BACKUP, 15-day expiry. /backup/status (public, fresh or not) read by the watch outage check. Restore: scripts/backup/restore.mjs; CI database job runs scripts/backup/ci_drill.sh (copy -> wipe -> restore -> identical fingerprints). Switch-on: KV namespace create (id into deploy/hq/wrangler.jsonc), apply 0052, deploy HQ; then the privacy notice's backup line (7 -> 15 days, Cloudflare keeps copies) BEFORE or with it. docs/BACKUP-RESTORE.md.
  - Monitoring facts (3 Nov, Actions API): watch.yml outage job ran 32 times 29 Oct-3 Nov, every 3-8 h (not every 10 min; GitHub drops busy cron slots), all green; no phone alert. Daily crash job runs but skips: "CLOUDFLARE_API_TOKEN secret ... is not set yet". Proposed: free UptimeRobot (5 min, phone app) for outages; the token for crashes.
  - gyms.mettleup.fit (a84f3498, waits for an admin-site deploy): footer Privacy / Terms / Data agreement / contact@mettleup.fit (member page's .foot-bar); "Trainers see each member's weekly progress (members can turn it off)" ticked (F109 in 0.70.0); footnote no longer says workouts never leave the phone. UAT: e2e/gyms-site-uat.spec.mjs (390 + 1280 px, CI artifact dashboard-uat-pictures).
  - Play (a84f3498): public/delete-account.html (Play account-deletion page; /delete-account kept on mettleup.fit + gyms by hosts.js) and docs/launch/PLAY-DATA-SAFETY-2026-11-03.md (Data safety rows, FULL5 store line, terms 7/9 and privacy trainer-summary gaps). Wording = owner's yes; not submitted.
  - docs/LAUNCH-PLAN.md statuses refreshed 4 Nov (1ccf03a8).

## Done
- 0.73.0 to 0.78.0 RELEASED (lines moved here from the waiting list on 16 Nov 2026, R-597; phone + watch parts are
  inside tags v0.73.0..v0.78.0; their panel and server parts are in the live panel d2928aaa (R-589) and every migration
  they name is applied live except where the waiting list's panel block says otherwise). The old waiting list:
  - 0.78.0 RELEASED 15 Nov 2026 (R-556 approval, R-560): tag v0.78.0 on a4a67c81; phone on Play internal + closed + open testing; watch on wear:internal, its closed + open tracks waiting for Google's phone review to end (re-run play-upload.yml for v0.78.0, dry_run off). Production by hand about 3 days after open testing (R-494b).
  - R-549 MEMBER APP: ONE "MESSAGE YOUR GYM" FOR THE GYM AND THE TRAINERS (owner, 14 Nov 2026, option A; notes R-549).
    The Gym tab's "Ask about your workout" row is gone; "Message your gym" asks "Who is it for?": "The gym" (0069) or
    "A trainer" (0053, only on a running paid plan). Feedback and Complaint always go to the gym. One list, one red count.
    No database change. src/shop/gymMessages.ts, GymTalkRow.tsx, GymTalkScreen.tsx; tests test/shop/gymMessages.test.ts;
    phone flows uat-rel-12/12b/12c/14/gym-talk (part ugym). It REPLACES the R-533 What's new line about the row's name.
    What's new draft (feature, go /shop/message): "On the Gym tab, tap "Message your gym" to write to your gym, or to ask
    a trainer about your workout if you have a running plan, and read every reply on the same page."
  - R-533 MEMBER APP: "ASK A TRAINER" IS NOW "ASK ABOUT YOUR WORKOUT", WITH A PHONE ALERT AND A RED COUNT FOR REPLIES.
    Gym tab row and page words (src/shop/askTrainer.ts ASK_WORDS): the trainer or the gym owner replies. A reply's push
    sets a red count on the Gym tab and on the row at once (askReplySync.ts, askReplyStore.ts); opening the page clears
    it. The 15-minute background check pops up a reply the push missed, once, with the push's own id (noticeAlertsRun
    popReplies); before, a reply had no second way. A reply the gym itself signed reads "Your gym replied". Tests:
    test/shop/askReplyAlerts.test.ts, askTrainer.test.ts. Phone: part uat flows uat-rel-12b-ask-open + 12c-ask-reply
    (qa/uat_gym.py answer; pictures rel-124..127). Server/panel side (deploy, not release): panel "Member questions",
    proxy kicks the push on owner_answer_question, HQ push.js stale-run guard and "Your gym" words, panelPush.js alert
    words; supabase 0086 NOT LIVE.
    What's new draft (feature, go /shop): "On the Gym tab, "Ask a trainer" is now called "Ask about your workout". Your
    trainer or the gym owner replies there." / "When your gym replies to your question, you get a notification on your
    phone. A red number on the Gym tab stays until you open the reply."
  - R-529 ADMIN PANEL: "YOUR WEB PAGE" EDITOR (F207). Your gym -> Your web page (and More on a phone, and the Set up
    your gym step "Make your free gym web page", which ticks itself once published). Shows only when the gym's server
    answers owner_gym_page (0080, live). The owner edits: address (suggested from name + area, live preview, locked once
    published: "To change your address, write to MettleUp"), area, city, About (500, no web addresses), facility ticks
    (fixed list, up to 8), up to 6 photos with captions (shrunk to WebP in the browser, camera data removed), Google Maps
    link, phone + WhatsApp, "Let Google list my page", publish switch, the terms tick (needed once). Fees, timings,
    brand and address shown as "from your other screens" with links. "See your page" draws the real page in the panel.
    HQ take-down banner with HQ's note. The desk reads only. Enquiries: "Asked on your web page" + the question.
    Photos need supabase 0082_gym_page_photos.sql (NOT APPLIED; private bucket + slots); until then adding a photo says
    it is not switched on yet. ALL OF IT IS HIDDEN until the Worker switch GYM_PAGES is "live" (the same switch that
    opens the pages to visitors; owner's rule "show a feature only when it is on"): the menu row and screen, the Set up
    step, the enquiry label, the assistant's page and the help article all appear together, with no reload (GET
    /api/switches, deploy/panel/switches.js + gympage/pagesOpen.ts). No What's new line until then. Tests:
    test/crm/gymPageEditor.test.ts, test/crm/gymPagesOpen.test.ts, deploy/panel/switches.test.mjs,
    e2e/webpage-uat.spec.mjs (WEBPAGE-0 off/on; pictures webpage-*.png), deploy/panel/gymPage.test.mjs (photo route).
  - R-528 MEMBER APP: THE OWNER'S "TAKE PAYMENTS IN THE MEMBER APP" SWITCH. When the gym owner turns it off (admin panel,
    Settings -> Payments; server part NOT live: panel D1 0016 + supabase 0081 need his yes), My membership still shows
    what the member owes, with "Pay this at the gym desk." and no QR, UPI app or online button (src/shop/memberPay.ts
    deskOnly, PayPanel). Nothing changes until the server part is live. Test: test/shop/memberPay.test.ts.
  - R-517 GYM TAB: BIGGER GYM LOGO AND NAME; TAP THE LOGO TO SEE IT FULL SIZE (owner, 14 Nov 2026, with a picture of
    the Gym tab: "let the logo of the gym and the name of the gym be bigger, and the logo can be tappable so people can
    tap on it and see the enlarged logo"). Gym tab only (Workout and Profile keep the small 28 dp mark). New header
    src/shop/GymHeaderMark.tsx (sizes and words in src/shop/gymHeader.ts, PURE): logo 56 dp high (was 28) in its own
    shape (D14: shown whole, square up to 2:1 wide, rounded corners, thin border, never shrinks); the gym's name 22 sp
    in the heading font (Sora bold + the gym's italic choice), main ink colour, up to 2 lines; "Your gym" / "Pay at the
    desk" small under the name. A tap on the logo ("Gym logo, tap to see it bigger") opens a full-screen dark view:
    the logo as large as fits in its own shape (24 dp sides, at most 60% of the height), the gym's name under it, an X
    ("Close the logo"); Back and a tap anywhere close it too. A gym with only colours, or a logo that fails to load:
    the dot and the name, nothing to tap. An unbranded gym is unchanged (its name is the page title). TalkBack still
    says "Your gym: <name>". Tests: test/shop/r517GymHeader.test.ts (12). Phone: qa-device part u517 (in the "uat"
    chain, shard 5-uat-b; alone with only=u517): flows uat-rel-r517-a-no-logo / -b-logo / -c-big-text (font 2.0),
    pictures rel-r517-01..06.
    What's new draft (feature, go /shop): "Your gym's logo and name are bigger on the Gym tab. Tap the logo to see it
    full size." (member-words: owner's brief wording, short lines)
  - R-506/R-510 PHASE 3, ADMIN-APP ALERTS WITH THE APP CLOSED + WHEN THE REST COME (same yes as phase 1).
    supabase/migrations/0076_panel_web_push.sql (NOT APPLIED; apply after 0075): gym_web_push (one browser per sign-in
    key: owner key, or a staff sign-in from gym_sessions; RLS on, no grants; push company hosts allowlisted: FCM,
    Mozilla, Apple, Windows; 30 per gym) and gym_alert_settings (mode instant|daily|weekly, minute of the day IST,
    weekday 0=Sunday; default daily 11:00 am). Owner-key functions: owner_save_web_push, owner_clear_web_push,
    owner_web_push_on, owner_alert_settings, owner_save_alert_settings (owner only). HQ only (service_role):
    hq_panel_push_instant (urgent alerts at once: complaint (owner only), check-in number, shop order, referred friend,
    a pause/renew request when the plan ends in 3 days or less; everything at once when the gym picked Instantly;
    sent_at marked in the same statement, skip locked, so never twice; older than 6 h = late, not sent),
    hq_panel_digest_gyms, hq_panel_digest_claim (atomic last_digest_at claim per slot: a second run gets claimed=false;
    one alert = its own words and page; more = "N new updates from your members" opening Today), hq_panel_drop_push
    (gone browsers). Each browser only gets what its sign-in may see (0075 _alert_visible); a signed-out sign-in's
    browsers are dropped. HQ Worker: deploy/hq/webpush.js (RFC 8291 aes128gcm + RFC 8292 VAPID, checked byte for byte
    against the RFC example), deploy/hq/panelPush.js (every minute after the feeds: instant first, then each gym whose
    daily/weekly slot has come, IST; calls counted into the shared budget, PANEL_PUSH_SUBREQUESTS default 12),
    GET /push/web-key (public key only). Panel Worker: /api/push/web-key via the HQ_PUSH binding (deploy/panel/webKey.js).
    Admin app: public/sw.js shows the push and a tap opens its page (same tag as the in-page notice, so never two);
    Today offers "Get alerts on this device" once (the browser asks only after the tap); Settings card "Alerts from your
    members": this device on/off, and the owner picks Instantly / Once a day at a time / Once a week on a day at a time;
    the desk and trainers see the choice read only. iPhone: needs the Home Screen app first (says so). Hidden until 0076
    is on the server (PGRST202 remembered) and in the demo gym. Key: scripts/vapid-keygen.mjs writes a new P-256 key
    straight into the secret (never shown). Tests: supabase/tests/0076_panel_web_push.sql (13 sections),
    webpush.test.mjs (5), panelPush.test.mjs (9), webKey.test.mjs (3), test/crm/webPush.test.ts (7, incl. sw.js),
    e2e/alerts-uat.spec.mjs journey 2 (offer, settings, desk; pictures phone-alerts-4..6). LIVE (owner), in order:
    SQL Editor 0073, 0075, 0076; `node scripts/vapid-keygen.mjs | npx wrangler secret put VAPID_PRIVATE_JWK --config
    deploy/hq/wrangler.jsonc`; deploy forgeai-hq (deploy/hq); deploy the panel Worker (deploy/panel, ships the admin
    app); then move ADMIN_NEWS_PENDING 'pending-member-alerts' into ADMIN_NEWS. Member app What's new line is the
    phase 1 entry's. Not added: a qa-device part for member pop-ups (the device QA's server has no 0073 until LIVE).
  - R-513 PHASE 1, JOIN ONLINE ("Become a member" on the person's own phone, pay at the desk). supabase/migrations/
    0077_self_join.sql (NOT APPLIED; apply after 0075 and 0076): self_join_preview(code) gives the gym's name and its
    active non-PT plans with prices from the server (null for a wrong code, closed for a paused or suspended gym);
    self_join_send checks the WhatsApp proof (0061, purpose "join"), the plan, a start day from today to 30 days ahead
    and both ticked boxes, refuses a number that is already a member (MEMBER), joins an open enquiry with that number
    (referral kept) or writes a new one, with a selfJoin block (plan, price, fee, total, start, "desk", not paid,
    consents with wording "2026-11-14"), bumps the gym's version and rings an urgent "online_join" alert. Limits:
    30 a day per gym and 3 a day per number (table gym_self_joins), plus 10 a day per network address in the Worker
    (D1 friend_asks, as the friend page).
    deploy/panel: /m/<CODE> serves public/join-online.html with the gym written in (5-minute cache), /api/self-join
    (selfJoin.js), "join" added to the WhatsApp inbound purposes. Admin app: Today "Joined online" card (plan, start,
    total, "Not paid yet") and "Make member" -> Add member filled in -> Sell membership on their plan and day; the
    Enquiries row says the same; the invite page /j/ has "Become a member"; Invite members and the Join code screen
    get "Join on your phone" with a WhatsApp share and a join poster. Consent words are a DRAFT for the owner.
    LIVE: apply 0077 in the SQL Editor, deploy the panel Worker; at release remove the help article's unreleased line
    (join-online-admin). Phase 2: Pay now online.
  - R-506/R-510 PHASE 2, MEMBER -> GYM ALERTS LIST (same yes as phase 1). supabase/migrations/0075_gym_alerts.sql (NOT
    APPLIED; apply after 0073): one locked table gym_alerts (RLS on, no grants) filled by triggers, one row per event
    (unique tag), each with the server's own plain line and the panel page it opens: a trainer question
    (trainer_questions; only the owner or a trainer who may see it, as 0053 _tq_visible), a Message-your-gym question,
    feedback or complaint and member replies (gym_talk_messages; complaints for the owner only), a pause or renew
    request (urgent when the current plan ends in 3 days or less), a check-in number to confirm, a shop order, a
    requested report sent, a member who joined with the code, a referred friend; and paid online (D1 pay_requests with a
    provider, handed every minute by the HQ Worker, deploy/hq/payFeed.js feedPaidOnline -> hq_paid_alerts, tag
    paid:<id>). Rows older than 30 days are cleared. owner_alerts(key) answers the last 3 days the key may see (newest
    first, 50). Admin app: Needs you now also counts member questions (0053 owner_question_count) and member messages
    waiting (0069 owner_talk_count), fixing the old TODO(0053), and with 0075 a new alert rings once with its own words
    and its tap opens its page (browser notice tag mettleup-alert-<id>); Today shows "Latest from your members" (last
    24 hours, 5). Without 0075 everything works as before (PGRST202 remembered). The feeds' server calls now come off
    the phone pop-ups' call budget (push.js runPush spent). Tests: supabase/tests/0075_gym_alerts.sql (28),
    payFeed.test.mjs (10), test/crm/gymAlerts.test.ts (7), needsYou.test.ts, e2e/alerts-uat.spec.mjs (phone UAT,
    pictures phone-alerts-*). LIVE (owner): SQL Editor 0075 (after 0073); deploy the HQ Worker (deploy/hq); deploy the
    admin panel. Admin news waits in ADMIN_NEWS_PENDING 'pending-member-alerts'.
  - R-507/R-510 PHASE 1, GYM -> MEMBER POP-UPS (owner, 14 Nov 2026: "yes to A (my pick): Build both directions together,
    with the live database change"). Server only: works for every app version already installed once it is LIVE; no
    app release needed. supabase/migrations/0073_member_push_more.sql (NOT APPLIED; his LIVE yes is R-510) adds five
    kinds to 0054's member notes and fills them by triggers: a new workout plan or changed routines (crm_records kind
    'workout_plan', tap opens /workout), a new or changed diet plan (/shop/diet), body measurements saved by the gym
    (/measures), a new challenge (every member with pop-ups on, /shop), and the desk's online fee request (D1
    pay_requests: the HQ Worker's every-minute run reads the last 15 minutes, deploy/hq/payFeed.js, and hands them to
    hq_fee_request_notes; /shop). Who: the list entries a plan names or whose membership plan it names (as
    member_gym_plans reads it), each reaching the app member the app would link (same number, same first name, number
    not shared), only members with a push address. Once per event (tags); never an amount or a body number. Sent by
    the unchanged 0054 sender (hq_push_direct_next + push.js fcmNoteMessage); the app's existing tap handler opens the
    route (listenForAlertTaps). Tests: supabase/tests/0073_member_push_more.sql (25 checks), deploy/hq/payFeed.test.mjs
    (6). LIVE (owner): SQL Editor 0073; deploy the HQ Worker (deploy/hq: npx wrangler deploy).
    What's new draft (member-words): "When your gym sends you a new workout plan, a diet plan, your body measurements,
    a new challenge or a fee to pay, your phone now shows a notification. Tap it to open the right screen."
  - R-505 "ASK A TRAINER" ONLY ON A RUNNING PAID GYM PLAN (owner, 14 Nov 2026: "Unless someone is on a paid plan with the
    gym, they shouldn't be able to send questions to a trainer."). Who may ask = the gym's own "My membership" answer
    (member_membership), the same one the server checks: shop/askTrainer.ts askAccess (PURE) read by shop/askAccessRead.ts.
    A plan covering the gym's today (India; ending today still counts) = open, as before. A pass member (FITPASS,
    cultpass..., even with an old plan still running), no plan on the list, a plan that only starts later, or a number
    the list cannot match = NO row on the Gym tab and no "Ask a trainer" button in Settings -> What my gym can see. A plan
    that ENDED = the row stays, locked: "Ask a trainer is for members with a running plan." with "Renew my plan" under it
    (not when a renewal is already on record); the row still opens the page, which shows that line instead of the
    question box and keeps every old question and reply readable (an open one can still be taken back). "Renew my plan"
    goes where renewing already goes: Gym tab -> My gym, scrolled to the top, and the "My membership" card's own "Renew
    my plan" plan list opens (shop/renewRequest.ts -> ShopScreen scroll + PlanRequestPanel, once, dropped after 15 s);
    when the gym offers no plan in the app the card's "Renew at the desk to keep training." is what shows. Server: NEW
    supabase/migrations/0074_ask_trainer_paid_plan.sql (member_ask_trainer refuses NO_PLAN first, via _tq_plan_ok =
    member_membership ok + a current plan + no pass; functions only, no data change, re-runnable). NOT APPLIED LIVE:
    owner said yes (R-511); the coordinator applies it. An old app shows its "Could not send" line; this app shows
    "Ask a trainer is for members with a running plan. Your question was not sent.", locks the page and logs "[ask]
    refused NO_PLAN". Admin panel unchanged. Tests: r505AskPlan (new, 11), askTrainer (unchanged, green), SQL
    supabase/tests/0074 (new) + 0053 test (Asha and Bilal now have running plans). UAT: qa-device part ugym (only=ugym):
    uat-rel-12 = happy path (Uma on a running plan, row open, never locked), uat-rel-14 = negative (Uma as a FITPASS pass
    member: no "Ask a trainer" row anywhere on the Gym tab, picture rel-143). NOT covered on a phone: the locked
    ended-plan row and its Renew (unit-tested only). What's new draft (member-words): "\"Ask a trainer\" on the Gym tab is
    now for members with a running plan at the gym. If your plan has ended, you can still read your old questions and
    replies, and \"Renew my plan\" takes you to renewing."
  - R-501 GYM MESSAGE POP-UP DURING A WORKOUT (owner, 14 Nov 2026: his gym's Chhath Puja message reached the
    notification list but did not pop up). Found: with the app open during a workout the handler answered "banner, no
    sound"; expo-notifications 56 then posts it with setSilent(true) (androidx "silent" group, GROUP_ALERT_SUMMARY) and
    Android's System UI never pops that up, so it only went into the list. Now the library shows nothing and the app
    posts the same message (same id, words, tap) on a new HIGH channel "Messages from your gym during a workout" with no
    sound and no buzz, so it pops up quietly (shop/gymPopup.ts, noticeAlertsRun.repostGymMessageQuietly, 6 lines in
    workoutAlerts.ts). With the app closed or in the background nothing changed (it already pops up on a stock phone).
    Also: every Help and feedback message's device line now ends "gym pop-ups: importance N" (how Android set up the
    gym channel on that phone), so the owner's next message shows whether his OPPO (CPH2873, Android 17) lowered it.
    No server change, nothing to deploy. Tests: r501GymPopup (new, 12), noticeAlertsRun updated. UAT part u501 (new,
    shard 6-uat-c; also only=u501): a real Firebase-shaped push delivered to the app with the app in the background,
    killed, open, and open during a workout; notif.py gym-pop gates channel, importance 4, not silenced, sound / no
    sound. NOT run on a phone yet. What's new draft (member-words): "Messages from your gym now pop up on your screen
    while a workout is open too, without a sound."
    FOLLOW-UP (14 Nov 2026, cloud run 43564951323): with the app OPEN IN FRONT a gym push posted NOTHING at all (moments
    b and c "NOT POSTED"; a and k fine), and the part still passed (the check's failure went into a pipe through tee).
    Cause: every gym push is data-only; expo-notifications 56 posts one itself only when the app is not in front, and
    with the app in front its handler module drops data-only pushes without asking the app (NotificationsHandler
    "isDataOnly -> return"), so the quiet repost above never ran either. Fix: workoutAlerts.ts listens for received
    notifications; gymPopup.frontPushPost picks what to post for a data-only push with words (same id = push tag, words,
    tap): no workout -> its own channel gym-messages (pops up with sound), a workout -> gym-messages-quiet (pops up, no
    sound, no buzz); noticeAlertsRun.postPushInFront skips one this phone should not show (same test as onPushArrived).
    The listener only hears pushes with the app in front, so background/killed are unchanged and never doubled. QA:
    u501_check now fails the part on NOT POSTED / wrong channel / sound AND when System UI has no "HeadsUpManager: show
    notification" line for that tag (heads-up lines now filtered to the tag). Tests: r501FrontPush (new, 13).
    What's new draft: "Messages from your gym now pop up even while the app is open."
  - R-498/R-499 GREEN FINISHED LINE SHOUTS FIRST (owner, 14 Nov 2026: "previous set volume beaten ... more celebratory",
    then the short shout with "Previous", then never the word "Today"). The Target box on an exercise card, green when
    every set is done at or above the previous workout: line 1 bold 17 px (type.size.h3, bodyBold) "Previous set volume
    beaten! +200 kg" (reps-only: "Previous reps beaten! +3"; equal: "Previous set volume matched" / "Previous reps
    matched"), line 2 small, same green slightly faded, "Done 1,650 kg · Previous 1,450 kg" (reps: "Done 46 reps ·
    Previous 43 reps"; a different set count adds "+1 set"). "+200 kg" holds a no-break space. First time and every
    not-green line unchanged; the (i) unchanged. The welcome picture copies it; the kg-to-beat help article (panel,
    live with the next panel deploy) reworded. "volume" is his exception for exactly these two strings
    (memberWords.test OWNER_EXCEPTIONS). Shared JS (Android and iPhone), no native part, no PARITY change, the watch
    never shows this line. Tests: r498GreenLine (new, 12) + 11 updated files. UAT: flows uat-rel-r454-b, uat-rel-r454-c,
    uat-rel-r366-b-today (now read by the line id), uat-rel-4-workout (negative) and sub-uat-r454-line assert the new
    words; NOT run on a phone yet (needs the qa-device uat parts u454/u366 at the release round). What's new draft
    (member-words): "When you beat your previous workout on an exercise, the green line now says so first:
    \"Previous set volume beaten! +200 kg\", with both totals under it."
  - R-499 PROFILE "NEXT" LINE COMPARES LIKE FOR LIKE; "TODAY" AND "LAST TIME" LEAVE THE WORKOUT WORDS (owner, 14 Nov
    2026, his Profile: "Today: Pull 2. 3,780 kg to lift today. 1,840 kg more than last time (1,940 kg). Not counted: 2
    exercises..."; "remove the word today from everywhere ... It has to be next"). Cause: the goal (every exercise of the
    routine as planned, minus the 2 not counted) was compared with the newest Pull 2 workout AS A WHOLE: a short previous
    Pull 2, exercises last done in another workout, and the 2 uncounted exercises still inside the previous total. Now
    (lib/todayGoal todayGoalFrom/goalParts, services/todayGoalService, volumeService setsKgCounter): the SAME exercises
    on both sides, each one's previous = the sets its Target and PREVIOUS column read (lastSets), counted by the one
    volume rule; each exercise's goal never under its previous (except an easy week, which says so); the plan's own
    sets as the exercise card plans them (kgPlan: back-offs kept); a different set count is named ("The plan has 2 more
    sets than previous."). Words: "Next: Pull 2. 1,990 kg to lift. 50 kg more than previous (1,940 kg)." Duration: "It
    took 52 min the previous time." Every member word about a workout: Next / Previous / Done / This workout (finish
    card "Kg lifted", "Previous: ...", "+45 kg more than previous", share picture the same; Up next "Done: Push 1";
    Up next screen title "Up next"; widget "WORKOUT" header, "Bench Press: previous 60 kg × 8 · next 62.5 × 8"; tick
    line "+2.5 kg on previous"; Settings "Previous numbers"; exercise page "Previous · <day>"; welcome line). NOT changed
    here (other helper): kgTarget.ts and ExerciseLogCard.tsx ("Done: 0 of today's 1,800 kg", "+5% on last time", the
    green line). Shared JS (Android and iPhone) + the phone widget's XML/Kotlin words (Gradle builds at the release tag).
    Tests: r499NextGoal (16, his exact case reproduced: old rule 3,780 vs 1,940 = +1,840; new 3,780 vs 3,450 = +330),
    todayGoal, f199, and every test asserting the old words. UAT: part u199 (uat-rel-f199-profile-progress) reads
    "Next: ..." and asserts no "Today: " / "to lift today" / "than last time" / "Last time it took"; flows asserting old
    words updated (uat-k1 widget, v0270-i, v0290-l, phase9-p, r344, r358, t76, u5-finish, Up next regexes).
    What's new draft (member-words, needs the Gemini/fresh-reader pass before release):
    "On the Profile tab, the line about your next workout now compares the same exercises with the previous time you did
    them, so the extra kilos it shows are a real step up, for example \"50 kg more than previous\"."
    "Workout words now say \"Next\" and \"Previous\" instead of \"Today\" and \"Last time\", so they still make sense
    when you train on another day."
  - R-499 TAIL: THE KG TO BEAT SAYS "PREVIOUS" TOO; NUMBERS KEEP THEIR UNITS (14 Nov 2026). lib/kgTarget.ts (the exercise
    card's Target box, before and during the workout): "Done: 0 of today's 1,800 kg" -> "Done: 0 of 1,800 kg"; "fine for
    today" -> "fine for this workout"; "+5% on last time" / "+3 on last time" -> "on previous"; "same as last time",
    "lighter than last time", "fewer than last time" -> "... previous"; a set planned as before "(as previous)". The green
    finished line (R-498) unchanged. New shared `keepUnitsTogether` (no-break space between a number and kg / lb / min /
    h / s / reps / sets): the green line's "+200 kg" now uses it, and the Profile "Next" line (todayLineWords) too, after
    his phone wrapped "610 kg more than previous (7,910" / "kg).". Tests: r499KgWords (new, 7), r499NextGoal (+2, his
    7,910 case, metric and imperial, every mode), 13 updated files. UAT flows updated to the new words: uat-rel-3-goals,
    uat-rel-4-workout, uat-rel-r366-b-today, uat-rel-r454-b-incline-lateral, uat-rel-r454-c-dip-first. Not changed: the
    website's decorative "+15% on last time" float (apps/dashboard/public/home, a separate deploy).
    Phone test runner: `only` naming a part of the A..R chain that leans on earlier parts now brings them in (only=r runs
    a ... p9 first). Run 43562670140 (only=r,u199) failed because part R started from the demo with no part L, so no
    "Jaipur (6)" folder; no app change caused it. test_flow_tools checks the runner's lists match flows_to_check.py.
  - R-516: THE LIVE BOX IS TWO LINES AND A BAR (owner, 14 Nov 2026, "build it"). While a working set is open the
    exercise card's Target box reads "Previous set volume: 840 kg · Today's target: 880 kg" (his words: "volume" and
    "Today's" are his exception on this line only, memberWords allows exactly "Previous set volume:"), then a thin
    orange bar on a darker track with "720 kg done · 160 kg to go"; past the target with a set still open
    "+40 kg over target" and a full bar. No "Next set: ..." words (the set row shows them). Previous = every working
    set of the previous workout added up; Today's target = this workout's goals added up. Every set ticked: the green
    R-498 box exactly as before (or "... less, fine for this workout"). Reps-only moves the same in reps ("Previous
    reps: 39 · Today's target: 40" / "31 reps done · 9 to go"). Line 1 wraps at a large text size, never cut.
    lib/kgTarget liveBox + KgPlan.previous; ExerciseLogCard draws it. Test r516LiveBox (10: start, mid, over, on
    target, done, reps, weight step, first time). UAT flows: uat-rel-3, uat-rel-4, uat-rel-r366-b, uat-rel-r454-b
    (new over-target picture rel-r454-d2), uat-rel-r454-c.
  - R-515: THE TARGET'S WORDS SAY WHAT EACH SET DOES (owner, 14 Nov 2026, Dumbbell Curl 20 kg x 18, 13, 11: the
    box said "15, 14, 12" and "Add 1 rep to each set under 15" - "suggesting something else"). His phone runs 0.77.0,
    before R-454's floor; on main set 1 already keeps 18. Now the same-weight line is set by set (engine/progression
    goalWords): "Same weight, 20 kg. Keep set 1 at 18. Add 1 rep to sets 2 and 3: 14, 12."; every set +1 keeps
    "Add 1 rep to each set: ..."; R-300 says which sets "fell short in the previous workout, so aim again for ...";
    a set the previous lacked "Set 4 is new: 8.". A set after a long rest (F73) keeps what it did (it was cut back to
    its normal-rest reps, under the PREVIOUS column). The live line's total is the sets shown added up (his curl:
    "Next set: 20 kg × 18 · Done: 0 of 880 kg"); when the plan is under the previous workout's total (R-351, after
    a weight step) it says "Done: 0 of 1,050 kg, the previous total" (his old 840 was that case). Test r515GoalWords
    (19: his curl, and a sweep that reads every hint kind's words back into numbers). Updated: r307, r350SimpleRule,
    r454RepFloor, f73LongRest, r366; UAT uat-rel-r454-b (Lateral Raise "1,420 kg, the previous total").
  - R-512: NO MORE "SET 2 WAS VERY HARD, SO ..." LINES UNDER THE SETS, AND THE LOGIC IS GONE (owner, 14 Nov 2026:
    "remove this functionality completely"). How hard a set felt (RPE) no longer moves the rows after it: the hint for
    the next set follows the normal rules (R-454, never under previous). Removed: tracker/engine/rpeNudge.ts and its test
    f74RpeNudge, the store's nudgeForSet / nudgeLineShows / fillAndNudge, the card's reason line, the "eased" row in
    kgTarget (it stopped catch-up reps after a very hard set), and sameSetHint's hard-set hold (RPE 9.5+ no longer keeps
    set 2 at set 1's reps). Kept: sameSetHint's silent +1 rep after an easy matched set (no line). Tests updated:
    kgTarget, r439SameSetHint (RPE 10 now hints 41), r454RepFloor. UAT: uat-rel-4-workout (Pec Deck RPE 10, NEGATIVE: no
    "was very hard" / "felt easy" line, never 38 kg; rel-34) and uat-rel-r439-b (RPE 10: no line, set 2 hints and saves
    41; rel-r439-e/f).
    Same day: the kg-to-beat box says "(a little less is fine)" and "N kg less, fine for this workout", never "short".
  - R-505 FOLLOW-UP: "MESSAGE YOUR GYM" MENTIONS ASK A TRAINER ONLY TO MEMBERS WHO CAN ASK (14 Nov 2026). The Question
    hint is "Ask about timings, fees, classes and more."; "For workout help, use Ask a trainer." is added only when the
    Gym tab row's own check says open (askTrainer.ts askShown, now shared by AskTrainerRow and GymTalkScreen). A pass
    member, no plan, a plan that ended, or the check not answered yet: no mention. Tests: gymTalk (+4), r505AskPlan (+1).
    UAT: uat-rel-gym-talk (Uma, running plan) waits for "talk-kind-hint-ready" and reads the full line; uat-rel-14 (pass
    member, NEGATIVE) opens Message your gym and asserts no "use Ask a trainer" (rel-144). NOT run on a phone yet
    (qa-device uat part, flows 12 / gt / 14).
  - R-500 PROFILE CHART: "LAST 3 MONTHS" INSTEAD OF "LAST 12 WEEKS" (owner, 14 Nov 2026: "I want to change the 12 weeks to 3
    months. It should be last 3 months or last 12 months or all time."). Shared JS (Android and iPhone), no native part,
    no PARITY change. The first range of the Profile chart is now "Last 3 months": weekly points (Monday weeks, the last
    one this week) from the Monday of the week holding today minus 90 days, the exercise charts' own 3-month start (one
    helper, lib/date threeMonthsFrom, now used by both), so 14 points (13 on a Sunday) instead of 12. Captions "Kg lifted
    in the last 3 months · N workouts" (Time trained / Reps the same), "Show 3-month total", screen reader "Kg lifted,
    last 3 months. ...". Tap a point, its box and "See these workouts" unchanged; still the first-time range. The stored
    id stays 'weeks', so a member's saved choice carries over with no migration; monthsOfRange('weeks') was already 3.
    Last 12 months and All time unchanged. Tests: historyChart (+7: mid-week, Monday, Sunday, 1st of the month, 31/29 May
    and February in leap and plain years, less than 3 months of history, Asia/Kolkata either side of midnight),
    auditC2Numbers, audit13OctV037, r319ImportEraseCharts, historyChartReal (each weekly point = the weekly kg lifted, real
    SQLite), limits. UAT: flows real-workout-w1, real-workout-w4, redesign-r, uat-rel-10-r319,
    uat-rel-f199-profile-progress now assert the new words (menu, captions, "Range: Last 3 months. Change", "Show 3-month
    total"); qa-device round still to run. What's new draft (member-words): "On your Profile, the chart's shortest choice
    is now \"Last 3 months\" instead of \"Last 12 weeks\", the same 3 months as each exercise's chart."
  - R-492 FIX, THE UNDO LINE AFTER ADD OR SWAP STAYS ON SCREEN (phone run 43564289562, owner large-text profile: a
    member who scrolled down before tapping Add never saw "Seated Leg Curl added to your Legs routine." with Undo; it
    sat where the tip was, above the screen). The line with Undo now floats at the bottom of the Workout tab, just above
    the tab bar, for about 6 s, whatever the scroll; same words, same Undo. Shared JS, no native part, no frozen file.
    Tests: muscleTipUndoBar (Undo after Add on tip 1, Add and Swap on tip 2; the bar is outside the scrolling page).
    UAT u482 flows a and d now scroll down before Add and check Undo is on screen and brings the tip back.
  - R-492 MUSCLE TIPS: ADD ON THE SWAP TIP, "SMART SUGGESTION" AND AN (i) WHY (owner, 14 Nov 2026: "Some people might
    just want to add one exercise and not swap anything ... a letter I symbol which we can tap and find out why ... the
    word smart suggestion"). Shared JS (Android and iPhone), no native part, no PARITY change. Tip 2 now reads "Your
    routines give your hamstrings 3 sets a week and your quads 12. Add 3 sets of Seated Leg Curl to your Legs routine, or
    swap Leg Extension for it?" [Add] [Swap] [Not now] / Keep as is; Add puts the exercise at the end with 3 sets (2 for
    beginners), nothing taken out, Undo removes it. Every tip has "Smart suggestion" + (i) on top; the (i) opens "Why we
    suggest this": the routines counted and how often, "Sets a week for each muscle" (6 big groups, tip 1's own group as
    main sets only, the tip's group in accent), how a set counts, why (calm), "Nothing changes unless you tap Add or
    Swap ... You can undo either one right after", where to turn tips off. Limits unchanged. Code: engine muscleBalance
    (swapLine, TIP_LABEL, whyRows, tipWhy), services/muscleTips (addSets, why, applyMuscleTip(tip, how)), MuscleTipNote,
    workout.tsx. Tests: muscleTipsRoutines (+9). UAT part u482: flows a (label + why sheet on tip 1), d (tip 2 words,
    Add + Swap buttons, why sheet, Add + Undo), g (step 3 is now Add kept: Cable Fly stays, Dumbbell Shoulder Press
    last, 3 sets). What's new draft (member-words): "Muscle tips under \"Up next\" on the Workout tab are now marked
    \"Smart suggestion\". Tap the (i) to see why, with your sets a week for each muscle. When a tip offers to swap an
    exercise, you can now tap \"Add\" instead and keep everything you have."
  - R-484 UP NEXT KEEPS ITS PLACE AFTER AN OLDER BACKUP (owner, 13 Nov 2026: "Do this task here: Fix Up next resetting
    after an old backup restore"; found by the R-483 UAT, run 43393393093 showed "Up next: Push, Week 1"). A followed plan
    with no saved start day (older backups, plans from before Phase 4, the demo data) got TODAY as its start day the first
    time the week line was read (planState.getPlanNow), and Up next counts only workouts from the start day on, so it
    restarted at the first routine and Week 1. Now the start day is the first workout of that plan (by routine id, or by
    name for older workouts), else today; saved once as before. Shared JS (Android and iPhone), no native part, no PARITY
    change. Tests: planStartHistoryReal (8: 4 pure, 4 real SQLite; the 2 bug cases fail on the old code). UAT: part u484
    (shard 6-uat-c), flow uat-rel-r484-a-no-start: restore qa-r484-nostart.zip, Up next Pull 2 + "Week 3", again after a
    restart: PASSED on both phones at 3461f250 (owner 43413282962, default 43413286078; pictures rel-r484-a1/a2 read:
    "Up next: Pull 2", "Week 3" before and after the restart). CI 43413257911 green. What's new draft (member-words): "If you restore an older backup, \"Up next\" now carries on from your last
    workout instead of starting your plan again at Week 1."
  - R-482 MUSCLE TIPS JUDGE THE ROUTINES; NEW SWAP TIP (owner, 13 Nov 2026: "build all 5"; he saw "Easy add today: 3 sets of
    Standing Calf Raise" on Pull 2 while the calf raise is already in his Legs routine, he just skips it). Commit 6237e4fc.
    Shared JS (Android and iPhone), no native part, no PARITY change. The Up next tip now reads the member's week = the
    routines of the folder up next (each run plan-days/routines times a week), never the logs, so a skipped exercise
    never makes a tip. Tip 1: "None of your routines trains your calves. Add 3 sets of Standing Calf Raise to your Legs
    routine?" [Add] [Not now] / I skip this on purpose (home routine: calves on a legs/lower day, core the shortest).
    Tip 2 (new): a big group under 1/3 of the median of the other big groups AND 6+ counted sets a week below it:
    "Your routines give your shoulders 3 sets a week and your chest 12. Swap X for Y in your Push routine?" [Swap]
    [Not now] / Keep as is; the swap never empties a group and keeps the same sets and place; Undo after Add or Swap.
    Guard: every routine done once, the first 14+ days ago (was 3 weeks + 4 workouts). Tests: muscleTipsRoutines (20),
    muscleTips (7), muscleBalance (8). UAT: PASSED, part u482 (shard 6-uat-c), 7 flows (a add+Undo, b his Pull 2 case:
    no tip, c "I skip this on purpose" + restart + Settings bring-back, d swap+Undo, e new plan: no tip, f setting off/on,
    g R-483 shoulders swap+Undo) green on both phones at cc84effb: owner 43405436655, default 43405439549; pictures
    rel-r482-*.png read. Settings caption reworded.
    R-483 (owner, 13 Nov 2026, two decisions): (1) the shoulders are counted by DIRECT shoulder exercises only (a
    shoulder muscle is a main muscle: side raises, rear-delt work, overhead presses); bench and incline presses no longer
    add half a shoulder set. Own bar for the shoulders: at most HALF the median of the other big groups AND 3+ sets below
    it (other groups unchanged: under a third AND 6+ below). A push/pull/legs plan with bench + incline and one 3-set
    side raise now gets "Your routines give your shoulders 3 sets a week and your chest 11. Swap Cable Fly for Dumbbell
    Shoulder Press in your Push routine?"; a side raise plus a face pull (6 sets) still says nothing. (2) Swap advice in
    one place: the Charts page "Balance check" (F52) keeps its line and "Not now" but no longer offers "See a swap", the
    swap sheet or "Swap for 8 weeks" (a block started before still ends with Keep it / Go back). Tests:
    muscleTipsRoutines (+5), balanceCheckNoSwap (5, new).
    What's new draft (member-words): "On the Workout tab, muscle tips under \"Up next\" now read your routines, so they
    never suggest an exercise you already have. If one muscle gets far fewer sets than the others, a tip can swap one
    exercise for you, and \"Undo\" puts it back." + "The Balance check on the Charts tab still shows a muscle that
    gets fewer sets. Ideas to swap an exercise now appear only under \"Up next\" on the Workout tab."
  - F56 METTLEUP PLUS, PART (a) (R-461/R-462, 12 Nov 2026; SHIPS SWITCHED OFF). The free and paid split for members
    without a gym, with a 30-day free month, built and tested but OFF (MEMBER_PLAN_GATE_ON=false, MEMBER_PAYMENTS_LIVE=
    false): with it off every member sees exactly what they see today, except routines are no longer limited (the old
    #43 free-limits switch, never turned on, is retired). Shared code (Android and iPhone): packages/theme/src/
    memberPlan.ts, apps/mobile/src/plan/*, the /plus screen, the locked pop-ups in charts, own exercises, 1-rep max and
    plate calculators, suggested weights, the Settings row (shown only while on). Android only: Google Play Billing
    (modules/forge-billing, test mode) and the watch lock (forge-rest setWatchLock); iPhone lines in PARITY.yaml.
    Tests: test/plan/memberPlanRules.test.ts (19), test/plan/memberPlan.test.ts (14), test/cloud/limits*.test.ts
    rewritten. UAT: part u461 (shard 5-uat-b).
    What's new draft: none while switched off (nothing a member can see changes).
    Admin What's new (ADMIN_NEWS) draft: none until part (d)'s switch is deployed.
  - F56 METTLEUP PLUS, PARTS (b) (c) (d) (R-461/R-462, 12 Nov 2026; SHIPS SWITCHED OFF WITH PART a). (b) "Find my gym" (Gym tab
    card "Find my gym with my number" -> /find-gym; "Check with WhatsApp" = the panel's 'member' check, then 0068's
    member_find_gyms): found -> "You are a member of <gym>" + "Join <gym>" (the join hands the same proof to
    member_claim_phone, memory only, so the plan unlocks at once); owners and desk staff were already free in part (a).
    (c) not found -> "We did not find your gym" + "Tell my gym" (the member's own share sheet, a ready message with
    https://gyms.mettleup.fit/?from=member; optional gym name + city sent as a lead, source 'member-app', never the
    number; deploy/panel/leads.js) + "Skip". Privacy notice section 4B has the two approved lines (Find my gym, Tell my gym; owner "Both yes", 12 Nov; LIVE with panel version 727bdcc7, R-464). (d) the gym owner's switch: supabase/migrations/0070_member_plus_lock.sql
    (LIVE since 12 Nov 2026, his "Both yes"; the admin card stays hidden until MEMBER_PLAN_GATE_ON, logic/plusLock
    plusLockCardShown; test supabase/tests/0070_member_plus_lock.sql, 17 checks, + security.sql), admin app Settings -> Member
    app card "Free MettleUp Plus for your members" (owner edits, desk reads; hidden until 0070), and the app reads it
    only while the plan switch is on (planSync followGymLock). Shared code, Android and iPhone; no native part.
    Tests: apps/mobile/test/shop/findGym.test.ts (12), apps/dashboard/test/crm/plusLock.test.ts (7), deploy/panel
    leads.test.mjs (10). UAT: part u461 extended (Find my gym: not found, Tell my gym, Skip, empty name, found + Join).
    UAT u461 (parts a-d, 12 Nov 2026): default phone 43216729788 (with part br, the code join) passed; his phone
    (360 dp, font 1.3, IST) 43224070560 passed; largest text (font 2.0, 360 dp, IST) 43224075686 passed. 21 pictures
    each, read. Fixes from the rounds: the code card's Next was also spoken "Find my gym" (renamed "Join with this
    code"); the flow tapped the pop-up backdrop that shares the "Close" name; the gym-name hint was cut off at the
    largest text (now "Gym name (optional)"). Help: the 3 F56 articles carry `unreleased` (kept out of the live help).
    MettleUp Plus screen, gym plan ended (coordinator, 12 Nov 2026): the gym card says "Renew at <gym>" + "Your gym plan
    gave you every MettleUp feature free. Renew it at the desk to get them back." (no button: renewing is at the desk)
    instead of "Does your gym use MettleUp?". planWords.plusGymCard; test/plan/memberPlan.test.ts (15); UAT rel-r461-12b.
    NEEDS BEFORE IT WORKS LIVE: the panel deploy (the 'member' WhatsApp check + the 'member-app' lead source); 0070 live
    (his yes); the real WhatsApp check can only be tried on a phone after that deploy.
    What's new draft (only when payments go live): "No gym? MettleUp Plus adds the watch app, older charts, suggested
    weights and the calculators. New members get a free month first." + "Train at a gym that uses MettleUp? On the Gym
    tab, tap \"Find my gym\" to check your number and get every feature free." (member-words)
    Admin What's new draft: ADMIN_NEWS_PENDING 'pending-plus-lock' (moves to ADMIN_NEWS only when 0070 is live, the
    panel is deployed and the plan switch is on).
  - UK5 APP-ICON SHORTCUT OPENED THE PAGE BEFORE IT (12 Nov 2026; found by phone test part UK5 in run 43106098012 on ef48b297, an old rare timing bug, not new in 0.77.0). Rarely, long-pressing the app icon and picking a shortcut opened the page of the link used just before it: "Log body weight" showed "Start Push Day A?". Cause: a shortcut makes a new app screen, and React Native told the app the OLD screen's link when it asked too early. Fix (shared code, so Android and the future iPhone app): the app now opens the link this launch really carries (src/app/+native-intent.tsx, src/lib/launchLink.ts; logs "[link] launch link taken from this launch" when the race happens). Tests: test/lib/launchLink.test.ts (fails without the fix); UAT part uk (uat-k5 also checks no "Start ...?" question; the UK script reports when the race was caught). Pushed c3a85ede (+ 1f819d1f help-library line). Cloud: UAT part uk passed on both phones, owner 43200669578 and default 43200673529 (all 5 steps; pictures read: Body page on Body weight, form starts with the body-weight box; the race did not happen in these runs, the unit test covers it); CI 43207291877: mobile typecheck and unit tests green (the run is red only on a dashboard R-448 WhatsApp test, not this change).
    What's new draft: none ("Small fixes").
  - R-456 + R-457 IN USE: ONLY "I'M BACK" CLOSES IT; THE SIGN NAMES THE KIT (owner, 12 Nov 2026: "should only go away if someone taps on I am back"; "if there is an exercise that is bench related, then we should say bench in use"). A tap on the screen or the tick strip no longer closes In use (I'm back, Android Back and the end of the rest do); the sign reads BENCH / MACHINE / CABLE / RACK / BARBELL / DUMBBELLS / PULL-UP BAR ... over IN USE; rest bar "Tap to show Bench in use" where it fits; Settings caption. Commits e7c73a7f, a03a9f32, 968722f0. Android + iPhone. UAT part u456 UAT (12 Nov 2026): Device QA u456 first round: owner profile 43187426866 passed but its picture showed "I'm back" half under the tick strip; 360 dp / font 2.0 run 43187431184 FAILED ("I'm back" scrolled off). Fixed in 968722f0 ("I'm back" in a fixed foot). Re-run: owner 43192229084 passed, 360 dp / font 2.0 43192233294 passed; pictures rel-456-02..09 read (BENCH IN USE, middle/sign/strip taps keep it open, "I'm back" closes, tick off + Back closes, "Tap to show Bench in use", MACHINE IN USE, the 1:00 rest ends and closes it). CI 43187415118 green on a03a9f32 (mobile typecheck + tests); CI 43192227385 on 968722f0: mobile green, dashboard typecheck red from another helper's R-459 TalkKind code (not this change).
    What's new draft: "On the \"In use\" screen, the big sign now names your equipment, like BENCH IN USE or MACHINE IN USE, so others know what is taken." + "The \"In use\" screen now closes only when you tap \"I'm back\", so an accidental tap no longer hides it." (member-words: Gemini pass)
  - R-459 MESSAGE YOUR GYM + MEMBER MESSAGES (owner, 12 Nov 2026: "Do we have an option in the app for user to send queries or feedback for the gym from inside the gym section? ... If not, we gotta build it."). Server supabase/migrations/0069_member_messages.sql APPLIED LIVE 12 Nov 2026 (owner: "All yes"; SQL Editor, text of 1ce95b12; header marked 543971bd; test supabase/tests/0069_member_messages.sql + security.sql). Privacy notice section 4B carries the approved line (543971bd, live with the next panel deploy). Admin panel DEPLOYED 12 Nov evening (R-463): forgeai-panel 1534de18 from CI 43232130382 (a7d06da1); "Member messages" and the privacy line are live; the F56 help articles stay out (unreleased). Member app (shared code, Android + iPhone, no native part, no PARITY line): Gym tab row "Message your gym" -> /shop/message (Question / Feedback / Complaint; "Send without my name" for feedback only; the conversation, Write back; red count on the row + the Gym tab badge; push kind gym_reply via 0054 notes, route /shop/message). Hidden until 0069 answers (PGRST202 = hidden); QA builds use a pretend gym (qaStandIns 'gymTalk'). Files: src/shop/gymTalk*.ts, GymTalkRow.tsx, GymTalkScreen.tsx, app/shop/message.tsx. Tests: test/shop/gymTalk.test.ts (15). UAT: part ugym flow uatgt (qa/uat-rel-gym-talk.yaml + sub-gym-talk-send.yaml) PASSED, Device QA 43201177652; CI 43207408258 green incl. the admin journey; fresh-eyes review applied (see R-459 notes). Admin app "Member messages" (/member-messages, hidden until 0069; owner sees all, desk/trainers no complaints): test/crm/memberMessages.test.ts (14), e2e/member-messages-uat.spec.mjs; ADMIN_NEWS line live in the 12 Nov entry ("New: Member messages. When members update their app, ...").
    What's new draft (feature, go /shop/message): "Send your gym a question, feedback or a complaint. On the Gym tab, tap \"Message your gym\". Their reply shows there, with a red dot when it is new." (member-words: fresh-reader pass; ship only once 0069 is live)
  - R-458 "DO YOU RUN A GYM ON METTLEUP?" HIDDEN (owner R-493, 14 Nov 2026: "I did not want this"; a phone-number sign-in will replace it): the card is off behind STAFF_DOOR_ON = false in src/shop/staffDoor.ts (code kept), part u458 is out of the "uat" chain and skips itself while the switch is off, and sub-gym-none.yaml + u482 flow e assert the Gym tab shows no "Do you run a gym on MettleUp?" / "Sign in as gym staff". Not in What's new (nothing switched off goes in). Before (owner, 12 Nov 2026: "if owner is logging in using their phone number, then automatically their gym's colors and branding ... will be unlocked"). Member app, Gym tab, no gym joined: a card under "Tell your gym" -> "Sign in as gym staff" -> mobile + 6-digit PIN or one-time sign-in code -> staff_sign_in (live, 0034/0048: same tries and locks as the admin app) -> only the join code is read, the session is signed out at once (staff_sign_out), nothing kept -> /j/<code> ("Join <gym>", asks first) -> joining paints the gym look. Shared code (Android + iPhone, no native part, no PARITY line). Files: src/shop/staffDoor.ts, StaffDoorCard.tsx, gymApi.apiStaffGymCode, ShopScreen JoinGymDoor. Tests: test/shop/staffDoor.test.ts (10). UAT: part u458 (qa/uat-rel-r458-staff-door.yaml; fresh QA gym, owner's own one-time code via uat_gym.py own-code; wrong PIN first, then "Join QA UAT Gym", Back) - PASSED 12 Nov on both phones (default 43195519997; his phone 360 dp + font 1.3 43195524523; the PIN box hint was cut there in 43191909724, now "Your PIN or sign-in code"); still to run: owner profile (360 dp, font 1.3), offline, app killed mid sign-in, locked PIN, desk person, 2 branches. Member side (find my gym by my proven number) is NOT in the app: server 0068 + Worker purpose "member" written, not applied/deployed, waiting for his yes (docs/plans/phone-membership-detect.md).
    What's new draft: "Do you own or run a gym on MettleUp? On the Gym tab, tap \"Sign in as gym staff\" and use your admin mobile number and PIN. The app opens your gym in its own colours." (member-words: short lines, own read-back)
  - R-455 WATCH: THE NUMBERS LOOK CHANGEABLE AND THE DIAL WORKS AT ONCE (owner, 12 Nov 2026: "it's not that clearly apparent ... that someone can actually tap the numbers and change it using the dial ... keep it minimalistic"). Wear OS only (no Apple Watch app; PARITY line). Next set screen: a dial turn with nothing tapped changes the reps (weight on a weight-only set); thin outline on each number; dial arc shown dim at rest; one-time tip "Tap a number, then turn the dial" in place of Previous on an exercise's first set until used 3 times (or shown on 10 exercises); the turn that wakes a dimmed screen changes nothing. Tests: WatchLogTest +9 new, 2 changed; WatchLogRenderTest +5 new captures (each on 2 watch sizes, bright and dim, with tip and "must not show" checks). CI 43186517710 (Wear OS build + emulator UAT API 34/35) and 43186517782 green. Real paired watch still needed (crown feel, wake turn).
    What's new draft: "On your watch, turn the dial to change your reps straight away. To change the weight, tap it first, then turn the dial." (member-words: short lines, no Gemini pass)
  - R-454 REP GOALS NEVER ASK FOR FEWER REPS THAN LAST TIME (owner, 12 Nov 2026: "Never suggesting less than before."). Same weight as last time: each set's goal = max(last time's reps on that set, min(top of range, last time's reps + 1)). His Incline Dumbbell Press 40 kg x 13, 12, 10, 8 (8-12) now aims 13, 12, 11, 9 = 1,800 kg (was 12, 12, 11, 9 = 1,760). Bodyweight reps the same, set for set. Weight up only when every set reaches the top, weight steps, breaks, step back, easy weeks, F73 long rest: unchanged; RPE never changes numbers; targetRepsMax stays the range top. Live line (owner, same day: "ensure that we still have the logic of real-time changing the suggestions"): kgProgress unchanged; the set-row hint's "never more than the row above just did" cap now stops at last time's same set at the same weight (set 1 done 11 of 13 -> set 2 hints 12, never 11). Phone (Android + iPhone, shared TS) and watch (gets the phone's row hints). Two more owner fixes the same day, same commit: (1) "Set 3 was very hard, so keep the same weight" over a row that did not change ("I don't think this is accurate"): a hold's line now shows only when it changed the row (it stopped catch-up reps on the live line, or without that effort the row would hint more reps), worded "Set 3 was very hard, so no extra reps on set 4." (weights and reps alike); lighter / felt-easy lines unchanged (store nudgeLineShows, kgTarget holdStopsExtra). (2) the green finished line "Today's 1,760 kg beaten (1,840 kg done)" ("not proper English ... Make it simpler") now reads "1,840 kg done · Previous: 1,720 kg · +120 kg" (reps: "46 reps done · Previous: 43 · +3"; a different set count adds "+1 set"); "Today's X reached" (exactly the plan, R-146) and the in-progress line unchanged; welcome picture and the kg-to-beat help article (deploy/panel, needs a panel deploy) follow. (3) his Lateral Raise (plan 25 kg x 15, 13, 12, 15 after 20 kg x 20, 17, 15, 19; he did set 1 at 20 kg, sets 2-4 followed 20 kg but kept 13, 12, 15 and the line said "Next set: 20 kg × 15" over a row of 13): a row at another weight than the Target's now aims for that weight (store goalAtWeight): last time's same set at that weight -> its reps, +1 up to the top only where it was under the top (17, 15, 19); no history there -> the planned aim moved by the kilos, never under it (25 kg x 13 -> 14 at 22.5 kg). Line and rows now agree ("Next set: 20 kg × 17"). (4) his Chest Dip (reps only, last time 16, 15, 8; today 17 @8.5, 14 @9.5; set 3 aimed 9; the card said "Set 2 was very hard, so keep the same weight." on a move with no weight): the hold line never names the weight (any move), and here it shows nothing, because set 1's extra rep covered set 2's missing one; when it does show on a reps move it reads "Set 2 was very hard, so no extra reps on set 3." The top line and the row agree after a hold (9 and 9), and one open set now reads "Next set: 9 reps" (was "Next sets: 9 reps"). (5) one finished line for every exercise and case (owner, same day: his Lateral Raise read "Today's 1,420 kg reached" with no previous number while another card read "... done · Previous: ..."): "<done> done · Previous: <prev> · +<diff>", equal "... · same as last time" (his 20 kg x 20, 19, 16, 16 = 1,420 after 1,420), nothing before "... done · First time", reps the same; "reached" / "beaten" are gone from the app (R-146 retired; within the kg/lb switch allowance it is "same as last time", T76). Help article follows (panel deploy). (6) ONE green rule for kilos and reps (owner, same day: "ensure this is reviewed and consistent ... across"): the line is green when every working set is ticked AND the total is at least last time's over the same sets (more or the same), even if today's plan was missed; no previous workout = the plan must be reached; otherwise the plain look (kgTarget lineGreen, ExerciseLogCard). Before: reps went green on beating last time (R-366), kilos only on reaching the plan, and a plan reached early went green with a set still open. Shared code, Android + iPhone; the watch has no green line. Tests: test/tracker/r454RepFloor.test.ts, r454OneGreenRule.test.ts (13 new), r366RepsLastTime (2 changed: equal reps now green "same as last time"; weighted pull-up 170 after 160 now green "+10 kg"), r350OracleReplay (oracle: green only with every set done and never under last time). UAT: part u454 (qa/uat-rel-r454-a-history.yaml, -b-incline-lateral, -c-dip-first; his three exercises exactly, then a never-done Dumbbell Pullover): run ids in docs/CLAUDE-NOTES.md R-454; also r439-b, r366-b, rel-4 updated earlier.
    What's new draft: "When you lift the same weight as last time, each set now asks for at least as many reps as you did in that set last time." + "In a workout, an exercise's line turns green when you finish every set and match or beat last time. It shows both totals, for example \"1,840 kg done · Previous: 1,720 kg · +120 kg\"." (member-words 12 Nov: no "suggests" / "target" / "green line" inside words, where first, complete sentences; short lines so no Gemini pass, own read-back)
  - R-452 REPLIES FROM THE METTLEUP TEAM REACH THE MEMBER (owner, 12 Nov 2026: "a badge right around the floating feedback button ... when they tap it right there, they should see the manual answer"). The app asks the help box for replies when it opens and each time it comes back to the front (one request, at most once a minute, only questions from the last 30 days; Settings -> Help and feedback now also asks while open). Unread team reply = red dot with the count on the round chat button (shows even if the member switched the button off, hides again once read) and on the workout top-bar chat button. A tap opens the sheet straight on the conversation: question, "Quick answer" + "automatic" tag, then every "Reply from the MettleUp team" in time order (New tag); marked read when shown. Same view in Settings -> Help and feedback. Android: one local pop-up "The MettleUp team answered your question" per new reply, only when notifications are already allowed (never asks), not for the first reply when a push already went. Fixed on the way: a second HQ reply replaced the first (now kept in order, migration 0014 NOT APPLIED + panel and HQ Worker deploys, both work before it); loading the demo wiped the help id (replies to earlier questions lost); a failed read of the kept questions let the next question overwrite them; two help ids at once; Erase all data left questions in memory. Unit: test/lib/helpHistory.test.ts, test/lib/helpHistoryStore.test.ts, feedbackButton, dataActions, deploy/panel/help.test.mjs, deploy/hq/hq.test.mjs. UAT: qa-device part u452 (also in uat), flow uat-rel-r452-help-replies.yaml (QA stand-in 'helpReply', link mettleup://qa-help?reply=1), pictures rel-r452-*.png. Not driven: the top-bar dot (same drawing).
    What's new draft: "When the MettleUp team answers your question, a red dot shows on the round chat button. Tap it to read the answer and any later replies, in order." (member-words)
  - EXERCISE PICTURES (our own) for 81 exercises in the NEW drawn look D (13 Nov 2026, R-490; replaces the three earlier look-A lines: the grey 3D athlete with red muscles is gone from the app). The drawn man of the main RepDB set: orange tank top, charcoal shorts, white shoes, thin dark outlines, outlined grey equipment, floor ellipse. Each start/end pair passed a fresh pose reviewer; 24 failed and stay out (reasons in tools/exercise-anim/qa.json), including 10 that had look-A pictures before: air bike, barbell 21s, cable hip adduction, cable skull crusher, elliptical, high knees, incline bench preacher curl, iso-lateral high row, leg press calf raise, smith machine incline press. In the app: alternating dumbbell curl, alternating hammer curl, barbell step up, behind the back cable curl, behind the back wrist curl, bent over cable rear delt raise, bodyweight triceps extension, cable concentration curl, cable front raise, cable hip abduction, cable pullover, cable reverse curl, cable y raise, cross body cable extension, decline ez bar skull crusher, decline leg raise, decline sit up, dumbbell step up, farmers walk, flat bench cable fly, hanging leg raise, hollow hold, incline barbell skull crusher, incline cable fly, incline cable triceps extension, incline dumbbell skull crusher, incline machine fly, incline neutral grip dumbbell press, incline treadmill walk, iso lateral low row, iso lateral row, kettlebell clean and press, knee plank, l sit, landmine squat, low to high cable fly, lying rope triceps extension, machine lat pulldown, overhead cable curl, plate curl, plate front raise, plate reverse curl, reverse barbell wrist curl, reverse grip triceps pushdown, reverse hyperextension, rope cable curl, rope triceps pushdown, seated barbell calf raise, seated cable rear delt fly, seated hammer curl, seated rear delt fly, side plank, single arm cable curl, single arm cable fly, single arm cable hammer curl, single arm cable reverse fly, single arm dumbbell curl, single arm dumbbell lateral raise, single arm dumbbell upright row, single arm dumbbell wrist curl, single arm high cable curl, single arm lying dumbbell extension, single arm reverse grip pushdown, single leg calf raise, sissy squat, sled push, stability ball back extension, stability ball crunch, stair climber, stationary bike, suitcase carry, tate press, toe touch crunch, two arm dumbbell kickback, wall sit, weighted chin up, weighted crunch, weighted decline crunch, weighted sissy squat, wide grip barbell curl, wide grip ez bar curl. UAT part upic (uat-rel-pics-own.yaml). Run log: tools/exercise-anim/DAILY-LOG.md.
  - R-491 ONE PICTURE LOOK EVERYWHERE (owner, 14 Nov 2026: "Yes I pick A"). The exercise list close-ups, the "Tap to watch the movement" demo and the live workout notification picture now use the orange-tank pictures wherever one exists; the old grey Everkinetic line drawings stay only for exercises with no orange-tank picture (and their credit shows only then). Shared JS (Android + iPhone), no PARITY change. Files: tracker/catalog/pictureChoice.ts (thumbChoice, demoFrames), ExerciseThumb, ExerciseDemoSheet, liveCardImage, app/exercise/[id].tsx. Tests: test/tracker/onePictureLook.test.ts. UAT: part upic PASSED on both phones (default 43553089577, owner 43553091883), pictures rel-pics-01-list-tate / 02b-tate-howto / 02c-tate-demo read. What's new draft: "Exercise pictures now look the same everywhere: in the list, on the How to tab and in the moving demo."
    What's new draft: "25 more exercises now show a Start and End picture on their page, for example Tate Press and Single-Arm Dumbbell Curl." (run member-words before it ships)
  - 0.77.0 RELEASED 12 Nov 2026: tag v0.77.0 on b5f25a79 (933e4bf4 + the r401 script fix; tagged off main because main had moved on with R-452 and other new work); release 43195542456; play-upload job 131120448558: phone versionCode 77000 on internal + alpha, watch 1000077000 on wear:internal only (Play refused the watch closed track: "You already have changes in review"; rerun play-upload for v0.77.0 once that review ends). Gate: owner whole 43106093184 (shard 4 rerun) + default whole 43106098012 (shard 3 rerun) on ef48b297, partials u401,u61 43168546751 / 43168550299 + CI 43168553374 on b5f25a79, journeys 43106146053. Was: 0.77.0 RELEASE (owner, 11 Nov 2026 ~12:28 IST: "Release", R-451). Covers every item below that was waiting at that moment: LIGHT MODE (+ R-429 splash), R-411, R-412, R-436, R-437, R-438, R-439, R-440, R-441 (watch screen log switch ON), R-442, R-444, R-445 (D7 18+ tick + legal links). app.json 0.77.0, WHATS_NEW_LOG 0.77.0 (6 lines, Play notes 490 of 500). Review fixes before the tag: 324e58df (empty-workout rows number-first for 0.76.0 backups; Drive restore asks the 18+ tick), 744bbdde (empty workout opens at the top; reps-only "very hard" line). UAT: watch wear-build 42976578417; uat 42976574875; u439/u436 42978352314 + 43001731991; uage 43000816489. Gate rounds 1-4 failed on test scripts (21 Start-empty flows, uat-h, uat12/13, r440y = app bug, update screen buttons pinned 2ec8112a, CI Playwright mirror b6f4f77d, shard timeout e706cbba, r336/f199 ef48b297; see R-451). Partials on ef48b297: u336,u199 owner 43100885632 + default 43100889490. Round 5 on ef48b297: CI 43100873508, journeys 43106146053 green; default+uat 43106098012 green except UK5 (old shortcut-link race, not 0.77.0; shard 3 rerun); owner+uat 43106093184 failed only on the f61 script (title above the edge after Back) -> fixed with the version bump in the release commit; owner whole run + u61 partials on that commit (run ids under R-451).
  - R-445 D7 18+ TICK AT GOOGLE SIGN-IN + LEGAL LINKS TO mettleup.fit (owner, 10 Nov 2026: "all as recommended" on the legal decisions D1-D8). App part only; the web pages, 0067 and the admin deploy are already live (see docs/CLAUDE-NOTES.md R-445). Before "Continue with Google" (welcome screen and Settings -> Your data -> Backup and restore) one tick box with the gym-join words "I'm 18 or older, and I agree to MettleUp's terms and privacy notice" + links; not ticked: "Please tick the box above. You need to be 18 or older and agree to the terms and privacy notice." Remembered on the phone (meta terms_agreed, version 2026-11-10; not backed up; erase/demo forget it); a gym join with the tick counts. Legal links (join, Google sign-in, Health Connect rationale) now open https://mettleup.fit/privacy.html and /terms.html. Commits bbed14af + 89695a88 (CI 42805005447 green). Tests: test/shop/joinAgreement.test.ts; UAT flow qa/uat-rel-d7-age-tick.yaml (part uage, not run yet; Google's own sign-in sheet cannot run in the cloud: check on his phone after release).
    What's new draft: "Before you sign in with Google, you now tick a box to say you are 18 or older and agree to our terms and privacy notice. You do this only once on each phone." + "We updated our privacy notice and terms of use, so they say more exactly what the app saves and who can see it. You do not need to do anything. Read them at mettleup.fit/privacy." (member-words: fresh-reader checked)
  - R-444 SIX FIXES FROM THE FRESH-EYES REVIEW of v0.76.0..main (10 Nov 2026). (1) Watch update card: after "Update on watch" (then "Got it", back, or the app closed) it never asks again for that phone version, even if the watch stays old (watchUpdateCard snoozeMark tapped; plain "Later" stays 24 h); and play-upload now sends the watch to the same tracks as the phone (wear:internal + the Wear OS closed track, resolved by play_upload.py "wear:closed"; Play has NO Wear OS closed track today, so it warns until one is made) - takes effect at the next release run. (2) Watch, Always-on OFF: the app lets go of the screen (keep-screen-on + wrist sensor) after 12 min with no tap/crown/button/wrist raise, and at once while the workout is paused on the phone; diary self-dim-off idle/paused; any input or resume holds it again (SelfDim.releaseWhy). (3) Watch screen log: self-dim lines now go with feedback (hold/letgo/ADIM/aundim + why words only), head counts the app's dim apart from the watch's. (4) qa-journeys pinned to ubuntu-24.04. (5) Cloud copy: an empty-workout list with none of this phone's exercises is left out (not recorded, so it can no longer delete the cloud copy); a partial match keeps the phone's subset but never sends it over the full server list. (6) Start empty workout opens the screen at once; the remembered cards are filled after.
    What's new draft: none for (2)-(6) (fixes, "Many small fixes"); (1) folds into R-438's line.
  - R-442 WATCH DIMS WITH ALWAYS-ON DISPLAY OFF (owner, 10 Nov 2026: screen goes fully off instead of dimming; he keeps Always-on display OFF on purpose; the watch's own exercise app dims without it; never ask members to change a watch setting). Watch only (SelfDim.kt + MainActivity): while a workout is open, MettleUp is in front, Always-on display reads off (global ambient_enabled / secure doze_always_on) and Battery Saver is off, the app keeps the screen on (FLAG_KEEP_SCREEN_ON) and dims it ITSELF: after the watch's screen timeout (5-30 s, default 15) or ~1 s after a wrist down (accelerometer z) it drops to the lowest brightness (window 0.01) and draws the same dim screens as ambient (heart rate off, rest countdown each second, clock each minute); a tap (eaten, never presses a button), the crown or a wrist raise makes it bright. Workout over / Always-on switched on / Battery Saver: the screen is let go (fully off by the watch's timeout, or the watch's own dim state). Always-on ON: unchanged (ambient). Unreadable setting: switches on after one black screen in that workout. Diary lines self-dim-on/off/enter/exit. Cost: screen on at lowest brightness + processor awake, only during an open workout on screen; estimate 3-6 % battery per hour of workout, NOT measured. Tests: SelfDimTest (JVM); UAT scripts/ci/watch_dim_aod_off_uat.sh in wear-build "uat" (API 34 + 35-ext15, Always-on OFF): C-aod-off control, D-keep, D-timeout, D-touch, D-tap-safe, D-wrist-down/up, D-rest-end, D-leave, D-setting, D-saver, D-end, D-no-workout. Check on his watch after release: Always-on OFF, a workout with a rest; lower the wrist, wait, raise it; screen must be dim, never black; after Finish the screen goes off.
    What's new draft: "During a workout your watch screen now dims instead of turning off, even with Always-on display switched off. Raise your wrist or tap to brighten it." (draft: run member-words before it ships)
  - R-441 WATCH SCREEN LOG WITH FEEDBACK (10 Nov 2026, for R-437). Help and feedback (page + floating sheet): switch "Add my watch's screen log" only when the phone holds a watch log, off by default; Send posts the member's message, then the log as its own feedback row (screen 'watch-diary', <= 2000 letters, no server change). Watch DiagSend.kt answers /forge/diag-ask with an urgent /forge/diag item; phone WearSync.watchDiag + src/lib/watchDiag.ts. Read: python scripts/feedback.py watch. Tests: test/lib/watchDiag.test.ts (13), WearWireTest (+2). Before release: the owner's yes on one privacy-notice line (Feedback row) and a phone + watch check (a cloud phone has no watch). The watch hint (job 2) was dropped by the owner.
    What's new draft: none (it helps us fix watch problems; the switch explains itself).
  - R-440 POP-UP STATUS BAR FOLLOWS THE LOOK (10 Nov 2026, from the R-438 UAT pictures). On the light look the clock and battery icons stayed white on the cream watch update card: a Modal is its own window and React Native 0.85's StatusBar only sets the main window. forge-phone modalBars + PopupBars.kt set the newest pop-up window's icons from the look; theme/appearance popupBarsFollowLook() on onShow of WatchUpdatePrompt, UpdatePrompt, MachineInUse, WorkoutPhotos, photos index/compare, exercise picker. NATIVE change (needs the APK). Test popupBars.test.ts; UAT part u438 (uat-rel-r440-popup-bars.yaml, light + dark): run 42785014347 all 6 passed, pictures read (dark icons on light, white on dark).
    What's new draft: none (part of light mode, not released yet).
  - R-438 WATCH UPDATE READY CARD, design 2 "Watch in hand" (owner, 10 Nov 2026). components/WatchUpdatePrompt.tsx under the tabs; rules in tracker/services/watchUpdateCard.ts (only update-ready; app open + back after 6 h; tabs only; never in a workout; phone update first; Later = 24 h per phone version). "Update on watch" -> updateOnWatch; opened = "Check your watch", else plain search-for-it fallback. QA stand-in links qa-update?watch=old / watchtap=...; UAT part u438 (also in uat). Tests test/tracker/watchUpdateCard.test.ts. Needs a real paired phone + watch check.
    What's new draft: "If your watch app is older than your phone app, MettleUp now tells you. Tap \"Update on watch\" to open the Play Store on your watch." (draft: run member-words before it ships)
  - R-439 SET HINTS FOLLOW THE SAME SET LAST TIME (owner, 10 Nov 2026: Air Squat set 2 suggested 66 after 66, last time 65 then 40). Cause: no Target goal (bodyweight past its rep cap -> "harder version", targetFill null), so fillForSet rule 1 copied the row above. Now (tracker/lib/sameSetHint.ts, activeWorkoutStore baseFillForSet): once a set is ticked, a row with no Target goal and a same set last time hints that set x (today's ticked sets / their last-time sets): 40 x 66/65 = 41; cap last time's same set + 1 rep (+5 s holds); +1 only when on/above last time at RPE <= 8; RPE 9+ never above last time; never above the set just done; no same set = old rule. Weighted with a Target unchanged. Tests test/tracker/r439SameSetHint.test.ts (16). UAT to do: phone, a reps-only move past its cap (Air Squat 65/40 history), tick set 1 at 66 RPE 8.5 -> set 2 grey 41; RPE 10 -> 40; weighted with a Target unchanged; watch shows the same hint.
    What's new draft: "After you finish a set, the next set's suggested reps now follow what you did in that same set last time, so it no longer just copies the set you just did." (draft: run member-words before it ships)
  - R-437 WATCH SCREEN OFF INSTEAD OF DIM (owner, 10 Nov 2026). Watch only: the R-353 self-heal gets its 2 tries again for each new workout (AmbientDiag.newWorkout from WatchState.onWorkout began; Heal.triesFor), and no rebuild while Battery Saver is on (it switches the dim screen off itself; diary stop line says cause=battery-saver or cause=always-on-off). Cause on his watch: Always-on display OFF (he keeps it off; battery never near 15 %), which the app could not dim without until R-442 (above), so "likely a watch setting" is withdrawn as an answer. Tests: AmbientDiagTest; watch UAT R-end (rest ends while dimmed) + S-saver in scripts/ci/watch_dim_uat.sh. Check on his watch after release: see R-442 (Always-on stays OFF; never ask him to change it).
    What's new draft: none ("Many small fixes").
  - R-436 REMEMBER THE LAST EMPTY WORKOUT (owner, 10 Nov 2026: "Start remembering my empty workouts"). Finish of an empty workout (startedEmpty) saves its exercise ids + working-set counts (tracker/services/emptyWorkoutMemory.ts, meta last_empty_workout_v1); Discard and routine/Repeat/quick workouts never overwrite it. "Start empty workout" and Start with no routine call startEmptyRemembered: the same exercises in order, deleted ones skipped; line "We added the exercises from your last empty workout." + "Start blank" (clearEmptyPrefill) until the first tick. Cloud copy: 'p' item 'empty' [1,[ref,sets]...] (no server change; older apps refuse it). Watch: mirrors the phone, no change. Tests test/db/emptyWorkoutMemoryReal.test.ts. UAT to do: phone (finish, discard, restart mid-workout, Start blank, offline, new phone/reinstall via cloud copy) + watch shows the pre-filled cards.
    What's new draft (feature, go /workout): "When you start an empty workout, it now begins with the exercises from your last empty workout. Tap \"Start blank\" to begin with none."
  - LIGHT MODE (owner, 9 Nov 2026: "we have to have that. And it should be system default"). Default follows the phone; Settings -> You -> "Light or dark": Same as phone / Light / Dark (theme/lookChoice.ts, kept in expo-sqlite kv-store `mettleup-look`, read synchronously at boot). Mechanism: tokens.ts `LIGHT` look; theme/brandTokens.ts setTokenScheme rewrites the live token VALUES in place (gym colours kept on top: lightBrandPalette darkens a gym accent until it reads 4.5:1 on every light plane) and theme/appearance.ts re-draws the app via the gym theme's epoch key; a phone change waits while a workout is open (applied on the workout's end or the next foreground), the member's own pick applies at once. app.json + android strings.xml userInterfaceStyle "automatic"; status bar per look; nav-bar buttons via new forge-phone `systemBars` (native, needs the build); window bg via expo-system-ui. New token `onEmber` (#1F0D05) for words on the ember gradient (finish card, report headline, welcome button, update badge); `onAccent` is white on the light look's burnt orange. Share pictures, widgets and reminders read `darkColor`/`darkChart` (always the dark look with the gym's colours). Body map light figure; MettleUp name uses the gunmetal ON_LIGHT stops on light. Heatmap no longer copies its ramp at load. Label chips: components/LookBadge (the frozen ui Badge copied its colours at load and kept the old look after a live switch, cloud run 42633581292). Clip line drawings are tinted ink on light (ExerciseThumb, ExerciseDemoSheet). Known leftovers (frozen components/ui): the old Logo (no screen uses it now); Skeleton shimmer and GhostButton wash are white (invisible on light, harmless); exercise pictures with a baked-in dark background show as dark tiles on light. UAT: part ulook (only=ulook, also inside uat), pictures rel-look-*.png; rounds 42622978410 / 42628367508 / 42633581292 (owner phone): light+dark welcome, workout tab, profile, charts, exercise, history, settings, Light or dark page, rest timer, ticked sets, the chips beating the phone, and a live phone switch (dark-00 taken before any tap); NOT yet photographed: Workout complete and the gym-coloured screens (flow fixed after round 3, needs one more ulook run). Tests: test/theme/contrast.test.ts (both looks), lightPalette.test.ts (chart CVD/contrast, switching, gym colours on light, choice), noModuleColours.
    What's new draft (feature, go /settings/look): "Light mode is here. The app now matches your phone: light when your phone is light, dark when it is dark. To pick one yourself, go to Settings, then Light or dark." (member-words checked with Gemini 9 Nov; its 'Appearance'/'System' wording was not taken: plain words win)
  - R-412 "WHAT'S NEW" ON THE UPDATE LINE (owner, 9 Nov 2026: after "Later", a link right after "ready" that expands to show what is new). components/UpdateLine.tsx: "What's new" link after the words when the lines are known; opens the same numbered lines (+ "And the changes from N earlier updates.") inside the orange box; "Hide what's new" closes. The row still updates; the link takes its own taps. Tests: updatePrompt.test.ts (R-412), UAT steps in uat-rel-r336-update.yaml (rel-r412-01/02).
    What's new draft: "On the Workout tab, the \"new version\" line now has a \"What's new\" link, so you can read what the update brings before you update."
  - R-411 UPDATE SCREEN SHOWED NO WHAT'S NEW (owner, 9 Nov 2026, on 0.75.0: "Why there are no release notes here"). Cause: GitHub's India download edge answered 504 for every release file (whats-new.json is fine via the API), and a failed answer was kept 6 h on a Play phone. Fix: panel route app.mettleup.fit/app/whats-new.json (deploy/panel/whatsNewFeed.js: GitHub API first, download link second, 10-min cache + last good copy for 7 days); app asks it first, GitHub second (WHATS_NEW_URLS), and retries a failed answer after 30 min. Server part live with the panel deploy; app part waits for a release. Tests: whatsNewFeed.test.mjs (6), appUpdate.test.ts.
    What's new draft: none ("Small fixes").
  - 0.76.0 RELEASED 9 Nov 2026: tag v0.76.0 on 6f0ff8f5; release 42539100130; play-upload 42542335599 (phone + watch, internal + alpha). Was: 0.76.0 RELEASE (owner, 8 Nov 2026: "You can also release whatever other changes are pending", R-407). Covers F199 + R-401 + R-402 + R-403 + R-404. app.json 0.76.0, WHATS_NEW_LOG 0.76.0 (4 lines). Before the tag: whole qa-device owner + default (+uat) and qa-journeys on the release commit, adversarial review.
  - F199 PROGRESS INSIDE PROFILE (owner R-403, 8 Nov 2026). Tab bar Workout · Gym · Profile (lib/appTabs: 'progress' is a hidden route; (tabs)/progress.tsx only redirects to /profile, MOVED_ROUTES '/progress' -> '/profile', so mettleup://progress, notifications and old What's new buttons land on Profile). Profile, top to bottom: header; one-time hint "Progress is now on your Profile, below the chart." (layoutHints progressInProfile, settled on the Workout tab: met an earlier version and not the demo; the old progressTab hint is retired); the overview chart (HistoryChartCard with its chips Duration · Kg lifted · Reps); the Today line (TodayGoalLine, testID today-goal: Kg lifted -> kilos to beat, Duration -> "Last time it took 52 min."; NO Today line on Reps, todayGoal todayModeFor; the Sets mode is gone and "Tap Sets to see your goal" now reads "This workout has no kilos to count."); "Your progress": Charts, Exercises, Records, Body + the Reports rows (testIDs progress-row-<name>, progress-row-report-<period>); Calendar; feed. Chart box (chart-open-workout): a week or month with exactly ONE workout opens that workout (/session/[id]); more opens "Your workouts" (/history?from&to); "See these workouts" always opens the list (lib/historyRange periodTarget + services/historyFeed getWorkoutIdsBetween, limit 2; a failed read opens the list). Back targets of Charts, Exercises, Records, Body, reports, 1-rep max, photos, hidden exercises, exercise page, pick-lift: '/profile' (BackHome lost '/progress'). What's new: an old '/progress' button says "Open Profile" and opens Profile (goFor); F198 dot trails for '/progress' or '/profile' light the Profile tab (newDots tabOf). Words: help articles progress-and-records, exercises, body (deploy/panel/helpArticles.js) name the Profile tab and "Your progress"; exercise page hide text "Profile → Exercises"; badge text "on your Profile, under Body". Tests: test/tracker/f199ProgressInProfile.test.ts (29: tabs, redirect, back targets, What's new + dot trails, one-workout rule incl. negatives, the id read, Today mode mapping, Profile order, hint); updated releaseA, whatsNew, newDots, todayGoal, mettleUpMark, r77GymTab. UAT: part u199 (in uat; alone with only=u199), flow qa/uat-rel-f199-profile-progress.yaml (no Progress tab, rows open and Back returns, picked week box, Last 12 months month box, Duration/Reps chips, no Today line on Reps, mettleup://progress before and after a restart; pictures rel-f199-*.png). sub-progress-row.yaml now goes through Profile (by testID); xc-sub-progress-row.yaml works on both the old and the new app; phase1-a / redesign-r assert no Progress tab; phase7-bigtext / ios-first-screens photograph "Your progress" on Profile; uat-rel-r402 accepts the one-workout page. NOT covered on a phone: the exactly-one-workout path (the demo has 3 a week; unit tests cover it).
    What's new draft (feature, go /profile): "Your progress now lives on your Profile: the chart, then Charts, Exercises, Records, Body and Reports. Tap a week on the chart, then its date, to see that week's workouts."
  - R-401 NO OLD WHAT'S NEW NEXT TO THE UPDATE FULL SCREEN (owner, 8 Nov 2026). While an update waits (key set), the Workout tab's "New in this version" card stays away; after an update it skips lines the full screen showed (meta whats_new_previewed, set in updateStore.shown()). QA link qa-update?oldnews=1. UAT part u401 (uat-rel-r401-whats-new.yaml). Unit test in whatsNew.test.ts.
    What's new draft: none (a fix nobody needs to read about).
  - R-402 PROFILE CHART BOX OPENS THAT WEEK (owner, 8 Nov 2026: could not tap the dated figure on the Profile chart). HistoryChartCard passes onOpenPicked (week/month with workouts -> /history?from&to) and pickedDate (period text). UAT part u401 (uat-rel-r402-profile-chart.yaml).
    What's new draft: "On the Profile chart, tap a week, then tap its date to see that week's workouts."
  - 0.75.0 RELEASED 8 Nov 2026: tag v0.75.0 on f6f9c3d1; gate runs: owner+uat 42431470075, default+uat 42416379048 (+ u198 42431481506 on f6f9c3d1), journeys 42444818974, CI 42431469695; release 42444773329; play-upload 42450626884 (phone internal+alpha 0.75.0 [75000], watch 1000075000). F198 UAT fixes: wait for app start before qa-dots link after relaunch; scroll UP to Plates and bars. 0.75.0 RELEASE (owner, 7 Nov 2026 ~23:3x IST: "Okay you can release next 2 features", R-400). Covers F194 Machine and cable steps + R-397 chart box tap + R-398 range total (F105 is the admin panel, already live). app.json 0.75.0, WHATS_NEW_LOG 0.75.0 (3 lines, the F194 line lights a dot to /settings/plates). UAT green before: run 42372937113 (owner profile, part uat on ca5406ea: u194 a+b, rel-398a/b pictures read). Adversarial review: no bugs. Fresh-eyes: the row value "Learn from my weights" squeezed the title to one word a line -> renamed "Automatic", one line. u198 flow: the 6 Dec "no dots" step now expects the 0.75.0 steps dot and clears it by opening Plates and bars. Before the tag: whole qa-device owner + default (+uat) and qa-journeys on the release commit (rc-0.75.0).
  - R-397 CHART BOX OPENS THE WORKOUT ON A REAL FINGER (owner, 7 Nov 2026: tapping "13 / 15 Aug >" on Chin-Up did nothing). Cause: a real tap moves a few px; DateLineChart's onMoveShouldSetResponder then took the touch and cancelled the box's press (Maestro taps never move). Fix: lib/chartTime chartTakesMove + an onBox ref set on press-in. Test: test/tracker/r397ChartBoxTap. NEEDS on-phone check by him after release (the cloud cannot wobble a finger).
    What's new draft: "Tapping the box above a point on an exercise chart now opens that day's workout."
  - R-398 RANGE TOTAL UNDER THE EXERCISE CHART (owner, 7 Nov 2026: "No way to see All Time Total for the exercise"). Under the big number: "Total, all time: 52,310 kg in 76 workouts" (follows the 3 months / 12 months / All time pills; kg lifted, reps, time, distance only; easy weeks counted). services/exerciseChart rangeTotal + rangeTotalText; test/tracker/r398RangeTotal. NEEDS a UAT flow (testID chart-range-total) before release.
    What's new draft: "Exercise charts now show your total for the time you pick, for example all-time kg lifted."
  - F194 MACHINE AND CABLE STEPS (owner R-352, 5 Nov 2026; scored 8 on 7 Nov; T75). Settings -> Plates and bars, first line: "Machine and cable steps": Learn from my weights (default = today: R-310 guesses each stack from his logged weights) / 2.5 kg / 5 kg (trackerPrefs machineStep, in backups). Machine and cable lifts logged as weight x reps only (not assisted, not dumbbell pairs, kg only; a pound member keeps his own steps): their ladder is the chosen grid (weightLadder buildLadder stackStepKg), so rule A (R-350) moves up by the heaviest grid weight inside "Weight jumps", at least one step (50 -> 55 on 5 kg, never 52.5), the step lighter lands on the grid, an off-grid 52.5 goes to 55. Free weights unchanged. Targets refresh at once (target signatures carry it; the open workout follows). Tests: test/tracker/f194MachineSteps (22: happy, negative barbell/dumbbell/other/lb, setting changed mid-history, no history, mixed steps, 5..200 kg sweep, 500 workouts). UAT: qa part u194 (in uat), flows uat-rel-f194-a-history + -b-steps (clock +1 day; Learn 52.5 / 5 kg 55 / 2.5 kg 52.5 / Learn again, mid-workout). NOT in whatsNew.ts yet (0.74.0 in flight). What's new draft (feature: true, go: /settings/plates): "Settings -> Plates and bars -> Machine and cable steps: tell the app if your gym's machines and cables go up 2.5 kg or 5 kg, and it suggests only weights they really have."
  - 0.74.0 RELEASE (owner, 7 Nov 2026 ~15:2x IST: "first build the dot functionality and release it so I can test rest 2 in the next release"). Covers F198 member-app dots only. app.json 0.74.0, WHATS_NEW_LOG 0.74.0 (1 line). Before the tag: whole qa-device owner + default (+ uat) and qa-journeys on the release commit, adversarial review, fresh-eyes review of the dot pictures.
  - F198 NEW-FEATURE DOTS, MEMBER APP (R-389/R-390, 7 Nov 2026). A What's new line with `feature: true` (never a fix) lights one 8 dp accent dot (gym colour when branded; spoken "New"; never with the Gym tab's number) on every place on the way to its `go`: Profile tab -> Settings button -> the Settings row -> beside the feature on the page (Health apps: beside "Sleep and workouts"; other pages: the title row). Opening the page marks it seen on this phone (AsyncStorage mettleup.newDotsSeen.v1; unreadable = no dots); the page dot shows for that visit only; a parent keeps its dot while another unseen feature is under it. 30 days from the entry's date (IST midnight), at most 3 at once newest first (a seen one makes room). Marked: 0.73.0 Sleep and workouts, 0.72.0 Ask an AI. Only Settings pages are wired (tabs/Gym sections: the pure rules support them, no UI yet); gym-sees and watch never lit (their rows may be hidden). Pure rules src/lib/newDots.ts (test/lib/newDots.test.ts), store src/lib/newDotsStore.ts, dot components/NewDot.tsx; QA stand-in newDots (mettleup://qa-dots?at=<UTC>&reset=1). UAT: qa-device only=u198 (flows uat-rel-f198-dots.yaml + uat-rel-f198-b-big-text.yaml at font 2.0; also in part uat). No new visible words.
  - F103 / T77 STEP 2, ENTRY MACHINES IN THE ADMIN APP (6 Nov 2026; NOT LIVE). Settings -> Gym -> Entry machines (/settings/entry): list (name, eSSL / ZKTeco, serial, Online / Offline / Not connected yet, last seen, refused today, last refused), "Add a machine" (eSSL / ZKTeco; Realtime, Matrix, Hikvision "coming soon"; the setup steps with gate.mettleup.fit port 80; serial checks), Remove. Member page: "Machine number: N" + "Enrol this member's finger or face on the machine with number N", Change number / Give a number (default: the gym's own imported Member ID / Reg No if free, else 1001 up). Job (ui/EntryMachineJob.tsx): sale, renewal, freeze, cancel, moved start, archive -> core syncCommands on every machine; once a day per machine the sweep (changes since that machine's last sweep; a new machine loads every member allowed today); nothing without a machine. Server: supabase/migrations/0059_entry_machines_owner.sql NOT APPLIED (until then the screen says "Entry machines are not ready for your gym yet"). Logic machines/entryMachineAdmin.ts, api shop/entryMachinesApi.ts; tests test/crm/machines/entryMachineAdmin.test.ts; UAT e2e/entry-uat.spec.mjs.
    TODO before it goes live: apply 0058 + 0059 (owner's yes), deploy the gate Worker on its sub-domain (route + HTTP rule), test with a real eSSL machine, then add the ADMIN_NEWS "What's new" entry for Entry machines (not added yet: feature not live). Also write its help article (deploy/panel/helpArticles.js) and drop EntryMachines.tsx from NO_HELP_SCREENS. Known gap: the sweep runs when a desk opens MettleUp that day (no server cron yet); an archive made while offline is not resent.
  - F105 TRAINER PROFILES AND SCHEDULES, ADMIN APP (7 Nov 2026; NOT LIVE; plan docs/plans/F105-trainer-profiles.md). More -> Trainers (/trainers): each ticked trainer's card (photo, what they teach, today's hours, personal-training members), "Personal training this week" (week nav, day chips with counts, the day's half-hour grid per trainer: booked / Free / not working), Book sheet (member search with classes left, trainer, day, start, 30/45/60/90 min; refuses past, >31 days, member with 0 classes left or all booked, trainer busy, member busy; outside working hours warns + "Book anyway"), booking sheet (Cancel booking: anyone before it starts, owner after). Trainer page /trainers/<id>: hours per day, personal-training members (owner's pick from 0050 + packs typed with the trainer's name) with classes left and booked, this week's bookings, Edit page (photo, what they teach, working days + 1-2 shifts; owner any, trainer own). Booking does NOT use up a class (desk still taps Mark session). Server supabase/migrations/0065_trainer_schedule.sql NOT APPLIED (until then the page says "Trainer pages are not ready for your gym yet"); test supabase/tests/0065_trainer_schedule.sql; logic logic/trainerSchedule.ts (test/crm/trainerSchedule.test.ts), api shop/trainerScheduleApi.ts, screen ui/screens/Trainers.tsx, UAT e2e/trainers-uat.spec.mjs (fake server: scheduleServer).
    TODO before it goes live: owner's yes to apply 0065; then the help article (deploy/panel/helpArticles.js, drop Trainers.tsx from NO_HELP_SCREENS), the ADMIN_NEWS entry, fresh-eyes review per role.
  - 0.73.0 RELEASE COMMIT 57f1c3fe (6 Nov 2026, 01:35 IST; owner release R-373 of 5 Nov 22:48 IST): app.json 0.73.0, WHATS_NEW_LOG 0.73.0 (6 lines below), the 0.72.0 F59/F60 lines dropped. Before the tag: full qa-device (owner + default, extra uat) and qa-journeys on it (phone_gate: partial runs never count). Green before it: u344/u358/u15 42088838551 + 42088843263 (cca7107c), usel 42073553387 + 42073559715 (e3cadbff, number box), uk 42069450475, first shard 42066788907.
  - NEXT VERSION What's new (member-words + Gemini 3.8 Flash pass 5 Nov 22:5x; 474/500 Play chars; each line <=120):
    1 Suggested weights are simpler: 1 more rep on each set until all sets reach the top of your rep range, then more weight.
    2 Bodyweight exercises: the green line says when you beat last time's total reps.
    3 Turn on "Sleep and workouts" in Settings to see if you slept under 6 hours before a lighter workout. (go: /settings/health)
    4 Watch: bigger -15 and +15 buttons on the rest timer, and long names fit.
    5 "Muscles ready today" and Quick workout are gone from the Workout tab.
    6 Many small fixes.
    Also at release: drop the two 0.72.0 lines that advertise Muscles ready / Quick workout (R-372). Gemini dropped the update full-screen line (members do not need telling); its sleep rewrite claimed cause, rejected.
  - R-350 + R-351 + R-358 SIMPLE SUGGESTED WEIGHTS (5 Nov 2026, owner DECIDED A). Weight + reps, per working set against the same set last time: below the top of the range -> same weight, that set +1 rep; every set at the top -> the next weight by Settings "Weight jumps" (ladder, dumbbell pairs, plates), each set's goal = last kg x reps / new kg, kept inside the range; under the bottom on every set two workouts running at one weight -> one step lighter at the bottom of the range; a short day repeats the missed goals ("The previous workout fell a little short..."). Removed: effort/RPE credit, the big jump, the beginner fast lane, the stall rule and its step-back card (and Settings "When I'm stuck at a weight"), the range-moved rule. Easy weeks and first-time targets unchanged. R-351: kg to beat is never below last time's total ("1,050 kg to beat · your previous total"; "780 of today's 1,050 kg", beaten only above it). R-358: when Counting changed since last time (one/both/side), no kg-to-beat line. Tests: test/tracker/r350SimpleRule (T-Bar Row owner case etc.) + rewritten engine tests. UAT: uat-rel-2/3/4 updated (no stuck row/card; goals 10, 9, 7 / 11, 10, 9). NEEDS a uat run before release.
    What's new draft: "Suggested weights are simpler: +1 rep on each set until every set reaches the top of your rep range, then the weight goes up by your Weight jump."
  - R-366 REPS LINE NAMES LAST TIME (5 Nov 2026). A reps-only or bodyweight move (Pull-Up 7, 5, 4 last time, 7, 5, 5 today) said "17 reps reached". Now, every set done and more reps than last time's same sets: "Beat last time's 16 reps (17 done)", green, even when today's +1 goals were not all reached; exactly last time: "Last time's 16 reps reached"; reps to beat never under last time's ("16 reps to beat · your previous total"). No last time / another set count: today's words as before. Weighted pull-ups keep the kg line; assisted gets no line (the help changes). Tests: test/tracker/r366RepsLastTime (owner case, negatives, kg regression). UAT: qa/uat-rel-r366-reps.yaml (part uat, or only=u366).
    What's new draft: "On bodyweight and reps-only exercises, the green bar now says when you beat last time's reps, for example "Beat last time's 16 reps (17 done)"."
  - R-345 + R-346 IN USE JOURNEY (5 Nov 2026). Cause and fix: see docs/CLAUDE-NOTES.md R-345. The rest bar's line under the clock never vanishes: "Tap to show In use" (In use stays closed after sets) or "In use opens after each set" (it opens by itself: a machine, or the member ticked "Show after every set of this exercise"), so a tick on In use shows its effect at once. The tick moved out of the screen-wide close button into its own strip at the foot (a line and a gap above it, 56 dp row; a tap in the strip around it still closes; TalkBack can reach it now). The giant IN USE word and clock no longer grow with the phone's text size (fits 360 dp / font 1.3). R-346: In use shows the watch's rest lines for this lift's next set ("Previous 60 kg × 8" grey, "Next 62.5 kg × 8" accent; liveCard `watch` row, the same the watch gets) instead of "N kg more to beat the previous total"; kgLeftStore, inUseBeatLine and kgTarget.previousLeft removed. R-357 (owner, 5 Nov: a record's pop-up and In use opened together, the pop-up drawn over the phone's clock): In use that opens by itself now waits until a set pop-up (New record 6.2 s, "+2.5 kg on last time" 5 s; times unchanged) has faded, then opens (lib/inUse inUseAutoStep, RestTimerBar autoPending); inside In use the pop-up's holder starts below the status bar (absolute children ignore paddingTop). QA: new sub-popup-gone.yaml (RecordToast testID set-popup) called by sub-inuse-close, xc-sub-inuse-close, sub-inuse-close-launch, sub-uat-rest-clear and before uat-rel-4's stays-closed checks; uat-rel-4 In use waits 8 -> 14 s. UAT: qa/uat-rel-15-inuse-journey.yaml (first in part uat; rel-345-*, rel-357-*), uat-rel-4 label regexes. Tests: test/tracker/machineInUse.
    What's new draft: "On the "In use" screen, a tap anywhere takes you back. The tick at the bottom stays apart. Under the rest timer, a line tells you if "In use" opens after each set." / "The "In use" screen now shows your previous and next set, as your watch does." / "After a new record, its message shows first. The "In use" screen opens when it has gone."
  - R-344 SLEEP AND WORKOUTS + PROTEIN TIPS (5 Nov 2026, F193 step 1). Settings -> Health apps -> "Sleep and workouts" (off by default; on asks Health Connect for Sleep only, READ_SLEEP via forge-phone healthReadSleep). Finish screen: on a "Lighter than last time" day (not an easy week) one line under the big card: last night under 6 h -> "You slept 5 h 10 min last night. A weaker day after short sleep is normal. Aim for 7 hours or more tonight."; else a protein tip at most every 3 days (3 in turn; never a number about food). Sleep read in memory only, never stored/sent. Pure rules src/tracker/phone/sleepLink.ts (test/tracker/sleepLink.test.ts), line src/tracker/components/ShortDayLine.tsx, design docs/design/sleep-protein-line.dc.html, UAT qa/uat-rel-r344-a-switch.yaml + uat-rel-r344-b-line.yaml (phone date +1 day between; QA-only 'sleepSample' stand-in mettleup://qa-sleep?min=N). BLOCKS RELEASE until the owner approves the privacy-policy sentence and the Play Console Health apps declaration adds Sleep (Google may need days to review). scripts/ci/approved-permissions.txt is deliberately NOT updated: the release check fails on READ_SLEEP until READ_SLEEP is added there after his OK. UAT alone: qa-device only=u344. UAT PASSED 5 Nov: run 42000023641 (his phone: 360 dp, font 1.3, IST) and 41999687089 (font 2.0, 360 dp, IST), flows a+b+c, 13 pictures read. R-364 types: happy path (sleep line, protein tip); negative (switch off, access removed, 3-day tip cap, no food numbers); state (on/off/on, access removed later); interruption (app killed on the finish screen); edge (his phone + largest text; the app caps text so 2.0 looks like 1.3); time/midnight IST 00:30, nap only, two trackers, split night, no Health Connect, permission refused, Health Connect throwing, iPhone = unit tests (23, sleepLink.test.ts). Cannot run in the cloud: a real watch's sleep in Health Connect, a slow Health Connect, a phone without Health Connect.
    What's new draft: "Turn on "Sleep and workouts" in Settings, Health apps. After a lighter workout, MettleUp then tells you if you slept less than 6 hours last night. Your sleep stays on this phone."
  - R-336 UPDATE POP-UP, option B (5 Nov 2026; the owner's decision is docs/CLAUDE-NOTES.md R-336). A newer version now shows a full screen once ("A new MettleUp is here": orange download tile, "Version X is ready" or "You are N versions behind", up to 3 What's new rows from the release's whats-new.json, "And the changes from N earlier updates.", "Update now", "Later"; scrolls on short phones; Android back = Later; never in a workout, only over the 4 tabs). "Later" leaves a slim orange line at the top of the Workout tab (no close; Play downloading / Restart / after your workout states); it replaced the old update card and its notice. It comes back on the 7th launch after it showed (far behind: every 3rd), never twice in 24 h; a new version shows on the next launch. The release run now attaches whats-new.json (scripts/ci/whats_new_json.py, test_whats_new_json.py); the file exists only from the next release on, so until then the screen shows no rows. Unit: test/lib/updatePrompt.test.ts, test/lib/appUpdate.test.ts. UAT: qa-device part uat, flow uat-rel-r336-update.yaml (QA-only stand-in 'updateOffer', link mettleup://qa-update?behind=N), pictures rel-r336-*.png.
    What's new draft: "When a new version is out, MettleUp now tells you on a full screen once. Tap "Later" and a small orange line on the Workout tab reminds you."
  - FRESH-EYES FIXES (5 Nov 2026, from a fresh reviewer who saw only the release UAT pictures; R-335). Unit tests: test/tracker/freshEyes5Nov, machineInUse, kgTarget, r146, r60, r61, r307, r319, redesignR5, shop/checkIn, onboarding/welcomeHero. QA flows updated for the new words (regexes only): uat-rel-1-seed, uat-rel-4-workout, uat-rel-7/8, checkin-f2, xc-2b/xj-4/xj-5 checkin(-done), real-workout-w1, store-a, v0280-j, v0290-l. NEEDS a uat run before release.
    - In use screen: the kg-to-beat line is GONE (R-346 replaced it with the watch's "Previous ..." / "Next ..." lines, see the R-345/R-346 entry above). Rest bar hint "Tap: In use" -> "Tap to show In use"; Skip/±15 pills 52 -> 58 dp.
    - Exercise card live line: "Next set: 60 kg × 10 · Done: 0 of today's 1,560 kg"; reps "Next sets: 12, 13 reps · Done: 20 of today's 45 reps"; short day "Done: 675 of 1,125 kg · 450 kg short, fine for today"; reached/beaten "Today's 1,560 kg reached" (the box's green tick is the only tick now). Welcome example card follows.
    - Stuck card: no study citation; "Try 35 kg today instead of 40 kg?" (says the lighter weight is the suggestion, the Next line is the plan until Try is tapped).
    - Quick workout chips: "· ready / · almost ready / · still resting" (the Ready today page's words), never a bare "resting".
    - Workout page "Records" counts lifts that beat a best (as Profile and the feed card do), not each kind of record: 15 -> 11 in the UAT data.
    - Member's first own workout (after the demo) shows no "1 lift beat its best" and no record rows on the finish screen (the only earlier sets were the demo's). The workout page and Profile total still count it (records engine counts demo sets; proposal in notes).
    - A folder named "From Hevy" in a sentence: "from your “From Hevy” folder" / "In your “From Hevy” folder: every 6 weeks…" (was "from From Hevy").
    - One routine reads singular: "Tick it if you want it.", "Follow this as your plan?", "Follow it".
    - Import check screen (file import too, not only links): "Chest Fly (Machine) → Pec Deck Fly" when MettleUp names it differently.
    - "When I'm stuck at a weight" sheet: the second sentence moved under the choices so it is never cut ("with more r…").
    - Check-in first time: "First check-in: go to the front desk and ask them to confirm your mobile number. When they say it is done, tap Check in below. You do this only once."
    - Import app rows: Hevy "Your workout file, or a link to a shared routine." / Strong "Your workout file. We build your routines from it." Voice note privacy line names "an AI service in the USA that turns speech into text" (no "Groq"). Gym tab Check in row: "Scan the gym's check-in QR at the desk…" (was "poster").
    What's new draft (member lines): "During a workout, each exercise now says "Done: 600 of today's 1,560 kg", so you can see how much of today's total you have lifted." / "The In use screen now shows the right number of kg left to beat your previous total." / "Quick workout now marks each body part as ready, almost ready or still resting." / "Small fixes to words on the import, check-in and workout screens."
  - 4-5 Nov 2026 overnight batch (owner asleep, decisions mine). Full UAT run for all of it: qa-device 41925422540 (only=uat, api 34, owner profile). What's new lines for these go through member-words at release time.
    - R-326 "kg to beat" live line: a set eased by an RPE nudge (lighter/hold) gets no extra reps, so the line matches the box (Next: 35 kg x 10, never x 12). Unit test kgTarget R-324; UAT flow uat-rel-4 (rel-34), run 41875757952 passed.
    - F123 pass members (FITPASS, cultpass...): member app shows the pass instead of a plan, no Expires/Renew/Fully paid; renewals leave pass members out; Bring a friend shows no free-days line to them. Server: supabase 0055_pass_members.sql NOT live (QA stand-in until then). UAT flow uat-rel-14, dashboard e2e pass.spec.mjs.
    - F146 share pictures: the gym's logo on workout share pictures (Show/Hide), and a before/after picture from two progress photos. UAT flow uat-rel-f146-share-gym.
    - F59/F60/F61 quick workout + Ask an AI fixes: plank is "held for time"; minimising a started quick workout returns to the Workout tab; the title says Abs once; Ask an AI names the newest best set. UAT run 41914409516 (flows f59, f61).
    - F79 online payments: UPI QR at the desk, in Renew and on shop orders; paste-key payment links (Razorpay, Cashfree, PayU, PhonePe) in test mode; "Pay your gym" in the member app, hidden until the server part is on. Server: D1 0011_payments.sql + supabase 0057_member_pay_me.sql + secret PAYMENTS_MASTER_KEY, NOT live. Partner OAuth waits for his Razorpay/Cashfree sign-up. UAT flow uat-rel-f79 + dashboard payment e2e (375 + 1280).
    - F191 watch keeps the workout on screen with Always-on off: already shipped; watch UAT job in wear-build.yml passed; his 1-minute wrist check is in the tracker.
  - F147 BRING A FRIEND (4 Nov 2026; owner asleep, decisions mine). Server parts NOT applied live: supabase 0056_bring_a_friend.sql + D1 deploy/panel/migrations/0010_friend_asks.sql + a panel Worker deploy (/f/<code> page, /api/friend). Until then every part hides. Member app: Gym tab -> My gym -> "Bring a friend" card (share menu message + link, "Friends who joined: N", free-days line only when the gym set days). Panel: Settings -> Member app -> "Bring a friend" (free days per friend, empty = off; counts); Enquiries row "Referred by <member>"; after Add as member a "Thank <member>" sheet gives the days with ONE owner tap (or later from the joined row); the plan note reads "+7 days (Reward - Bring a friend: <friend>)". Spam: honeypot, per-address limit in the Worker (5/day), per-link 5/day and per-gym 30/day in SQL; a number the gym already has creates nothing. Privacy: the member sees only the count. Tests: supabase/tests/0056, deploy/panel/friend.test.mjs, dashboard test/crm/referrals.test.ts, mobile test/shop/bringFriend.test.ts. UAT: dashboard e2e/friend-uat.spec.mjs (375 + 1280), qa-device uat flow uat-rel-f147-bring-friend.yaml.
  - MEMBER APP launch polish (launch audit 3 Nov 2026, member app + watch section; owner asleep, decisions mine). UAT: qa-device part "uat" flows uat-rel-3 (Previous label), uat-rel-6..9 (run id in the next line once run). Unit: test/lib/feedbackButton, test/lib/safekeepNudge, test/shop/planEnds, test/shop/checkIn, test/db/finishFirstWorkoutReal.
    - #4 floating feedback button: ON by default on EVERY copy, Google Play included (owner decision, 4 Nov 2026, R-318, commit eecd71f2; restated 12 Nov 2026: "It should be on by default"). The overnight idea of OFF on Play was never his and was reversed the same day; never bring it back. A member's own Settings choice wins; never-touched = ON (feedbackButtonOn). The live workout's top-bar feedback button shows for everyone.
    - #3 "Your workouts are only on this phone. Back them up to Google Drive so you never lose them." on the Workout tab for a member with no account, no Drive link and no Drive backup, from the 3rd own workout (demo left out); "Back up my workouts" opens Backup and restore; "Hide for 30 days" (meta safekeep_hidden_until). A notice (lib/workoutNotices.ts 'safekeep', drawn last). What's new draft: "If you have not signed in with Google, the Workout tab reminds you to back up your workouts to Google Drive, so you never lose them."
    - Plan-ends card (audit idea): a gym member whose plan ends within 7 days with no renewal on record sees "Your plan ends on Friday, 6 Nov. Renew at the front desk." (today / tomorrow / weekday + date). From the kept "My membership" answer; asks the gym again only when that says soon. Notice 'planEnds' after the watch offer; never waits a day after another notice was closed. What's new draft: "Gym members: the Workout tab tells you when your gym plan ends within a week, so you can renew in time."
    - #8 a gym link or code no gym has (join link and check-in link, one GymNotFoundCard): "We couldn't find this gym", one sentence, "Scan the poster" and "Type a gym code" ("Close" instead for a phone already in a gym). What's new draft: "A wrong or old gym link now says "We couldn't find this gym", with buttons to scan the poster or type your gym's code."
    - #7 the live exercise label "Last: 23 Oct · Push 1A" is now "Previous: 23 Oct · Push 1A"; "last anywhere" became "Previous in another workout:"; the welcome picture card too. What's new draft: "During a workout, each exercise shows "Previous:" with the date and the workout your previous weights and reps come from."
    - #9 check-in words: "You're checked in at 6:42 pm" (no tick mark), commas instead of dashes, "This phone is joined to Iron Temple, not RAM'S. Join RAM'S in the app first, then scan again." What's new draft: "After you check in at your gym, the app says "You're checked in" with the time."
    - #6 VERIFIED A REAL BUG and fixed: with the demo loaded, the member's own first workout said "Your first workout" AND compared with a demo workout ("Last time: ..."), because the finish comparison's fallback (last workout of the same kind) counted the demo. The comparison now leaves demo workouts out (coachNote.ts). What's new draft: "After your first workout, the app no longer compares it with the sample workouts."
    - Member-words: Gemini timed out; a fresh reader flagged "elsewhere", "which Friday?", "You're in Iron Temple in the app", "account", "previous numbers" and "clearer": all reworded as above.
    - QA flows outside uat-* changed for the new words (one line each, regexes only): checkin-f2/f3, xc-2b-checkin-online(-done), xj-4/xj-5 checkin(-done) ("You're checked in at"), invite-d ("We couldn't find this gym"), real-workout-w2 and store-b ("Previous:").
  - OWNER DASHBOARD, waits for a dashboard deploy (owner's yes; no phone release needed). Launch audit 3 Nov fixes (docs/LAUNCH-AUDIT-2026-11-03.md, owner side): (1) Today on a phone: the gym code card hides once a member uses the app (still in Settings and Invite), the shop card moves below the lists; on every screen "Talk to these members" then "Money to collect" then "Losing the habit" sit right under the tiles, Your numbers after them. (2) Settings -> Sign-in & data: "Keep a copy of your data" is its own card above Your data, with "Last downloaded on <day> from this browser." (kept in this browser); Danger zone now holds only the delete request and clear-this-device (online gyms). (3) Support email contact@mettleup.fit: on the sign-in screen (mailto link), in the paused-gym words (was "Call MettleUp"), in the owner's forgot-PIN hint. No phone number (needs his yes). (4) Gym UPI ID (Settings -> Gym details, checked like name@bank) kept on the gym details record (crm_records JSON, NO migration); fee-due, plan ending / ended (renewal, at today's plan price) and part-payment receipt WhatsApp messages carry "Pay Rs X on UPI to <id>" plus a upi://pay link (pa, pn, am, cu=INR, tn). Both words and link because WhatsApp may not make upi:// tappable. (5) Today card "Came in today with an ended plan or fees due" (code check: desk and QR check-in both record an expired member's visit; 0048 member_check_in only returns planOk false), each row opens the ready WhatsApp message (fees or plan ended). (6) Enquiries: optional "Where did they hear about us?" (Walk-in, Instagram, Friend, Google, Justdial, Other), "Why did <name> not join?" on a lost enquiry, and a "Where enquiries came from" card (joined out of asked, per source); stored on the enquiry JSON, NO migration. (7) Renewal messages add the gym's own longer plan when it saves Rs 300+ ("Or take the 12-month plan for Rs 12,000 and save Rs 6,000 ..."); Mondays, Today offers "Last week at your gym" -> Share on WhatsApp (money, plans sold, new members, check-ins, enquiries, dues, plans ending). Early-renewal offer already existed (Messages -> Offers -> Renew early, owner sets the free days). PT upsell list NOT built (needs its own screen). UAT: e2e/launch-uat.spec.mjs (phone 390 + computer 1280, pictures uploaded as CI artifact dashboard-uat-pictures). Unit: test/crm/launchFixes.test.ts.

  - R-305 In use screen: "300 kg more to beat the previous total" under the lift's name, and the MettleUp logo at the foot (marketing: people nearby ask which app). What's new draft: "When your phone shows In use, it also shows how many kg you need to beat your previous total." (number fixed 5 Nov, fresh-eyes fixes above)

  - R-310 machine and cable weights stay on a 2.5 or 5 kg grid (Pec Deck never 38 kg). What's new draft: "Suggested weights on machines now follow the machine's steps, like 35, 40, 45 kg."
  - R-297 watch: a workout service keeps MettleUp in front instead of the watch face (needs a real-watch check). AT RELEASE: Play Console -> App content -> Foreground service permissions form for the watch app (health type), or the watch upload may be blocked.

  - R-298/R-299/R-304/R-307/R-311 rest bar: no red "+0:30 over" row (the bar hides when rest ends); In use opens by itself per exercise by equipment (machine, cable, barbell, dumbbell on a bench), never after an exercise's last set; one choice per exercise on the In use screen; Settings switch is the master (turned ON once for everyone, prefs v2); "Tap: In use" line under the clock when off. What's new draft: "The In use screen now opens by itself on machines, cables, barbells and benches, so people know you are coming back. Change it for one exercise on that screen." Also update the old whatsNew.ts In use line.

  - R-300/R-301/R-303/R-304/R-306/R-307/R-308 rep goals: a goal per set everywhere (no flat "17 on every set"); same-weight goals follow Settings "Weight jumps" (Small/Standard/Large %, +1 a set, +2 at RPE 7 or easier); a short day repeats the goals, no "add a set" line ("fine for today"); live catch-up reps go to the next set first; a step back to a lighter weight is ASKED (inline card, Try / Stay; Settings "When I'm stuck at a weight": Ask me / Step back by itself / Never), with a reason line when the weight drops. R-350 (5 Nov) removed the pace-by-Weight-jumps growth, the step-back card and its Settings row; this entry's What's new lines are replaced by the R-350 line at the top. What's new draft: "Each set now gets its own rep goal."

  - R-311 open a past workout: the exercise chart's picked point stays after the finger lifts (a wobbly tap no longer clears it; cause unproven until a phone run) and its label is a button that opens that workout; the finish screen's "Last time ... on <date>" line and the comparison card open the compared workout. QA real-workout-w4 taps the chart label. What's new draft: "Exercise charts: tap a point, then tap its label to open that workout." / "After a workout, tap the comparison line to see the workout you are compared with."

  - Watch logging (owner's approved Claude Design "MettleUp Watch Logging", 3 Nov): log a set on the watch. Next set screen (big weight and reps; tap one, turn the crown; round Done), optional effort 6-10 (only with "Track RPE" on; 4 s untouched saves without it), "Saved" then the rest timer with -15 / +15 / Skip (they move the phone's rest too), 5 s orange "Rest is over", "Exercise done" with Go or swipe left, "Not saved - Log this set on your phone" when the phone does not confirm in 10 s (the rest still starts). The phone ticks the row exactly as its own tick, with the watch's numbers (updateSet, setRpe, toggleDone). Needs both new phone and watch apps; an older phone app keeps the old watch screens. NOT PROVEN until a real watch + phone run: crown feel (36 px a step), the round trip and its timing, buzz, heart rate. Member-words pass done 3 Nov (Gemini timed out; a fresh reader found "crown" and "Tick it" unclear: now "Turn the dial" and "Log this set on your phone", also on the older refused note). What's new draft: "On your watch: log each set with the dial and one tap on Done. The set lands in your workout on the phone, and your rest starts on both."
- R-460 PHONE-TEST ROUND REWORK (12 Nov 2026, after 0.77.0 lost three gate rounds to our own scripts; test files and CI only, nothing in the app). sub-see.yaml scroll helper in 133 flows; scroll lint (scripts/ci/flow_scroll_lint.py, scrollable-screens.yaml, flow-scroll-baseline.json) in ci.yml; "flows to check" (scripts/ci/flows_to_check.py) as a ci.yml summary warning and as piece 0-affected of every whole run; whole run = 0-canary (u444 u401) + 0-affected + 6 shards (the uat chain split: uatc with W, u-parts in 5 and 6 via UAT_SPLIT), fail-fast matrix + QA_FAILFAST, a newer whole run cancels the older one; finish a red round with "Re-run failed jobs"; phone_gate R-375 now needs the partials to have run every changed flow. Details and the finding in docs/CLAUDE-NOTES.md R-460.
- 0.70.0 RELEASED 3 Nov 2026 (owner said "Release", R-296). Gate: CI + whole qa-device on default and owner + qa-journeys green on 3d911a76 (later commits docs only). qa-conditions failed at C1 only (the old-seed test flow did not know 0.69.0's intro screens; flow fixed after the tag). Contents (the old waiting list):
  - F137 privacy (R-291, owner approved the line 3 Nov): "What my gym can see" shows the busy-machines line while the gym has it on, and a new switch "Share which machines I use" (on by default, kept in backups) stops all sending. What's new draft: "Settings → Your gym → What my gym can see: if your gym uses Busy machines, you can see what is shared and switch it off."
  - F109 trainer view (a148e186), F148 trainer videos + F151 workout of the day (77510387): built; 0049 + 0050 + 0051 LIVE 3 Nov (owner pressed Run, R-294), so the screens show once this release is on phones. What's new drafts once live: "Your gym can set a workout of the day: find it on the Workout tab and start it with one tap." / "If your trainer filmed an exercise, tap Watch your trainer on its page."
  - 0048 security fixes are LIVE on the gym server (3 Nov, owner pressed Run).
- 0.69.0 RELEASED 3 Nov 2026 (owner said "build F52 and F186 and then release everything once done", R-288). Gate: CI + whole qa-device on default and owner + qa-journeys + conditions 2 green on fba40da4. Contents (the old waiting list):
  - R-287/R-288/R-289 (2 Nov, owner asleep, said "build F52 and F186 and release everything"): security 0048 (typed check-in number waits for the desk's yes: owner_phone_links / owner_decide_phone_link, admin "Numbers to confirm" card on Today; PIN locks 15/15 min then 1 h; challenge winners wait for the owner's Give / Skip; no AI import for demo gyms, aiMatch demo flag). 0048 is NOT live: apply it in the SQL Editor at release (R-287 yes), run its test + security.sql live, header APPLIED LIVE. Features: F52 balance check (Charts card, one swap for 8 weeks), F186 guided first routine (Workout tab), F57 strength level (exercise page), F58 badges (Profile), F73 long rest + F74 effort-based next sets (tracker schema 16), F137 busy machines (built, hidden; 0049 waits for his yes, inbox #84). Review fixes 914310eb. What's new drafts (member-words):
    - "New here? On the Workout tab, "Make a routine" walks you through your first routine in 4 short steps."
    - "Charts: the app spots a muscle you train much less than the others and offers one exercise swap for 8 weeks. Then you choose: keep it or go back."
    - "Exercise page: your main lifts show a strength level, from Beginner to Elite. Your body weight stays private."
    - "Profile: earn badges by training, like 50 workouts or 4 weeks in a row. Tap "Badges" to see them all."
    - "During a workout: if a set felt easy, the next sets suggest 1 more rep or a little more weight. When your rest runs over, the timer shows by how much."
    - "Gym check-in: the first time you type your mobile number, the front desk confirms it once, so nobody else can check in with your number."
  - Automatic Drive backup gaps (R-282): a workout finished on mobile data is backed up later on Wi-Fi when the app opens (meta auto_backup_owed, backUpIfOwed in _layout on start and on return); the first backup runs by itself when Drive has none; Drive keeps the newest 5 plus one copy a day for 14 days (KEEP_DAILY_DAYS), so a burst of bad copies cannot delete every good one. Help article "join-your-gym" names "Join my gym" (panel deployed 2 Nov).
  - R-286 (2 Nov): body map 7 / 30 / 90 day switch + "last trained" ages, longest untouched first (b797f34c; openGym ideas, no code). Release publishes mettleup-<tag>.js.map beside the APK so crash stacks can be read (1a5d2e48). Panel: per-address limits count an IPv6 /64 (feedback.js limitNet; feedback, help, leads, voice, crash), ships with the AT RELEASE panel deploy. What's new draft: "The muscle map can show the last 30 or 90 days, and says how long ago you last trained each muscle you skipped."
  - Simpler Settings (R-283 UAT, R-284, 87117ad3): 6 groups (You / Workouts / Your gym / Phone and watch / Your data / Help); "More workout choices" page (next weight, last time's numbers, muscle tips); ONE "Backup and restore" row and page (Google, Drive, then the backup file's two pages); "Your watch" page (install + "Open MettleUp on my watch", moved out of Rest timer and sounds); "Health apps" (was Health Connect); Leave gym in red; short gym logo line. Not done (kept on purpose): gym reminders stay on the one Reminders page (A10); Units keeps its page (a one-tap flip is too easy to hit by mistake). AT RELEASE: deploy the panel, because deploy/panel/helpArticles.js already names the new paths (deploying earlier would send 0.68.0 members to rows they do not have yet). What's new draft: "Settings is simpler: fewer rows, and one place for backup."
- 0.68.0 RELEASED 2 Nov 2026 (owner said "Release", R-281). Gate: CI + whole qa-device on default and owner + qa-journeys green on 9eb1149b. Contents (the old waiting list):
  - Help and feedback with AI answers (T22 step 1, R-277, 78be2cf1): both apps. Server side LIVE 2 Nov (R-278: 0008 applied, CLAUDE_HELP_KEY set, panel deployed); AI answers start when the Anthropic credit lands (~12 Nov).
  - "Show my workouts to the desk" removed from My membership (R-279): the workout offer (F90) adds the days by itself. AFTER this release reaches members: also remove the admin "Check workout code" (MemberDetail + WorkoutCodeCheckSheet + claimMatch + e2e/workoutcode.spec.mjs) and the OffersSection "Until then" line. Until then the apps fall back to the plain feedback box.
  - Exercise pictures in theme colours (R-280): every picture recoloured to the app colours in the CI build (no AI), close-up list pictures, 4 new exercises (triceps dip, cable lateral raise, walking lunge, plank hold). 247 exercises.
  - New welcome screen (R-276/R-277, canvas HgYB2U7cdYHvAJRRExDDSV): real set card with kg beaten and RPE; Join my gym and Bring workouts screens.
- 0.67.0 RELEASED 1 Nov 2026 (owner said "release", R-270). Gate: CI + whole qa-device on default and owner + qa-journeys green on 3e46ba47 (default shard 4 re-run once: the emulator image download was corrupt). Contents (the old waiting list):
  - 0.66.0 (R-263 recommend card, R-264 no logo on the joined Gym screen) was tagged but NEVER published: its release gate refused because ci.yml failed on 6d12a118 (DST-hour editPast flake + two dashboard e2e still expecting mettleup.fit; both fixed later on main). It ships with this batch. At "release": app.json is already 0.66.0; delete the unpublished v0.66.0 tag (remote + local) and tag the batch commit v0.66.0, or bump to 0.67.0 and fold the 0.66.0 What's new lines in.
  - R-267 UAT (1 Nov 2026), pushed, not released:
    - Phone onboarding: welcome gym code checked at once (welcomeGymChecked, 6 s cap); unknown-code page "No gym has this code"; Google restore with no profile stops spinning; "Continue with Google" outlined; intro/setup words; setup answers survive a kill (onboarding/welcomeResume.ts, meta welcome_resume, cleared at Start training).
    - Watch app (wear-build proves it): empty-state line, "Phone not connected" after ~3 s, Alarms & reminders step, all-sets-done / no-exercise / warm-up lines, stale workout dropped after 4 h.
    - "Install on watch" offer: R-269 turned it back on (WATCH_APP_ON_PLAY=true): registered testers can install the watch app from Play.
    - Health Connect: privacy link opens the privacy notice (HealthRationaleActivity + alias in modules/forge-phone, NATIVE: check on the release build), owed workouts re-sent on open/return, delete after Stop removes it, Stop says what it did.
    - Admin (web, not deployed): Get started poster/members/staff steps fixed; slow "Create my gym" offers Sign in instead; Create is the main button; "Forgot your PIN?" line; Visits search hint fits 390 px.
    - What's new draft (next version): "If the app closes while you set it up, your answers are kept." / "A wrong gym code is now caught as soon as you type it." / "Your watch tells you what to do when no workout is open."
  - R-269 (1 Nov 2026), pushed, not released:
    - Phone welcome: "Scan the poster" fills the gym code (shop/PosterScanner.tsx); Google vs backup sentences; QA flow qa/welcome-gym.yaml (first real run = next cloud QA). 8a257c4f.
    - Health Connect F55/F62: "Read my weight" (weigh-ins into the body-weight log), "Show my steps" (today, not stored), "Stop and remove MettleUp's access". Manifest READ_WEIGHT + READ_STEPS. NATIVE: check on the release build. Owner: Play Health Connect declaration (write Exercise + Active calories; read Weight + Steps) and a privacy paragraph BEFORE this ships. 2e2432c2.
    - Watch: R-237 rest sizes; "Get MettleUp on your phone" (phone announces mettleup_phone_app); "Workout saved" for 4 s after Finish. Phone side needs the release build. cca1748d.
    - Before release: member-words / Gemini pass on the new Health Connect page lines.
- 2026-11-01: **0.66.0** (R-263). Gym tab with no gym (ShopScreen JoinGymDoor): new RecommendGymCard under the join card: MettleUp is also gym software; members of a MettleUp gym get every app feature free (shop and trainer plans worded as "can", they are Pro in plans.ts). "Recommend MettleUp to my gym" opens the RN Share sheet (shop/recommendGym.ts: pure words + recommendMessage(); link https://gyms.mettleup.fit/?from=member so HQ marks the lead as from a member). Test test/shop/recommendGym.test.ts. Member website (not deployed, #79) got the same paragraph and share text. Owner rule saved: user-facing words are complete simple sentences; Gemini only for longer texts with full context. R-264: the joined Gym screen drops the MettleUp corner logo (bell and bag only; BrandCorner only on the no-gym screen; loading has none). mettleUpMark.test.ts count 3 -> 1.
- 2026-10-31: **0.65.0** (R-260, R-256/R-258/R-259, UK2). R-260 update reminder: lib/updatePrompt.ts (pure: first launch shows the pop-up; "Later" = 3 days; daily when 2+ versions behind or 14+ days old; never during an open workout), lib/updateStore.ts (one zustand store for the pop-up and the Workout tab card), components/UpdatePrompt.tsx under the tabs. Play copies: Google Play In-App Updates FLEXIBLE (modules/forge-phone PlayUpdate.kt, app-update 2.1.0; a finished download installs on background with no workout open; store page fallback). GitHub copies: the APK as before. No push notification (Play sends its own). Brand wordmark on the splash and top-right of 3 tabs. UK2 shortcut race: workout/start.tsx healResume re-opens the workout after 1.5 s if it is not in front (frontScreen in widgetLink.ts), logs [ForgeErr]; UK QA keeps the app log.
- 2026-10-31: **0.64.0** (R-248) Watch card at the first workout start (tracker/components/WatchStartCard.tsx: shows once, only on a fresh start with a Wear OS watch that lacks the app; meta `watch_install_start`; Wear OS asked for at most 2 s) and 2-3 intro screens before the welcome (onboarding/introSlides.ts + components/IntroSlides.tsx: last-time weights, auto rest timer, and a watch screen only when a watch lacks the app; screen list fixed after a 1.5 s watch check; ScrollView for big display sizes; seen mark `intro_seen` via the write queue; Erase shows them again). Both meta keys left out of backups. 9 QA flows tap past the intro. Review: 5 findings, all fixed. vitest 3893 green, typecheck 0.
- 2026-10-31: **0.63.0** (R-234 UAT 30 Oct, R-235, R-236, R-237). Watch: R-237 the "Workout started" fallback is now a heads-up (channel workout-started-popup, IMPORTANCE_HIGH, 250 ms buzz, not ongoing, no OngoingActivity; old channel deleted) and also fires on the first /forge/workout active the watch did not know (WorkoutStarted.onWorkoutBegan, once per 10 min, skipped mid-rest). Review fixes: WorkoutLive capped at 4 h (workoutAt + setTimeoutAfter), saleWarning lists every reason, kgHero "shorter" only when kg is short too, camera button only under its own message. WorkoutLive.kt = an Ongoing Activity (category WORKOUT, silent, channel workout-live, id 51004) for the whole workout, synced from WatchState.onWorkout + load, so Wear OS 5+ keeps the dimmed app instead of the watch face (ambient dim / wrist-up bright is MainActivity's AmbientLifecycleObserver; no FLAG_KEEP_SCREEN_ON). Phone: feedback button off /session/finish (A-01), tab bars fit at large text, Gym tab "Board", ExerciseThumb falls back to the RepDB start still (A-09), next-set target first (B-09), photos: camera-blocked button opens app settings (B-04), JoinGymCard scan-first (B-05). Desk: full rupees (no "Nk") on Money/Today (A-15), Visits everywhere (A-21), PIN label (A-13), Sign in / Set up a new gym tabs (B-11), saleWarning asks once when a plan starts 30+ days after its usual start (usualStart = day after the current plan ends; B-18), Call back on <date> (A-26), form errors, collect over the due refused (A-29), Check-ins a week under 1/day (A-24). Landing: phone price list (R-235). Open: A-22 gym hours, B-03, B-06, B-07 rest. Tests: phone 3,874 / desk unit 1,454 / desk e2e 107 green; e2e ₹k strings updated.
- 2026-10-30: **T66 built, switch OFF** (#30 option A, Starter vs Pro). One map in packages/theme/src/plans.ts: `PLAN_GATE_ON = false` + `hasFeature(gym, feature)`; Pro = branding, shop, challenge, workoutOffer, trainerPlans (workout + diet plans + measurements), yourNumbers; 'pro' and 'ai' (Pro + AI) get all; founding/Own it are already written as 'pro' (0030). No pack / unknown / missing function / offline = everything on. Reads gyms.plan (0030) through NEW read-only 0046_gym_pack.sql (owner_gym_pack, member_gym_pack) + supabase/tests/0046_gym_pack.sql: NOT applied live. Admin app: GymPackProvider + ProPage on Shop, Challenges, Workouts, Diet, Numbers/Growth, Settings > Branding; ProNote inside Messages (offer), Today (Your numbers), MemberDetail (plans). Member app: hides brand look + home-screen logo, shop, board, offer, plan/diet/measure sync for Starter (no sales note: members cannot buy Pro). Turning on needs the owner's yes: apply 0046, check packs in HQ, flip the switch, ship app + deploy admin. Tests: mobile 3859+ pass (only exercisePictures.test fails in a worktree: its pictures are gitignored), typecheck 0; dashboard 1450 pass, tsc -b 0. Fresh-reader pass fixed 2 lines (where Send feedback is; what the workout offer gives).
- 2026-10-30: **Website prices (#30 A, R-229, T65)**: mettleup.fit and the owner panel now say Starter ₹999/₹9,990, Pro ₹1,499/₹14,990, Pro + AI ₹2,499/₹24,990 (coming), extra branches half price, founding ₹29,999 for the first 25 gyms until 31 Mar 2027 (English + Hindi). Plan table follows the approved Starter/Pro split (the app does not enforce it yet: T66). Added QR check-in, desk webcam photos and the Wear OS watch line; tiles.webp and dues-list.webp re-shot from the admin app. Owner-panel tests 68 pass, landing e2e 8 pass, new price-copy check. Commit ac2873a9, deployed and checked live.
- 2026-10-30: **0.62.1** (R-228): "Check in" / "Scan the poster" opened Android's STILL_IMAGE_CAMERA intent, which on many phones just takes a photo. Now an in-app QR scanner (expo-camera ~56.0.8, CameraView, QR only, live camera only per R-152): new route /scan (ScanPosterScreen.tsx), pure posterRoute() in scanPoster.ts sends /c/CODE to check-in and /j/CODE to join. Permission: asks once, then Allow camera, then Open Settings; re-reads on app resume (review fix). Wrong-QR line clears after 4 s. Fresh-reader word pass applied. Tests: r152 guard + posterRoute cases; settingsJoinGym updated. Also: (1) a crash when a gym push arrived (qa-journeys 41012405375 J3: NPE in expo-task-manager TaskService.executeTask on the Firebase thread, a race on the static sEvents HashMap with notifyTaskFinished on the main thread) is fixed by scripts/patch-native.js, a root postinstall that wraps both sides in synchronized(sEvents) and fails the install if the library changes; (2) phone-test scripts caught up with 0.62.0: part R taps "My gym" before Check in (R-225), part C scrolls to the Easier/Harder line under the new How to pictures (C's stop also failed D and F). Part R's stock-back check can flake when the default and owner runs order the FORGE1 shaker at the same time (run 41012400770: 24 vs 25). (3) Device QA 41025681054 W4: native SIGSEGV in React Native 0.85 FabricUIManagerBinding::findNextFocusableElement (ShadowTreeRegistry::enumerate) as the Rename workout box opened; MainApplication.kt now force-overrides the stable flag set with enableCustomFocusSearchOnClippedElementsAndroid=false (only keyboard/TV focus into clipped rows used it). (4) Part R owner 41025683445 tapped the floating Send feedback button while the list was still scrolling: waitForAnimationToEnd before More for Jaipur. (5) Owner run 41042338951: the stock-back flake again (24 before, 25 after: another run's order was open at the first read); the end check now accepts the first count up to +3, and a lower count still fails. Same run: crash scan clean, so the SIGSEGV fix holds. First try of that check failed in both runs (41058073501/41058076399: SyntaxError, Maestro cuts ${...} at the first closing brace); rewritten as three brace-free evalScripts. Those output.* values were gone ("undefined") at the end check after the sub-flows in between (runs 41077579109/41077583876); the accepted counts are now built inline from maestro.copiedText in the end check itself (tested in node: N..N+3 pass, N-1 and N+4 fail). Also qa_report.py: part P2 runs as part-p2a/part-p2b and showed "no result file" when both passed; it now takes its halves' result. Website test money J1 timed out once on Start demo (CI 41025664836); it passed on the next two commits with the same code.
- 2026-10-30: **0.62.0** (R-224, R-225): Gym tab has its own tabs (Shop first when on, My gym, Leaderboard; gymTab.ts gymSections). Voice feedback falls back to expo-file-system File.upload (native multipart, same form) when the RN FormData fetch throws; both errors go to /api/crash as non-fatal. What's new never waits behind a closed notice. Desk: member report CSV re-written through csvField (formula cells as text); AI import keeps same-kind rule columns. Ships F20, F63, F64, F67, F150, F121 to members. Review fixes: gym reminder taps and What's new Gym buttons open their part (gymSectionRequest.ts store; go.section), My orders shows in My gym when the shop is off, a timed-out voice send is never re-sent (timedOut()), neutral leaderboard empty text. 339 test files / 3862 tests, typecheck clean.
- 2026-10-30: **F121 built** (merged 8971d1f8 + ebe2c43b): desk asks for a member's workout report, member says yes in the app, desk downloads. 0045 on staging twice OK, its test PASS (64 checks), security PASS (9). Fresh-reader word pass done; server date reader now reads only start,end pairs. Live table waits on #77.
- 30 Oct: F150 "Ask the desk to freeze or renew" built on branch feat/freeze-renew-request (NOT merged, NOT applied live). Migration 0044_plan_requests.sql (additive: gym_plan_requests + 6 key-checked functions; RLS on, no grants on the table; one pending request of each kind; 6 a day). Member app: "Pause my plan" / "Renew my plan" on the plan card (pause calendar, plan list, "Request sent. The desk will confirm.", the desk's answer until "Got it"); hidden while the server answers PGRST202. Admin panel: "Requests from the app" card on Today; Approve runs F81's own extendMembership / sellMembership first (renewal: sell-sheet defaults, nothing collected, requestId = request id) and the server checks that record (freeze note mark "app #<8>" / sale requestId) before approving; hidden until 0044. SQL test 63 checks (PGlite, + re-apply). No push notification (in-app message only).
- 30 Oct: F20 merged (Start/End pictures for 243 exercises from RepDB free; pictures are NOT in git, public repo + licence term 3; .github/actions/exercise-pictures fetches RepDB @d5e09343 and shrinks them in every build workflow, cached). F64 merged (speed/incline/level per cardio set, schema 14->15 additive). Main 3834 tests, typecheck clean.
- 29 Oct: F63 1-rep max and % calculator merged (exercise Summary link + plate calculator link; fresh-reader word fixes). F67 watch install prompt merged. Test server "mettleup-staging" made and matched to live (0001-0042).
- 2026-10-29: R-207 watch UI rebuilt to the designer's "Ring" hand-off (direction 2a; not built or
  committed yet, needs the cloud wear build). Glance-only: the app screen's "Complete set" is gone
  (notification buttons kept). Seven screens chosen from state (`ScreenSelector`, WatchLayout.kt):
  heart-rate and rest-alert permission screens (the only taps, replacing the old auto-request),
  phone not connected (NodeClient poll, 2 empty checks), nothing open, rest timer, NEW "Rest is
  over" (orange, overtime counting up; `overAt` set on the buzz, cleared by a new rest, the phone's
  next row changing, or the workout closing), between rests (set segments). Manrope bundled
  (OFL, static 500-800). Render gate now shoots all 12 hand-off screens + ambient twins + 9 edge
  cases at 384/456 round; new JVM `WatchLayoutTest` (ring/segment maths, selector, copy).
  Removed: markSent / sendFailed / sentRecently / Snapshot.done, the "Allow alarms" and
  "Allow notifications" lines.
- 2026-07-04: Scaffolded (Expo SDK 56, deps incl. expo-speech-recognition),
  contract layer, docs. `tsc` green.
- 2026-07-05: Wave 1 (DB repos, overload/recovery/strength engine + services,
  premium UI kit + SVG charts, AI layer w/ Anthropic+OpenAI REST + offline
  localCoach, 3-month demo seed, brand icons). Wave 2 (dashboard, coach chat
  w/ rich cards + voice + photo, analytics, exercise + settings screens).
- 2026-07-05: `expo prebuild` android/ committed with CI-driven signing
  (release keystore from Actions secrets, debug-signing fallback when absent).
- 2026-07-05: Adversarial review (5 finders -> per-finding skeptics -> fixes).
  19 confirmed findings fixed (2 HIGH, 6 MED, 11 LOW); 5 refuted. `tsc` green.
- 2026-07-05: **v0.1.0 SHIPPED green (first-try after a CI fix).** Debug-signed
  APK + AAB, no secrets needed. Direct APK:
  https://github.com/aucksy/ForgeAI/releases/download/v0.1.0/forgeai-v0.1.0.apk

## B2B2C evolution (guide: docs/B2B2C-BUILD.md)
- 2026-07-05: **Phase 0 (plan) done** — `docs/PLAN.md` (offline-first, one-way
  push, no two-way sync; phases 1-6).
- 2026-07-07: **Phase 0 (research+decisions) done** — 23-agent web-research
  workflow (6 areas → fact-check → synthesis), all pricing verified live 2026-07.
  `docs/DECISIONS.md` written; PLAN updated. Key calls: Supabase Pro (Mumbai),
  **members on a signed JWT NOT Supabase Auth** (avoids a $650-2925/mo MAU bomb),
  **AI = Gemini 2.5 Flash primary** (not Groq) w/ GPT-5.4 photo-escalation,
  dashboard = Vite SPA on Cloudflare Pages in a pnpm monorepo, Razorpay+UPI,
  WhatsApp Utility templates, DPDP checklist + cloud delete endpoint. Cost:
  ~$150/$1.3k/$7.7k-12k per mo @ 10/100/1000 gyms (AI-dominated). **Awaiting
  "go" to start Phase 1** (will read the Supabase creds in `Resources/Supabase/`).

- 2026-07-07: **Phase 1 done (cloud foundation)** — Supabase (free tier, Mumbai)
  schema+RLS+RPCs (`supabase/migrations/0001_init.sql` + README), mobile
  `src/cloud/*` (lazy client, email auth + join-by-code, SQLite outbox → one-way
  idempotent upsert, NetInfo-gated drain, consent + cloud-delete), `cloudStore`,
  Settings `CloudCard`. Push piggybacks `dashboardStore.refresh` (no frozen-repo
  edits). Fully gated by `isCloudActive` — **offline demo makes zero network
  calls, untouched**. Adversarial review (4 finders + skeptics): 15 fixed / 5
  refuted, incl. 2 HIGH RLS holes (member could self-escalate to owner + read all
  co-members' health data; unpinned gym_id cross-tenant injection). typecheck green.
  **HUMAN STEPS (supabase/README.md):** apply the SQL, turn OFF email confirmation
  for beta, `insert into gyms(name,join_code) values('Iron Temple Fitness','IRON01');`,
  then test Settings → Gym sync. **BUILD NOTE:** next tag build must confirm
  `@react-native-community/netinfo` autolinks in the committed `android/` (dynamic
  autolinking, low risk); if it fails, `expo prebuild` regen + re-apply the
  build.gradle signing block.

- 2026-07-08: **Phase 1.5 DONE (Drive backup & restore) — typecheck green, adversarially reviewed.**
  Owner decided reinstall/new-phone MUST restore full history (summary-only cloud row can't
  rehydrate the phone). Plan: `PLAN.md → Phase 1.5`; decision `DECISIONS.md §0.1`. **NOT two-way
  sync** — member-owned **Google Drive** full-history snapshot + restore-on-fresh-install (one-time
  hydrate); **Supabase stays one-way summary-only**; **$0 storage to us** (member's own Drive).
  - **Added:** `src/cloud/drive.ts` (Drive v3 REST, `drive.file`, one canonical `forgeai-backup.json`
    in a "ForgeAI" folder; ported from ColorCloset `@react-native-google-signin/google-signin`),
    `src/cloud/snapshot.ts` (11 domain tables → versioned JSON; export reads + import writes each in
    ONE exclusive transaction, FK-safe orders from the seed; **excludes `meta`+`sync_outbox`** so a
    restore can't clobber the gym link or re-trigger the seed), `src/store/backupStore.ts`,
    `src/components/settings/BackupCard.tsx`.
  - **Edited (minimal):** `app.json` (google-signin plugin + `extra.googleWebClientId` placeholder),
    `package.json` (dep `^16.1.2`, installed), `src/app/(tabs)/settings.tsx` (mounted `BackupCard`).
  - **Offline firewall INTACT:** BackupCard returns null unless `isDriveConfigured()`; `init()` only
    touches Google if a local `drive_linked` marker exists → no-account/no-Google demo makes **zero**
    Drive/network calls. No protected file (`engine`/`components/ui`/`components/charts`/CONTRACTS)
    touched. Verified by a dedicated offline-firewall review lens (came back clean).
  - **Adversarial review** (5 finders → per-finding skeptics, 10 agents): **4 LOW confirmed + fixed,
    1 refuted, 0 HIGH/MED survived.** Fixes: (1) `exportSnapshot` now transactional (consistent
    point-in-time snapshot, else a concurrent write could orphan a child → restore FK-fail);
    (2) `accessToken` inspects `signInSilently()` result type (v16 resolves `noSavedCredentialFound`
    instead of throwing) + wraps `getTokens` → friendly error; (3) `ensureFolderId` `orderBy=createdTime`
    (deterministic when duplicate folders race); (4) `restoreFound` returns boolean + ghost buttons
    gated on `busy` → no false "Restored" on a no-op double-tap.
  - **BUILD/OWNER GATES (before Drive works in a build):** ① set a real `extra.googleWebClientId`
    (card stays hidden until then — so the CURRENT placeholder build is SAFE: card hidden, demo
    unaffected). ② register the build's signing **SHA-1** as an Android OAuth client (`com.forgeai.app`)
    — debug SHA-1 for testing, or stand up the release keystore. ③ **native module: the committed
    `android/` must be regenerated (`expo prebuild`) to autolink google-signin, then re-apply the CI
    signing block** — until then a tag build ships without the module (still safe: card hidden). Test
    Drive only via a **cloud** dev/preview build (not Expo Go, not local).
  - **Deferred (noted, not bugs):** no auto-backup scheduler yet (manual "Back up now" + a last-backup
    timestamp); `photo_uri`/`image_uri` are local file paths that won't resolve on a new phone (rows
    restore fine, images just missing) — acceptable for beta.

- 2026-07-08: **Phase 2 DONE (owner dashboard) — standalone `apps/dashboard`, build green,
  adversarially reviewed.** Vite + React + TS SPA reading Supabase with owner auth (RLS-scoped).
  DECISION: built **STANDALONE** (the plan's sanctioned lower-risk alternative) — touches **ZERO
  mobile files**; the full pnpm-monorepo move + `packages/theme` extraction is **DEFERRED** (theme
  mirrored locally in `apps/dashboard/src/theme.ts`). Offline mobile demo provably unaffected.
  - **Built:** owner sign-in/create-account (`Login`), session (`useSession`), "Create your gym"
    onboarding via the `create_gym` RPC → join code (`Onboarding`); `Dashboard` = KPI tiles
    (members / active-7d / at-risk / longest-streak) + members table + at-risk list + streak
    leaderboard; RLS-scoped reads via `useGymData` (profiles → gym + member_summary). Cloudflare
    Pages deploy steps + owner-onboarding SQL in `apps/dashboard/README.md`.
  - **Verified:** dashboard `npm run build` → **0 type errors** + Vite bundle OK; **mobile
    typecheck exit 0** after adding root tsconfig `exclude:["node_modules","apps"]` (hygiene so the
    two apps' typechecks never cross-pollute). No mobile source changed → offline demo intact.
  - **Adversarial review** (5 finders → skeptics, 10 agents): **3 LOW fixed / 2 refuted / 0
    HIGH-MED**; the **rls-schema-match** and **build-isolation** lenses came back CLEAN. Fixes:
    (1) `Login` shows a "check your email" notice when sign-up returns no session (confirm-ON /
    already-registered) instead of a silent no-op; (2) the "Longest streak" tile now reads
    `longest_streak` (was `current_streak` → collapsed when a streak broke); (3) `useGymData`
    generation guard + `<Authed key={userId}>` kill a cross-tab stale-response race.
  - **Owner setup to see data:** sign up → "Create your gym" (or adopt the IRON01 test gym via the
    one-line SQL in the README) → share the join code → members sync from the app.
  - **Deploy gate (owner):** create a Cloudflare Pages project (root `apps/dashboard`, build
    `npm install && npm run build`, output `dist`). No secrets — publishable key only.
  - **NEXT candidates:** the deferred **full monorepo move** (apps/mobile + packages/theme) if/when
    justified; or **Phase 3** (Gemini AI proxy). Await direction.

- 2026-07-08: **Monorepo move — Stage 1 (structural) DONE.** Converted to **npm workspaces**
  (owner-approved choice over the DECISIONS-locked pnpm — lower RN/Metro risk, no new tooling).
  Mobile app git-moved from repo root → **`apps/mobile/`** (202 tracked renames incl. `android/`);
  dashboard already at `apps/dashboard/`. Added root workspace `package.json` (workspaces
  `apps/*` + `packages/*`), `apps/mobile/metro.config.js` (watch workspace root + resolve hoisted
  `node_modules`), split `.gitignore` (root + `apps/mobile`), single root lockfile. CI
  `release-apk.yml` paths updated (`working-directory: apps/mobile/android`, keystore + artifact
  finds); `gen-keystore.yml` needed no change; `make-icons.mjs` is script-relative (moved with
  `scripts/`+`assets/`). **Android build is monorepo-SAFE** — `settings.gradle` + `app/build.gradle`
  resolve every dep via Node `require.resolve` (follows npm hoisting to the root `node_modules`),
  NO hardcoded `../node_modules`. **Verified locally:** `npm install` (663 pkgs, one lockfile) clean;
  **mobile typecheck exit 0**; **dashboard build exit 0**; `npx expo config` resolves (ForgeAI /
  com.forgeai.app / 8 plugins). **NOT locally verifiable:** the Gradle APK/AAB build (cloud-only) —
  needs a test tag to confirm CI paths hold.
- 2026-07-08: **Monorepo move — Stage 2 (shared theme) DONE.** Extracted the platform-neutral
  primitives (full `color` palette + `space` + `radius`, VERBATIM) into **`packages/theme`**
  (`@forgeai/theme`, source-only `.ts`). Both apps now single-source them: `apps/mobile/src/theme/
  tokens.ts` re-exports `{color,space,radius}` from the package and keeps its mobile-only bits
  (CVD `chart` palette, RN `gradients`/`shadow`/`motion`/`type`); `apps/dashboard/src/theme.ts`
  re-exports them + keeps its web `font`/CSS-`gradients`. Added `@forgeai/theme:*` dep to both.
  **Verified:** `npm install` links the package; **mobile typecheck exit 0**; **dashboard build
  exit 0** (Vite resolves the shared `.ts` package as source — 83 modules). No token VALUES changed;
  the mobile chart-series order is untouched.
- 2026-07-08: **Monorepo move — adversarial review CLEAN.** 5 finders (ci-android-build,
  native-metro-resolution, stale-path-refs, theme-fidelity, gitignore-hygiene) → **0 findings /
  0 HIGH-MED-LOW** (each did heavy file-read + grep investigation). Move committed in two stages:
  `c929f06` (structural) + `d237754` (theme). **ONE residual, inherent to cloud-only builds: the
  Gradle APK/AAB build is unverifiable locally — the owner should push a TEST TAG (e.g. a throwaway
  `v0.1.1-mono`) to confirm the updated CI paths produce a signed APK before relying on it.** All
  commits remain LOCAL/unpushed (see docs/OWNER-TODO.md).

- 2026-07-08: **PRODUCT PIVOT (owner) — manual workout tracker first, AI + nutrition last.**
  Near-term focus = a **Hevy-like manual workout tracker + analytics** (simple, clean, user-friendly,
  robust). **AI coaching AND nutrition/calorie tracking DEFERRED to the end** (chat/`localCoach` stays
  but isn't the focus; B2B2C **Phase 3 AI proxy moves after** the manual-tracker track). Recorded in
  `CONTEXT.md` (▶ CURRENT FOCUS) + `docs/PLAN.md` (PRODUCT PIVOT). **NEXT SESSION (fresh chat):
  deep-research Hevy + peers → write a manual-tracker PRD + phased plan → build phase by phase.**
  Note: workouts today are logged via the AI chat; a first-class manual flow (routines → active-session
  set logging → history/PRs/charts) mostly needs BUILDING on top of the existing DB + `src/engine`
  (all CONTRACTS-frozen — reuse via services, don't rewrite). B2B2C work (Phases 1/1.5/2 + monorepo)
  stays done and valid; all commits remain LOCAL/unpushed (see `docs/OWNER-TODO.md`).

- 2026-07-08: **Manual-tracker RESEARCH + PRD done — AWAITING OWNER APPROVAL (no feature code yet).**
  Deep Hevy/peers research via a 27-agent workflow (8 areas → 18 adversarial fact-checks vs primary
  sources → synthesis; 1 REFUTED = Strong uses Brzycki-only not Brzycki/Epley, so KEEP frozen Epley
  `epleyE1rm`; Hevy Pro = $2.99/mo & CSV export is FREE). Wrote **`docs/HEVY-RESEARCH.md`** (cited,
  grounded to the frozen schema) + **`docs/TRACKER-PRD.md`** (current-state assessment + 5-phase plan).
  **Codebase assessment:** the DB tables + `src/engine` + UI kit are all frozen and sufficient;
  `workoutRepo.addSets` already auto-numbers sets + runs PR detection; `exercise/[id]` already renders
  per-exercise analytics; **key gaps** = NO manual active-workout screen, NO history/library list, NO
  rest timer, and `planRepo` is READ-ONLY (no routine CRUD). Plan = NEW modules under a `src/tracker/`
  namespace (draft-in-memory active workout → `createSession`+`addSets` on Finish; prefs/draft in the
  frozen `meta` table; Phase-5 schema additions are purely additive via a new `initTrackerSchema`,
  never editing `schema.ts`/frozen signatures). **Open decisions for owner** (in PRD §8): tab structure
  (new tracker tab bar since frozen `TabBar` hardcodes icons), routine-editor placement (Phase 5a vs
  earlier), `expo-notifications`/`expo-keep-awake` for the rest timer, Home hero CTA repoint.
  Phasing: P1 log-a-workout (spine) → P2 rest timer + plate/warm-up math → P3 history + calendar →
  P4 library + exercise detail + export → P5 additive depth (routine editor, RPE, set types, ...).
  **Owner decisions LOCKED (2026-07-08):** (1) navigation = **new `TrackerTabBar`** → Home · Workout ·
  History · Progress · Profile, Coach demoted to a Home button (frozen `TabBar` untouched); (2) writable
  **routine editor = Phase 5a** (logger first; v1 substitute = seeded plan + Start-From-Plan +
  repeat-workout); (3) add `expo-notifications`+`expo-keep-awake` in P2; (4) repoint Home hero CTA to
  Start Workout (keep "Ask coach").

- 2026-07-08: **Manual tracker PHASE 1 DONE (log-a-workout spine) — typecheck green, adversarially reviewed, offline-firewall clean. Awaiting "continue" for Phase 2.**
  Owner approved the plan ("Go"). Built the first manual logging flow entirely as NEW modules (no frozen
  file edited): active-workout draft held in a Zustand store (`src/tracker/store/activeWorkoutStore.ts`),
  autosaved to the frozen `meta` table (`activeWorkoutDraft`) for crash recovery, committed on Finish via
  the FROZEN `workoutRepo.createSession({source:'manual'})` + `addSets` (auto set# + PR detection — no PR
  code written). PREVIOUS column + one-tap ✓ (haptic on finger-DOWN) + warm-up toggle; Start-Empty and
  Start-From-Plan (`coach.getTodaysWorkout` + `getActivePlan`).
  - **Added:** `src/tracker/` = store/activeWorkoutStore, services/finishSummary (session-scoped muscle
    split + `getSessionPrs` direct read of `personal_records`), components/{SetRow, ExerciseLogCard,
    ExercisePickerList, SessionSummary, WorkoutCard, **TrackerTabBar**}; routes `app/session/{active,
    add-exercise,finish,[id]}.tsx`; tabs `app/(tabs)/{workout,history}.tsx`.
  - **Edited (minimal, screens only):** `(tabs)/_layout.tsx` → new `TrackerTabBar` + tabs **Home · Workout ·
    History · Progress · Profile** (Coach hidden from the bar via a name filter, still navigable); `(tabs)/
    index.tsx` hero CTA → Start Workout.
  - **Nav note:** frozen `TabBar` hardcodes its icon map, so `TrackerTabBar` is a same-visuals copy with
    proper icons (History uses `calendar` — the Icon set has no `history` glyph). Full-screen logging flow
    lives under `app/session/*` to avoid a `/workout` tab collision.
  - **Review (5 lenses → 11 candidates → adversarial verify → 7 CONFIRMED, all fixed):** HIGH finish
    double-submit (added a `committing` guard in the store + disabled Finish while saving); MED PREVIOUS
    off-by-one once a warm-up precedes a working set (now mapped by WORKING-set ordinal in both
    `ExerciseLogCard` display and store `prevForSet` auto-fill); MED hydrate TOCTOU (post-await re-check +
    `hydrated` set on start/finish/discard); MED no KeyboardAvoidingView (added, iOS `padding`); muscle
    split day-scoped → **session-scoped** in finishSummary (day-range double-counted 2 same-day sessions);
    finish error-branch dead-end (added Done button); add-exercise double-tap pop (re-entry ref). The
    router-nav + frozen-file lenses came back CLEAN.
  - **Verify:** `npm run typecheck` exit 0; tracker has ZERO network imports (offline firewall intact —
    `dashboardStore.refresh` only piggybacks the pre-existing gated `maybeSync`). **Shipped as `v0.2.0`
    (first monorepo tag build GREEN → CI paths confirmed). APK:
    https://github.com/aucksy/ForgeAI/releases/download/v0.2.0/forgeai-v0.2.0.apk** — owner testing pending.

- 2026-07-08: **Manual tracker PHASE 2 DONE (rest timer + barbell math) — typecheck green, adversarially reviewed, offline + frozen-clean. Committed as v0.3.0; awaiting owner "tag it" for a test APK + "continue" for Phase 3.**
  Foreground rest timer + plate/warm-up calculators + swipe-to-delete/undo + keep-awake — **deliberately
  built with ZERO new native modules** (background/lock-screen notification via `expo-notifications` is
  DEFERRED because it forces an `expo prebuild` android/ regen, unverifiable locally). `expo-keep-awake` is
  already an autolinked transitive dep of expo (no android/ change).
  - **Added:** `services/plateMath.ts` (kg greedy per-side + closest-achievable), `services/warmupMath.ts`
    (40/60/80% ramp, reuses frozen `engine.roundToIncrement`; drops steps ≥ working weight / duplicates),
    `store/restTimerStore.ts` (ephemeral countdown; default in `meta['restTimerDefaultSec']`),
    `components/RestTimerBar.tsx` (±15/skip, haptic at zero), `components/PlateCalcSheet.tsx` (Modal).
  - **Edited (tracker-owned + the one allowed screen):** `store/activeWorkoutStore.ts` (DraftExercise gains
    optional `incrementKg`; `insertWarmupSets` prepend; `deleteSetWithUndo`/`undoDelete`/`dismissUndo` +
    `lastDeleted`); `SetRow.tsx` (gesture-handler `Swipeable` delete + auto-start rest timer on ✓);
    `ExerciseLogCard.tsx` (barbell plate button + Warm-up action); `app/session/active.tsx` (`useKeepAwake`,
    `<RestTimerBar>`, undo snackbar, load rest default, **skip() rest timer on unmount**).
  - **Adversarial review (3 parallel lenses — logic / RN-gesture / constraints):** constraints lens **CLEAN**
    (no frozen edit, no network, no schema change, no new native dep, only `meta` keys `activeWorkoutDraft`
    + `restTimerDefaultSec`). **6 confirmed bugs FIXED, 0 HIGH:** (1) rest-timer state leaked across workouts
    → phantom bar/haptic (fixed: `skip()` on active-screen unmount); (2) undo restored at a stale index after
    a warm-up prepend → corrupted set order/PREVIOUS (fixed: clear `lastDeleted` on prepend/remove-exercise
    of that exKey); (3) undo dead after removing the exercise (same fix); (4) warm-up-ONLY workout was
    finishable but invisible to history (fixed: `canFinish`/`finish` now require ≥1 working set); (5) warm-ups
    could meet/exceed the work weight on light lifts (fixed in `computeWarmups`); (6) first-frame inflated
    timer display (fixed: clamp to `durationSec` + reset baseline). **Deliberately NOT fixed (LOW):** a stray
    finger-down haptic if a swipe starts exactly on the ✓ — fixing needs the haptic on release, which breaks
    the [[android-haptic-on-down]] crispness rule; tradeoff favors crisp.
  - **Test tracking:** consolidated **`docs/TEST-CHECKLIST.md`** (Phase 1 untested items + Phase 2), owner to
    tick through on device. **NEXT:** owner "tag it" → tag `v0.3.0` for the APK; then "continue" → Phase 3
    (history calendar + weekly-streak + repeat/delete). Later P4 library/export, P5 routine editor + RPE.

- 2026-07-08: **Manual tracker PHASE 3 DONE (history calendar + weekly-streak + repeat/delete) — typecheck green, adversarially reviewed, committed local as v0.4.0 (NOT yet tagged). v0.3.0 (Phase 1+2) was pushed+tagged (build ran). Awaiting owner "tag it" (→ v0.4.0 APK) + "continue" for Phase 4.**
  - **Added:** `services/history.ts` (`getWeekStreak` — Hevy WEEKLY-streak semantics: consecutive weeks with
    ≥1 session, in-progress current week doesn't break; `restDays` since last workout; distinct from the frozen
    day-based `getStreakDays`). `finishSummary.ts` gains `volumeComparison` (playful weight tiers).
  - **Edited:** `store/activeWorkoutStore.ts` (`startFromSession` = repeat-a-workout: rebuilds a fresh draft
    from a past `SessionDetail` via `buildDraftExercise`); `(tabs)/history.tsx` (Week-streak + Rest-days
    StatTiles + a **13-week `Heatmap` calendar** via frozen `getConsistency(91)` + the feed); `session/[id].tsx`
    (**Repeat** + **Delete** — `deleteSession` frozen); `session/finish.tsx` (comparison hero line).
  - **Adversarial review (2 lenses: logic + nav/constraints) — constraints CLEAN; 1 MED + 4 LOW fixed, 0 HIGH.**
    **MED (both agents):** Repeat guarded on in-memory `active`, but the draft only hydrates on the Workout tab
    → cold-start → History → Repeat could OVERWRITE a persisted in-progress draft. **Fix: `await hydrate()`
    before the guard in `onRepeat` + a re-entry ref.** LOW: delete had no error path (added `.catch`); streak
    window capped ~53wk (→ ~3yr); history `Promise.all` over-broad catch could blank the feed if the streak read
    failed (→ per-promise catches).
  - `docs/TEST-CHECKLIST.md` updated (Phase-3 section, "needs v0.4.0"). typecheck green; zero network; no frozen
    file/schema/native change. **Deferred:** anatomical muscle-map SVG (frozen `Heatmap` + muscle `HBarList`
    suffice). **NEXT:** owner "tag it" → tag `v0.4.0`; "continue" → Phase 4 (exercise library tab + custom
    exercises + richer exercise detail + bodyweight + CSV/JSON export).

- 2026-07-09: **Manual tracker PHASE 4 DONE (library + custom exercise + richer exercise detail + bodyweight + Excel export) — typecheck green, adversarially reviewed (3 lenses), offline + frozen-clean. Shipped as v0.5.0.**
  Owner scope (locked via AskUserQuestion): (1) exercise-detail = **replace** the 3 fixed charts with **one metric-switcher** chart; (2) bodyweight = **dedicated screen**; (3) export = a real **.xlsx** via the native **share sheet**; (4) IMPORT ("Migrate from Hevy") = **deferred to v0.6.0** (its own tag). Built entirely as NEW modules under `src/tracker/*` + new routes; only additive edits to owned SCREEN files.
  - **4a Library** — `app/library/index.tsx` + `tracker/components/LibraryList.tsx`: search (name+aliases), **2-axis** muscle×equipment `Chip` filter, a **Recent** section (from `getRecentSessionDetails`), rows → `/exercise/[id]`. Entry = a "Exercise library" `GhostButton` on the Workout tab. (Frozen `Icon` has no `search` glyph → used `dumbbell`.)
  - **4b Custom exercise** — `app/library/new.tsx` → frozen `createExercise` (unlimited). Name / primary muscle / equipment / optional secondary muscles / compound-vs-isolation / weight increment (default-by-equipment). **Exact normalized-name** dedup guard (NOT the fuzzy `findExerciseByName` — see review fix).
  - **4c Exercise detail** — `tracker/components/ExerciseMetricChart` (Chip switcher: Weight / Volume / e1RM / Best set over the frozen `LineChart`), `ExercisePrRows` (heaviest-weight + best-e1RM PRs + an xRM **"Set Records"** ladder; tap a record → its session), `tracker/services/exerciseAnalytics.ts` (pure: best-set series + xRM ladder from `ExerciseStats.history`). `exercise/[id].tsx` (owned screen) edited minimally: independent PR load + swapped `ExerciseCharts` → the switcher. **`components/exercise/ExerciseCharts.tsx` is now dead-but-present** (not frozen; optional later delete).
  - **4d Bodyweight** — `app/bodyweight.tsx` (quick-log → frozen `logBodyWeight` upsert-by-day, trend `LineChart`, entries list). Entry = a `scale` `IconButton` in the Progress-tab header. Trend already existed on Progress → not duplicated. *Delta pill shows all-time change (gain=green), consistent with the frozen `BodyWeightSection` + the muscle-oriented persona — deliberate.*
  - **4e Export** — `tracker/services/dataExport.ts` builds a clean, human-readable **.xlsx** (one row per set: Date/Start/End/Day Type/Notes/Exercise/Muscle/Equipment/Set/Set Type/Weight/Reps/Volume) via **SheetJS** → `expo-file-system/legacy` base64 write → **expo-sharing** share sheet. `tracker/components/ExportCard.tsx` in Settings → Backup & restore.
  - **Native deps:** added `xlsx` (pure JS) + `expo-sharing` (`~56.0.21`). **NO prebuild needed** — verified `android/settings.gradle` uses **dynamic autolinking** (`autolinkLibrariesFromCommand` + `useExpoModules()`, resolved from `node_modules` at build) and expo-sharing **ships its own `AndroidManifest.xml`** (SharingFileProvider + `sharing_provider_paths.xml` + SEND `<queries>`) that merges at Gradle build. `expo install` appended `"expo-sharing"` to app.json plugins — inert for this autolinking (non-prebuild) build; only matters if the project ever moves to CNG/prebuild. **BUILD NOTE:** the v0.5.0 tag build must confirm both autolink in the committed `android/` (dynamic autolinking, low risk, netinfo-style); if the share ever crashes with "no FileProvider" the fallback is an `expo prebuild` regen + re-apply the CI signing block.
  - **Adversarial review (3 parallel lenses — correctness / constraints+offline+native / RN-UI+nav):** constraints & RN-UI lenses **CLEAN** (all icons/props/routes verified; no frozen file touched; autolinking claim verified sound; zero network in the tracker). Correctness lens: **2 MED fixed** — (1) empty export opened the share sheet over a header-only file *before* the "nothing to export" guard → early-return in `exportWorkoutsXlsx` when `rowCount===0`; (2) custom-exercise dedup used the fuzzy `findExerciseByName` (would block "Bulgarian Split Squat" because it contains "Squat") → switched to an exact normalized-name check. **2 LOW documented, no change:** bodyweight delta baseline/color (deliberate, see above); the defensive `isWarmup` filter in `exerciseAnalytics` is dead (history is already working-sets-only) but harmless, and bodyweight/0-kg movements get a flat "Best set" line + empty ladder (acceptable — nothing to plot).
  - **Verify:** `npm run typecheck` exit 0; zero network in `src/tracker/*`; no frozen file/schema/native-signature change. `docs/TEST-CHECKLIST.md` updated (Phase-4 section). **NEXT (v0.6.0): Phase 5-adjacent — "Migrate from Hevy" import** (`expo-document-picker` + SheetJS parse of the Hevy `.xlsx`: 14-col schema, kg already, 95→custom-exercise fuzzy match + muscle-keyword classifier + equipment-from-suffix, dayType inference, warmup/dropset→isWarmup, skip duration/distance rows, clear-then-import + idempotent by timestamp). Then Phase 5 (writable routine editor + RPE/set-types).

- 2026-07-09: **"Migrate from Hevy" import DONE (v0.6.0) — typecheck green, empirically verified against the owner's real export, offline + frozen-clean.** A shipped, user-facing migration so any user can bring their Hevy history in. Built entirely as NEW modules under `src/tracker/*` + a new route; only additive edits to owned screen files.
  - **Owner decision (AskUserQuestion):** exercise matching = **EXACT normalized-name match else create** (NOT the literal-spec fuzzy `findExerciseByName` — chosen to honor the v0.5.0 dedup lesson: fuzzy would false-merge "Squat (Bodyweight)"/"Incline Bench Press (Barbell)" into base "Squat"/"Bench Press" and pollute PRs with mixed-equipment/0 kg sets).
  - **Added:** `tracker/services/hevyImport.ts` — pure `parseHevyBase64` (SheetJS; groups rows into workouts by `start_time`, oldest→newest so PRs accrue in real order), pure classifiers (`parseHevyDate` "D Mon YYYY, HH:MM"→local ms; `classifyMuscle` ordered keyword rules; `classifyEquipment` "(…)" suffix whitelist; `inferDayType`), `previewImport` (no writes), `runImport` (writes). **Atomic import in ONE `getDb().withTransactionAsync`** (non-exclusive — verified from expo-sqlite source: it brackets BEGIN/COMMIT on the SHARED connection so the `getDb()`-based FROZEN repos participate; `withExclusiveTransactionAsync` uses a NEW connection and WOULD deadlock them, which is why the seed uses raw `tx.*`). Reuses `createSession({source:'manual',startedAt,endedAt})` + `addSets` (its auto set-numbering AND PR detection — no PR code written), `createExercise` (once per distinct title, cached), `deleteSession` (Replace wipe). Idempotent by `startedAt` (skip a workout already present → safe re-run).
  - **Added routes/UI:** `app/import/index.tsx` (auto-registers `/import`: pick → **preview** [workouts/sets/exercises·N new/skipped/date range] → **Replace [default] / Merge** with a destructive warning → determinate **progress** + `useKeepAwake` → result summary); `tracker/components/ImportCard.tsx` mounted in `(tabs)/settings.tsx` → Backup & restore (beside Export).
  - **Native dep:** `expo-document-picker ~56.0.4` via `expo install` — self-contained autolinked module, **NO prebuild** (confirmed `android/settings.gradle` uses `autolinkLibrariesFromCommand`+`useExpoModules`; app.json plugins untouched). Reads a LOCAL file only (`expo-file-system/legacy` base64 → SheetJS); SheetJS auto-detects real Hevy `.csv` (text) OR a mislabelled `.xlsx`.
  - **MAPPING (locked, verified):** title→dayType (+ original kept in `notes`, mojibake emoji stripped); start/end→timestamps+local day; exercise_title→exact match else create (muscle via classifier, equipment via suffix); `warmup`→isWarmup, `normal`+`dropset`→working; null weight (bodyweight)→0; **SKIP rows with null reps** (duration/distance-only: Plank, Treadmill); DROP rpe/superset/notes/description (deferred).
  - **Verification (agents whiffed on an env glitch → did it directly):** (1) pure-logic harness over the REAL 8816-row file → **487 workouts / 8811 sets / 93 exercises** (Plank+Treadmill correctly excluded, all rows skipped), date 2022-05→2026-07, **muscle classifier only 2 harmless fallbacks**, all tricky collisions right (Iso-Lateral Chest→chest, Iso-Lateral Row→back, Face Pull→shoulders, RDL→hamstrings vs Deadlift→back, Seated Incline Curl→biceps), **all 24 dayTypes correct** incl. "Triceps, Upper Chest…"→push & "Lower Body & Core"→lower; (2) orchestration harness mirroring `runImport` → Replace wipes+imports 487/8811, exact-match reuses (92 created when 1 pre-exists), Merge #1 adds 487, **Merge #2 re-run fully idempotent (0 imported / 487 skipped / 0 dup exercises)**; (3) expo-sqlite tx semantics + DocumentPicker/FileSystem-legacy API shapes + Screen scroll-false layout confirmed from installed sources; (4) `npm run typecheck` exit 0; zero network; no frozen file/schema/native-signature change. **Adversarial correctness review (deep, 1 agent — the other two hit an env glitch): NO HIGH; core tx/idempotency/atomicity confirmed correct.** Fixed **1 MED + 2 LOW:** (M1) idempotency keyed on a LOCAL-epoch `startedAt` would let a device-timezone change between a first import and a Merge re-run duplicate the ENTIRE history (breaking the "safe to re-run" promise) → `parseHevyDate` now interprets the wall-clock as **UTC (`Date.UTC`)** + `dateISO` from UTC getters, so a workout's identity + day are timezone-stable (durations/ordering preserved); (L1) `previewImport` dedupes "N new" by normalized name so the preview matches what `runImport` creates; (L3) skip label → "no reps" (accurate); (L4) Replace copy → "Delete ALL N…" (honest for self-logged workouts). Left as deliberate: close-grip bench → chest primary.
  - `app.json` version → **0.6.1**. Ship note: v0.6.0 was tagged first (build #11 = the feature), then the review-fix (M1 tz-idempotency + LOWs) landed; force-moving a PUBLISHED tag is disallowed (rewrites remote history), so the reviewed build ships as **v0.6.1** — the install target. v0.6.0 is the superseded initial tag. **NEXT = Phase 5 (writable routine editor + RPE/set-types + drop/failure set types + supersets).** Deferred still: rpe/superset/exercise-notes carry-over from Hevy; background rest-timer notification; lb units.

- 2026-07-09: **Manual tracker PHASE 5a DONE (writable routine editor) — typecheck green, adversarially reviewed (2 lenses), offline + frozen-clean. Shipped as v0.7.0.**
  Owner decisions LOCKED via AskUserQuestion 2026-07-09: (1) routine model = **edit days within the single active plan** (NOT a multi-plan manager) — preserves the frozen `getActivePlan`/`getTodaysWorkout` rotation exactly; (2) Phase 5 ships **split** — 5a routines (v0.7.0, no schema) then 5b RPE+set-types (v0.8.0, first additive schema); (3) RPE/set-types will be **opt-in, hidden by default** (5b). Built entirely as NEW modules + routes; only additive edits to two owned files.
  - **Added:** `src/tracker/db/routineRepo.ts` — full CRUD over the FROZEN plan tables (`workout_plans`/`plan_days`/`plan_exercises`), the write path the read-only frozen `planRepo` lacks. A "routine" == one `plan_day` in the active plan. Fns: `ensureActivePlanId` (creates a "My Routines" active plan if none; keeps the single-active invariant), `listRoutines`/`getRoutine` (reuse frozen `getActivePlan`), `createRoutine`, `updateRoutine`, `deleteRoutine` (exercises cascade via FK), `duplicateRoutine`, `reorderRoutines`, `addExerciseToRoutine`, `updateRoutineExercise`, `removeRoutineExercise`, `reorderRoutineExercises`. **NO schema change** — writes only to existing tables/columns.
  - **Added routes:** `app/routines/index.tsx` (routine list — start/edit/new, cold-start-safe start-guard), `app/routines/[id].tsx` (editor — rename, day-type chips, per-exercise Sets/Rep-min/Rep-max steppers, up/down reorder, add/remove, duplicate, delete, start), `app/routines/add-exercise.tsx` (routine-scoped `ExercisePickerList`).
  - **Edited (tracker-owned + one allowed screen):** `store/activeWorkoutStore.ts` (new `startFromPlanDay(dayId)` action — start a workout from a SPECIFIC routine, reusing `buildDraftExercise` for PREVIOUS prefill); `(tabs)/workout.tsx` (added a "Routines" `GhostButton`).
  - **Adversarial review (2 lenses — correctness/logic + constraints/frozen-file):** constraints lens **CLEAN** (git-verified: only the 4 new files + 2 allowed edits changed; no frozen/schema/network touched; every UI-kit prop + Icon name + route verified). Logic lens: **3 fixed, 2 accepted-as-documented, 0 HIGH.** Fixed: (1) **MED** rapid reorder taps opened overlapping `withTransactionAsync` → nested BEGIN throws + double ROLLBACK → optimistic UI silently diverged from DB → added a module-level `serialize()` promise-chain in routineRepo so reorder transactions never overlap (+ `.catch(reload)` on the caller); (2) **LOW/MED** add-exercise had no `.catch` → a DB-write failure froze the picker (stuck `picked` ref) → added catch that resets + alerts; (3) **LOW** an uncommitted rename was clobbered by the on-focus reload when returning from Add-exercise → seed the name field **once per routine id** (ref-keyed, reseeds on duplicate's `router.replace`) + commit the rename before that push. **Accepted (documented, consistent with house style):** an empty new routine can surface as "No plan for today" on its rotation slot (the frozen coach can't be edited to skip empty days; user adds exercises or deletes — self-correcting); optimistic local-state + fire-and-forget local-SQLite writes (same pattern as the existing `void persistDraft` in the store — local writes ~never fail).
  - **Verify:** `npm run typecheck` exit 0; zero network in `src/tracker/*` + `app/routines/*`; no frozen file/schema/native-signature change. `docs/TEST-CHECKLIST.md` updated (Phase-5a section). **NEXT = Phase 5b (RPE + drop/failure set types)** — introduces `src/tracker/db/trackerSchema.ts → initTrackerSchema()` (idempotent, PRAGMA-guarded `ALTER TABLE set_entries ADD COLUMN rpe/set_type/note`, called once from `app/_layout.tsx` after `initDb()`; `is_warmup` stays authoritative so drop/failure are working sets and all frozen volume/PR queries are unaffected) + a new `addSetsWithMeta` write path (reuse frozen `addSets` for set# + PRs, then UPDATE the new columns by id) + opt-in RPE/set-type UI + the deferred Hevy `rpe` carry-over. Then optional 5c (supersets + per-set notes).

- 2026-07-09: **Manual tracker PHASE 5b DONE (RPE + drop/failure set types — FIRST additive schema) — typecheck green, adversarially reviewed (2 lenses, both clean), offline + frozen-clean. Shipped as v0.8.0.**
  The first tracker phase to add DB columns — done purely ADDITIVELY, `schema.ts` + every frozen signature untouched. Owner decision (2026-07-09): RPE/set-types are **opt-in, hidden by default**.
  - **Migration (the headline):** `src/tracker/db/trackerSchema.ts → initTrackerSchema()` — idempotent, PRAGMA-`table_info`-guarded `ALTER TABLE set_entries ADD COLUMN rpe REAL / set_type TEXT / note TEXT` (nullable, no default), gated by a `meta['tracker_schema_version']` flag, called **once from `app/_layout.tsx` after `initDb()`, before `ensureSeeded()`**. `schema.ts` is NEVER edited. Safe because: new cols are nullable → existing/seed rows get NULL; frozen `SELECT *` readers use hand-written mappers that ignore extra cols; the seed's `batchInsert` names its 7 columns explicitly; a kill mid-migration self-heals (flag stamped only after all cols exist).
  - **The invariant that makes it free:** `is_warmup` stays **authoritative** — every frozen "working set" query filters `is_warmup = 0` and never reads `set_type`. So `set_type` is a pure decoration: warm-up ⟺ `is_warmup=1`+`set_type='warmup'`; **drop/failure are WORKING sets** (`is_warmup=0`, `set_type='drop'|'failure'`) that correctly count toward volume/PRs. **Zero frozen query changed.**
  - **New write/read path (frozen `addSets` signature can't change):** `src/tracker/db/trackerSets.ts → addSetsWithMeta` REUSES frozen `addSets` (keeping its auto set-numbering **and** PR detection), then UPDATEs rpe/set_type/note on the returned rows **by id** (order-safe; `created[i]↔sets[i]`). `getSessionSetMeta` reads them back (older rows default to `'normal'`/null).
  - **Threaded through:** `DraftSet` gains optional `rpe`/`setType` (old drafts still hydrate); store actions `setSetType`/`setRpe`; `finish()` builds `RichSet[]` → `addSetsWithMeta`. `SetRow` (opt-in via `trackerPrefsStore.advancedSets`): SET cell shows the type glyph W/D/F, a compact 2nd line adds Normal·Warm·Drop·Fail chips + an RPE input (Android-safe inline chips, NOT a >3-button Alert). `SessionSummary`/`finishSummary` overlay D/F prefixes + `@RPE` on the recap chips (read via `getSessionSetMeta`). New `src/tracker/store/trackerPrefsStore.ts` (zustand+persist, key `forgeai-tracker-prefs`), toggle mounted in `(tabs)/settings.tsx` → new "Workout" group. **Landed the deferred Hevy carry-over:** `hevyImport` now parses `rpe` + `dropset`/`failure` set types → `addSetsWithMeta` (superset/notes still deferred to 5c).
  - **Edited (tracker-owned + 2 sanctioned screens):** `store/activeWorkoutStore.ts`, `components/{SetRow,SessionSummary}.tsx`, `services/{finishSummary,hevyImport}.ts`, `app/_layout.tsx` (the one migration call), `(tabs)/settings.tsx` (the toggle). NEW: `db/{trackerSchema,trackerSets}.ts`, `store/trackerPrefsStore.ts`.
  - **Adversarial review (2 lenses — correctness + constraints):** constraints **CLEAN** (git-verified: `schema.ts` diff EMPTY, frozen `addSets` signature unchanged, no new native dep, no network, all UI-kit props valid). Correctness **0 HIGH / 0 MED**, 2 LOW: (1) RPE was persisted on warm-up rows (hidden — the only reader gates on `!isWarmup`) → **fixed** (`rpe: isWarmup ? null : …` in both `finish()` and `hevyImport`, mirroring how `setType` is nulled); (2) one UPDATE-per-set on a big import (~8.8k extra statements, atomic in the one tx) → **accepted** (folding into the insert would touch frozen `addSets`).
  - **Verify:** `npm run typecheck` exit 0; zero network in `src/tracker/*`; **no frozen file/schema/native-signature change** (columns exist only at runtime via the additive ALTER). `docs/TEST-CHECKLIST.md` updated (Phase-5b section incl. an **upgrade-over-prior-build** migration check). **NEXT = optional Phase 5c** (supersets — `set_entries.superset_group` via `TRACKER_SCHEMA_VERSION` bump to 2 — + per-set/exercise notes + their Hevy carry-over) OR pivot to the deferred AI/nutrition track. Await direction.

- 2026-07-09: **Manual tracker PHASE 5c DONE (supersets + per-exercise notes) — typecheck green, adversarially reviewed (constraints CLEAN, correctness 0 HIGH/MED), offline + frozen-clean. Shipped as v0.9.0.** The second additive-schema bump. Completes the Hevy carry-over (superset/notes were the last deferred bits).
  - **Migration (`TRACKER_SCHEMA_VERSION` 1→2):** `initTrackerSchema()` gains an idempotent PRAGMA-guarded `ALTER TABLE set_entries ADD COLUMN superset_group INTEGER` (nullable). All four ensureColumn calls run when `stored<2` (rpe/set_type/note no-op via the PRAGMA guard); stamped 2 after. `schema.ts` still NEVER edited; the `_layout.tsx` call was already there from 5b (unchanged). Upgrade paths verified: fresh / 5b-install(stored=1) / pre-5b(stored=0→jumps straight to v2) all converge.
  - **Supersets:** a "routine"-style per-workout grouping. `set_entries.superset_group` (int; same int = same superset, NULL = ungrouped). `DraftExercise.supersetGroup`; store `setSupersetGroup`; `finish()` stamps every set of a grouped exercise. New `components/SupersetSheet.tsx` (a plain RN Modal chooser — Start new / Join existing / Remove; NOT a Compose sheet, so no swipe-veto risk) + `lib/superset.ts` (`supersetLabel` 1→A). `ExerciseLogCard` gains an accent left-border + "Superset A" header badge + a "Superset" action; `active.tsx` computes the workout's distinct groups once and passes them down (no per-card store subscription). `SessionSummary` shows the badge (read from `getSessionSetMeta`).
  - **Per-exercise notes:** reuses the `note` column added (but unused) in 5b — no new column. `DraftExercise.note`; store `setExerciseNote`; `finish()` writes it to the exercise's **first committed set** (becomes set_number 1); `ExerciseLogCard` gets an "Add note" toggle → a multiline field (local-state + sync-back, SetRow pattern); `SessionSummary` reads the first non-null note per exercise + renders it under the name.
  - **Hevy carry-over (the last deferred bits, now landed):** `hevyImport` parses `superset_id` (remapped per workout to distinct group ints 1..n, so exercises sharing a Hevy superset get the same group) + `exercise_notes` → per-exercise note on set 1; both via `addSetsWithMeta`. Safe when the columns are absent (asString(undefined)→null). Owner's real file has all-null supersets → no-op (correct). Idempotency/atomicity unchanged (one `withTransactionAsync`).
  - **Files:** NEW `tracker/lib/superset.ts`, `tracker/components/SupersetSheet.tsx`; EDITED `tracker/db/{trackerSchema,trackerSets}.ts`, `tracker/store/activeWorkoutStore.ts`, `tracker/components/{ExerciseLogCard,SessionSummary}.tsx`, `tracker/services/hevyImport.ts`, `app/session/active.tsx`. (No `_layout.tsx`/`settings.tsx` change — 5c needed neither.)
  - **Adversarial review (2 lenses):** constraints **CLEAN** (verified directly after the 2nd agent hit the known env-glitch: `git diff schema.ts` EMPTY, frozen `addSets` sig unchanged, package.json diff EMPTY = no new native dep, zero network, all Icon/Badge props valid incl. `zap`/`chat`). Correctness **0 HIGH / 0 MED, 1 LOW** (accepted+documented): if the **same exercise is added twice** in one workout, the frozen `buildDetail` groups by `exercise_id`, so the summary shows the first instance's badge/note — values still persist correctly per row; inherent to the frozen grouping model.
  - **Verify:** `npm run typecheck` exit 0; zero network in `src/tracker/*`; no frozen file/schema/native-signature change (`superset_group` exists only at runtime). `docs/TEST-CHECKLIST.md` updated (Phase-5c section incl. upgrade-migration + duplicate-exercise checks). **The manual tracker is now feature-complete vs the Hevy target** (spine · rest timer/plate/warm-up · history/calendar/streak · library/custom/detail/bodyweight/export · Hevy migration · writable routines · RPE/set-types · supersets/notes). **NEXT = owner's call:** pivot to the deferred **AI/nutrition track** (B2B2C Phase 3 Gemini proxy, or nutrition logging) now that the tracker is solid, or polish/settle.

- 2026-07-09: **Groq AI provider added (v0.9.2) — typecheck green, adversarially reviewed (no bugs), no frozen tracker file touched.** Owner will use **Groq** (not the B2B2C-planned Gemini) for the in-app coach. Groq is OpenAI-compatible, so the OpenAI provider was refactored into a reusable `chatOpenAiCompatible(cfg{baseUrl,label,maxTokensField})` core; `ai/providers/groq.ts` wraps it (base `https://api.groq.com/openai/v1/chat/completions`, `max_tokens`, label 'Groq'). Wiring: `AiProviderId += 'groq'` + `AiSettings.groqModel`; `ai/models.ts` `DEFAULT_GROQ_MODEL='llama-3.3-70b-versatile'` + `GROQ_MODELS` (Llama 3.3 70B / GPT-OSS 120B / Kimi K2 / Llama 3.1 8B — slugs editable if Groq rotates them); `lib/keys.ts` `get/setGroqKey` (SecureStore `forgeai.groq_api_key`, `gsk_…`); `orchestrator` routes provider 'groq' (key→chatGroq→groqModel; no key → local fallback + hint); Settings gets a **Groq** provider chip + model picker + API-key field. `settingsStore` persist gained a `merge` that deep-merges the nested `ai` object so existing users backfill `groqModel` (verified: keeps their prefs + the store's action fns; fresh install OK). **Groq guard:** its text models can't see images → a meal photo on Groq replaces the photo prompt with a "photo needs Claude/OpenAI" note instead of a 400. Review (1 focused agent): **0 correctness bugs**; the photo-vision limitation was the only finding (now handled). Not a tracker phase — the AI layer legitimately uses network; offline demo unaffected (defaults to local until a key is set).

- 2026-07-09: **APK size cut ~105 MB → ~56 MB (v0.9.3).** Diagnosed via `unzip -l` on the release APK: **~88 MB (84%) was native `.so` libs duplicated across 4 ABIs** in the single universal APK (x86_64 24.6 + x86 24.5 + arm64-v8a 23.1 + armeabi-v7a 16.0). It's a proper minified release (CI runs `assembleRelease bundleRelease`), so the bloat was purely the 4× ABI multiplication, not debug. **Fix (owner chose arm64+armv7 via AskUserQuestion): `android/gradle.properties reactNativeArchitectures=armeabi-v7a,arm64-v8a`** — drops the two **emulator-only** x86 ABIs (~49 MB), runs on every real phone incl. old 32-bit. (arm64-only would've been ~40 MB but drops 32-bit devices.) The Play **AAB** (CI already builds it) delivers per-ABI regardless, so Play downloads were already ~30-40 MB; this only shrinks the **direct-download APK**. Note `expo.useLegacyPackaging=false` keeps .so uncompressed in the APK (faster install, bigger file) — flipping to true would compress them further but wasn't done (install-time tradeoff).

- 2026-07-09: **NEXT DIRECTION CHOSEN (owner) — "Elevate the AI Coach."** The Hevy-style manual tracker is
  feature-complete (Phases 1–5c, v0.9.3), so the next track returns to the app's moat: make the AI coach
  proactive + data-grounded, powered by the engine + the owner's Groq key. Plan written to
  **`docs/AI-COACH-PLAN.md`** (phases **C1** coach-at-logging [surface the frozen `computeOverloadTarget` in
  the active-workout UI — deterministic, offline, the USP move] → **C2** post-workout coach note → **C3**
  smarter Groq-powered chat using the new tracker data [routines/RPE/supersets tools + system-prompt upgrade
  + a light grounding guard] → **C4** optional Home nudges). A FRESH CHAT executes it phase by phase (same
  frozen-file rules, offline-first, ship-after-review). No feature code yet.

- 2026-07-11: **AI Coach PHASE C1 DONE (coach at the point of logging) — typecheck green, adversarially reviewed (0 HIGH/MED), offline + frozen-clean. Shipped as v0.10.0.**
  The USP move: surface the FROZEN progressive-overload prescription **inside the active-workout screen**, not just the Coach tab. Built as ONE new tracker read service + additive edits to two owned files; **no frozen file / schema / network touched** (deterministic, offline).
  - **Added:** `src/tracker/services/coachTargets.ts` — `getTargetsForPlanDay(planDayId): Promise<Map<exerciseId, OverloadTarget>>`. Pure read: `getActivePlan()` → find the day → for each `PlanExercise` drive the **frozen** `computeOverloadTarget` with `getExerciseHistory(id,5)` filtered `dateISO < today` `.slice(0,4)` — **byte-identical inputs to `services/coach.ts`**, so for today's rotation day the numbers match the Coach tab exactly, and for any other routine day it's the correct prescription for THAT day's rep ranges. Empty map when `planDayId==null` (Start-Empty / repeat-session / ad-hoc) → those exercises simply get no prescription (a rep range only lives in the plan).
  - **Edited (owned):** `tracker/components/ExerciseLogCard.tsx` — new optional `target?: OverloadTarget | null` prop renders one **inline line** between the header and the SET/PREV column header: `target` icon + `Target 82.5 kg × 8` (accentBright) + an action `Badge` (Progress/Hold/Deload/Start — same `ACTION_BADGE` tones as the Coach tab's `WorkoutPlanCard`), **tap to expand the coach's one-sentence `reason`** (the "why"). Null target → renders nothing → Start-Empty is byte-for-byte the prior 2-tap flow. `app/session/active.tsx` — subscribes `planDayId`, loads the targets map in an effect keyed on `planDayId` + the exercise-id list (recomputes when a plan exercise is added mid-session; editing weights/reps does NOT refetch), `cancelled` guard vs setState-after-unmount, passes `target={targets.get(ex.exerciseId) ?? null}` per card. Not persisted in the draft, not in `finish()` — purely derived display.
  - **UI fork (owner via AskUserQuestion):** inline always-visible line + tap-for-why (over a collapsed "Coach" chip) — keeps the number glanceable while logging, the reason opt-in.
  - **Adversarial review (1 focused agent):** **0 HIGH / 0 MED**; verified number-parity with the Coach tab, all planDayId start-paths (startFromPlan = today's rotation day; startFromPlanDay = a routine day, always present in the active plan by construction; hydrate/deleted-plan → empty map, graceful), the effect's race/deps, the null-target byte-for-byte path, and every Icon/Badge/token exists. 2 LOW cosmetic (mid-session plan-edit staleness = unreachable from the full-screen session; dedup comment wording — tightened). No fix needed.
  - **Verify:** `npm run typecheck` exit 0; zero network in the 3 touched files; git-confirmed no `engine`/`services`/`components/ui`/`components/charts`/`schema.ts`/CONTRACTS change. **NEXT = Phase C2** (post-workout coach note on the finish screen — `engine/buildInsight` offline, richer Groq note when a key is set).

- 2026-07-11: **AI Coach PHASE C2 DONE (post-workout coach note) — typecheck green, adversarially reviewed (0 HIGH/MED), offline-firewall intact. Shipped as v0.11.0.**
  A short coach-voice line on the **finish screen** grounded in the just-saved session. Two layers, offline-first: a deterministic engine note that **always shows** + an **opt-in** richer Groq note. Built as ONE new tracker service + additive edits to 3 owned files; **no frozen file / schema touched**.
  - **Added:** `src/tracker/services/coachNote.ts`. `buildSessionNote(data, prevSameType)` — PURE, deterministic, offline; priority **PR > volume vs last same day-type > recovery/next-focus cue** (weight PR headline → e1RM PR → ±5% volume delta vs `getLastSessionOfDayType(dayType, dateISO)` [the `date_iso < beforeISO` filter excludes today's just-saved session] → top-muscle recovery cue). `getSessionCoachNote(data)` returns the engine line (wrapped so the read failing still returns a note → the card ALWAYS shows). `getCloudCoachNote(data)` = **opt-in** richer note: returns null **before any network** unless `trackerPrefs.coachNotes` is on AND a Groq key is set; builds a grounded fact-sheet (only real numbers) → `chatGroq` one-shot (no tools) → returns the sentence, or null on empty/error (deterministic line stands).
  - **Open-question-2 decision:** the AI note is **opt-in (default OFF)** so a keyless / offline / "just the tracker" user never waits on a network call — the deterministic note is instant + free and always renders; the Groq layer only *replaces* it when enabled+keyed.
  - **Edited (owned):** `tracker/store/trackerPrefsStore.ts` (+`coachNotes` bool default false + `setCoachNotes`; flat key → backfills via zustand default shallow merge). `app/session/finish.tsx` (a `GlassCard` "COACH" note between the hero and summary; effect shows the engine line on load, then swaps in the Groq note when opted-in — `alive` guard vs setState-after-unmount, dep on the pref so toggling self-heals). `(tabs)/settings.tsx` (a "AI coach notes" `ToggleRow` in the Workout group).
  - **Adversarial review (1 focused agent):** **0 HIGH / 0 MED**; verified the offline firewall (gates before any fetch; pure path never networks), the volume-delta math (guarded vs /0 + NaN), PR priority, the beforeISO exclusion, finish.tsx unmount/dep safety, the pref backfill, and every token/prop/Icon(`sparkle`)/GlassCard export. 2 LOW addressed: hardened `getSessionCoachNote` with a try/catch so the card is truly always-shown; added the `divider` on the new ToggleRow for visual consistency.
  - **Offline note:** this is the first tracker file to import a network fn (`chatGroq`), but the firewall holds — the default build (pref OFF / no key) makes **zero** network calls; the fetch is doubly gated (pref + key) and lives only in `coachNote.ts`.
  - **Verify:** `npm run typecheck` exit 0; git-confirmed no `engine`/`services`/`components/ui`/`components/charts`/`schema.ts` change. **NEXT = Phase C3** (smarter Groq-powered chat: extend `COACH_TOOLS` with routines/RPE/superset/recent-workout memory + upgrade `ai/system.ts` + a light grounding guard — this one legitimately edits `src/ai/*`, which the AI track owns).

- 2026-07-11: **AI Coach PHASE C3 DONE (smarter cloud coach — data-grounded) — typecheck green, adversarially reviewed (1 MED fixed), offline path untouched. Shipped as v0.12.0.**
  Make the Groq/Claude/OpenAI chat coach actually use the new tracker memory (routines, RPE, supersets, recent workouts) + coach in that voice + a light grounding guard. All within `src/ai/*` (the AI module owns it — this track edits it); **no frozen file / schema change; the offline localCoach path is untouched.**
  - **New COACH_TOOLS (2):** `get_routines` (lists the member's saved routines/plan days with target sets × rep ranges via `routineRepo.listRoutines`), `get_recent_workouts(limit=5,1-10)` (recent sessions with per-exercise working sets, **avg RPE**, **supersets** [grouped exercise names], and exercise **notes** — via frozen `getRecentSessionDetails` + `getSessionSetMeta`). Answers "how did my last workout go?", "did I overreach (RPE)?", superset/routine questions.
  - **RPE-aware `get_exercise_stats`:** each recent session now carries `avgRpe` (working-set mean from the additive `rpe` column; null when unrecorded). **Review MED fix:** aligned RPE to sessions BY INDEX (`progress` tail ↔ reversed `history`) instead of a date-keyed join — a date join collided/overwrote when two sessions share one calendar day.
  - **System prompt (`ai/system.ts`):** added operating rules for progressive-overload targets (coach to the `get_todays_workout` numbers), RPE interpretation (9-10 = near failure/overreach → hold/deload; 6-7 = push), routines, recent-workout memory — reinforcing "never invent stored numbers; only cite RPE the tools return (many are null)".
  - **Grounding guard (`ai/grounding.ts`, NEW):** pure `checkGrounding(reply, sources)` flags "data-like" numbers (decimals / 2+ digit ints) in the reply absent from the system prompt + tool outputs. Wired NON-INTRUSIVELY: the orchestrator only `console.warn`s in `__DEV__` — it never rewrites/blocks a user reply (a false positive must not degrade chat). A testable seed for a later eval harness; corpus is only built in dev (LOW nit fixed).
  - **Adversarial review (1 focused agent, ran real `tsc`):** **0 HIGH, 1 MED (fixed above), 2 LOW** (grounding substring/prior-turn false pos-neg — accepted, dev-only + non-intrusive; corpus-in-prod nit — fixed). Verified: both tools conform to `CoachTool`; **no circular import** (`ai/tools`→`tracker/db/*`→`@/db/*`, tracker never imports `@/ai`); limit clamping (undefined→5, '3'→3, 0→1, 99→10, NaN→5); superset/note/avgRpe correctness; the **local/offline coach path returns before the cloud loop and is provably unaffected**; no frozen edit / schema / signature change.
  - **Verify:** `npm run typecheck` exit 0; git-confirmed only `src/ai/*` changed. **NEXT = Phase C4 (optional)** — Home proactive "coach" card (plateau/PR/deload/streak nudges from `buildInsight`/`computeRecovery`/PR timeline; engine-only, cloud can enrich when keyed).

- 2026-07-11: **AI Coach PHASE C4 DONE (Home proactive coach nudge) — typecheck green, adversarially reviewed (CLEAN), offline-safe. Shipped as v0.13.0. "Elevate the AI Coach" track (C1–C4) COMPLETE.**
  The Home "COACH INSIGHT" card already surfaced the deterministic `buildInsight` nudge (PR > plateau > protein > volume > streak); C4 makes it **proactive/actionable** — tap it → opens the coach chat and auto-asks "What should I focus on today, and why?" so the coach elaborates (grounded via tools, richer with a key). Two files, additive, no engine/schema/network change.
  - **Edited:** `components/dashboard/InsightCard.tsx` (optional `onPress`; wraps content in a `Pressable`; adds an "Ask your coach ›" footer when interactive — byte-identical when `onPress` is absent). `app/(tabs)/index.tsx` (`goInsightCoach` → `router.push('/coach', { prompt })`, reusing the SAME proven deep-link path as the hero's `goCoach`; passes `onPress` to the card).
  - **Adversarial review (1 focused agent): CLEAN** — 0 HIGH/MED. Verified types (onPress/Pressable/`chevron-right`), the absolute-gradient overlay still stacks correctly with the new Pressable, the deep-link auto-sends once (coach's `consumedPrompt` ref guard → no loop/double-send on re-focus). 1 LOW informational: a second tap is a harmless no-op (params.prompt unchanged) — identical to the existing `goCoach`, so consistent, not a regression.
  - **Verify:** `npm run typecheck` exit 0; no frozen file (`components/dashboard/*` is dashboard-owned, not frozen); deterministic — the nudge text is engine-computed, tapping only opens the existing chat. **The "Elevate the AI Coach" plan (docs/AI-COACH-PLAN.md) is now fully executed: C1 targets-at-logging (v0.10.0) · C2 post-workout note (v0.11.0) · C3 data-grounded cloud coach (v0.12.0) · C4 Home nudge (v0.13.0).** NEXT = owner's call (gather feedback; or the deferred tracks: nutrition UI / B2B2C Phase 3 Gemini proxy / Play prep / iOS).

- 2026-07-12: **Holistic audit → HARDENING PASS 1 (data integrity + coach correctness) — typecheck green, adversarially reviewed (CLEAN), offline + frozen-clean. Shipped as v0.14.0.**
  A whole-app holistic assessment (`docs/HOLISTIC-ASSESSMENT.md`, 10-dimension multi-agent sweep + hand-verification) found the app structurally healthy but surfaced two real data-integrity bugs + coach-correctness gaps. This pass fixes the highest-value, lowest-risk, frozen-safe subset; each fix was independently verified against the code and the whole diff passed a clean adversarial review. **No frozen file touched** (only `tracker/store`, `ai/*`, `cloud/*`, `components/dashboard/*`, one screen).
  - **Data integrity (the two real bugs):** (1) **`finish()` now commits atomically** — `createSession` + `addSetsWithMeta` + draft-clear run in ONE `getDb().withTransactionAsync` (non-exclusive, the proven `hevyImport.runImport` pattern → frozen repos join the ambient BEGIN/COMMIT), so a kill/error mid-commit rolls back cleanly instead of leaving an orphan session + a surviving draft that duplicated it on retry; `active.tsx onFinish` wraps `finish()` in try/catch (alert + retry, no dead-end). (2) **Drive backup is lossless again** — `cloud/snapshot.ts` `set_entries` cols were written against the 7-col base schema and silently dropped every Phase-5b/5c field (`rpe`/`set_type`/`note`/`superset_group`) on restore; added them (backward-compatible via `batchInsert`'s `?? null`; no `SCHEMA_VERSION` bump).
  - **Correctness/UX:** (3) **Midnight rollover** — `finish()` now stamps `dateISO` from the START timestamp (`toISO(new Date(startedAt))`), not the commit instant, so a workout crossing midnight no longer splits from its own `started_at`. (4) **Blank-set phantom** — `toggleDone` no-ops instead of faking a `0×0` "done" state (which `isCommittable` then silently dropped) when a first-time set has no value and no PREVIOUS.
  - **Offline coach (the flagship no-key path):** (5) **Phantom-workout guard** — `localCoach` no longer logs a junk exercise + fake sets from a *question* ("should I bench 80kg for 8?" → coined "should bench"); interrogatives (`?`/should/shall/can i/kya/karu…, but NOT past-tense kiya/kiye) now route to guidance. (6) **Meal photos acknowledged** — offline mode replies "I can't read photos… describe it / add a cloud key" instead of the generic help blurb.
  - **Cloud coach:** (7) **Mid-loop error preserves committed writes** — `orchestrator` hoists `cards` to fn scope and surfaces already-saved tool cards in the error path (no more "it failed" → user re-logs a duplicate). (8) **Live units** — the system prompt reads the live Settings `unitSystem` (not the never-updated seeded profile) + a lb→kg conversion rule. (9) **Hero CTA** — Home's flagship card said "Open your coach" but opened the Workout tab → relabeled "Start workout".
  - **Verify:** `npm run typecheck` exit 0; adversarial review CLEAN (all 6 change-areas SOUND, 0 frozen violations); zero new network (offline firewall intact — the only touched network file is `orchestrator`, still key-gated). Direct APK: https://github.com/aucksy/ForgeAI/releases/download/v0.14.0/forgeai-v0.14.0.apk (build pending).
  - **Deferred to a later pass (from the assessment, ranked):** product-fit HIGHs (editable profile / "start fresh" #2, nutrition view-edit-delete #5, edit-a-logged-workout #12), the AI tool-surface batch (routine CRUD / target edits / meal delete #7, tool-round-exhaustion summary #19, OpenAI token-cap #21), a perf pass (#8/#9/#16/#29), an a11y pass (#18 contrast, #24 SR labels, #25 touch targets, #26 font-scaling), a pure-TS test seam + CI typecheck gate (#10), and the .xlsx export 5b/5c columns. Note (not a bug): a draft *started* days ago then resumed now dates to its start day (intended, matches Hevy/import semantics).

- 2026-07-12: **HARDENING PASS 2 (product fit — make it a real app, not a demo) — typecheck green, adversarially reviewed (CLEAN), offline + frozen-clean. Shipped as v0.15.0.**
  The two product HIGHs from the holistic assessment (#2, #5): the app was structurally a permanent demo — the profile was seeded + uneditable and nutrition was write-only-via-chat with no view/edit/delete. Both fixed as NEW screens over the FROZEN repos (updateProfile/logMeal/deleteMeal, which existed but had zero UI callers); no frozen file touched.
  - **Editable profile (#2):** NEW `components/settings/ProfileCard.tsx` — edit name · goal · the 4 daily targets (calories/protein/carbs/fat) via the frozen `userRepo.updateProfile`; mounted as the **first section of the Profile tab** (`settings.tsx`). Validated (integer, in-range), no-change is a no-op, unseeded-DB safe (Save disabled). On save it refreshes the dashboard so the Home greeting + calorie/protein rings reflect the member's real numbers instead of "Arjun / 2600 kcal".
  - **Nutrition manager (#5):** NEW route `app/nutrition.tsx` — today's totals vs targets, a quick-add form (description + macros → frozen `logMeal`), and a deletable meal list (frozen `deleteMeal`, with confirm); refreshes the dashboard after every write. Wired the prominent Home **calorie/protein rings to be tappable** → open it (`StatGrid` gained an optional `onPressNutrition`; byte-identical when absent). Meals are no longer a chat-only black box.
  - **Verify:** `npm run typecheck` exit 0; a focused adversarial review came back CLEAN (all 5 change-areas SOUND, 0 frozen violations, the dashboard data-flow round-trip confirmed); offline (no network in either screen). Direct APK: https://github.com/aucksy/ForgeAI/releases/download/v0.15.0/forgeai-v0.15.0.apk (build pending).
  - **Still deferred (assessment, ranked):** edit-a-logged-workout (#12), the "start fresh" empty-state reset (the other half of #2), the AI tool-surface batch (routine CRUD / target edits / meal delete tools #7, tool-round-exhaustion summary #19, OpenAI token-cap #21), a perf pass (bounded `getExerciseHistory` #8, memoize the active screen #9, batch `getRecentSessionDetails` #16, skip no-meta UPDATEs #29), an a11y pass (inkMuted contrast #18, SR labels #24, touch targets #25, font-scaling #26), and a pure-TS test seam + CI typecheck gate (#10).

- 2026-07-12: **AI Coach PHASE C5 (coach tool-surface + provider robustness) — typecheck green, adversarially reviewed (0 HIGH/MED; 4 LOW fixed), offline + frozen-clean. Shipped as v0.16.0.**
  Closed the drift where `ai/system.ts` promised capabilities the tools couldn't perform, and hardened the cloud providers. **Entirely within `src/ai/*`** (the AI module owns it) — git-confirmed only the 5 `src/ai/*` files changed; no frozen file, no schema, no existing signature.
  - **#7 — new write/edit/delete COACH_TOOLS (wrap EXISTING repo fns, zero new business logic):** `create_routine` · `add_exercise_to_routine` (creates the exercise if new; dedupes by `exerciseId`; swaps an inverted rep range) · `update_routine_exercise` · `remove_exercise_from_routine` · `delete_routine` (all over `tracker/db/routineRepo`), `update_targets` (`userRepo.updateProfile` — name/goal/4 daily macros, goal-enum-validated + clamped), `delete_meal` (`nutritionRepo.deleteMeal`), `delete_session` (`workoutRepo.deleteSession`). Routines are addressed **by name** (new `resolveRoutine`/`findRoutineExercise`/`routineSummary` helpers resolve name→plan-day/plan-exercise), and `get_nutrition` now returns a compact `mealsList` so the coach can reference/delete a specific meal. Every tool returns a compact `resultForModel`; mutation tools echo the updated routine/summary (re-read by id, so duplicate names can't mis-report).
  - **Destructive-tool UX (decision):** a **confirm-first rule in the system prompt** (no new card kind / no frozen UI touched) — the coach must state exactly what it will delete and get a yes BEFORE calling `delete_*`/`remove_*`, unless the member already asked unambiguously. `delete_meal`/`delete_session` also report leftovers/multiplicity so the coach never assumes it cleared more than one row.
  - **#19 — tool-round exhaustion:** when the loop hits `MAX_TOOL_ROUNDS` (6) still wanting tools, its last `text` is stale interim reasoning; the orchestrator now makes ONE final `chat()` with an **empty tools array** (both providers guard `if (tools.length)`, so `[]` cleanly omits the field on a valid tool-result-terminated wire) to force a real prose summary. A throw there is caught → keeps interim text + already-saved cards.
  - **#21 — OpenAI robustness (`chatOpenAiCompatible`, shared w/ Groq):** completion cap 1024→**4096**; `reasoning_effort:'low'` for `gpt-5*` only (`/^gpt-5/i` never matches Groq's `llama-*`/`openai/gpt-oss-*` or `gpt-4.1`); reads `finish_reason` and, when `'length'` with no usable content/tool-calls, surfaces **"that answer was cut off…"** instead of an empty reply.
  - **#33 — local-coach parity (offline, read-only):** new intents in `localCoach.ts` — **routines** (`routineRepo.listRoutines`), **streak** (`getStreakDays`), **last-workout** (`getRecentSessionDetails(1)`), and **per-exercise progress** ("am I progressing on bench?" → `getExerciseStats` for THAT lift via a conservative `matchExerciseInMessage`: names/aliases ≥4 chars, word-boundary, longest-wins — falls back to the global trend). Ordered before `parseWorkout`, all `\blog\b`-guarded; the last-workout intent also bows out on week/month phrasing (that's `summaryDays`). The default no-key build stays a superset, not a silent subset — and still makes **zero** network calls.
  - **Adversarial review (1 focused agent, git-diff + full-file read):** all 5 hard constraints **PASS** (frozen-clean; no circular import — `routineRepo`/`analytics`/`exerciseRepo`/`planRepo` never import `@/ai`; offline firewall intact — new tools reachable only via the key-gated cloud loop, new local intents are pure DB reads; compact `resultForModel`; both providers accept `tools:[]`). **0 HIGH/MED; 4 LOW all fixed:** last-workout hijacking a "last week" summary (week/month guard); `create_routine`/mutation summaries mis-reporting on duplicate routine names (re-read by returned id); missing `repRangeMin ≤ repRangeMax` guard (swap on invert); `delete_meal` multi-match transparency (reports kept leftovers).
  - **Verify:** `npm run typecheck` exit 0 (before + after fixes); grep-confirmed no `fetch`/provider import in `localCoach.ts` and no `@/ai` import in the new deps. Direct APK: https://github.com/aucksy/ForgeAI/releases/download/v0.16.0/forgeai-v0.16.0.apk (build pending). **NEXT (assessment leftovers):** edit-a-logged-workout (#12) · "start fresh" reset · perf pass (#8/#9/#16/#29) · a11y pass (#18/#24/#25/#26) · pure-TS test seam (#10) · chat-append-into-finished-session (#22).

- 2026-07-12: **HARDENING PASS 3 (workout-logging correctness) — typecheck green, adversarially reviewed (1 MED found + fixed), offline + frozen-clean. Shipped as v0.17.0.**
  Two real data-wrongness bugs from `docs/HOLISTIC-ASSESSMENT.md`, both about workout-session integrity. Fixed by REUSING frozen repo fns (no signature/schema change); touches only `src/ai/tools.ts`, `src/app/session/[id].tsx`, and one new `src/tracker/services/prRebuild.ts`.
  - **#22 — chat logging no longer corrupts a finished session:** `logWorkoutCore` reused `existing[0]` (the day's first session), so "log 3×10 squats" at 8pm appended squats into the morning's FINISHED manual session — poisoning its finish summary, day type and duration. Now it reuses only an **OPEN chat session** (`source === 'chat' && endedAt == null`) and otherwise creates a fresh chat session; manual/seed sessions are never touched. (Verified: chat sessions are created open — `endedAt` null, `source:'chat'` — so the normal "append to today's running chat log" flow is unchanged.)
  - **#13 — deleting a PR-holding session no longer understates the PR list:** PRs are an EVENT log (`personal_records` row only when a lift first beats the prior best); `deleteSession` drops the deleted session's rows, so a lower-but-record-worthy set logged AFTER a now-deleted higher PR (which never earned its own row) left `getAllPrs` reporting below the true best still in `set_entries`. New `prRebuild.ts`: `deleteSessionAndReconcile(id)` reads the session's exercise ids → `deleteSession` → `reconcilePrsForExercises`, which for each affected exercise re-runs the **frozen, idempotent `checkAndRecordPrs`** on the session holding the best surviving set by weight and by e1RM. Bounded (≤2 re-checks/exercise), can't overstate (only records surviving-set values), no-op when already correct. Wired into the History-screen delete (`session/[id].tsx`) AND the C5 `delete_session` coach tool. (Hevy-import Replace still wipes-all directly — no reconcile needed.)
  - **Adversarial review (1 focused agent):** all hard constraints PASS (frozen-clean, no circular import — `prRebuild` never imports `@/ai`; offline — pure SQLite; e1RM SQL matches `epleyE1rm`, `30.0` float; ids read before delete; `== null` catches null+undefined; bounded perf). **1 MED found + fixed:** on an **exact-value tie** across surviving sessions the reconcile picked the LATEST holder, whose prior equals its own top → `checkAndRecordPrs` (strict-beat only) recorded nothing, leaving the PR uncorrected. Fix: pick the **EARLIEST** holder of the max (join `workout_sessions`, `ORDER BY value DESC, ws.started_at ASC`), so its prior sits strictly below and the row is recorded. 0 HIGH.
  - **Verify:** `npm run typecheck` exit 0 (before + after the fix); git-confirmed only the 3 files changed; no `engine`/`components/ui`/`components/charts`/`schema.ts`/frozen-signature touch. Direct APK: https://github.com/aucksy/ForgeAI/releases/download/v0.17.0/forgeai-v0.17.0.apk (build pending). **NEXT (assessment leftovers):** edit-a-logged-workout (#12) · "start fresh" reset · perf pass (#8/#9/#16/#29) · a11y pass (#18/#24/#25/#26) · pure-TS test seam (#10).

- 2026-07-16: **HARDENING PASS 4 (performance) — typecheck green, read-parity differentially verified, adversarially reviewed (0 confirmed defects; 1 critic finding = my own docblock, fixed), offline + frozen-clean. Shipped as v0.18.0.**
  The four PERF findings from `docs/HOLISTIC-ASSESSMENT.md` (#8/#9/#16/#29) — the reads that only bite at the owner's 8.8k-row Hevy-import scale, and the active-workout screen re-rendering every node every second. All landed as NEW bounded/batched read modules + additive edits to non-frozen tracker/screen files; **the frozen repos keep their existing fns and callers**. Assessment line numbers had drifted — every call site was re-grepped against current source before coding.
  - **#8 — `getExerciseHistory` trimmed in JS, not SQL:** NEW `tracker/db/exerciseHistory.ts` → `getBoundedExerciseHistory(id, limit?)` pushes the session cap into SQL (`session_id IN (SELECT … GROUP BY session_id ORDER BY MAX(started_at) DESC LIMIT ?)`). Repointed the 2 non-frozen callers: `activeWorkoutStore.buildDraftExercise` (limit 1) + `coachTargets` (limit 5). **Honest scoping (from the review):** the start-from-plan tap issues **18** history reads for its 6 lifts; this bounds **12**. The other 6 (+ a 21-round-trip `getRecentSessionDetails(10)` N+1) sit inside the FROZEN `services/coach.ts → getTodaysWorkout()`, which `startFromPlan` calls only to read `planDayId`; bounding them needs an `services/*` unfreeze or a fork of the frozen rotation logic — deliberately NOT done. Also documented honestly: the new SQL scans the lift's rows **twice** (subquery + outer) — the win is the JS↔native bridge + object materialisation (~2,800 row objects → ~144), not "fewer rows read"; still ~1.7× faster inside SQLite alone (361µs vs 634µs @ 600 sessions, measured by the review agent via EXPLAIN QUERY PLAN).
  - **#16 — `getRecentSessionDetails` N+1:** NEW `tracker/db/sessionDetails.ts` → `getRecentSessionDetailsBatched(limit)`: 1 sessions query + all sets in one chunked `WHERE session_id IN (…)` + all exercises in one query, grouped in JS = **~3 queries instead of 1 + 2×N** (History focus: 101 → 3). Chunked at 400 ids (SQLITE_MAX_VARIABLE_NUMBER), by SESSION so a session's rows never split and per-session `rowid` order survives. Repointed the 3 non-frozen callers: `(tabs)/history.tsx` (50), `LibraryList` (12), the C3 `get_recent_workouts` tool. **Left on the frozen fn (deliberate):** `services/dashboard.ts` (12) + `services/coach.ts` (10) are `src/services/*` = frozen-by-house-rule (so Home's read is unchanged), and `localCoach` (1) gains nothing. `tracker/services/dataExport.ts` (1M → ~975 round-trips) is non-frozen and the biggest N+1 left — a 1-line repoint onto this verified read whenever wanted.
  - **#9 — active screen re-rendered every second:** NEW `tracker/components/ElapsedClock.tsx` owns the 1 Hz interval + the ELAPSED Text, so the tick stops at that node instead of reconciling ~24 SetRows + Swipeables + the focused TextInput mid-typing. `ExerciseLogCard` + `SetRow` wrapped in `React.memo` — which pays off because the store already rebuilds only the touched exercise/set (`list.map(e => e.key === k ? {...e} : e)`), so untouched props keep identity. `active.tsx` memoises `existingGroups` on a **primitive** `groupsKey` (a plain `[exercises]` dep would hand every card a fresh array each keystroke and make memo a silent no-op); `target` was already stable (state-held Map). Haptic-on-down, Swipeable+undo, RestTimerBar and the C1 targets map all verified intact.
  - **#29 — redundant metadata UPDATEs:** `addSetsWithMeta` now skips the per-set UPDATE when a set has no metadata (`rpe`/`note`/`supersetGroup` all null AND `setType === 'normal'` — which also covers warm-ups, since `isWarmup ⇒ 'warmup' ≠ 'normal'`). Safe because the frozen `addSets` INSERT already leaves those 4 columns NULL and `getSessionSetMeta` — grep-confirmed the ONLY mapped reader — coerces NULL → `'normal'`/null, exactly as it already does for every seed row. Drops ~8.8k statements from a Hevy import.
  - **Parity gate (the real gate for a perf pass — not wall-clock):** built a throwaway differential harness on `node:sqlite` porting BOTH the frozen and new implementations verbatim against the real DDL → **5,289 comparisons byte-identical** across randomized data, empty DB, warm-up-only history, orphaned sets, duplicate exercises, zero-set sessions, `limit` 0/negative/undefined/oversized, and forced IN-list chunking (CHUNK=3); plus a #29 suite proving `getSessionSetMeta` output is identical with the UPDATE run vs skipped. The review agent independently rebuilt its own harness (900 + 800 comparisons) and reached the same conclusion.
  - **The one divergence, characterised not assumed:** on an EXACT `(started_at, date_iso)` tie, 20/984 tie-cases differ — **18 are the FROZEN fn truncating a session mid-way** (its `break` fires once `out.length >= limit`, dropping real sets), 2 are which of two identically-ranked sessions is picked (frozen's order is unspecified there anyway). The new read returns whole sessions in every case. Reachable only by logging the same lift twice on the same *backdated* day (`defaultStartedAt` = date+12h collides); no reviewer found a real path.
  - **Adversarial review (5 lenses → 2 refute-prompted skeptics per finding → completeness critic; 18 agents):** **0 confirmed defects** — all 6 raised findings refuted by both skeptics (negative-limit divergence: unreachable, all callers literal-positive; `push(...rows)` spread: conditioned on a repoint not in this diff; dataExport: true but not a defect of this change). All 5 hard constraints PASS (git-confirmed zero frozen paths touched, no schema change, no `tracker → @/ai` import, zero network in the 3 new modules). The critic's one real hit was **my own docblock overclaiming the start-tap win (12× ≠ 18×)** → rewritten to state the true scope + the double-scan.
  - **Caught during review:** a review agent ran Expo's lint, which auto-installed `eslint`/`eslint-config-expo`, generated `eslint.config.js` and churned `package-lock.json` (**5,698 insertions / 1,695 deletions**). Agent side-effect, not part of this change — all three reverted before commit; the diff is exactly 10 edits + 3 new files. (The critic had waved the lockfile through as "clean, 257 additions, dev-scoped" — it wasn't. Verify your own diff.)
  - **Verify:** `npm run typecheck` exit 0 (before + after fixes); no `engine`/`services`/`components/ui`/`components/charts`/`schema.ts`/`db/repos` change; offline (pure SQLite + local state). Direct APK: https://github.com/aucksy/ForgeAI/releases/download/v0.18.0/forgeai-v0.18.0.apk (build pending). **NEXT (assessment leftovers):** edit-a-logged-workout (#12) · "start fresh" reset · a11y pass (#18 contrast / #24 SR labels / #25 touch targets / #26 font-scaling) · pure-TS vitest seam (#10 — this pass's parity harness is a ready-made first test) · the `dataExport` repoint · the frozen `getTodaysWorkout` third of the start-tap (needs a scope call on `services/*`).

- 2026-07-22: **MAJOR PIVOT DECLARED (owner) — B2B2C SaaS platform. Kickoff brief written; NO code.**
  ForgeAI becomes a three-pillar ecosystem: (1) **Gym Management CRM** (web-first, the gym's
  operating system), (2) the existing **member app** as a gym-membership benefit, (3) a **premium
  AI layer** as the upgrade. Revenue = owner SaaS subscription + member AI upgrades (model open to
  refinement; owner asked for assumptions to be challenged). Process = research → strategy docs →
  approval → build. **Entrypoint for this track: `docs/overhaul/OVERHAUL-BRIEF.md`** — contains the
  directive, the co-founder position (free/paid seam already exists in the code; gym SaaS carries
  revenue; payments-rail + white-label as candidate revenue; two-way-sync reversal is the big
  technical implication; India-first assumed), the head-start map (Pillars 2+3 largely built,
  Pillar 1 ~10%), the **carried-forward weakness log W1–W10 with dispositions** (owner asked to
  keep it: fake-seed onboarding W1 dissolved by invitation flow; frozen-files W2 to be formally
  unfrozen behind tests W3; edit-workout W4; a11y W5; perf W6; PRD drift W7 resolved by pivot;
  one-way-sync W8 re-architect; member-identity W9 re-decide; owner-gated setup W10), the
  reuse-don't-redo pointer to `docs/DECISIONS.md` (2026-07-07 infra research stays valid), and the
  **Phase R1 research plan** (8 areas A–H → 6 strategy docs, each with a plain-English executive
  summary). **Owner gates ANSWERED same day: (1) research = FULL deep-dive (agent fleet authorized);
  (2) pilot gym = YES — the owner has one → design partner + first pilot; (3) 6-month goal = FREE
  PILOTS FIRST (learning-optimized roadmap, billing later).** R1 research launched (9 area
  researchers → adversarial fact-check of load-bearing claims → completeness critic).

- 2026-07-22: **R1 RESEARCH COMPLETE + `docs/overhaul/VISION.md` written — AWAITING OWNER APPROVAL.**
  37 agents / 9 areas / 51 fact-checks / 2.2M tokens. **Verdicts: 12 CONFIRMED · 35 CORRECTED · 4
  REFUTED** — the fact-check layer paid for itself. Raw record preserved in
  `docs/overhaul/research/` (area summaries · findings · verdicts · completeness-critic JSON).
  ⚠ **Ops note: the first run HUNG** — the india-market agent died mid-flight at 11:07 and the
  pipeline waited on it ~4h; caught by checking file mtimes (a progress list alone looked healthy).
  Fixed via TaskStop + `resumeFromRunId` (32 cached agents replayed free, only 5 ran live).
  **LESSON: for long workflows, verify liveness by file mtime, not by counting completed agents.**
  - **What the research killed/changed (detail in VISION.md §1):** (1) **member-paid AI is out** —
    RevenueCat 2026 median H&F download→paid is 2.9%, AND every AI *upsold* on top of a paid product
    drew revolt (Garmin Connect+, Strava) while every *bundled* one earned goodwill (Whoop, EGYM) →
    AI becomes an **owner-paid** line; (2) **payments-as-revenue dropped** — not for the reason first
    researched (the "0.1% India cap" was REFUTED — it was a hypothetical in Razorpay partner docs)
    but because Indian gyms already collect by **direct UPI QR at zero cost**; (3) **billing inverted**
    — Indian gyms sell **annual lump sums at 20–30% discount**, so the CRM's job is renewal-chasing +
    part-payment/dues + cash-vs-UPI reconciliation, NOT a dunning engine; (4) **the member-app wedge
    was REFUTED as stated** — Wodify Client is 4.9/5 on 16K ratings with PRs/leaderboards, PushPress
    ships Train, Virtuagym/Exercise.com unify natively → wedge survives only vs **value-gym +
    India-local** tooling; (5) **WhatsApp reminders reframed** — generic prompts have trivial effect,
    nudge effects decay (8% of 53 megastudy arms persisted), and naive at-risk outreach **increased**
    churn in a field experiment (10% vs 6%); (6) **PT sizing corrected** 14–20% → **~10% median**
    (IHRSA) → demoted to Phase 2; (7) ⭐**Daxko (US, PE-backed) acquired FitnessForce on 2026-06-23**
    — India's leader, 1,000+ gyms — explicitly for its UPI/GST/WhatsApp/biometric local rails. The
    "India-localized rails nobody has" differentiator was bought five weeks ago; (8) **GST on gym
    services fell to 5% WITHOUT ITC (2025-09-22)** → our SaaS fee is no longer creditable for gyms.
  - **VISION.md's co-founder challenge (the core call):** building a full CRM points the only
    founder's time at the most commoditised/lowest-ARPU/hardest-to-support layer while giving away
    the one rare asset. **Recommendation = be the gym's MEMBER-FACING product, not its back office**:
    member app (built) + engagement-depth attendance signal + renewal/dues ledger + a daily
    "talk to these members" list driven by days-since-last-visit (the only churn signal with
    peer-reviewed support, AUC 0.86) + WhatsApp. **~8 features, not the brief's ~40**; explicit NO to
    POS/inventory/access-control/payroll/multi-branch/class-booking-first/white-label.
  - **Business model:** single line = **owner-paid flat INR SaaS, published price** (Pilot free →
    Core ₹1,499 ≤200 members → Growth ₹2,999 → AI add-on ₹999–1,999, owner-paid). **Honest ceiling
    stated for the owner: ₹1–4 Cr/yr at multi-year heroic execution, India-only** (500 gyms ≈ the
    18-yr category leader's size). Export door kept open (Zenoti/FitBudd/FitnessForce all monetised
    OUTSIDE India; Western gyms pay ~10x) → **keep currency/language/tax/payment rails pluggable**.
  - **Named kill-risks:** solo-founder support load (the #1 documented reason owners leave this
    category; gyms run 5am–10pm multilingual) · Daxko moving first · unchecked regulatory walls (RBI
    PA rules, DPDP on biometric data, TRAI DLT, 2025 WhatsApp price change may break the message
    unit-economics) · **cost-to-serve never modelled** (AI inference + WhatsApp + infra + support vs
    ₹1,499) · biometric integration may be impossible from a browser (ESSL/ZKTeco = Windows/on-prem).
  - ⭐**NEXT = PRIMARY RESEARCH, NOT CODE.** The critic's sharpest hit: zero primary research —
    9 desk-research areas over Western sources while a live design-partner gym sits unobserved.
    `docs/overhaul/FIELDWORK.md` written (watch-don't-ask kit; owner runs ~1 week incl. a month-end
    and a 6–9am peak) to settle **D1 phone-first vs computer-first** (desk research contradicted
    itself; wrong answer = months wasted) · **D2 the real daily mess** (cash/UPI reconciliation was
    ASSUMED, never observed) · **D3 will members install the app** (the whole wedge) · **D4 real
    willingness to pay**. Highest-value artifact = a copy of the gym's actual register/Excel = the
    true data model. **Remaining brief deliverables (MVP def, architecture, DB, API, UI/design
    system, migration, sprints) are deliberately NOT written yet — writing them pre-fieldwork would
    be fiction.**
  - ✅ **VISION.md APPROVED by owner same day. Three decisions LOCKED (recorded in VISION.md header):
    (1) MARKET = India-first with the export door kept open** → currency/language/tax/payment rails
    must stay pluggable; no India-specific assumptions baked into the core. **(2) SCOPE = NARROW** —
    the §3 recommendation adopted: ~8 features, explicit NO to POS/inventory/access-control/payroll/
    multi-branch/class-booking-first/white-label/campaign-builders/lead-scoring/waivers. **(3)
    FIELDWORK FIRST** — owner runs `FIELDWORK.md` at the design-partner gym within ~1–2 weeks; **no
    platform code until those notes return.** ▶ **NEXT = await fieldwork answers (D1 phone-vs-computer
    · D2 real daily mess · D3 will members install · D4 willingness to pay) → then MVP-ROADMAP.md +
    ARCHITECTURE.md.** No-regret work available meanwhile (owner's call): **W3 test lane** (still zero
    tests; also the prerequisite for the W2 frozen-file unfreeze) and **W1 real onboarding** (a member
    invited by their real gym must never see the fake "Arjun" seed — disqualifying under any version
    of the plan).

- 2026-07-22: **Owner said "start building" → OVERHAUL GROUNDWORK track begins (no-regret, fieldwork-
  independent). Recommended order LOCKED: O1 test lane FIRST, then O2 real onboarding.** Rationale:
  tests are the safety net that makes O2 (which touches the seed path) and the later W2 frozen-file
  unfreeze safe; the v0.18.0 perf pass already built a differential parity harness (5,289 comparisons)
  = a ready-made first test. **▶ NEXT CHAT = Phase O1** (see the kickoff handoff). Platform code still
  gated on fieldwork; O1/O2 are pure app-quality work valid under every plan.
  - **O1 scope (test lane + CI gate, W3 + assessment #10):** stand up **vitest** in `apps/mobile`
    (pure-TS, no native/RN render — extract/import pure fns only); cover the historically-buggy pure
    logic first: `tracker/services/{plateMath,warmupMath,history.getWeekStreak,exerciseAnalytics,
    coachNote.buildSessionNote}`, `tracker/services/hevyImport` classifiers (parseHevyDate UTC-basis,
    classifyMuscle, classifyEquipment, inferDayType), `ai/grounding.checkGrounding`, `engine/*`
    (epleyE1rm, computeOverloadTarget, roundToIncrement); port the perf-pass parity harness as the
    first DB-logic test if feasible. Add a `test` job to `.github/workflows/release-apk.yml` gated
    BEFORE the Gradle build (typecheck already runs there). **Frozen files stay read-only — tests
    IMPORT them, never edit them** (testing frozen pure fns is explicitly allowed and desirable).
    NOT in scope: RN component/render tests, unfreezing anything, any behavior change. Ship = a tagged
    release once green (bump app.json; direct APK link per [[always-direct-apk-link]]).
  - **O2 (next after O1) = W1 real onboarding:** replace the auto-seed-on-first-launch with a real
    empty start + an explicit "Load demo data" for sales; "Reset" must clear to empty, not regenerate
    fake data. Design against the fieldwork if it has landed by then.

- 2026-07-26: **Phase O1 DONE (automated-test lane + CI gate) — 61 tests green, typecheck green, adversarially reviewed (0 correctness defects), frozen-clean. Shipping as v0.19.0.**
  The app had ZERO automated tests (assessment #10 / weakness W3). O1 stands up a **pure-TypeScript
  vitest lane** (no RN render, no native, no emulator) over the historically-buggy CORE LOGIC and
  wires it into CI **before** the Gradle build, so a logic regression can't become a shipped APK.
  This is the safety net that makes O2 (touches the seed path) and the later W2 frozen-file unfreeze
  safe.
  - **Harness (new, no source touched):** `apps/mobile/vitest.config.ts` (node env, `@/`→`src`
    alias, `define __DEV__`) + `apps/mobile/test/stubs/native.ts` (a throwing Proxy). The pure fns
    under test are the REAL implementations, but their MODULES transitively import native packages
    (`@/db`→expo-sqlite; `@/lib/keys`→expo-secure-store; `@/lib/uuid`→**expo-crypto→react-native**;
    stores→async-storage). Those five are aliased to the stub so a service file can be imported to
    reach its pure exports; a stub is only ever imported, never CALLED (any call throws loudly). The
    `react-native` alias also dodges its Flow-syntax `index.js` that the bundler can't parse.
  - **Tests (`apps/mobile/test/**`, 61 across 9 files):** `engine/overload` (Epley, roundToIncrement
    float-noise + inc≤0 passthrough, all overload branches: start/increase/deload/hold-at-floor/
    plateau-deload/plateau-chase/default), `engine/strength` (benchmark match, 1.2 cap, **reuse guard
    via "Overhead Row" matching two benchmarks**, score 0 paths), `plateMath` (exact/closest/at-bar/
    custom set/concrete greedy pick), `warmupMath` (ramp, ≥work-weight drop, light-lift dedup, **2.5
    fallback pinned by a value only reachable at inc=2.5**), `exerciseAnalytics` (warm-up/zero skip,
    chrono order, xRM cap), `coachNote.buildSessionNote` (weight-PR>e1RM-PR>volume±5%>first-time),
    `hevyImport` classifiers (**parseHevyDate UTC-basis** = the tz-idempotency fix, muscle-collision
    order, equipment suffix+name fallback, dayType priority), `history.getWeekStreak` (mocked
    `getSessionsBetween` + frozen clock: in-progress week doesn't break, gap breaks, multi-session
    week counts once, restDays), `ai/grounding` (ungrounded flag, single-digit ignore, dedup).
  - **Two latent quirks FOUND + PINNED (not fixed — O1 is tests-only):** (1) `classifyEquipment('Dips')`
    → `'other'` because the calisthenics rule matches only the singular `\bdip\b` (Hevy names it the
    plural "Dips") — a real misclassification, candidate fix for a later phase; (2) `checkGrounding`
    treats a number that is a SUBSTRING of a source number as grounded (`corpus.includes(n)`) — lenient
    by design (never blocks a reply), pinned so a future tightening is a conscious change. Also caught
    **my own** arithmetic error while writing (deload FLOORS to the increment: 80→70, not 72.5).
  - **CI gate:** `.github/workflows/release-apk.yml` — new "Unit tests (mobile)" step (`npm test`,
    working-dir `apps/mobile`) mirroring the existing Typecheck step, placed AFTER typecheck and
    BEFORE the ~10-min Gradle build (same job = sequential gating: tests fail → job fails → no APK/AAB).
    (Used a step, not a separate `needs:` job, to mirror typecheck 1:1 and avoid a second `npm ci`.)
  - **Adversarial review (1 focused agent, read-only, no install):** **0 correctness defects — every
    expected value re-derived by hand matched the source; no coincidental greens.** Frozen files
    git-confirmed untouched; functions under test confirmed REAL (not stubbed). 3 MED "weak/tautological
    test" findings TIGHTENED (plate symmetry→concrete plates; strength reuse guard now actually
    exercised; warm-up 2.5 fallback now discriminating) + LOW comment/coverage fixes + the two quirk
    pins above added. Re-ran green.
  - **Parity harness (v0.18.0 perf pass) DEFERRED (as flagged in the O1 plan):** it used Node's
    experimental `node:sqlite`, unavailable on CI's Node 20; porting it needs a new SQLite devDep and
    covers query-plumbing, not the buggy-core. The e1RM SQL it guarded is pinned indirectly by the
    `epleyE1rm` unit tests. Clean follow-up if the DB layer needs coverage.
  - **Verify:** `npx vitest run` → 61/61 pass; `npm run typecheck` exit 0 (test files + config now in
    the `**/*.ts` include). Only new files + `package.json` (test script + `vitest` devDep) + lockfile
    + the CI edit changed; **no frozen file / schema / existing signature touched; no behavior change.**
    **NEXT = Phase O2 (W1 real onboarding):** replace the fake-"Arjun" auto-seed with a real empty
    start + an explicit "Load demo data" for sales; "Reset" must clear to empty, not regenerate fake data.

- 2026-07-26: **Phase O2 DONE (W1 real onboarding) — 142 tests green (61 O1 + 81 new), typecheck
  green, adversarially reviewed (2 HIGH + 5 MED + 6 LOW found; all HIGH/MED fixed), frozen-clean.
  Shipping as v0.20.0.**
  The app auto-seeded a fake "Arjun Mehra" 13-week history on FIRST LAUNCH, and Settings → "Reset
  demo data" wiped everything and **regenerated** it. Under the B2B2C pivot a member handed the app
  by their real gym would see someone else's numbers — weakness **W1**, "disqualifying". O2 replaces
  that with a real empty start, an explicit demo action for sales, and an erase that clears to EMPTY.
  Fieldwork had NOT landed (FIELDWORK.md is still the blank kit), so this was built
  fieldwork-independent as planned.
  - **Boot gate (the load-bearing decision):** `hasMemberProfile()` — *is there a row in
    `user_profile`* — is the ONLY onboarding signal. Not a flag, because every pre-O2 install
    (incl. the owner's phone with 487 imported Hevy workouts) already has a profile and must
    upgrade straight into the app. `app/_layout.tsx` no longer calls `ensureSeeded()`; it renders
    `<WelcomeScreen>` **instead of** the `<Stack>` when there is no profile (not a route push — so
    the tabs never mount over an empty DB and an erase returns there with no restart/nav race).
  - **Owner decision (AskUserQuestion 2026-07-26): welcome captures NAME + MOBILE NUMBER.** The
    owner asked for SMS OTP + "one install per number". Pushed back in chat and he agreed to
    collect-now-verify-later: an OTP proves phone ownership, **not gym membership** (only the gym's
    roster does that); it needs a backend + provider + **TRAI DLT** registration + per-message cost
    (VISION §6 risk 4) before fieldwork D3 has told us members will even install; and it would break
    the offline-first first launch. The number is stored locally as the identity the gym roster will
    verify against when the platform track opens. Recommended replacement for OTP when we get there:
    **gym approves / roster match** (₹0, proves more). Also locked: erase = fresh-install semantics;
    "Load demo data" appears on BOTH the welcome screen and Settings.
  - **New (`src/onboarding/*`):** `form.ts` (PURE — name/phone validation, E.164 normalisation,
    optional age/height/weight parsing, `computeTargets` by goal × body weight), `db/memberSchema.ts`
    (**additive** `ALTER TABLE user_profile ADD COLUMN phone TEXT`, PRAGMA-guarded + meta-versioned,
    exact `initTrackerSchema` pattern — `schema.ts` never edited), `db/catalog.ts` (inserts the
    ~40-movement catalog, imported read-only from `db/seed/exercises`), `db/dataActions.ts` (the
    three lifecycle actions + `WIPE_TABLES_IN_ORDER` / `OWNED_META_KEYS`), `store/onboardingStore.ts`,
    `components/{WelcomeScreen,BootErrorScreen}.tsx`. Plus `components/settings/DataCard.tsx` and
    `components/dashboard/FirstRunCard.tsx`.
  - **The three flows.** *Empty start*: ONE exclusive tx writes exactly 1 profile row + the exercise
    catalog + (only if given) 1 body-weight row — **zero** session/set/PR/meal/chat/plan rows.
    *Load demo*: erase → flag → the EXISTING generator via `forceReseed()` (seed files untouched
    beyond comments). *Erase*: one tx clears all 11 domain tables + `sync_outbox` child-first, and
    deletes **only** `seeded`/`demo_data`/`activeWorkoutDraft` from `meta` — the blanket `DELETE FROM
    meta` the old reset did would have taken `cloud_client_version` with it, and resetting that
    monotonic counter makes every later push look STALE to the server (owner dashboard frozen on
    pre-erase numbers). Gym link + Drive settings therefore survive an erase by design.
  - **Also:** `ensureSeeded()` **deleted** (dead after the boot change; leaving it exported invited
    someone to re-wire auto-seeding). Optional-field honesty: `ai/system.ts` omits unknown age/height
    /gym from the prompt instead of telling the model "0 y/o, 0 cm"; `GymCard`/`coach.tsx` handle an
    empty gym name. `snapshot.ts` adds `phone` to the user_profile column list (lossless Drive
    backup; old envelopes restore it NULL — same precedent as the 5b/5c columns, no SCHEMA_VERSION
    bump). Phone is editable in Settings → Your profile.
  - **Adversarial review (1 deep agent, read-only) — 13 findings; every HIGH and MED fixed:**
    **H1 (the dangerous one)** `boot()` mapped ANY read failure to `status:'welcome'`, and
    `completeOnboarding` wiped unconditionally → one transient SQLITE_BUSY on the owner's phone
    would have offered a first-run screen over 487 workouts and destroyed them on "Start training".
    Fixed twice over: a read failure now lands on a new **BootErrorScreen** (retry), and
    `completeOnboarding` re-verifies **inside** the transaction (`ExistingDataError` if any profile
    or session exists, caller recovers by re-booting into the app). **H2** a real Indian mobile in
    the `91xxxxxxxx` series was mangled by the duplicate-country-code strip → that member could
    never finish onboarding; `normalizePhone` now tries ordered candidates and keeps the number
    as-typed when it is already valid. **M1** an `initMemberSchema` failure froze the app on a blank
    splash (boot was inside the try) → init failures now fall through to the retry screen.
    **M2** a cache-reset failure after a COMMITTED erase reported "could not erase" over an emptied
    DB → best-effort. **M3** loading the demo on a gym-linked phone pushed Arjun's numbers to the
    owner dashboard under the member's real name → `maybeSync()` now returns early while
    `demo_data` is set. **M4** the demo flag was written AFTER the seed (kill in between = unlabelled
    fake data) → flagged first. **M5** a Drive restore / Hevy import left the demo badge over real
    data → `clearDemoFlag()` called from both. LOW fixed: blank phone no longer blocks unrelated
    profile saves; erase navigates Home before unmounting the navigator; the demo alert re-checks
    `busy`; optional-number parsing rejects `0x20`/`1e2` and accepts a decimal comma.
    **Lenses CLEAN:** transactions/nesting (no `getDb()` inside an exclusive tx — the documented
    deadlock), FK wipe order (verified against every `REFERENCES` clause), empty-DB crashes across
    every screen, double-tap re-entry, the additive phone column, and **frozen-file compliance
    (git-verified: `src/engine`, `src/components/{ui,charts}`, `schema.ts`, `src/db/repos`,
    `src/services` all untouched; no exported signature changed).**
  - **Tests (`test/onboarding/**`, 81 new):** the W1 promise asserted directly (empty start writes
    NOTHING to the 8 history tables), the guard against wiping a populated DB, wipe order vs a
    hand-built FK map, `meta` survivors, demo flag before-seed + cleared-by-erase, boot never
    falling back to 'welcome' on a read error, committed-erase-survives-cache-failure, the
    `91xxxxxxxx` regression, and `computeTargets` pinned to hand-derived numbers (incl. both
    clamps). Review also flagged 6 weak/tautological assertions from my first pass — all replaced
    with pinned values or real state checks; the erase DELETE list is now spelled out rather than
    derived from the constant it tests.
  - **Deliberately deferred (noted, not bugs):** SMS/OTP + roster verification (platform track);
    "Restore from Drive" on the welcome screen (the Drive card is gated on an unset
    `googleWebClientId`, so it would be dead UI today) — a reinstalling member must onboard first,
    then Settings → Backup; onboarding hardcodes `unit_system:'metric'`/`language:'en'` (app is
    kg-only, the UI reads `settingsStore`); `discard()` re-creates `activeWorkoutDraft=''` in meta
    after an erase (falsy → no restore).

- 2026-07-26: **Phase W4 DONE (edit a logged workout) — 199 tests green (142 + 57 new across 4
  files), typecheck green, adversarially reviewed (1 HIGH + 5 MED + 6 LOW; all HIGH/MED fixed),
  frozen-clean. Shipping as v0.21.0.**
  A finished workout was immutable (weakness **W4** / assessment #12): a wrong weight or a forgotten
  exercise could only be fixed by deleting the whole session and re-logging it. Owner picked the
  full scope (AskUserQuestion 2026-07-26): sets, exercises, date, day type and notes.
  - **Design:** no second editor. History → a session → **Edit** loads it back into the EXISTING
    logging screen (`app/session/active.tsx`) via the same draft store, so a correction gets the
    real set rows, PREVIOUS column, plate calculator, warm-up ramp, RPE, set types and supersets
    instead of a weaker parallel UI. "Finish workout" becomes "Save changes"; the Workout tab and
    the discard copy are edit-aware; `finish()` hard-refuses while `editingSessionId` is set so an
    edit can never create a duplicate session.
  - **New:** `services/draftSets.ts` (PURE — `isCommittable`/`draftToRichSets`/`hasWorkingSet`,
    extracted verbatim from `finish()` so both write paths share ONE definition of what gets
    logged), `services/editDraft.ts` (PURE — `buildEditDraft` rebuilds the draft from
    `SessionDetail` + `getSessionSetMeta` incl. 5b/5c metadata; `previousExcludingSession`;
    `uneditableReason`), `services/sessionTiming.ts` (PURE — the date move),
    `db/sessionEdit.ts` (`saveSessionEdits`), `components/EditSessionHeader.tsx` (±1-day stepper,
    day-type chips, notes — a real date picker would mean a new native module).
  - **The save:** sets are REPLACED wholesale (ids are internal and `addSets` renumbers anyway), in
    ONE non-exclusive transaction on the shared connection so the frozen repos join it: UPDATE the
    session → DELETE its `personal_records` → DELETE its `set_entries` → `addSetsWithMeta` (frozen
    `addSets` = set numbering + PR detection). Session-first ordering matters: `checkAndRecordPrs`
    reads `started_at` back off the row. Then, OUTSIDE the transaction, the pre-existing
    `reconcilePrsForExercises` runs for every exercise the edit touched **or removed** — a lowered
    lift must be able to promote a later, smaller one that never earned its own row.
  - **Adversarial review (1 deep agent, read-only) — 12 findings; all HIGH/MED fixed:**
    **H1 (would have corrupted the owner's own history):** the date shift was measured from the
    LOCAL calendar day of `started_at`, but the Hevy import stores `started_at`/`date_iso` on a UTC
    basis (deliberately — that's the tz-idempotency fix from v0.6.1). On an IST device every
    imported evening session's local day is one AHEAD of its stored day, so a save that changed
    NOTHING would have moved it 24 h earlier — reordering history, PREVIOUS and PR comparisons, and
    breaking Hevy Merge idempotency (`startedAt`-keyed) so a re-import would duplicate it. Fixed by
    keeping the session's stored `date_iso` (`editOriginalDateISO`, persisted in the draft) and
    measuring the move from that; pinned by a regression test in `sessionTiming.test.ts`.
    **M2** two cards of the same exercise collapse into one on load (`getSessionDetail` groups by
    exercise id), so saving would silently destroy the second block's note/superset → `uneditableReason`
    now refuses those sessions with a named reason. **M3** PREVIOUS used "newest session that isn't
    this one", so editing an OLD workout quoted the most recent one — and ticking a blank set
    auto-fills from PREVIOUS, writing future numbers into the past; now filtered to sessions
    strictly before the edited day (the test that blessed the old behaviour was replaced).
    **M4** a post-commit failure (reconcile / draft clear / dashboard refresh) told the member "the
    workout is unchanged" over a workout that WAS changed → `saveSessionEdits` returns
    `{reconciled}` instead of throwing, and the screen reports a records lag, not a failure.
    **M5** deleting the session elsewhere left an editor that could only ever fail → `SessionGoneError`
    is caught, the draft dropped, and the member routed to History. **M6** moving a workout onto
    today could put `started_at` in the FUTURE, hiding it from its own PR comparison and handing out
    a fake PR → clamped to now. LOW fixed: `discard()`/`saveEdits` now clear every edit field;
    one shared re-entry ref for Edit/Repeat; `canFinish` now calls the shared `hasWorkingSet` so the
    button can't enable on a set the save would drop; the date is clamped in the store as well as
    the header; the disabled "next day" chevron is inert rather than greyed-but-tappable.
    **Lenses CLEAN:** transactions (the exclusive-vs-shared choice verified against the frozen call
    chain), DST/midnight-crossing, the empty-save path, set-level round trip, nav/props/icons, and
    frozen-file compliance (git-verified). The reviewer also confirmed the DISPLAYED best PR stays
    correct in all six edit shapes it constructed — only record *attribution* can drift, same as the
    pre-existing delete path.
  - **Tests (57 new across 4 files):** the full open→save round trip writes byte-identical rows
    (incl. warm-ups, RPE, drop/failure, notes, supersets); a no-op save moves nothing even when
    `date_iso` disagrees with the timestamp's local day (the H1 regression); the future-clamp; the
    midnight-crossing shift; the merge guard; reconcile covering removed exercises; a reconcile
    failure not failing the save.
  - **Known limits (documented, not bugs):** record *attribution* can drift after a move (the
    displayed best stays right — same property as the existing delete path); a workout with the
    same exercise logged as two separate blocks can't be edited yet; the date stepper is ±1 day at
    a time.

- 2026-07-26: **Phase P1 DONE (gym CRM roster spine) — 183 CRM tests + 199 mobile tests green,
  both typechecks green, production build green, adversarially reviewed (7 HIGH + 18 MED + 13 LOW;
  every HIGH and MED fixed). Web app — no tag, no APK; the mobile app is untouched.**
  **Owner directive 2026-07-26 (AskUserQuestion): stop asking what to build next, self-prioritise
  and keep shipping; and "don't hold the crm on field work…just build one basis online research…a
  crm that does all they need it to do".** That waives `VISION.md` locked decision 3 (the fieldwork
  gate). `FIELDWORK.md` is still the blank kit; the R1 corpus (`docs/overhaul/research/`, 37 agents,
  51 fact-checks) is the evidence base. VISION's NARROW scope decision still governs — nothing on
  its explicit NO list (POS, inventory, door hardware, payroll, multi-branch, white-label) is built.
  Full architecture + phase plan: **`docs/overhaul/CRM-BUILD.md`**. Checklist: `docs/CRM-TEST-CHECKLIST.md`.
  - **The load-bearing schema decision.** `supabase/migrations/0001_init.sql` keys members off
    `auth.users` (`member_summary.member_id references auth.users`), so a member only exists once
    they install the app. A value gym's roster is mostly people who never will. `Member` is now a
    **gym-owned row standing on its own** (keyed gym+phone), with `appUserId` linking to an account
    only if one appears; memberships/payments/visits hang off `Member.id`, never an auth id. Purely
    additive — `member_summary` is untouched and folds back in at P7 as an "app activity" view.
  - **Decisions made without fieldwork** (all recorded in CRM-BUILD.md §"Three decisions"):
    **responsive web, one codebase** (D1 phone-vs-desktop is unanswered; `AppShell` renders a real
    bottom-nav+cards phone app under 861px and a sidebar+tables console above it, not a squashed
    desktop); **integer paise everywhere** (not reversible later without a data migration);
    **a local browser adapter beside the cloud one** (the build machine can't run Postgres — no
    Docker, 5.9 GB RAM — so this is also the only way the CRM could be run or verified at all, plus
    it is the zero-signup sales demo).
  - **New (`apps/dashboard/src/crm/**`, ~4.6k lines):** `logic/{money,dates,membership,members,
    receipts,selling}.ts` (all PURE), `data/{adapter,local,demo}.ts`, `store.tsx`, `CrmApp.tsx`,
    `ui/{kit,AppShell,router,Welcome}` + screens `{Today,Members,MemberDetail,Plans,Settings}` +
    forms `{MemberFormSheet,SellMembershipSheet,CollectPaymentSheet}`. A ~70-line hash router and an
    in-repo UI kit rather than dependencies (hash routing also means the built SPA serves from any
    static host with no rewrite rules — it will sit on a gym's shared PC).
  - **Rules the code enforces** (each is a bug class, not a preference): inclusive `endsOn` (last
    valid day, so renewals are back-to-back with no gap and no double-charged overlap); `addMonths`
    clamps (31 Jan + 1mo = 28 Feb) and renewal chains settle on a stable anniversary; memberships
    **snapshot** plan name + price at sale so a price rise never rewrites an issued receipt; money is
    **append-only** (void with a reason, never edit/delete, and a voided receipt number is consumed
    not reissued); status follows the **coverage chain** not the term running today; the daily chase
    list **forgets** after `WINBACK_WINDOW_DAYS` (45).
  - **Found by using it, before review:** the call list was led by members who lapsed 2 years ago
    (`compareByAttention` sorted expired the same direction as expiring — it now flips direction per
    state, and `needsAttentionToday` windows it); a member who renewed EARLY still read "expiring"
    and stayed on the chase list (`coverageEndsOn` now walks the chain); on a phone the desktop
    sidebar stayed rendered and the page scrolled sideways 42px (`useMediaQuery` listened only to the
    MediaQueryList `change` event, which is not dependable — it now also listens to `resize`).
  - **Adversarial review (1 deep agent, read-only) — 38 findings; all 7 HIGH and all 18 MED fixed:**
    **H1 (the data-destroying one)** a schema-version mismatch threw nothing, so the corrupt-backup
    path never ran and `read()` seeded a fresh gym straight over the real blob — a stale cached
    bundle or a rolled-back deploy would have erased every member, payment and receipt. Now backs up
    and **throws `FutureSchemaError`** rather than replacing data it cannot read. **H2** every
    mutation pushed to the in-memory cache BEFORE `setItem`, so a quota failure left phantom records
    in memory and the retry wrote them twice — rewritten as read-modify-**persist-then-adopt**, with
    `StorageFullError`. **H3** two tabs on a shared front-desk PC clobbered each other and minted
    duplicate receipt numbers — every read now re-reads when storage has moved (residual
    non-atomicity documented; `localStorage` has no compare-and-swap). **H4** the sell sheet
    defaulted a second renewal to a start date INSIDE the renewal already sold (a year sold twice) —
    defaults now come from `coverageEndsOn` via the new PURE `logic/selling.ts`, and `validateSale`
    refuses an overlap outright. **H5** `validateMember` returned `archived:false` unconditionally,
    so editing an archived member's typo silently un-archived them — lifecycle state removed from the
    form's draft type entirely. **H6** archiving a member deleted their dues from the gym's
    money-owed total — totals now run over `allMemberViews`, plus an "Archived" filter. **H7**
    cancelling a membership was one unconfirmed click with no undo — confirm sheet + typed reason +
    `uncancelMembership`. MED highlights: **M4** `recordPayment`/`voidPayment` existed in the adapter
    but nothing in the UI called them, so a part-payer's balance could never be settled (new
    `CollectPaymentSheet`); **M3** the joining-fee guard asked "has a live membership?" instead of
    "has ever paid a fee?", double-charging after a cancellation and skipping it after a fee-free
    plan; **M1** `today` was frozen at mount, so a desk open past midnight stamped everything with
    yesterday; **M7** `MAX_PAISE` was ten times its own docstring (₹10 crore, not ₹1 crore); **M14**
    the modal had no focus trap or focus restore.
  - **Four of my tests could not fail** (the review's sharpest finding, all fixed): the two timezone
    tests passed under the exact bug they guarded because CI runs UTC — `vitest.config.ts` now pins
    **`TZ=Asia/Kolkata`** and the tests assert the naive UTC result explicitly; the "voided receipt"
    test passed rows with no `voided` field at all and was byte-identical to the test above it; the
    "91xxxxxxxx series" test could not fail under either candidate ordering (the strict 10-digit rule
    is what actually protects it — now pinned, with a `+44` case that genuinely exercises ordering);
    and `expect(0.1 + 0.2).not.toBe(0.3)` asserted a property of JavaScript, not of this repo.
    **`test/**` was also never typechecked** (`tsconfig.app.json` includes only `src`) — new
    `tsconfig.test.json` fixes that, and it caught real drift immediately.
  - **CI:** new `.github/workflows/ci.yml` typechecks, tests **and builds** both workspaces on every
    push/PR. `release-apk.yml` only runs on a `v*` tag, and the CRM ships without one — it would
    otherwise have had no gate at all.
  - **Verified in a real browser, not just by tests:** every screen against an empty gym and a bogus
    member id (no errors); the sell → part-pay → renew → collect → cancel round trip; the overlap
    refusal; duplicate-phone refusal naming the existing member; phone layout at 375px (bottom nav,
    cards, zero horizontal overflow, no target under 44px) and desktop at 1280px (sidebar, table).
  - **Deliberately deferred:** no UI-render tests (the lane is Node-only, so `src/crm/ui/**` is
    gated by `tsc` + `vite build` + manual browser checks — the mitigation was extracting form
    decisions into pure `logic/selling.ts`); no `deletePlan` (retire only); receipt numbering is
    derived from the ledger rather than a counter; multi-user safety waits for P7's Postgres adapter.

- 2026-07-26: **Phase P2 DONE (gym CRM money) — 300 CRM tests + 199 mobile tests green, both
  typechecks green, production build green, adversarially reviewed (1 HIGH + 4 MED + 5 LOW, every
  one fixed, plus 5 tests that could not fail). Web app — no tag, no APK; the mobile app is
  untouched.** Architecture + decisions: `docs/overhaul/CRM-BUILD.md` §"P2 — the money decisions".
  Checklist: `docs/CRM-TEST-CHECKLIST.md` §P2.
  - **What the owner gets.** A **Money** section with two views. **Collections** is the cash book:
    pick a period (Today / Last 7 days / This month / Last month / This financial year / Custom) and
    see what came in, split by cash / UPI / card / bank, with every receipt listed under it and a CSV
    export for the accountant. **Dues** is who owes, led by **how long** they have owed it (over 60 /
    31–60 / up to 30 days), with a Collect button on each row. Every receipt number is now a link to
    a **printable receipt** on white paper — letterhead, term dates, joining fee disclosed, amount in
    figures *and* words — with a **GST breakup** when the gym is registered.
  - **New (`apps/dashboard/src/crm/**`, ~2.0k lines):** `logic/{gst,words,collections,csv,receiptDoc,
    payments}.ts` (all PURE), `ui/screens/{Money,Receipt}.tsx`, `ui/forms/VoidPaymentSheet.tsx`,
    `ui/download.ts`, print styles in `src/index.css`. Routes `#/money`, `#/money/dues`,
    `#/receipts/:paymentId`.
  - **The load-bearing money decision: GST is INCLUSIVE.** An Indian value gym quotes "₹1,500 a
    month" and takes ₹1,500. Adding 5% on top would print a receipt claiming the gym collected
    ₹1,575 — a wrong number on a document that leaves the building. So the tax is back-calculated
    *out* of the amount received: taxable is rounded once and the tax is the remainder (never rounded
    independently), so the two always add back to the paisa; CGST is floored and SGST takes what is
    left, so an odd paisa lands somewhere rather than vanishing. The consequence that matters most is
    what this does NOT touch: prices, part-payments and dues stay the gross the member pays, so
    nothing about GST can move a balance.
  - **Rules the code enforces** (each a bug class): the **rate follows the payment date** (18% before
    22 Sep 2025, 5% after — 56th GST Council, from the R1 corpus), pinned by a test on 21/22/23 Sep;
    **no valid GSTIN, no tax lines**, with the mod-36 check digit verified because a transposed digit
    printed on a year of receipts is something the gym hears about from its accountant; **reports and
    rows reconcile** — every filter narrows the totals *and* the list together; **voided money is
    reported, never netted off**; **dues age from the term start**, and a term not yet started is a
    **sale, not a debt**, so the owner never chases someone who is not late; ageing runs over
    **archived members too** — archiving is not forgiveness.
  - **Found by using it, before review:** the CSV export corrupted **every mobile number** —
    the formula-injection guard correctly fired on the leading `+` and wrote `'+91 …`; the guard
    stayed strict and `phoneForExport` bends around it instead. And several tap targets on the new
    phone cards were 19–22px against the kit's 44px floor; measuring properly also caught **two
    pre-existing P1 misses on the Today screen** (an 18px "See all", 36px member rows), fixed here.
  - **Adversarial review (1 deep agent, read-only) — 10 findings, all fixed:**
    **H1 (the one that would have left the building):** the receipt read the gym's GSTIN **live**, so
    a gym that registered for GST in August would, on reprinting a June receipt, hand the member a
    tax document asserting tax had been collected on a supply where none was — and the reverse when a
    typo'd GSTIN was corrected. This broke the codebase's own "snapshots, not references" rule; the
    *rate* followed the payment date correctly but the *registration status* followed nothing.
    `Payment.gstinAtSale` now snapshots the GSTIN at the moment the receipt is issued (absent ⇒ fall
    back to the gym, which is the old behaviour and no worse). **M2** an unpadded financial year meant
    a mistyped date (`0002-01-01`) produced receipt `1-02/0001`, which `parseReceiptNo` could not read
    back — so the **next receipt reused the same number**, the exact duplicate the file exists to
    prevent; `financialYear` now pads, and the adapter refuses a date that is unreal or outside
    2000–2100 (`InvalidDateError`) rather than trusting the form. **M3** the Dues CSV exported all 42
    dues from a list filtered to 5, and said so in the toast. **M4** the Money toast had no timer, so
    "Receipt voided" pinned itself over the content for the rest of the session. **M5**
    `phoneForExport` fixed `+91` but handed Excel a bare 12-digit integer for every foreign member —
    `+971501234567` rendered as `9.71501E+11`; it now splits on the dial code so every number
    contains a space and stays text. LOW fixed: a cleared date field surfaced the raw
    "Not a YYYY-MM-DD date:" to the front desk; "Total owed" ignored the age filter above a filtered
    list; the void sheet promised the money would go back on the member's dues even for a **cancelled**
    term, where it does not; the Money badge counted unpaid *terms* while the list it opens shows
    *people*; and the receipt's Amount column stacked the gross above the taxable+CGST+SGST, so
    reading down it gave ₹3,000 against a ₹1,500 total (the breakup now sits in its own labelled block
    below the total).
    **Lenses CLEAN:** the GST arithmetic across 0 / 1 paisa / MAX_PAISE / negatives; that voiding
    restores dues on all six surfaces that show them; `collectionSummary` conserving money between
    the total and the method split (including an unrecognised method, which gets its own row rather
    than being dropped); date arithmetic across year boundaries and short Februaries; double-click;
    the CSV injection guard; React deps, leaks and the focus trap; receipt numbering under the
    two-tab race.
  - **Five tests that could not fail** (found by the review's sharpest lens, all replaced):
    a "the document is reproducible" test asserting `buildReceiptDoc(base)` equals itself — a property
    of pure functions in JavaScript that holds for *any* implementation, and it advertised precisely
    the invariant H1 had broken; a CSV `startsWith('"')` assertion strictly implied by the
    exact-equality test above it; a GST test comparing the implementation against its own constants
    (passes for any cutover date); a `bucketFor(-7)` duplicating the `-1` branch four lines up; and a
    `phoneForExport` case fed an input `normalizePhone` cannot produce, while the reachable case was
    the one actually broken. Each was replaced with a test that exercises the real invariant.
  - **Verified in a real browser, not just by tests:** the full void → dues → collect cycle (voiding
    2026-27/0070 put ₹1,370 back on the member's page, in Dues and on the badge; re-collecting issued
    2026-27/**0071**, not a reuse, with zero duplicate numbers across 202 payments); registering for
    GST leaving an existing receipt **byte-identical**, while the next receipt carries the snapshot
    and the tax block; both CSV exports opened and read; filtering Dues dropping Total owed from
    ₹1.4L to ₹6.5k in step with its 2 rows and its 2-line export; all three bad-date messages; an
    empty gym and a bogus receipt id on every route with no console errors; and 375px across all six
    routes with **zero targets under 44px and zero horizontal overflow**.
  - **Deliberately deferred:** this is a **payment receipt, not a tax invoice** — a full invoice needs
    its own sequential series and B2B recipient details, which is P6's job, so the heading says what
    it is; dues age from the term start (a gym that invoices separately would want an invoice date,
    which does not exist in this model); still no UI-render tests (the Node-only lane gates
    `src/crm/ui/**` by `tsc` + `vite build` + browser checks).

- 2026-07-26: **Phase P3 DONE (gym CRM attendance + the daily at-risk list) — 403 CRM tests + 199
  mobile tests green, both typechecks green, production build green, 69/69 mutations killed across
  two harnesses, adversarially reviewed (3 HIGH + 5 MED + 7 LOW; every HIGH and MED fixed).
  Web app — no tag, no APK; the mobile app is untouched.** Architecture + decisions:
  `docs/overhaul/CRM-BUILD.md` §"P3 — the attendance decisions". Checklist:
  `docs/CRM-TEST-CHECKLIST.md` §P3.
  - **What the owner gets.** A **Visits** section with two views. **Register** is the front desk:
    type three letters of a name or the last four digits of a mobile, tap, done — the box clears
    itself for the next person, the day's list builds underneath with real clock times, and every
    row has an **Undo** (a mis-tapped name was previously impossible to take back; check-in had no
    delete path at all). It shows an expired plan or an unpaid balance before you wave somebody
    through, and blocks neither — deciding who trains is the owner's call, not the software's.
    Yesterday and any past day can be caught up when the desk PC was down. **At risk** is the daily
    action list: paying members who have stopped coming, each with how long they have been away
    *and their own usual gap*. Plus check-ins per day over 30 days and the gym's peak hour —
    `checkedInAt` had been recorded since P1 and nothing had ever read it.
  - **The load-bearing decision: absence is measured PER MEMBER, not against one threshold.**
    Days-without-attendance is the only churn signal with peer-reviewed multi-country support
    (35–54% of feature importance in a deployed dropout model over 5,209 members, AUC 0.86 — R1
    findings 116/164/166). But a single "flag at 14 days" rule is wrong in both directions at once:
    a four-times-a-week member absent eight days has already broken their habit, while a Sunday-only
    member at eight days is exactly on schedule. Each member is judged against the median gap
    between their own last several visits, with a fixed fallback only for somebody too new to have
    a rhythm, and a floor so nobody is chased sooner than ten days.
  - **The rhythm is sampled from their LAST VISITS, not from a window ending today** — caught while
    writing the tests, and the whole feature turns on it. A fortnightly member needs four visits
    spanning six weeks to have a measurable rhythm, so an eight-week window anchored on today holds
    that history for at most a fortnight of absence. Measured that way the personal baseline
    evaporates on the very day the member starts drifting, dropping them onto the generic threshold
    — flagging somebody one day late, which is precisely the failure the baseline exists to prevent.
  - **Rules the code enforces** (each a bug class): the list says **nothing at all** until the gym
    has used the register on 5 separate days (see H1 below); it holds only members whose cover runs
    **beyond the renewals window**, so nobody is on this list and the chase list at once;
    **archived members are excluded**, the opposite of the dues rule and deliberately so (archiving
    does not forgive a debt, but you do not phone somebody you have archived about their workouts);
    nobody is flagged before they have had **a covered week** in which they could have come, or if
    they trained **today or yesterday**; **a visit dated in the future is refused**
    (`FutureVisitError`) while back-dating is allowed, because a desk that was down still has to be
    caught up and attendance is what the whole list is computed from; check-in now takes the same
    `requireDay` guard as the money paths.
  - **The copy is a design constraint, and a test enforces it.** A randomised field experiment found
    proactive retention outreach *raised* churn — 10% against 6% for untouched controls, because
    risk and responsiveness are different things (R1 finding 173). The rule taken from it: talk to
    an at-risk member about their **training**, never about their membership. Every generated reason
    string is asserted against `/renew|membership|expir|pay|due|₹/i`.
  - **New (`apps/dashboard/src/crm/**`, ~1.5k lines):** `logic/attendance.ts` (PURE — profiles,
    personal-baseline rhythm, risk bands, register, trend, peak-hour histogram),
    `ui/screens/Attendance.tsx`; `logic/dates.ts` gains `hourOfEpoch`; the adapter gains
    `undoCheckIn` and a `today` argument on `checkIn`; the kit's `Button` gains `ariaLabel`.
    Routes `#/attendance`, `#/attendance/risk`.
  - **Mutation-tested before being trusted:** 69 mutations across two harnesses broke each new
    function in turn (UTC instead of local hours, unmerged overlapping terms, off-by-one band
    boundaries, undo filtered on one key instead of two, the register gate, the expiring handover)
    and confirmed the test named after it fails. All 69 killed. The first pass had **four
    survivors**, each resolved honestly: two were tests that could not discriminate, and two were
    **guards that turned out to be provably dead code** — clipping every term to the window already
    handles a backwards range, and only in-range days are ever read out of the daily-counts map — so
    the dead lines were deleted rather than given tests that pretend to cover them.
  - **Found by using it, not by tests:** a member three weeks in with exactly one visit was flagged
    **on the day that visit happened** — the card read "Only 1 visit since joining 22 days ago"
    above "last in: today", two true facts making one absurd suggestion, since they were in the
    building. The **"Another day" chip was completely dead** — the chip state was derived back out
    of the date, so clicking it changed nothing and the date field it reveals was unreachable; and
    fixing that surfaced worse, because a date cleared mid-typing fell back to **today** while the
    banner still said another day, so a check-in would have silently landed on the wrong date (the
    day is now explicitly unusable and the whole write path disappears until it is real). The sixth
    navigation item **overflowed its 62px column** at 375px, bleeding over its neighbour.
  - **Adversarial review (1 deep agent, read-only) — 15 findings; all 3 HIGH and all 5 MED fixed:**
    **H1 (the one that would have greeted every existing gym):** the list had no notion of whether
    the gym uses the register at all. Until this phase check-in was a button buried on a member's
    profile, so a P1/P2 gym has an empty `visits` table — and judged on that, **79 of 83 covered
    members were flagged**, with a red tile telling the owner most of their gym had stopped coming
    on the day the feature arrived. No attendance is an absent signal, not a negative one
    (`isRegisterInUse`, and an empty state that says so instead of claiming everybody is training).
    **H2** the two-lists-must-not-overlap rule excluded only the *expired*; a member whose cover
    ends this week is `expiring`, which the chase list also matches, so "plan about to lapse AND
    stopped coming" — the canonical pre-churn member — landed on both cards with contradictory
    advice one scroll apart. The handover now sits on the same constant the chase list uses, pinned
    by a property test rather than examples. **H3** `RISK_LABEL.ok` rendered as a green **Training**
    pill for members who demonstrably were not: `ok` covers "training", "no plan running" and "too
    new to judge", so a member who lapsed two months ago and never once checked in got a green
    pill above "0 visits in the last 56 days" (`patternSummary`). MED: **M5** `weeklyRate` divided
    every visit in the window by only the *covered* days, reporting a member who trained through a
    lapse and renewed six days ago as training **20 times a week**; **M4** "haven't trained lately"
    was wrong for a third of the list — a new member two visits in has not stopped, they never
    started, so the copy now covers both; **M8** forty identical "Undo" buttons with no accessible
    name, on the only destructive control in the product.
  - **Two of my tests could not fail, and the review found both:** the demo "believable hours" test
    asserted only that the *busiest* hour was between 6 and 21, which survives the exact UTC bug it
    named (the demo peaks at 9pm; read as UTC that shifts to 15:30, still inside the band) — it now
    asserts every visit, since a 6am check-in read as UTC becomes 00:30. And the demo test whose
    comment claimed to guard the chase-list overlap asserted `!member.archived` instead — a
    tautology already covered elsewhere, and the invariant it named was the one actually broken
    (H2). It now checks real disjointness over the whole demo gym.
  - **Verified in a real browser, not just by tests:** the full desk cycle (search → check in →
    "✓ Already in" on a second search → real clock times in the register → undo, with storage moving
    33 → 34 → 33 each time); a back-dated check-in landing on 24 July; a future date and a cleared
    date both removing the write path; **two tabs** checking different members in without either
    clobbering the other (33 → 34 → 35, both present); the H1 case reproduced by emptying `visits`
    on a full 128-member gym, now reading **0** with no badge; the H2 case reconstructed (cover
    ending in 3 days + 30 days absent) appearing on the renewals card **only**; the H3 member now
    reading "No plan running"; 33 Undo buttons with 33 distinct accessible names; and every route at
    375px with **zero targets under 44px, zero horizontal overflow and zero console errors**. Peak
    hour reads "4 pm–5 pm" on the demo gym — a UTC-parsed timestamp would put an Indian gym's rush
    hour near midnight.
  - **Deliberately deferred:** no outcome logging on the at-risk list (whether the owner called, and
    what happened) — the closed loop the research says the whole category is missing, which needs
    P5's staff model to record *who* called; no holdout group to measure the churn delta honestly
    (same dependency); `isRegisterInUse` cannot detect *partial* adoption, where the desk records
    some members and not others; still no UI-render tests, so `src/crm/ui/**` is gated by `tsc` +
    `vite build` + browser checks. LOW findings left open and recorded: shared error state on the
    register means a failed action's banner is cleared by the next successful one.

- 2026-10-05: **Tracker Phase 1 DONE — the live workout screen, Hevy parity, kept calm (v0.22.0).**
  Owner brief: "focus on the workout tracker … match Hevy … UI should not look busy and full of
  options … Do proper QA". Research behind it: `Resources/Hevy-Research-v1.docx` (outside the repo).
  - **Calmer exercise card:** one "more" menu (note · rest timer · warm-up sets · plate calculator ·
    superset · remove) replaces four always-visible buttons; only "Add set" stays. Rest time sits
    beside the muscle tag. Set type by tapping the set number (sheet: normal/warm-up/drop/failure/
    remove) for everyone; "Track RPE" (old `advancedSets` key) now only adds a coloured RPE column.
  - **Rest timer:** per-exercise length (`exercise_prefs`, tracker schema v3), default in Profile,
    no rest before a drop set, supersets rest per round + scroll to the next exercise. Countdown
    lives in `restTimerStore` (survives leaving the screen). `expo-notifications` schedules "Rest is
    over"; a quiet sticky "Workout in progress" card; tapping either reopens the workout (never a
    duplicate screen). Bell + record chime via `expo-audio` (generated wavs, duck the music).
  - **Minimise:** chevron leaves the workout running; a bar above the tabs (hidden on the Workout
    tab, which has its own Resume card). Discard moved to a quiet link under the exercises.
  - **Notes carry forward** from the last workout with that exercise. **Live records** on tick
    (same comparisons as frozen `prRepo`), medal on the row + toast. **"Update routine?"** at finish
    when exercises were added/removed/reordered or set ROWS added/removed (blank planned sets =
    skipped, not re-planned); occurrence-aware for a lift listed twice. **Save as routine** from a
    saved workout's menu. Extra sets show the set above as a grey hint (filled only on tick;
    untick gives it back). Edit mode: month calendar for any past day + editable minutes.
  - **QA:** 231 vitest (32 new; each review fix has a test that fails on the code before it).
    Adversarial review: 9 findings → 8 fixed; 1 confirmed by measurement and left open: on
    Android 14+ without the exact-alarm permission (denied by default) the locked-phone "Rest is
    over" alert is inexact — **~10 s and ~17 s late on a 30 s rest in two emulator runs** (it
    always arrived). Fix needs the owner's call (one-time "allow on-time alerts" system page via a
    small local native module, vs. accept the delay). New **`qa-device.yml`**: x86_64 APK → API 34 emulator → Maestro
    (`apps/mobile/qa/`), sleeps the phone through a 30 s rest and reads `dumpsys notification`,
    uploads screenshots + logcat as `qa-out`. Final emulator run (1286693) passed both parts end to end. Device runs found two real bugs unit tests could not:
    the expiry clean-up dismissed "Rest is over" the instant it posted (fixed + regression test),
    and the routine prompt firing on skipped sets (fixed).
  - **Infra:** Gradle heap 2 → 4 GB (`packageRelease` OOM'd once at 2 GB). `SCHEDULE_EXACT_ALARM`
    + POST_NOTIFICATIONS declared; vector `notification_icon`; `res/raw/keep.xml` keeps the sounds
    through resource shrinking. The member web build cannot run the app (`withExclusiveTransaction
    Async` unsupported on web) — the emulator is the QA path. Lessons: `D:\Brain\Lessons\
    forgeai-device-qa-on-a-cloud-emulator.md`.
  - **Moved / dropped on purpose:** stopwatch for timed holds → Phase 2 (with timed exercise
    types); "previous from the same routine" setting dropped (workouts don't record their routine);
    ticking a set from the lock screen not built (needs custom native code).

- 2026-10-06: **Progression v2 — smarter Target line, goal-based rep ranges (v0.23.0).**
  Owner brief: research progressive overload (done: `Resources/Progressive-Overload-Research-v3.docx`,
  outside the repo), then "Start the new rules fix" (its Phase 1 polish list).
  - **New pure engine `tracker/engine/progression.ts`** drives every Target the member sees: the
    workout screen (`coachTargets.getTargetsForPlanDay`) and the chat reply + `get_todays_workout`
    tool (`getTodaysWorkoutWithTargets` = frozen `getTodaysWorkout()` rotation with its targets
    swapped). Frozen `engine/overload.ts` untouched — still builds the demo history. (Its
    first-time start weight was used for rule R0 in v0.23.0 only; replaced in v0.23.1, below.)
  - Rules (spec §4): main weight = most counted sets (ties heaviest; ramps judged on the top set);
    drop sets ignored; score = reps + min(2, 10 − RPE) for RPE 6–10; step learned from repeated
    workout-to-workout increases, else catalogue; step > 20% of the weight → reps first (max+2, jump
    at max+4, then aim min−2); beginner double step within 10%; 21–41 days off hold, 42+ ≈10%
    lighter; under range twice and not climbing → ≈10% lighter in nearest whole steps; stall needs
    4 workouts and never fires within one rep of the top; unloaded bodyweight → reps to a cap
    (15 pull/dip/row, 25 push, else 20) then "harder version", never kilos.
  - **Target line:** "42.5 kg · aim for 9" / "Bodyweight · aim for 11"; badge only Up / Lighter /
    Start; reason behind a new `info` glyph. Chat card uses the same words; cards saved before v2
    keep their old badge (no `change` key).
  - **Rep ranges for NEW routine rows** from goal × exercise kind (`tracker/engine/repRanges.ts`;
    big = compound barbell + leg press). Saved ranges never change; the demo routine is untouched.
  - **History read** `tracker/db/progressionHistory.ts` adds `rpe` + `set_type` (12 sessions: 4 for
    the rules, the rest to learn the step).
  - **QA:** 274 vitest (43 new). Each defect from the research (drop set blocks increase, pull-up
    told "+2.5 kg", 5 → 7.5 kg dumbbell, cut after three steady workouts, "three weeks" copy, heavy
    top single as working weight) has a test asserting the OLD engine's wrong answer and the new
    right one. Adversarial review: 2 HIGH (lb-converted weights like 61.2244898 kg emptied the main
    sets → wrong cut; pyramids cut at the top of the range), 4 MED (big jump undone two workouts
    later; cut one rep from moving up; once-loaded dips showing "0 kg"; a comeback ramp teaching a
    10 kg step), 5 LOW — all fixed with regression tests. Building found one more: at a 10% big-jump
    line the empty 20 kg bar could never step to 22.5 kg, so the line is 20% (spec updated to v2).
    Device QA (`qa/phase1-a.yaml`) now asserts the Target line and photographs its reason; final
    run 37415011848 on 8d0f15e passed both parts (screens: Target 75 kg · aim for 5, Up, reason
    shown; rows hint 75 × 5; one tick logged 75 × 5 with a heaviest-weight medal).
  - **Set rows follow the Target:** device QA showed "75 kg · aim for 5" above rows hinting
    72.5 × 8, so working rows now hint (and a tick on a blank row fills) the Target weight + rep
    goal; a weight typed higher up wins; warm-up and drop rows keep the old hints; PREVIOUS still
    shows last time. The row passes its own fill to `toggleDone`, so hint and tick cannot differ.
    Second review (0 HIGH): a first-time start weight and a pyramid's top weight are never filled
    into rows (`targetFill` → null; the line still shows them); the live workout's Target now
    counts a workout finished earlier the same day (chat stays on before-today). A one-tap tick at
    a raised Target can fire a "Heaviest weight" record — intended (the tick claims the lift).
  - **Left open:** assisted exercises from a Hevy import progress the wrong way (no
    assisted type until Phase 2); dumbbell weight per hand vs pair not made explicit (Phase 2).

- 2026-10-06: **First time on an exercise shows no kilos (v0.23.1).** Owner picked Option A from
  research v3 §12. Rule R0 no longer borrows the frozen engine's guessed start weight (20 kg on
  every barbell/machine, 7.5 kg on dumbbells): the Target line reads "First time · find a weight
  for 8–12 reps" (bodyweight: "First time · bodyweight, 8–12 reps"), the reason says "pick a weight you
  could lift about 2 more times", rows keep no Target hint, and the "Start" badge is gone (the line
  already says "First time"). Same words in the chat card, chat reply and AI tool. Tests 282.
  Third review (1 HIGH): the **Home card** still printed the frozen engine's targets (guessed
  start weights, "0 kg" for bodyweight, and since v0.23.0 different numbers from the workout
  screen) — `dashboardStore` now swaps in `getTodaysWorkoutWithTargets()` and the card renders
  `targetLine` (kg or lb). Old saved chat cards hide a first-time reason that names a guessed
  weight, drop the "Start" badge, and read a 0 kg first-time row as bodyweight (`planRowView`).
  Tests 286. Device QA cannot reach R0 with demo data (every demo lift has history); its copy is
  covered by unit tests, and the Home screenshot shows the swapped targets.

- 2026-10-06: **Tracker Phase 2 — exercises (v0.24.0).** Owner brief: library 38 → 400+ with steps
  and a moving demo behind a tap, seven exercise types + stopwatch/countdown, §4.4/§4.5 rules,
  body weight in pull-up/dip volume, custom exercises with own photo/video, clear dumbbell
  counting, finer muscles, Hevy import keeping timed/distance sets.
  - **Demo source (licence research, `docs/exercise-library/LICENSES.md`):** free-exercise-db /
    wrkout are NOT public domain — photos and text copied from bodybuilding.com (author's own
    note, pixel match 3/3). ExerciseDB GIFs are Gymvisual's art (re-hosts show no consent).
    Free + legal: **Everkinetic** line drawings, CC BY-SA 4.0 (start/end frames on a shared
    canvas → 2-frame cross-fade loop), recoloured for the dark theme; credit line on every demo.
    Paid option NOT bought (owner gate): Gymvisual ~$405 for 450 GIFs vs ExerciseAnimatic $599;
    side-by-side of the same 5 exercises: `Resources/Exercise-Demo-Options-v1.html`.
  - **Library:** 402 entries written for ForgeAI (5 parts in `docs/exercise-library/part_*.json`,
    spec `SPEC.md`), generated to `src/tracker/catalog/catalogData.ts` by
    `scripts/build-exercise-catalog.py` (validator: unique keys/names/link names, muscles, types,
    caps, links, 2–4 steps ≤110 chars, every old seed name maps). 176 have a drawing (each checked
    by eye; 4 back drawings assigned from mislabelled or unused Everkinetic titles), built by
    `scripts/build-exercise-media.py` → `assets/exercises/*.webp` (528 files, **4.3 MB bundled**,
    offline-first; `res/raw/keep.xml` keeps `assets_exercises_*` through the resource shrinker).
    Pictures: still thumbnail in lists, moving demo only on tap (`ExerciseDemoSheet`).
  - **Sync (`catalogSync.ts`):** once per catalogue version at launch (after a profile exists),
    after demo data and after a Drive restore: link rows by name / link names (owner's Hevy
    titles), never rename; log type only when history can be read that way; a member's own
    dumbbell history keeps "weight as typed"; insert missing entries. New members get the full
    library at onboarding.
  - **Types (`engine/logTypes.ts`):** weight×reps, reps, weighted (+kg), assisted (help stored
    negative), time (microwave entry "130" = 1:30), distance, time+distance. Schema additive
    (tracker v4/v5: exercise catalog_key/log_type/load_mode/bw_share/muscles/media; set
    duration_sec/distance_m/load_mode). Hold timer sheet: stopwatch or countdown from the Target.
  - **Rules (`progression.ts`):** holds +5 s when every planned set hit the target, capped by the
    catalogue (custom exercises uncapped), never below last time; reps to a cap → "try a harder
    version" (named, opens it); 4 workouts under range → easier version; assisted: help goes
    down, then "Try it without help". Distance work and timed cardio get no Target line.
  - **Volume (`engine/volume.ts`, one rule everywhere):** pull-up/chin-up/dip/muscle-up families
    add body weight (bodyweight timeline; a hint when none logged); "kg each" counts both
    dumbbells; time/distance 0 kg. Applied on Home (volume, recovery, insight), History, finish,
    Progress, exercise page (incl. Best set), coach tools, export.
  - **Counting (dumbbells):** Counting sheet on the card: one weight / two dumbbells (each) / one
    side at a time / two dumbbells, one side. Each set can carry the counting it was logged with
    (`set_entries.load_mode`): switching stamps the old way on past sets first, so history never
    re-reads. Hevy imports read "as typed" (fresh library rows frozen to 'one').
  - **Muscles:** 20 finer muscles (front/side/rear shoulders…); sets per muscle count 1 for the
    main muscle, 0.5 for helpers (bench: chest 1, triceps 0.5).
  - **Custom exercises:** type, finer muscles, body-weight switch, own photo (gallery/camera) or
    video (camera ≤30 s; gallery clips over 30 s / 80 MB refused), copied into app storage.
  - **Hevy import:** keeps timed/distance rows (and carried weight), assisted help, link names;
    a one-time Merge backfill adds timed rows older versions dropped (never again after).
  - **Review (3 adversarial reviewers):** 4 HIGH (2 app, 2 device-QA flow), 11 MED, 12 LOW — fixed with tests: Hevy import
    doubled dumbbell volume on a fresh phone; hold Target clamped below last time (+ cap lost
    after one workout, one set counted as a hit); cardio dropped from today's workout lists;
    Counting change re-read history; edit Save dropped rows that didn't fit the type; chat logged
    assisted help as added weight and reps on timed exercises; "Plank 0 kg" records in Home
    insight/coach; Home recovery on the old volume; Best set chart on weight×reps; demo/restore
    stamp reset too late; timer kept running after closing; camera could only take photos;
    the device-QA flow (Pull Up name, scrolling, anchors). New cards now scroll into view.
    Not fixed (LOW): SetRow re-renders on each keystroke within one card; the demo seed's chat
    "workout logged" card still shows weight × reps volume.
  - **Tests:** 381 vitest (95 new). Device QA part C (`qa/phase2-c.yaml`): run 37446849032 on 33ed600 passed parts A, B and C, no crash (rest alert ~19 s late, as before).
    The first run failed before part C's first step: part B's Maestro driver still held its port
    (fixed in `run-device-qa.sh`: force-stop + 10 s). Run 37442830906's screens showed the library
    chip rows clipped at the bottom (the 400-row list's flex basis squeezed them) — fixed with
    `flexShrink: 0`, confirmed in the final run. Screens: `Resources/Phase2-screens/` (library,
    demo sheet, pull-up page with easier/harder, plank stopwatch, assisted row, Counting sheet,
    KG EACH + KM/TIME cards, finish 1,082 kg = 8 pull-ups at body weight + 8 assisted at body
    weight − 20 kg, sets per muscle in halves, custom timed exercise).

- 2026-10-07: **Tracker Phase 3 — progress (v0.25.0).** Owner brief (tracker plan, Phase 3): more
  record types, a body map of the last 7 days, measurements and progress photos, a monthly report
  and a year in review, a workout picture to share, charts spaced by real date.
  - **Records (`tracker/engine/records.ts`, one rule):** seven kinds — heaviest weight, best 1-rep
    max, best set, best session, most reps, longest time, longest distance — picked by how the
    exercise is logged (`recordKindsFor`). Derived from the sets, never stored: an edit, a delete
    or a date move can't leave one behind. A first workout sets bests quietly (as the live pop-up
    always has). Feeds the live pop-up, the finish and saved-workout screens, the exercise page,
    Progress, the reports and the share picture; the frozen `personal_records` table keeps its old
    readers (coach list, Home PR line, strength score). `recordsService` keeps the full read in
    memory until the data changes (fingerprint, see round 3).
  - **Charts by real date:** `DateLineChart` / `DateSparkline` over `lib/chartTime`; a test fails
    if a screen goes back to the index-spaced frozen charts.
  - **Body map:** last 7 days on Progress, front and back, shaded by working sets (1–2 / 3–5 /
    6–9 / 10+) with a "Not trained" line. Drawing from react-native-body-highlighter 3.2.0 (MIT;
    its licence ships in the bundle as `BODY_MAP_LICENSE`), generated onto ForgeAI's finer muscles
    by `scripts/build-body-map.cjs`.
  - **Body:** 10 measurement kinds (tracker schema v6, additive; in the Drive backup). Progress
    photos are copied into app storage: phone-only, left out of the Drive backup, shown with a
    memory-only image cache, deleted by Erase all data. Demo data adds measurements, never photos.
  - **Reports:** monthly report (calendar, against last month, records, sets per muscle, most
    trained, body weight) and year in review (workouts each month, days, streak, records, biggest
    gain). The coach note is written by fixed rules (no AI call). Progress offers last month's
    report and this year so far.
  - **Share picture:** 1080 × 1350 PNG of a workout, a month or a year, drawn as an SVG scene
    (`share/scene.ts` → `SceneSvg` → react-native-svg `toDataURL` → expo-sharing), no new native
    module. Text widths come from the app's own fonts (`scripts/build-font-metrics.mjs`). No name,
    no gym, and (round 3) nothing that gives away body weight.
  - **Review rounds 1–2** (records/charts; data/privacy/reports), commit 949d272: same lift on two
    cards; no pop-up for a set already beaten; record order on two-workout days; records kept
    between Progress visits; photos memory-only and erase empties the image caches; gallery photos
    take their EXIF date; a failed save no longer loses the photo; a Hevy import drops the demo's
    measurements; report wording; the month Volume tile wrap; "1 set".
  - **Review round 3** ("will it work on a real phone": share picture, report / records /
    measurement / photo screens, Progress layout, device QA parts D and E; 3 reviewers), commit
    db7e966. Fixed, each with a test that fails on 949d272 (`test/tracker/phase3PhoneReview.test.ts`):
    - **Records after an edit** (found checking round 2's cache): saving an edited workout deletes
      and re-inserts its sets; for the newest workout SQLite hands out the same row numbers, so the
      cache's counts didn't move and Progress, the records list, the reports and the next
      workout's pop-up kept the old record ("600 kg") until a restart. The fingerprint now adds
      `total_changes()` and `PRAGMA data_version` (proven on real SQLite with the app's query).
      Cost: any write now redoes the full read on the next visit (correctness over speed).
    - **Share picture privacy (HIGH):** KG LIFTED counted body weight on pull-ups and dips, so a
      pull-up workout read "KG LIFTED 3,104" beside "40 reps" = 77.6 kg, the member's body weight
      (seen on the emulator). The picture now counts only the weight on the bar, dumbbells,
      machine or belt (`liftedOnPicture`), shows REPS when only body weight moved, and leaves
      "Best session … kg" on weighted pull-ups and dips off (still counted in RECORDS). The finish
      screen keeps the full volume.
    - **Keyboard (swept app-wide):** the app draws edge to edge, where Android no longer shrinks
      the window, so the keyboard covered the bottom of every screen — the lower measurement
      boxes and Save, the last sets of a workout, long forms (seen: the workout screen's Finish
      bar sat behind the keyboard in run 37582659374). One `components/KeyboardRoom` at the app
      root pads by the covered part; the tab bar and workout bar step aside while typing; the
      chat drops its own Android padding (one handler). Sheets are separate windows that still
      resize themselves (RN Modal turns edge-to-edge off for them).
    - **Photo lost when Android closes the app behind the camera (swept to all 3 pickers):**
      progress photo, exercise photo/video and chat meal photo note who asked
      (`lib/pendingPick`) and take the picture back with `getPendingResultAsync` — into the
      photo grid, the exercise form, or the chat box (never sent on its own).
    - **Erase all data** also deletes the picker's temporary copies (`cache/ImagePicker/`, where a
      camera photo lands first) and the share pictures (now in `cache/share/`).
  - **Known, not fixed** (wording, layout, speed or test coverage — recorded per the review rule):
    the year picture says "1 days trained" and HOURS "0" for a short year; the month picture's
    TIME shows the bare total when some workouts weren't timed (the screen says "in N timed
    workouts"); a cardio-only workout picture shows an empty MUSCLES WORKED and KG LIFTED 0; the
    "Against <month>" Volume tile still wraps on a 360 dp phone and at font ×1.3; chart axes,
    photos and measurement entries show dates without a year ("12 Mar"); at 360 dp × 1.3 the year
    "Most trained" names cut to "Barb…" and the body-weight line wraps; with 3-button navigation
    the bottom ~20 dp of a long screen sits under the bar; Progress takes ~0.3–1 s on the first
    visit with ~40k imported sets; share pictures stay in `cache/share/` until an erase.
    Device QA flows: the share-menu and photo-picker waits can pass on our own text, the
    measurement save and the all-records page aren't asserted, the "Best set" / "Best session"
    scrolls stop early (65 and 66 show less than their names), part E depends on part C, the crash
    check reads only part E's log (every part's log was read by hand for the passing runs), and
    longest time / longest distance and the year picture aren't exercised on the phone.
  - **Tests:** 480 vitest (99 new in Phase 3). Device QA: run 37582659374 on 949d272 passed parts
    A–E; run 37588017274 on db7e966 passed parts A–E plus the new keyboard steps — the workout
    screen's Finish bar and the bottom measurement box now sit above the keyboard (08b, 51b), the
    chat box too (67) — and the share picture reads REPS 40 through Android's share menu (62, 63).
    No crash or app error in any part's log. Screens: `Resources/Phase3-screens/` — 25 phone
    screens from parts D and E (42 and 53 left out: byte-for-byte copies of 41 and 52), 08b from
    part A, the year picture drawn on a computer with sample data, and `key-screens.png`. Seen in
    that run, not fixed (layout): while typing in the chat, the suggestion chips above the box are
    squeezed to half height.
  - **Owner decisions (7 Oct, after the release; to build as v0.25.1):** time + distance exercises
    swap "Longest time" for "Best pace"; report notes stay rule-written until the AI layer ships;
    the body map (and share picture) gets a male / female figure chosen in Profile.

- 2026-10-07: **Tracker v0.25.1 — the owner's three Phase 3 decisions.** Owner brief: build the
  decisions recorded in afbe15a (tracker plan, Phase 3 "Decided by the owner"), fix the share
  picture's recorded wording slips, one review round, phone test with the figure switch and a
  run's Best pace.
  - **Best pace for runs (`tracker/engine/records.ts`):** time + distance exercises keep "Longest
    distance" and swap "Longest time" for "Best pace" (kind `pace`, kept as speed so "bigger is
    better" stays one rule, shown as minutes per km at the whole second). Only sets of 1 km or
    more count (`PACE_BASIS`, typed per distance unit), so a sprint can't set it; the exercise
    page says so behind an i beside "Records" (`InfoHeading`) and shows a "—" row until a 1 km
    set. Time-only exercises (plank) and loaded carries (farmer's walk) keep "Longest time".
    Everywhere records show: live pop-up, finish screen, exercise page, records list, reports,
    share picture, and the coach's exercise facts (`overviewFacts`).
  - **Report notes:** stay rule-written. No change.
  - **Body figure:** Profile → "Body figure: Male / Female" (tracker prefs, default male; Erase
    all data resets it). `scripts/build-body-map.cjs` also builds the female drawing from
    react-native-body-highlighter 3.2.0's bodyFemaleFront/Back (MIT), mapped onto the same finer
    muscles; the male paths are byte-identical. The Progress body map and the workout share
    picture follow the choice. The body map is now one labelled image for screen readers
    ("…, female figure, front and back").
  - **Share picture wording:** "1 day trained"; a short year shows TIME in minutes (was "HOURS
    0"); a month or year with untimed workouts says "N workouts, M timed"; a cardio-only workout
    lists Cardio under MUSCLES WORKED and shows DISTANCE (was an empty heading and "KG LIFTED
    0"). Swept: the month and year pictures counted body weight on pull-ups and dips in KG
    LIFTED (the workout picture's round-3 privacy rule now covers all three); count words come
    from one helper (`lib/words.countWord`) on every screen a member reads one.
  - **Review (one round, three reviewers), commit 3b07b5a:** pace on time-only bikes, carries,
    same-looking "new" pace, a set that beat pace and distance, the coach's facts, pace before
    distance, the finish screen's "0 kg moved" after a run, "Busiest month · 1" → "1 workout".
  - **Known, not fixed:** the app has no mile unit yet (`DistUnit` is km or m), so every pace is
    per km — adding miles must add its own pace line (the type forces it); rowing and swimming
    pace is per km now (the old tile said /500 m); a workout draft started before the update
    gets no Best pace pop-up (its saved bests lack the kind); a mistyped run (2 km in 0:30) can
    set an absurd Best pace — no cut-off, because a cut-off is a product rule.
  - **Tests:** 509 vitest (29 new). Device QA run 37608864153 on 4439825 passed parts A–F
    (no app crash in any part's log): Female in Profile → the female figure on Progress (70,
    71); a 400 m sprint sets no record (72); 2 km in 9:00 → "New record · Best pace · 4:30 /km"
    (73), on the finish screen (74) and the share picture, drawn on the female figure (75); the
    run's page shows Best pace 4:30 /km and Longest distance, the 1 km rule behind the i (76,
    77). Earlier run 37604234721 (91ad7a6) failed only its own check: the figure's label sat on
    a view screen readers skip (fixed in 4439825). Screens: `Resources/v0.25.1-screens/` (8 from
    the phone, 8 share pictures drawn on a computer with sample data in `computer-drawn/`).

- 2026-10-07: **Tracker Phase 4 — routines and plans (v0.26.0).** Owner brief (tracker plan,
  Phase 4): routine folders; a library of ready programs (home, dumbbells only, beginner to
  advanced); a plan builder better than Hevy Trainer (equipment, injuries, exercises to avoid,
  swap, deload weeks, split choice, overload for pull-ups and push-ups, from the research v3);
  share a routine as a file or text.
  - **Folders (tracker schema v7, additive):** a folder is a `workout_plans` row; the folder the
    member FOLLOWS is the active plan, so the frozen rotation (`services/coach.getTodaysWorkout`)
    gives "Today" from it unchanged. New columns: `workout_plans.folder_order / source /
    settings` (JSON: program or builder answers, easy-week rhythm, start day, one-off easy week)
    and `workout_sessions.easy_week`; all in the Drive backup (`cloud/snapshot.ts`). The member's
    old routines are one followed folder. Routines screen: the followed folder first and open,
    the rest folded under name + count; a folder's menu follows it, turns easy weeks on/off,
    takes or skips an easy week, adds a routine, renames, shares or deletes it; "+" adds a
    routine, a folder or a shared file. A routine in any folder opens, starts and gets Targets
    (`getRoutine` → `folderRepo.getRoutineAnywhere`). Routine editor menu: share, move to folder,
    duplicate (same folder), delete; "Swap" on each library exercise (for good: sets and reps stay).
  - **Ready programs (`plans/programs.ts`):** 11 programs in three groups — Gym, Dumbbells only,
    Home — each beginner to advanced; every exercise a library key (test-checked), rep ranges
    from the research table by the program's style and level. Follow it (its routines become
    "Today") or add it to your routines.
  - **Plan builder (`plans/builder.ts`, `plans/fit.ts`, rules only, offline):** goal, level, days
    (2–6), split (best for my days / full body / upper-lower / push-pull-legs), equipment (full
    gym, dumbbells and a bench, dumbbells only, pull-up bar, none), time (30–75 min), "go easy
    on" 7 joints (moves that load them are left out; the i says to stop anything that hurts),
    "leave out" any library exercise, easy weeks. Every input visibly changes the plan (Hevy
    Trainer's review: level and goal barely change it): the level picks the rung (machines →
    barbells; incline push-ups → archer push-ups; negatives → weighted pull-ups), the goal the
    rep ranges, the time the exercise count, the main muscles get a weekly set dose (research
    §5), and plain notes say what the kit cannot cover. The plan screen: each routine with sets
    × reps, "Then: …" ladders for body-weight moves (the i explains reps → harder version →
    weight, the caps from the library), Swap on every exercise, weekly sets per muscle folded.
  - **Easy weeks (research §6.4):** every 6 weeks (default on — the owner's open decision 2,
    Option A, one constant `EASY_WEEKS_DEFAULT`): half the sets, the same weights; the Target
    reads "Easy week · 60 kg · 2 sets", the Workout tab and the live workout show the note
    (why behind the i), "Train normally this week" skips it. Easy-week workouts stay out of
    records, the Target's history, PREVIOUS and the exercise page's numbers and charts (still in
    the history list), give no record pop-up or medal, and never offer "update the routine".
    Offered early when 3 or more lifts of the plan stall (R3/R4), at least two normal weeks
    after the last easy week — also when the rhythm is off (a one-off easy week).
  - **Effort per week (research §5):** members who log RPE see this plan week's effort on the
    Target ("· RPE 7" in week 1 → "· RPE 9" by the block's end; 4-week waves without easy weeks).
  - **Swap for today:** the live workout's exercise menu swaps an un-ticked library exercise for
    one that fits the plan's equipment, sore joints and "leave out" list; the routine stays.
  - **Sharing (`plans/routineFile.ts`):** a routine or a whole folder as plain text (any app) or
    as a `.forgeai.json` file another member opens with "Import a routine file": each exercise
    lands on the same library exercise (by key, else library name), the member's own by name,
    or is added as their own (name, how it's logged, main muscles from the file). Odd numbers
    are brought into range; unusable files are refused in plain words. No web link (no server).
  - **Review round (one reviewer; 2 HIGH, 5 MEDIUM, 5 LOW, 1 unverified), all fixed, each with a
    test that fails before** (`phase4Review.test.ts`, `phase4ReviewStore.test.ts`,
    `sessionEdit.test.ts`): a plan followed before Phase 4 had no start day, so easy weeks never
    came and "Take an easy week now" did nothing (weeks now start the first day the app reads
    the plan); the easy-week note hid on a day with no "Today" (seen: part F's off-plan workout
    emptied "Today" for the push/pull/legs plan); Home and the coach showed normal Targets in an
    easy week; an easy hold asked for last time + 5 s; a new empty folder vanished behind "No
    routines yet"; easy-week workouts reached the frozen PR log (finish, edit and the rebuild
    after a delete), so Home's PR count and the strength score counted them; swaps in a ready
    program ignored its kit (a home program was offered a barbell); "Its 1 routine go too"; a
    swap in an easy week brought back last time's full set count; a 30 dp swap button; the move
    sheet could not scroll; a double tap made two folders; a huge file picked by mistake was read
    whole (now refused over 1 MB). Swept: every on/off switch now has a screen-reader name.
  - **Known, not built / limits:** easing ONE sore exercise for a week (research §6.4, users ask
    for it) is not built — owner choice below; no gym equipment profile (the learned weight step
    stays); no web link for sharing (no server); plans made before this update keep easy weeks
    off until switched on (new plans start on); the chat coach lists only the followed folder's
    routines; the frozen PR check still compares against easy-week sets, so an impossible
    easy-week set could hold back Home's PR count (the app's own records are unaffected);
    "several lifts" is 3 and the offer waits two normal weeks after an easy week (the research
    gives no number); a swap for good keeps the member's sets and rep range; home programs
    assume a pull-up bar (the advanced one also two chairs for dips, said on its card).
  - **Open owner choices (listed, not decided):** (1) easy weeks on by default for new plans
    (built, research option A) or off; (2) add "easy today" for one sore exercise, or keep easy
    weeks plan-wide only; (3) an optional gym equipment profile, or keep the learned step only;
    (4) share by web link once the cloud backend exists, or text and file only.
  - **Found by the phone test (part G), fixed:** the plan opened mid-way after "Build my plan"
    (the answers and the plan returned the same `<Screen>`, so React kept one ScrollView and
    its offset — each now has its own `key`); with a plan followed but nothing planned today
    (part F's off-plan workout), the Workout tab offered "Ready programs" / "Build a plan" as if
    there were no plan — now only when the followed plan has no routines; the frozen `Badge`
    pins itself to the top of a row, so the program page's day tag sat above its line (wrapped);
    after an easy-week workout the finish screen's coach line read "Volume was 80% down on last
    time — fine on a heavy or short day" — it now says the week was lighter on purpose (the
    summary carries `easy_week`; the opt-in cloud note's facts too). Four other stops were the
    flow's own (an off-screen wait, a tap under the status bar, a long scroll slowed by the
    ticking clock, a file the picker could not list until a media scan; lesson recorded).
  - **Tests:** 594 vitest (85 new in Phase 4; 5 preview renders skipped). Device QA run 37643924405
    on 0e4989d passed parts A–G with no app crash in any part's log (part G: 29 screens, below).
    Screens: `Resources/Phase4-screens/`. Effort per week is checked by logic tests only (the
    phone test does not switch on Track RPE); the early easy-week offer needs weeks of stalled
    history, so it is logic-tested too.

- 2026-10-08: **Tracker v0.26.1 — the rest timer on the watch (Phase 5, option A).** Owner brief:
  log on the phone, start rests there; while a rest runs his Wear OS watch shows it, stays in
  sync and buzzes at the end; no logging on the watch.
  - **The rest card:** Wear OS copies a phone alert only when it can be swiped away (ongoing /
    no-clear never), so a rest now posts a quiet swipe-away card (channel `rest-card`, LOW: no
    sound, no banner): title "Rest 1:30 · ends 4:12 pm" (12/24-hour from the phone), text "Next:
    Bench Press, set 3" (`restRules.nextUpLabel`: the next working set; the next exercise down
    the list after an exercise's last set), a count-down chronometer, buttons "+15 s" and
    "Skip". The length in the title is end − start, so +15 s / −15 s move it.
  - **Native piece:** local Expo module `apps/mobile/modules/forge-rest` (Kotlin, autolinked from
    `modules/`): `RestCard` keeps the rest in SharedPreferences, posts/updates/removes the card,
    arms the end (an in-process timer for on-the-second, plus an AlarmManager alarm — exact only
    with "Alarms & reminders", else inexact), and posts "Rest is over". `RestActionReceiver`
    (not exported) runs the buttons — from the shade or a watch (a tap on a copied alert runs on
    the phone) — with the app in the background or its JS stopped. `ForgeRestModule`: show /
    clear / getState / takeOpenRequest + events. "Rest is over" is posted also with the app on
    screen (channel `rest-over-open`: vibrate, no sound — the app rings itself; removes itself
    after a minute) because a posted alert is what buzzes the watch; screen off or app away → the
    loud `rest-timer` channel as before. Tapping the card or the alert opens the workout.
  - **App side:** `services/restCard.ts` (bridge + pure `reconcileWithCard`); the timer store keeps
    `startedAt` and takes card changes (`fromCard`); `workoutAlerts.scheduleRestEnd` hands the rest
    to the card (falls back to the Phase 1 expo alert without it); presence catches up on resume
    and after the saved workout is read back (no clean-up before that any more), and re-posts an
    adopted rest.
  - **Review (one round, one reviewer), all fixed** (`restCard.test.ts`, `hydrateFailure.test.ts`):
    an adopted rest after a force-stop had no card or alarm (M1); show/fireEnd could interleave
    across threads (M2, `@Synchronized`); a failed draft read never ended the restore (L1);
    stale saved rests (L2); the QA script's notification checks matched channel NAMES printed
    after the record list, so they could pass with nothing posted (H1/H2 → `qa/notif.py` reads
    records only); part H's rest too short for the kill-and-restart (M3).
  - **Device QA run 37719613104 on eaf255f passed parts A–H**, no app crash in any part's log.
    Part A: the card during a 30 s rest (`Rest 0:30 · ends …`, flags 0x8 = swipe-away, both
    buttons, chronometer counting down), "Rest is over" on the locked phone (loud channel). Part
    H (`v0261-h.yaml`, `v0261-h2.yaml`): the card in the shade with the app in the background
    (111), "+15 s" from the shade → "Rest 3:15" (112), the app process stopped, then "Skip" from
    the shade → card gone (113), the app reopened with no rest running (114), a 30 s rest with
    the app OPEN → "Rest is over" posted on `rest-over-open`, no card left (115, 116). Screens:
    `Resources/v0.26.1-screens/`.
  - **Known, not fixed:** the cloud phone cannot pair a watch — the watch side is the owner's
    check; with the app's process stopped, a Skip from the watch leaves the "Workout in progress"
    card saying "Resting" until the app is opened (113); without "Alarms & reminders" a locked
    phone's "Rest is over" can be ~10–17 s late (unchanged from Phase 1); some Samsung watches
    do not forward alerts while the phone is in use — then "Rest is over with the app open" will
    not buzz (a watch setting).

- 2026-10-08: **Tracker v0.27.0 — the rest of Phase 5 (around the phone).** Owner brief: Health
  Connect, home-screen widgets, workout reminders, import from Strong, pounds and miles.
  - **Pounds and miles:** Profile → Units "kg, km" / "lb, miles" (the frozen settings store's
    `unitSystem`, also offered on the welcome form — it asks body weight). `src/lib/units.ts` is
    pure and fed by `lib/useUnits.startUnitSync`; stored kg / metres / cm never change. Set rows
    typed and shown in lb (`tracker/components/unitText.ts`), km exercises shown/typed in miles
    (`logTypes.shownDistUnit`; metre exercises stay metres), pace per mile on display (the record
    basis stays 1 km whatever is shown), Targets on pound steps (`stepFor`, a learned step kept),
    plates (45 lb bar, 45/35/25/10/5/2.5) and warm-ups, records, reports, share pictures ("LB
    LIFTED"), coach notes, the chat coach (a bare "135" is lb; "kg"/"lb" words win), body weight,
    measurements in inches. Metric output byte-identical (all earlier tests unchanged). Swept by
    three parallel agents on disjoint files.
  - **Import from Strong** (`strongImport.ts` → the Hevy import's `ParsedHevy`): older comma file
    (units asked once in the preview) and Strong 6 semicolon file (units from headers, comma
    decimals, rest-timer rows skipped). Hevy files exported in pounds/miles read too. Profile →
    Backup → "Import from Strong".
  - **Importing again (owner, mid-session):** a workout already in ForgeAI is skipped — the same
    start (imported before) or the same workout logged in ForgeAI too (same day, start within 30
    min on the clock, `isAlreadyHere`); the preview counts "Already in ForgeAI"; with the member's
    own workouts the import starts on Merge, not Replace.
  - **Health Connect** (native `modules/forge-phone`, connect-client 1.1.0, `overrideLibrary` +
    rationale filter + VIEW_PERMISSION_USAGE alias in the app manifest; JS `tracker/phone/*`):
    Profile → Around your phone → Connect (Health Connect's own screen) → each finished workout is
    a strength session + estimated active calories (`calories.ts`: 2.5 MET strength, 6 cardio,
    above resting, × body weight × time; owner's open choice); an edit re-sends (client id +
    version), a delete removes it; "Send past workouts"; never demo data; imported workouts sent
    at their real time (`realStart`). Missing Health Connect → its Play Store page.
  - **Home-screen widgets:** "Today" (the plan's workout, "6 exercises · Bench Press first",
    done once trained; tap → Workout tab) and "This week" (done days Monday–Sunday against the
    plan); the app pushes their data (launch, resume, background, finish, delete); a widget left
    past its day says "Open ForgeAI…". Added from Profile (`requestPinAppWidget`) or the home screen.
  - **Workout reminders:** off until switched on; weekdays + time (default Mon/Wed/Fri 6:00 pm —
    owner's open choice); the next 14 set as single alerts and redone on launch / finish, so a
    trained day gets none; tap → Workout tab.
  - **Review (one round, one reviewer; 5 MEDIUM), all fixed with failing-first tests**
    (`phase5Review.test.ts`, `reimport.test.ts`): pounds stored two ways (typed vs
    imported/rounded) read as new records — `records.beats` now ties within 1 part in 10,000 and
    imports keep pounds unrounded; 165 lb at the welcome form came back as 164.9; demo workouts
    reached Health Connect; Health Connect missing was a dead end; the pace record basis followed
    the shown unit. Also: accents kept in Strong names, calories record always re-sent, the
    permission screen started on the UI thread.
  - **Device QA run 37732903490 on 2b063af passed parts A–I**, no app crash in any part's log.
    Part I (`qa/v0270-i.yaml`): a Strong file (older layout) imported as pounds (120–122), Units
    lb, miles (123), history (124), a run's Best pace per mile (125), Health Connect on and 9
    workouts sent (126, 128, 129), reminders on — "Next: Tomorrow 6:00 pm" (130), the Today widget
    added and on the home screen (131, 132), a set typed in lb and the finish screen "725 lb
    moved" (133, 134); 28 app alarms after (the reminders). Two earlier runs stopped on the flow
    (a 30 s scroll too short for Profile; the cloud phone pre-grants Health Connect, so the card
    showed "Turn on"). Screens: `Resources/Phase5-screens/` (+ `key-screens.png`).
  - **Known, not built / limits:** Health Connect copies stay if the member erases data or
    Replace-imports; time-only cardio (no distance) counts at the strength rate; reminders stop
    if the app is not opened for two weeks; old chat cards keep the unit they were written in;
    a workout logged by chat does not refresh reminders.
  - **Owner, mid-session — planned (tracker plan, Phase 5 "Next"):** bring his Hevy/Strong
    ROUTINES in (the export has none; study below), share an export straight to ForgeAI, and see
    today's workout before starting it from Home.
  - **Tests:** 661 vitest.

- 2026-10-08: **Tracker v0.28.0 — Phase 6: the member's own routines in, and the gaps found in the
  gym** (owner, mid-session: Hevy routines not imported; see today's workout before starting;
  share an export to ForgeAI; Create from a workout's search).
  - **Routines rebuilt from the export** (`tracker/services/routineRebuild.ts`, pure): a routine =
    a title used 3+ times that is not an app's free-workout name; ticked = the last workout of
    that name; offered = up to 5 more done under it, newest first; sets / rep range = working
    sets of the last time; rotation order by most-common successor (last year); older names
    (no use for a year) fold unticked. Scored on the owner's export vs his saved folder
    (`Resources/Hevy Backups/`): 34/36 shown, 22/24 ticked right, rotation and next-up right
    (`routineRebuild.test.ts` runs that check on the owner's PC only — personal data).
  - **Guided steps** `tracker/components/RoutineImportSteps.tsx` after the import (found → one
    per screen → follow? → done); saved by `services/routineImport.ts` → `folderRepo.saveAppFolder`
    (FolderSettings.fromApp; a re-import refills the same folder in one transaction, keeps
    followed/startISO; nothing ticked saves nothing). Exercise ids via
    `hevyImport.exerciseIdsForTitles` (same `matchTitle` as the history import). The done screen
    shows the frozen rotation's own answer (`homeToday`), not a guess.
  - **Bug found on the owner's file:** a Hevy .csv read 0 workouts — SheetJS turned "5 Oct 2026,
    11:10" into a date number. `XLSX.read(..., { raw: true })` + `parseHevyDate` takes a
    spreadsheet date number (`hevyCsvDates.test.ts`, fails before).
  - **Today preview** `src/app/today.tsx` (Home hero via `tracker/lib/todayLink.ts`, Workout tab
    "See the exercises"). **Create from search** `exerciseSearch.createOffer` + picker footer →
    `library/new?for=workout&name=` (Save adds to the open workout). **km or metres** for own
    distance exercises: tracker schema v8 `exercises.dist_unit` (also in the Drive backup; a
    derived test checks every tracker ensureColumn is backed up).
  - **Share to ForgeAI:** SEND intent-filter (.csv / .xlsx types; no VIEW — a content:// VIEW
    would reach the router), `modules/forge-phone/.../Share.kt` copies the stream to the cache,
    taken once (not again when rebuilt from Recents), `phone/sharedImport.ts` → `/import?file=`.
  - **Reviews (two rounds, two reviewers): 13 findings fixed** — e.g. the next-up text could
    disagree with Home's rotation; an all-unticked save unfollowed the plan; a re-import silently
    replaced edits (now said); Hevy's "Chest Fly (Machine)" is the library's Pec Deck Fly; the
    backup dropped dist_unit; a closed workout behind the Create form.
  - **Device QA:** parts J (`qa/v0280-j.yaml`) and K (`qa/v0280-k.yaml`, Files app → Share →
    ForgeAI); part A opens the Today page. Lessons: a shell `am start` SEND with a MediaStore
    uri did not reach the app's read (use the Files app); test workouts must avoid the demo's
    10 am / 6:30 pm starts or the 30-minute same-workout rule skips them.
  - **Device QA run 37763356020 passed parts A–K**, no app crash. Screens:
    `Resources/Phase6-screens/` (+ `key-screens.png`). Earlier runs stopped on the flows only
    (test workouts clashing with the demo's times; a shell SEND not readable; chips below the
    fold; one flaky notification-shade pull in part H that passed on the rerun).
  - **Tests:** 685 vitest.
  - **Owner choices (Phase 6):** read a Hevy folder link (needs an in-app browser part);
    which routines start ticked. Phase 4's and Phase 5's stay open.

- 2026-10-09: **Tracker v0.28.1 — end-to-end audit after the tracker plan was built.** Four
  read-only reviewers (plan Phases 1–3, 4–6 vs the code; data safety; live workout + phone) and
  one adversarial review of the fixes. No Done row missing or unreachable. Fixed:
  - `forge-rest` `setQuiet` (own prefs file): "Workout sounds" off → "Rest is over" on the
    vibrate-only channel; `showRestCard(..., quiet?)` from `workoutAlerts` and the catch-up re-post
    in `workoutPresence`.
  - Start on `today.tsx` / Workout tab awaits `hydrate()` (a draft saved before a kill was
    overwritten); Start failures alert (also `routines/[id]`). `todayLink.doneToday` →
    "You did this today" / "Start … again".
  - `BackupCard` refuses a restore while a workout is open (its exercise ids would vanish → Finish
    always failed). `snapshot.ts` backs up `exercise_prefs` (`keepWhenAbsent` for old backups;
    derived test: every tracker CREATE TABLE is backed up except progress_photos).
  - `hevyImport`: plain UTF-8 text decoded by `base64Utf8` (SheetJS read a BOM-less CSV as
    Latin-1); spreadsheets, UTF-16 and non-UTF-8 text keep the old path. `sanitizeTitle` keeps
    every alphabet and in-word joiners, drops emoji. Notes keep emoji. A second block of the same
    exercise in one workout sorts after the first. Month names de/fr/es/it/pt/nl.
    `replacedSessionIds` → the import screen removes replaced workouts from Health Connect in
    the background (not for demo data). Demo check failing → Merge. Cached copy deleted.
  - `strongImport.num`: comma decimals in a comma file, thousands marks; one "72,5" in the file
    makes it comma-decimal.
  - `activeWorkoutStore.liveStart`: a live start is never a whole second (`realStart` read such
    a start as an import → Health Connect hours off).
  - Create-from-workout with a taken name → "Add it to the workout". Editing an old workout shows
    EDITING instead of the elapsed clock.
  - Expo patch versions brought in line (`expo install --fix`; app.json plugin change not taken).
  - Plan rows corrected (sounds; volume bars). Left as known: lock-screen card text while JS
    sleeps, pace wording under miles (engine, frozen), From Hevy re-import replaces edits (said),
    late rest alert on Android 14+ (open decision).
  - **Tests:** 702 vitest (`v0281.test.ts`, one per fix).
  - **Device QA run 37912268388 passed parts A–K**, no app crash. The first run (37906347375)
    stopped in part I only: the demo, dated from today, put a 6:30 pm workout on qa-strong.csv's
    22 Sep, and the 30-minute rule rightly skipped its 6:10 pm one — fixture moved to 5 am.

- 2026-10-09: **Tracker v0.29.0 — Import routines from a Hevy share link** (owner: build it;
  research Strong too).
  - `src/app/import/routines.tsx` (paste → reading → steps), entry from Profile's ImportCard and
    Routines "+" sheet. `tracker/components/HevyLinkReader.tsx`: hidden `react-native-webview`
    (13.16.1, new native dependency) on the public page with `Accept-Language: en`, navigation
    limited to hevy.com, incognito; `routineLink.READ_PAGE_JS` waits until the h3 count reaches
    the page's `metadata.routine_count` (or 20 s), posts h1–h5 (+ each h5's box text).
  - `services/routineLink.ts` (pure): `parseRoutineLink`, `parseExerciseBox` ("4 sets · 11-20
    reps", "Rest 2m 15s"; a timed exercise shows sets only — Hevy's own page code read),
    `parseHevyPage` (h2 name, h3 routines, h5 with a sets box = exercise; a routine link = one
    routine), `linkedToFound`, `linkedRests`, `readProblem`.
  - Saving: `routineImport.saveLinkedRoutines` → `hevyImport.exerciseIdsCreating` (match, else a
    custom exercise) → `folderRepo.saveLinkFolder` (FolderSettings.fromLink; same link refills;
    `saveAppFolder` and it share `refillOrCreate`); rest from the link only where none is set.
    `RoutineImportSteps` takes `link` (everything ticked; "As saved in Hevy").
  - **Strong researched:** link.strong.app/<id> serves the same 118-byte redirect for any id —
    no data; templates need Strong's private servers; the CSV has workouts only. Not built.
  - Proven: the exact script run on the live page in a real browser (6 routines, 36 exercises);
    a fake-DOM test runs it on the captured page (`test/fixtures/hevy-folder-page.json`).
  - Device QA part L (`qa/v0290-l.yaml`): paste the owner's link, check, follow, folder Jaipur.
  - Review: 3 fixed (blank-reps exercise made timed; bodyweight asked for a weight; re-import kept old rests) + the sets line read from its own line.
  - **Tests:** 718 vitest.
  - **Device QA run 37953954911 passed parts A–L**, no app crash. Earlier runs found: the done
    screen after a file import read "routines in" (a `{ ...(await x) }` result inside a conditional
    lost its fields on the phone — written out plainly; part J caught it) and two part-L selector
    slips (below the fold; the library name "Cable Triceps Kickback" for Hevy's "Triceps Kickback (Cable)").

- 2026-10-10: **Tracker v0.29.1 — continuity with imported history; exercises new to ForgeAI**
  (owner: after importing routines and history, a routine's session must show the previous
  figures; offer to create exercises ForgeAI lacks).
  - Continuity holds by design (link: `exerciseIdsCreating`; file: `exerciseIdsForTitles`;
    history: `runImport` — all `matchTitle` on `readLibrary`; PREVIOUS =
    `getBoundedExerciseHistory`, imported sessions are source 'manual'). Proven on the phone:
    part L starts the linked Push 1 after part J's history → Skull Crusher PREVIOUS shows the
    fixture's 12 kg × 11 (26.5 × 11 in lb) — `qa-hevy.csv` gained that set on 29 Sep.
  - `RoutineImportSteps` step "N exercises are new to ForgeAI" (link only; `newExercisesIn` →
    `hevyImport.titlesNotInLibrary`, `newExerciseAbout`); left-out ones are filtered at save.
    History import preview: folded "N new to ForgeAI: see them".
  - Review: routines-before-history guessed types from names ("Cable Crunch" ~ "run" → timed,
    PREVIOUS blank). Now `GUESSED_TYPE_KEY` (meta) lists link-made exercises; `runImport` sets
    their type from the real sets when nothing was logged on them; whole-word name check.
  - **Tests:** 723 vitest.

- 2026-10-10: **Audit Phase 0: ready the ground** (shipped in v0.31.0; the v0.30.0 tag was withdrawn —
  its release check found library permissions missing from the approved list) (owner: "go with your picks and start fixing";
  audit plan kept outside this public repo, see CONTEXT.md; decisions D1–D13 = A).
  - D4: coach, nutrition and gym sync hidden behind `src/lib/features.ts` (Home, Profile, Progress
    nutrition charts, Profile daily targets; coach/nutrition routes redirect Home; gym push and the
    Groq finish note gated). A `forgeai://coach?prompt=` link only fills the box (SH-01).
  - `+not-found.tsx` → Home + "That link didn't work." (SH-29). Fonts failing no longer trap the
    splash (`fontGate.ts`, SH-02).
  - Shared blocks: greys raised to ≥ 4.5:1 (`inkMuted`, `inkFaint`; new `inkDisabled`) with a
    contrast test (SH-19, LW-14); `Screen` status-bar strip (SH-28, PG-29); `Sheet` (scrolls, 90 %
    cap) behind `TrackerSheet` (LW-16); `ConfirmSheet`/`askConfirm` (+`ConfirmHost` in the root),
    `LoadError`, `UndoBar`, `FoldSection`; `docs/DESIGN-LANGUAGE.md`.
  - Rest card (Kotlin): a late "Rest is over" alarm is no longer dropped after 60 s; `settle()` on
    getState; exact → inexact alarm fallback; "Ended N min ago" when ≥ 1 min late (RT-01).
  - Credits page (`/credits`, Everkinetic CC BY-SA 4.0, body map MIT, fonts OFL) + readable
    `DrawingCredit` under drawings (EX-05); demo sheet scrolls (EX-11).
  - Safety net: `gen-keystore.yml` deleted (public repo; DS-03). Release needs a green phone test on
    the tagged commit or its paperwork-only parent (`scripts/ci/phone_gate.py`), then
    `release_checks.py` (cert allow-list, version only up, approved permissions, 16 KB, size).
    Phone test: `qa_report.py` crash/ANR/JS-error scan of every part, skipped steps listed,
    rest-alert lateness budget 5 s, share-sheet checks that only Android's sheet passes.
    Unit tests: sql.js real database (`test/helpers/realDb.ts`), migrations from 6 past versions,
    backup round trip, 19 known defects as `it.fails`, CI runs under 3 time zones.
  - Review: 0 blockers; fixed: JS-error scan missed the default logcat layout; off switches and
    disabled arrows used the raised grey (now `inkDisabled`); nutrition charts/targets hidden;
    rest-lateness fallback read the alert's own due time; nested folder list scroll.
  - **Tests:** 871 vitest (5 skipped), dashboard 403.
  - Phone test run 38038041222 on c24ec89: crash/ANR/JS scan clean; E (looked for the hidden coach card)
    and H1/H2 (shade swipe hit the launcher) were test slips — fixed in f819be0, re-run before tagging.

- 2026-10-10: **v0.31.0 — Audit Phases 0, 1 and 2** (one release; Phase 0 above).
  - **Phase 1, never lose data** (5ac6b1a): Android's own backup now carries the database + settings
    (forgeai_backup_rules / forgeai_data_extraction_rules, config plugin `plugins/backup-rules`;
    SecureStore and photos excluded) — phone part M: backupnow → uninstall → reinstall → "76 workouts"
    back (run 38042806197, restored at install). "Save my history" = Hevy-format CSV, exact round trip.
    One app-wide write queue (`src/db/writeQueue.ts`, never nested) + queued single writes
    (`queuedWrites.ts`); debounced draft saves; SaveProblemBanner (storage-full wording). Start-up:
    open/upgrade/read failures → BootErrorScreen with a real retry (`resetDb`) and "Save my data file";
    ScreenErrorBoundary per screen. Demo is a sandbox (welcome-only load + hidden long-press, demo
    strip, removal keeps own data, import over demo removes all demo rows; Replace confirm + safety
    copy + Undo that carries newer workouts forward; Erase all data erases everything). LoadError on
    every reading screen; guarded actions. Review: 10 findings fixed.
  - **Phase 2, the live workout** (d7276b1): FinishSheet (D6), one hint rule + tick saves the hint,
    typing that can't go negative, typo check (D7), same exercise twice (schema v10 card_index),
    workout names (schema v9 title), weight ladder Targets (owner's export: 18 → 0 never-used "Up"
    weights on lifts with 3+ weights), rest timer (D8 ask once, status row, countdown card,
    rest-card-v2 LOW, rests to 10:00), move/multi-add/swap-after-tick/Resume-Discard/double-tap guards.
    Review: 13 findings fixed. Phone flows updated (Finish sheet, labels, demo removal on import).
  - **Tests:** 1,109 vitest. Phone test run 38052813715 on d7276b1.

- 2026-10-10: **Audit Phases 3, 4 and 5** (shipped in v0.33.0; the planned v0.32.0 tag was never made —
  its phone runs kept finding flow slips while Phases 6–8 landed, so all ship together).
  - **Phase 3, trust every number** (5f4b05b): schema v11 `routine_id` — a workout remembers its
    routine; one `todayPlan()` answer for Home, Workout tab, Today, Start, reminders and widgets.
    One rule per number (records D10, weeks streak D9, body-weight change, Latin digits with the
    phone's grouping, a single is its own 1RM). History: endless list with month headers, calendar,
    search across all years. Editing the past + Log a past workout. Review: 1 blocker + 10 fixed.
  - **Phase 4, exercises, routines and imports** (0308758): search that understands people (word
    order, plurals, typos, Hevy/Strong names; ~1 ms), merge/hide exercises; routines keep set types,
    targets, rest, supersets and notes (schema v12); plan builder; imports exactly as saved (dates,
    units, names, repairs). Review: 1 blocker + 10 fixed. New phone part N (History).
  - **Phase 5, Progress and body** (86697b1): "This week so far vs your usual", Your lifts, body map;
    edit/re-date/delete weigh-ins and measurements with Undo; photo dates; opt-in photo backup with
    shrunk copies (expo-image-manipulator); share picture carries the workout's name. Review:
    1 blocker + 10 fixed.
  - Phone flows matched to the new screens (5a421b0): a workout without a routine keeps its
    time-of-day name (LW-10, e.g. "Afternoon workout"); Routines list scroll.
  - **Tests:** 1,438 vitest at Phase 5.

- 2026-10-11: **v0.33.0 — Audit Phases 3–8 and the private signing key** (one release).
  - **Phase 6, around the phone** (39dbe48): weekly reminders (a skipped day bridged 52 weeks),
    7-day widgets with a one-shot per-install key on "Start", honest Health Connect, Done / +15 s /
    Skip on the rest card (Done ticks with the numbers the card showed). Review: 3 + 7 fixed.
  - **Phase 7, calm and usable by everyone** (26203d1): Welcome in 3 steps (D12: optional
    any-country number), Profile autosave + fold, Home's one answer card, one design language
    (workout / record / kg lifted; back arrow; the app's own confirm sheet everywhere; one icon
    per meaning), text grows with the phone's size up to caps, headings, chip states, spoken
    numbers and errors, reduced motion, 48 dp targets. Review: 5 + 8 fixed. Phone part P7: the
    main screens at font size 200 % (and 3-button navigation).
  - **Phase 8, fast with years of data** (a12e149): schema v13 `training_changes` + triggers,
    records cache that catches up per lift, batched Targets/Start, import 5 years ~14 s → ~2 s
    (68k → 490 statements, proven row-for-row equal), export in pages, Home 1 read on refocus,
    photos grid virtualised. Review: a rollback could leave phantom records — fixed in the write
    queue.
  - **Signing key switch** (2eaf220; DS-02, QA-01, QA-26): APK v1/v2 = the old public debug key
    (Android 7–8 update as before), v3 = the private release key with a rotation lineage
    (Android 9+ move over in place). versionCode = semver (33000). A new update-proof job installs
    the previous release on an emulator, then this one with `adb install -r`: same install, data
    kept, new key with the old one in its history (dry run 38082880514).
  - **Phone-run fixes** (7c085a5, 6d3c6aa): History search no longer drops its box mid-word;
    "Rest is over" lost its Done button (Android 14 removed the alert seconds after posting it on
    a locked phone) and each alert has its own tag (an old setTimeoutAfter timer can't remove the
    next one).
  - **Phone-run fixes, part 2** (b80bff1, 795e3e4, 8010982): every sheet rises above the keyboard and
    takes it away when it closes (it covered
    "Fix this weigh-in"); Profile says "Notifications are off" as soon as it opens
    (two independent checks); GWP-ASan off (5f84646: Android 14 crashed the app at launch inside
    Hermes while sampling); flow slips.
  - **Tests:** 1,682 vitest (three time zones) + perf suite (`test/perf`). Phone test run 38109963100 on 5f84646: all 21 parts passed (incl. P7 at font size 200 % with gesture and 3-button navigation, backup restore, rest alert on time, crash scan clean).

- 2026-10-11: **v0.33.1 — the audit's small follow-ups** (97d790b).
  - **Backup text a page at a time:** `exportSnapshot` (Drive backup, the safety copy before a
    restore and before Replace) reads 2,000 rows at a time and turns each page into text at once.
    Same JSON (a test holds it equal to `JSON.stringify` of the whole at any page size). Peak
    held for 5 years: 34.7 → 22.2 MB (`test/perf/phase8snapshotMem.perf.ts`, a process each);
    time unchanged.
  - **"usually under 1 by Saturday"** (was "usually 0.3"), "usually none", whole numbers from 10.
  - Review: no blockers, 2 nits applied. **Tests:** 1,685 vitest. Phone test run 38117252758 on
    97d790b: all 21 parts passed, crash scan clean.

- 2026-10-11: **v0.34.0 — Audit Phase 9, beyond Hevy** (b5ea5a6; owner: "You decide what part").
  - **Entry bar** on the keyboard for the set box with the cursor: − / + the exercise's step (kg,
    or the lb step Targets use), reps ± 1, time ± 15 s, "Copy to sets below" with Undo.
  - **"+2.5 kg on last time"**: a quiet line after a tick that beats the same set last time (a
    record always wins; never warm-ups, drop sets, easy weeks, corrections).
  - **Weekly goal** (Profile → Workout, Off / 1–7): Home, Progress and the This week widget count to
    it. **Milestones** on the finish screen: 1st, 10th, 25th, 50th, 100th, 250th, 500th, 750th,
    1,000th workout, then every 500 (the demo's never count).
  - **Share as text** for any AI chat (workout page, finish, month and year report); body weight
    never derivable.
  - **Start records fresh** per exercise (tracker schema v14 `exercise_prefs.records_from` + 3
    triggers): records, live pop-ups, finish and the record log count from that day; History and
    charts keep everything; backup, merge, erase, imports and an open workout handled.
  - **App icon shortcuts**: "Start <today's routine>" / "Resume workout" / "Start workout", and
    "Log body weight".
  - Not built (owner's call or not provable yet): exercise animations (~$405), Health Connect
    weight read, Hindi screens, Android 16 status-bar countdown, a Wear OS app.
  - Review: no blockers; 3 should-fix + 3 nits fixed. **Tests:** 1,793 vitest. Phone test run
    38127032189 on b5ea5a6: all 22 parts passed (new part P9 + the shortcuts in Android's list),
    crash scan clean.
- 2026-10-11: **v0.35.0 — redesign: 3 tabs like Hevy, demo Shop, rest alert fix** (141fc8a,
  7a27f70, d88651e, 2c0217b, e2e0405, 37ba976, 33328d9; plan in the private audit folder).
  - **Tabs: Workout / Profile / Shop** (Home, History and Progress are gone; old links redirect).
    Workout: the **Up next** card (the next routine of the folder trained last), Start empty
    workout, folders and routine cards inline, Explore for programs and the plan builder.
  - **Profile like Hevy**: photo, name, bio, link; Workouts / Weeks in a row / Records; the
    weekly chart (Duration / Kg lifted / Reps; 12 weeks, year, all time; tap a bar); Dashboard
    tiles Statistics, Exercises, Measures, Calendar; the workout feed with a menu (edit, share,
    delete). Settings are their own pages. Member schema v2: `photo_uri`, `bio`, `link`.
  - **Demo Shop** (S1): sample products, bag, "Place demo order", My orders, cancel. Nothing is
    charged or sent to the gym; the real gym shop is S2–S5.
  - **Rest alert (owner: no buzz on the watch, no sound with the screen off)**: USE_EXACT_ALARM
    and `setAlarmClock` first, so the alert is on time on a fresh install with nothing to allow
    (the "Get rest alerts on time?" question and the test button are gone; a status row shows
    only when something is broken). Doze cannot hold it: Android stays out of deep sleep while
    the rest alarm is pending. Needs a Play Console declaration before any Play upload.
  - **Load retries** (0.3 s / 1 s / 2.5 s) for the Workout tab, Up next and Profile.
  - **Tests:** 1,937 vitest, typecheck clean. Phone runs: 38144864717 (10 parts red, fixed),
    38150955406 (2 flow slips, fixed), **38157467872 on 33328d9: all 23 parts passed**, sound and
    vibrate = "Rest is over" with nothing granted by hand, 41 redesign screenshots, crash scan
    clean.
- 2026-10-12: **v0.36.0 — the gym's own Shop, live, with the owner's web panel** (0b8e03c …
  4bfadf4; owner: "GYM shop ready and the admin panel demo hosted … Member Management and Shop
  Management and working app").
  - **Backend (Supabase, migrations 0002–0004)**: no accounts — the panel's "Start demo" gets an
    OWNER KEY, a member's Join (gym code + name) gets a MEMBER KEY; only SHA-256 hashes stored;
    every call is a key-checked SECURITY DEFINER function, tables closed to the public roles.
    Prices and stock checked server-side under row locks; cancel restocks; stale saves refused
    (CHANGED); 15 orders an hour per member; product photos in a public bucket, uploads only with
    a 15-minute ticket from the owner key. Test gym FORGE1 for the phone test.
  - **Panel** at https://forgeai.aakashpahuja.in (Worker `forgeai-panel`, deploy/panel): the CRM
    (members, plans, payments, receipts, visits, money) plus Shop — live orders (5 s), New →
    Ready → Collected / Cancel, products with flavours/sizes, stock, hide, photo upload — and
    "Joined in the app" members, the join code on Today.
  - **App**: the Shop tab joins the gym with its code; real products and photos (cached for
    offline), bag, "Place order" (pay at the desk), My orders updating every 10 s, cancel,
    leave; "See a sample shop" keeps the S1 demo.
  - Reviews: SQL + panel (no security holes; 4 should-fix fixed), app (2 fixed). **Tests:** app
    1,977 vitest, panel 442. Phone runs 38171234386 and **38177927296 on 4bfadf4: all parts
    passed**, the shop tour joins FORGE1, orders and cancels, the shaker's photo shows; rest
    alert sound + vibrate; crash scan clean.
- 2026-10-15: **Exercise demo clips — pipeline + first 2 clips (no app change yet)** —
  `tools/exercise-anim/`: Blender 4.5 LTS + MPFB (CC0 MakeHuman athlete, CC0 Mindfront "Aksel"
  muscle normal map, our own shorts/dumbbell/bench/shaders), 19 muscle masks keyed to the app's
  muscle names, IK hands locked to the handles, JSON recipe per exercise, Cycles CPU (8 s/frame,
  ~12 min/clip locally). Clips: `incline_dumbbell_press` (WebP 305 KB, MP4 100 KB) and
  `lateral_raise` (247 / 92 KB), 3 s seamless loops, 480 px WebP for expo-image. Cloud batch:
  `.github/workflows/exercise-clips.yml` (manual; one job per recipe, publishes to the
  `exercise-clips` release). How-to: the `making-forgeai-exercise-clips` skill. Not wired into the
  app yet: the demo sheet still shows the Everkinetic drawings.
- 2026-10-16: **v0.45.0 — member icon inside the launcher's trim; the rep range in use everywhere** (73e738a, a6f35a8).
  Member app icon: hexagon 0.80 -> 0.62 of the adaptive layer (its points no longer touch a round
  launcher's edge). Settings -> Rep range on Strength / Muscle / Higher reps: the routine editor
  shows "3–6 reps, from Settings -> Workouts -> Rep range (Strength)." instead of steppers that
  changed nothing; the AI coach's routine lines use the range in use.
- 2026-10-16: **Admin app import: payments lists** (e539077, 68d4ece, 5deb551; deployed). One row per
  payment: a repeated mobile WITH the same name adds its plan and payment to that member (a
  different name is skipped: families share mobiles); "Payment date" column dates receipts; a
  running total or falling balance adds only the new money, capped at the price; typos within 3
  days match the same plan; a failed run says Undo first. Lesson a-piped-build-hides-its-failure.
- 2026-10-16: **Admin app import: several sheets, old .xls, web pages and Excel 2003 XML saved as .xls** (bc7f4b6, 990e5a3; deployed).
  Every sheet is read; the import opens the sheet with the most DIFFERENT mobile numbers (fewest
  repeats breaks a tie, so Payments never beats Members) and a Sheet picker switches. Old .xls,
  web-page .xls and SpreadsheetML go through SheetJS 0.20.3 (cdn.sheetjs.com tarball, lazy 500 KB
  chunk) with RAW day numbers: cellDates put every date a day early in India (review; lesson
  excel-dates-can-land-a-day-early-in-india). Pressed through: a 3-sheet .xls opened "Members".
- 2026-10-16: **Admin app: "Undo this import"; admin app icon** (73e738a, a66c162, 3dbd9d4, d3a181d + this commit).
  - Members -> Import -> "Past imports": each import still in the gym (time, counts) with "Undo this
    import" -> what goes and what stays -> "Yes, undo it". Owner only. logic/undoImport.ts keeps
    everything the gym used since: a term with a desk receipt or any later save (extra days,
    freeze, cancel, PT) keeps its imported receipts; a used imported member (check-in, enquiry,
    desk sale) keeps all the file gave them; a plan a kept term uses stays. Online in 900-row parts.
  - Server 0017 (APPLIED LIVE 16 Oct): crm_push lets the owner delete member / plan / membership /
    payment rows only when the stored data has an importId; front desk OWNER_ONLY. Test
    supabase/tests/0017_undo_import.sql passes in CI and on the live database (no rows left).
  - Pressed through locally (demo gym, server answers faked like the CI crawl): import 2 -> undo ->
    both members and the new plan gone, the gym's own plan kept; Keep it; Hinglish at 375 px.
  - Admin app icon (the panel installed from the website; never "team"): ember tile + dark hexagon,
    admin-*.png. Member app icon: hexagon 0.80 -> 0.62 of the adaptive layer (ships in v0.45.0).
- 2026-10-16: **Wear OS watch app (v0.46 scope; ships with the next tag)** (2fea79f, a8bffcc, c420de0,
  3065ce2, d42f2e2, 34119fe + this commit). Owner's scope: the watch shows and buzzes for rest timers
  and shows heart rate from the watch sensor. Why an app: a bridged phone alert is muted on a Pixel
  Watch while the phone is in use (Lesson pixel-watch-mutes-while-the-phone-is-in-use).
  - Phone (modules/forge-rest, WearSync.kt + play-services-wearable 20.0.1): urgent Data Layer items.
    `/forge/rest` {startedAt, endsAt, next, ended, seq} from RestCard.show / add; {endsAt: 0, ended:
    false} from clear / settle; {endsAt: 0, ended: true} from fireEnd. `/forge/workout` {active, title
    (the live card's exercise), seq} from WorkoutCard.show / hide (with words) / clear, sent only on a
    change. seq = the clock or last+1. No Play services: logs only; API_NOT_CONNECTED stops it for the
    run. Phone permission list unchanged (38, checked in CI).
  - Watch (apps/mobile/android/wear; Kotlin 2.1.20, Compose for Wear 1.4.1, AGP 8.12; applicationId
    com.forgeai.app, namespace com.forgeai.wear, minSdk 30, target 35; versions from
    appVersionCode/Name). ForgeListenerService -> WatchState (prefs + Compose state, older seq
    dropped); the screen also reads the phone's items on open. RestAlerts: alarm-clock alarm at the
    end, Ongoing Activity "Rest #time#" countdown (watch face / Recents, tap opens the app), at the
    end a 3-pulse ~1.5 s buzz (alarm usage) + "Rest is over · Next: ...". A phone "ended" buzzes the
    watch only if its own alarm has not and the end is within 60 s; a rest that arrives already over
    buzzes only within 5 s. Screen: resting = countdown in an ember (#F26B2A) ring (+ small heart
    rate); workout open = live BPM (Health Services MeasureClient, only while visible; BODY_SENSORS +
    health.READ_HEART_RATE asked on first open with notifications; "—" until a reading, plain words
    when refused, tap re-asks or opens settings); nothing open = "Start a workout in ForgeAI on your
    phone". Vector icon traced from the ForgeAI mark. RestTextTest (JVM, 7 tests).
  - settings.gradle includes :wear only with -PwithWear=true: phone-only builds unchanged.
  - CI: wear-build.yml (manual) builds :wear:assembleRelease + :app:assembleDebug, runs the watch
    tests, checks package + phone permissions, and same_signer.py (phone and watch must show the same
    certificate on API 30-36), as Gradle signs them and after a key-rotation dry run with a throwaway
    key through sign_rotated.sh. Runs 38858485944, 38859248515, 38859850478 failed (Guava not on the
    compile classpath; TimerPart has no countDown flag; `visible` clashed with Activity.setVisible;
    lint wanted androidx.fragment 1.3+); **run 38860483576 on 34119fe green** (watch APK 0.9 MB).
  - release-apk.yml: `assembleRelease :app:bundleRelease -PwithWear=true`; the watch APK is signed in
    the same step with the phone's OLD/NEW signers and lineage (sign_rotated.sh), checked by
    same_signer.py, uploaded and published as forgeai-<tag>-wear.apk. release_checks and the update
    proof now pick the phone APK by name (phone_apk_asset; unit-tested), never the -wear one. Not run
    (no tag).
  - Review fixes (9389df0, def26f1; **wear-build run 38863936120 green**): the phone's "Rest is over"
    carries bridge tag "rest-over" and the watch excludes it (BridgingManager, wear-phone-interactions
    1.1.0) only while its own notifications are allowed, so one card and one buzz; the rest card
    (Done / +15 s / Skip) still bridges. /forge/rest carries ringThroughDnd: the watch buzz is
    notification usage (DND / Bedtime silence it) unless that is on (alarm usage + alarm category). A
    saved rest 60 s+ past its end reads as none; BootReceiver (BOOT_COMPLETED, MY_PACKAGE_REPLACED)
    and opening the screen re-arm a running rest and drop a lost one. Heart rate: status reset on
    each start, Health Services capabilities checked first ("This watch has no heart-rate sensor").
    Notifications off: idle and heart screens say the watch-face countdown needs them + Allow.
- 2026-10-16: **End-to-end audit C1 (live workout) + C2 (numbers) fixed** (6d68d32, 05177bf, 215b263,
  179375e; ships with the next tag). Findings and statuses: Audit/e2e-v2/C1-live-workout.md, C2-numbers.md.
  - Live workout: a past workout being logged starts no rest / "Rest is over" (afterTick moved to
    services/tickFollowUp.ts, skips every correction); "Count it" stays counted (countedUntil);
    PREVIOUS matches drops to drops (PrevSet.setType); an edit leaves out saved sets you untick (and
    says so over Save; rows typed while editing still save); record pop-ups never replay; RPE on an
    empty row says what is missing; a new drop row never hints the top set's weight; Target line
    41.25 kg (not 41.3); card tags wrap; Finish counts warm-ups apart; empty time box "—"; deleting
    a ticked set ends its rest; the typo question follows every tick path (RPE sheet, rest card).
  - Numbers: one "Last 12 months" rule (the 12 months ending today, lib/date twelveMonthsFrom) on
    Profile (first bar cut to the span), Statistics and exercise charts; Statistics headline counts
    each set once; the overload gate now covers "Estimated 1-rep max" (owner rule: never a lighter
    set doing more reps; records are derived, nothing to repair); record and chart weights 61.25 kg;
    Measures "since 12 Mar 2023"; streak / rest days read with no 3-year window; exercise chart "12
    months"; Statistics week labels day first; "Records" counts lifts per workout (D10).
  - Kept: C2-2 (owner rule: 12 full weeks ending this week = the current bars). Skipped: C1-10 (DND
    bell) needs native — forge-rest must report Do Not Disturb to JS.
  - **Tests:** 2,702 vitest green (auditC1LiveWorkout 18, auditC2Numbers 13, each failed before its
    fix); typecheck 0; silent-catch and promise ratchets at baseline.
- 2026-10-16: **End-to-end audit C7 (admin app) fixed: 44 of 45** (1d44899, 62945f0, a11e32d, 131e15a,
  57b7b33, 32f6f7f, aef56e8, 3918a08, efeceba, 9e873f3, a334deb; panel NOT deployed). Statuses:
  Audit/e2e-v2/C7-admin-app.md.
  - Money: a fee pressed again after "no internet" is saved once (C7-1: each sheet press has a
    requestId kept on the record; the push id only de-duplicates the same push). Imported members
    are not charged the joining fee again; a cancelled unpaid plan's fee is charged on the right one.
    No plan on top of one paid ahead. Wrong GSTIN / blank gym name refused. Profit counts shop
    orders handed over. Receipts carry who took them (Money: "Taken by", filter, Excel column).
  - Front desk: at most 10% off the plan price, joining fee as listed for a new member (owner:
    anything). Panel says so; server 0019 enforces it and stamps who took the money.
  - Import: Rs. 1,500/- style fees, Total/Paid/Due Fees, Joining Fee and Member ID columns,
    family mobiles, gym vs PT on the same dates, running "paid so far", split files, hand-typed
    duplicates, US dates, discounts, undatable plans, newest-first lists, UTF-16 files, old .xls
    birthdays; imported receipts get an IMP/ series; Undo keeps edited members and voided receipts.
  - Screens: every sheet fits 390 px (overlay column minmax(0,1fr)); typing keeps focus on redraws
    (Sheet onClose in a ref — the root cause, verified live across the 30 s shop tick); cancel
    busy/one save; Starts in N days; Cash default; "Kis din mile" on sale; above-price asks once;
    Hinglish for branding/photo/save/message words and plan history.
  - Skipped: C7-34 (two members on one mobile) — owner decision, touches QR check-in and app links.
  - **DB:** supabase/migrations/0019_staff_discount_and_taker.sql + tests/0019 (RESULT PASS 26 checks,
    CI run 38876053168); the 0018 test's desk discount moved to 10%. **Not applied live.**
  - Review fixes (0a0b004, 7d03e14): a PT plan on a gym plan's dates is never merged into it (hand-sold
    or an earlier file); the same file imported twice adds nothing (a day with a receipt is skipped);
    the desk asks the joining fee only of a member with no plan yet; going online never stamps the
    owner on old receipts and sales; a desk receipt is always stamped, import mark or not.
  - **Tests:** panel 806 vitest green (71 in auditC7*/sheet tests, each failed before its fix);
    tsc -b 0; panel silent catches and promise ratchet at baseline.
- 2026-10-16: **Audit v2 phase B: new automatic test gates** (1da755f, 90dbbfb, 5e46c99, d5492d3).
  Findings: Audit/e2e-v2/B-gate-findings.md.
  - qa-device.yml inputs: `api` 34/35/36 (google_apis x86_64), `profile` default/owner (density 480
    = 360 dp, font 1.3, Asia/Kolkata for EVERY part; P7 puts back the profile's font), `only` = a
    list (w, dnd, longrest, anim, mk), `extra` = opt-in parts added to a whole run. Only a whole
    API 34 default-profile run can open the release gate; all others are named "(partial ...)".
    Job limit 170 → 240 min. The default whole run is unchanged.
  - New parts (opt-in): DND (priority-only DND; Ring through off = reminder on rest-over-sound,
    silent; on = alarm on rest-over-alarm-sound, sounds; notif.py over-is), LONGREST (2:00 rest
    asleep, a 0:30 rest right after inside Android 15's cooldown window, then the 2-min alert
    timeout brings the live card back), ANIM (animation scales 1: reduce motion off; live workout,
    sheet, record pop-up), MK (Monkey, app only, seed 20261016, 12,000 events ≈ 10.5 min; fails on
    crash/ANR or the qa_report scan of its logcat).
  - ci.yml: expo-doctor warn-only (3 of 22 fail, incl. the Hermes V1 memory regression in expo
    56.0.23). Panel crawl: axe-core (@axe-core/playwright 4.13.0) on 22 pages × 2 widths × 2
    languages; critical fails (0), serious warns (receipt grey text 3.89:1).
  - Runs: 38866487837 (longrest, API 35) green; 38866490224 (mk) green; 38870022515 (dnd+anim, API
    36) green after fixing `set_dnd on` = total silence (38866492454, 38866485489 red on that).
    **Owner whole run 38870025551 (API 34, profile=owner, + all extras): 23 of 54 parts red.** The
    new parts passed. The old flows assume 411 dp / font 1.0 (checks below the fold, then cascades
    from part A). Monkey logged `[ForgeErr] workout photo` for a refused camera permission.
    Unconfirmed: W3 keypad over "Skip rest", I2 missing "Notifications are off", P9 toast.
- 2026-10-15: **v0.44.0 — owner's gym-test fixes: RPE one-tap sheet; the rest sound never changes**
  (34db130 + this commit). Owner testing in the gym ("Keep adding the improvements I send in the plan").
  - RPE: the RPE cell opens its own sheet (RpeSheet.tsx): 10 -> 6 with meanings, ONE tap saves and
    closes, no check mark; Clear RPE when set. The set-type sheet is set type only and closes on a tap.
  - Rest sound: with the screen off "Rest is over" played the phone's default tone; the open app
    plays its own rest-done.wav. New channels rest-over-sound / rest-over-alarm-sound play that same
    sound (module raw forge_rest_done, kept from the shrinker); old rest-timer / rest-over-alarm
    deleted; the JS no longer makes rest-timer on a build with the native card. Phone test checks
    the channel's sound URI after part A.
  - Watch did not buzz (no watch workout): code checked against Google's bridging rules — "Rest is
    over" is not local-only, not ongoing, clearable, HIGH (DEFAULT with the app open). Most likely
    the Pixel Watch app's "Mute notifications" under Watch (mutes the watch while the phone is in
    use, i.e. app open in the gym), or ForgeAI off under its phone-app list. The cloud phone cannot
    pair a watch, so this stays the owner's check.
  - Also in v0.44.0 (56fb3c4, 8b7c0c9, e83e470, 0bc15c0 + this commit):
    - Record pop-up: confetti and the record type named ("Most reps", "Heaviest weight", "Most
      lifted in one set / workout"); 4.2 s, an X button; last-time pop-up 3 s.
    - Exercise History during a workout shows the current workout first, marked as current.
    - Press-and-hold drag of exercises in the LIVE workout (all cards shrink to their name row, a
      buzz at each crossing), like routines. Phone part J3.
    - Rest starts on the RPE tap (no second tap on the check); checks no longer buzz on scroll.
    - Science-based suggestions: Settings -> Workouts -> Weight jumps (Small / Standard / Large,
      ~2.5/5/10%) and Rep range (Match my goal / Strength / Muscle / Higher reps). Review fixes:
      gym plates only when Plates and bars was changed, every barbell suggestion loadable, Small
      caps the beginner fast lane, an explicit rep range applies to every row (the routine view
      shows it), warm-ups scale with the working weight, later sets never below the range.
    - Forgotten Finish: no set ticked or typed for an hour pauses the workout timer itself,
      back-dated to the last set + its rest ("Paused at 7:12 pm: no sets for an hour"). A tick or
      typing resumes it; then "Timer paused 7:12 pm to 8:10 pm while no sets were logged. Count it"
      on the workout screen and the Finish sheet gives the time back (a member who logs at the
      end). Not while the hold timer is open; checked 3 s after coming back so shade/watch ticks
      land first; no auto-pause when a manual pause ended after the last set (Finish asks instead).
    - Phone test: J3's screen read retries and falls back to `maestro hierarchy` (the live clock
      can stop uiautomator finding an idle screen; run 38692714816 got no file).
- 2026-10-15: **v0.43.0 — QR self check-in; database safety check and promise ratchet in CI**
  (49fcac0, e93a2cd, 4f4420a, 34dcbd8).
  - QR check-in: panel Attendance -> Check-in QR poster (print / picture) of
    forgeai.aakashpahuja.in/c/<JOIN CODE>. The app opens "Check in at <gym>" (App Link /c/), one tap,
    asks the mobile once; the server (0015 + 0016) matches it to the roster by number and writes one
    visit a day (source 'app', India's date) under the gym lock. The register shows an "App" tag
    and, for app check-ins, the member's plan state and money due. Phones without the app get a
    web page (worker /c/*). Phone part INV-f (F1 join, F2 tap + number + first name + "see the
    desk", F3 already in + Leave).
  - Safety review (1 high, 3 medium, 4 low), all fixed in 0016 + app: the number from Join is not
    trusted (only a number that matched once); 3 typed numbers a day per member and 20 misses an
    hour per gym (stops a script making new keys to guess numbers); code required; a number is kept
    only when it matches; Leave clears it; planOk; TOO_MANY_NUMBERS; lock only before the write;
    one tap so a forwarded link checks nobody in; exact 6-character code. KNOWN LIMIT: the poster
    code never changes, so a member who has the link can still check in from home with one tap; a
    code that changes daily would close it.
  - CI database job (audit pick 6): a throw-away local Supabase applies every migration, runs the
    plpgsql lint, then supabase/tests/*.sql (security.sql: RLS on, fixed search paths, the exact
    anon / signed-in function lists, every table empty for anon, gym A never reads or writes gym B;
    the check-in test, 24 checks). Same tests pass on the live database.
  - CI promise ratchet (audit pick 4): type-aware ESLint (floating / misused promises, empty
    catch); mobile 0 (5 fixed); panel 37 -> 0 (Button catches and logs an async handler's error).
  - Branding leftover (queue item 2, 0986822 + review fixes ce8783e): on Android 13+ a phone in a
    branded gym starts on a plain screen (setSplashScreenTheme, Theme.App.SplashPlain kept from the
    release shrinker), so the gym's logo is the first logo; Leave brings ForgeAI's back. Phone part
    BR checks the ForgeSplash log order.
  - First phone run 38660884469 on 8f95a62 failed: INV-f2 typed the second number after the first
    (test fixed: clear the box); part A got "Couldn't start the workout" with no reason logged, and
    B0/B/H3B/H3C/P2/W followed. Every failed guarded action now logs [ForgeErr] (lib/guardedAction.ts)
    so the next run shows the cause.
  - Rerun 38671642219 on c7e6f8f: every part passed (P2/W rows are the summary's usual split into
    P2A/P2B and w1-w4); no [ForgeErr]; the start failure did not come back (cause unknown, now
    logged if it does). INV-f screens read; BR start-up screen order OK. Tagged v0.43.0 on c7e6f8f.
- 2026-10-15: **v0.42.0 — the small Hevy gaps: pause the workout, your gym's plates and bars, share
  picture Story size and See-through, photos on a workout** (94bdf98, fb73ad5, 1f05da3, cab3c94, 67d5925).
  - Pause (Hevy: tap the duration -> Pause / Resume): pausedAt + pausedTotalMs on the draft (survives
    a restart); saved ended_at = start + time trained so every reader shows the real duration; rest
    timers keep running; a tick resumes. Phone part P2: label unchanged after 70 s, then resume.
  - Plates and bars: switch off plates the gym lacks, add custom plates, pick or type the bar (kg and
    lb kept apart); calculator uses only plates that are on, fills heaviest-first exactly as before
    and searches only when that cannot make the weight; nearest loads below/above. Phone part P1.
  - Share picture: Post (1080x1350) or Story (1080x1920, clear of Instagram's bars); Dark or
    See-through (transparent PNG, white words + shadow); no new figures. Phone steps in part D.
  - Reviewed: no high findings; lb stacks restored; P1 checks the switch really turned off.
  - Photos on a workout (67d5925): up to 4, private, on Workout complete / workout page / Edit;
    feed thumbnails; removed with the workout and by Erase all data; not in the Drive backup.
  - First phone run 38631192810 failed only P1/P2A: their YAML could not be parsed (a heredoc ate a
    backslash); fixed 637b45b, and CI now parses every qa/*.yaml first. Panel (live): Front desk
    (Staff) limits, panel crawl in CI (51903dd).
  - Phone run 38648169401 on 9dedb0a: all parts passed (P1 plate off, P2 9:32 held while paused, photo
    sheet on Workout complete read from the screenshots). Tagged v0.42.0 on 9dedb0a.
- 2026-10-15: **v0.41.0 — press-and-hold drag to reorder routines; Save my measurements; panel steps
  3-5 (live) + 0012/0013** (owner asleep: "continue working till end").
  - Routines: hold a routine card ~350 ms, drag within its folder (as Hevy: "tap and hold on a routine
    to activate drag-and-drop"); DragList (gesture-handler Pan + reanimated; heights on the UI thread,
    held card keyed by id, only a real release saves); maths in tracker/lib/dragOrder.ts (tested).
    Phone test part J2 drags Push A below Pull A with stepped motion events, reads the order back from
    a uiautomator dump, drags it back. Reviewed (1 high, 2 medium) and fixed.
  - Save my measurements (Settings -> Export & import): CSV of weight, fat %, measurements by day,
    Hevy API field names, units by the app setting, refuses on the sample member.
  - Server: 0012 security advisor clean-up (no unintended anon-callable functions; fixed search_path
    on 7); 0013 enquiry/expense record kinds.
  - Panel (live): step 3 home tiles in the rivals' order with lists that match each number, 5-item
    phone bar + More; step 4 WhatsApp typed messages (fees, ending, ended, birthday, welcome,
    receipt) + one-by-one queue; step 5 Enquiries, Expenses (profit), Freeze / Extra din. Reviewed
    (9 findings) and fixed.
- 2026-10-14: **v0.40.0 — audit toolkit first picks, 9 silent failures fixed; panel English | Hinglish
  + install as an app** (8e6c84d, ae7aebc, f8e5ad3, 05a3a95 + this commit; owner: "research skills /
  repos for professional audit... enough is enough", then "go ahead").
  - Audit toolkit (Audit/audit-toolkit/RESEARCH.md): silent-catch ratchet in CI (app TS 304, panel 12,
    Kotlin 60; may only fall; a deliberate quiet catch says `quiet:` + why); the phone test fails on
    any ForgeErr/ForgeHealth warn line, native or JS ([ForgeErr] in ReactNativeJS); new part P0 takes
    the camera permission away and requires Android's camera question + the app's "Camera not
    allowed." message; release gate (phone_gate.py) now also requires a green ci.yml run.
  - CI had been red since v0.38.0 (panel tests could not load on Node 20: the Supabase client was made
    at import and needs WebSocket) — client now made on first use; lesson
    D:/Brain/Lessons/release-gate-ignored-red-ci.md.
  - Silent-failure sweep (Audit/audit-toolkit/SILENT-FAILURES.md), fixed: Erase all data / Remove demo
    leave only after success and name what failed; reminders say "Couldn't set reminders. Try again."
    instead of "Set."; widget Add re-counts on return and shows the long-press hint if none was added;
    "Open Health Connect" failing says where to go; workouts that miss Health Connect are kept (newest
    500) with "Send again" (only while on; Stop clears); Coach mic no longer vanishes (says why; voice
    typing off has its own words); food-photo upload failure says so; import kg/lb or date answer
    re-read blocks Import while reading and undoes on failure; widget/shortcut Start failing says
    "Couldn't start <routine>." Reviewed (3 medium + 5 low), all fixed.
  - Panel (live 14 Oct): English | Hinglish switch (~1,050 strings, CSVs and the printed receipt stay
    English, switch redraws without reloading the gym), install as an app (manifest, icons,
    pass-through service worker, "Phone par app lagao" card + phone banner). Reviewed, fixed.
- 2026-10-14: **v0.39.0 — Gym panel step 1 (records online + sign-in with an owner-made code), and
  the Health Connect "Connect" fix** (76e1a2a 0010, c68eba9 0011, 07dbe13; owner: "give GYM owner the
  option to generate the OTP to give to user till we integrate real OTP service").
  - Server 0010 + 0011 (live, tested in rolled-back blocks): gym_staff (name, Indian mobile, owner |
    staff), gym_signin_codes (6 digits, one use, 30 min, hash only), gym_sessions (session keys;
    _owner_gym accepts them so every owner_* call works), crm_records + gyms.crm_version
    (crm_pull since a version; crm_push all-or-nothing with a base version -> STALE, and a push id
    remembered a day -> a resent push returns its first version). Only owners manage people/codes.
    Sign-in tries counted per mobile per caller IP (5 / 15 min) and per mobile overall (50 / 30 min),
    advisory lock per mobile, one reply for no/wrong code, wrong guesses never burn a code, a new
    code clears the tries. Only check-ins can be deleted (data kept). New gyms: 5 an hour per caller.
    owner_retire_key after a gym goes online. support_make_signin_code for a lost-every-device owner
    (SQL editor only).
  - Panel: CloudCrmData runs each action on a private LocalCrmData copy (same checks + receipt
    series), pushes only changed rows; STALE -> pull + redo; failure -> same push resent twice, then
    kept and sent first (if it lands then, the next action stops and says so); 15 s refresh; one
    queue. Welcome: Sign in / Set up your gym (online) / demo. Settings: Put your records online
    (re-reads the browser copy until stable; demo gym excluded), Staff & sign-in screen (add, make
    code with a WhatsApp message in English + Hinglish, sign out everywhere, remove). Tested live end
    to end: create gym -> member + check-in on the server -> staff added -> code -> wrong code
    message -> staff signed in, sees the owner's member, cannot make codes -> demo gym (1,909 rows)
    copied up in 2.5 s -> reopens in 2 s. Test gyms deleted after. Review: 8 findings, all fixed.
  - App: Health Connect "Connect" did nothing on Android 14+ since v0.27.0 (androidx-only
    REQUEST_PERMISSIONS intent sent by startActivityForResult -> ActivityNotFoundException,
    swallowed). Now launched through the activity-result registry; errors logged (ForgeHealth);
    "Open Health Connect" offered after Connect when access is still off; on 14+ it opens ForgeAI's
    own permission page first. QA part I now revokes the health permissions first, requires
    "Connect" and the system permission screen, and fails on a ForgeHealth "did not open" line.
    Why the audits missed it: Maestro's launchApp grants every permission by default (now denied for
    the two health permissions in part I), so Connect was never pressed with nothing allowed (Audit/audit-toolkit/RESEARCH.md; queue item 0).
- 2026-10-14: **v0.38.0 — invite link + front-desk QR, and gym messages (Phase 1: inbox)**
  (49db908, 1561d2e, a17e394, e21ec07; phone run 38537123277 passed every part incl. new INV; owner: "Start the invite link and front-desk QR, then gym
  notifications").
  - Invite link: one link per gym, https://forgeai.aakashpahuja.in/j/<CODE> (0007 gym_preview).
    Android App Link (autoVerify; assetlinks.json with the release key, Google's checker accepts
    it) opens "Join <gym>": the gym's name and logo first, then Join / "already in" / Switch gyms
    (the new gym is joined before the old key goes, so a failed join never leaves the member in no
    gym). A phone still in the welcome flow keeps the code and opens the screen after it.
    Without the app: the panel Worker (deploy/panel/worker.js, main + run_worker_first) serves
    join.html with the gym filled in (WhatsApp link preview with the gym's name and logo, the gym's
    colours), an intent:// "Join in the ForgeAI app" button that falls back to "First, get the app"
    (/app = 302 to the newest release APK), and the code as the way in. English + Hinglish.
    Panel: Settings → Invite members (the link, a WhatsApp message in English + Hinglish, copy,
    an A4 QR poster to print or save as a picture), buttons on every join-code card, and "Send app
    invite" on a member's page (wa.me only with a full +country number).
  - Gym messages Phase 1 (0008 + 0009): panel Shop → Messages (6 types with ready words, [blanks]
    must be filled, a phone preview, "Goes to N members. Send now?", Sent list with "Seen by x of
    y", Take back; offers/events 1 a day and 3 a week per gym, India days, a quick take-back within
    10 min frees the slot; 20 a day as a runaway stop; sends queue on the gym row). App: a bell beside
    the bag with the unread count, a badge on the Shop tab, the Messages inbox (shows what the gym
    sent from 14 days before joining; marks shown messages seen; a missed "seen" is sent again and
    never lost to a late list); cleared on Leave and Erase all data. member_leave now stamps
    left_at; left members are not counted or shown in the panel. Push to the shade (Phase 1b)
    waits for the owner's Firebase project.
  - Security: the /j/ page's injected JSON escapes "<" (found by review; a hostile gym name could
    have run script on the panel origin for ~40 min before the fix went live; no gym name holds <
    or >). Every new SQL function is SECURITY DEFINER with search_path and RLS on, no table grants.
  - QA: new part INV (a-e): join FORGE1 from its link, the same link says "already in", RAMS01's
    link switches gyms (then Leave), an unknown code says so, and a fresh demo gym's message reaches
    the inbox and the bell's count (a demo gym per run: a lasting owner key for FORGE1 was refused).
    Two adversarial reviews (invite: 8 findings; messages: 11), all real ones fixed.
  - Research (no code): Audit/crm-research/RESEARCH.md — Jaipur gym software (GoGym4U/GGMS made in
    Jaipur lead, GymBook second), the tile home owners know, a 63-term Hinglish glossary, a gap table
    against our panel; owner doc https://claude.ai/artifact/NqVVc5LMWQmd1gT1zeayA8; queue item 6 is
    now "Gym Panel for Jaipur owners".
- 2026-10-13: **v0.37.1 — audit of v0.37.0 "the improved way" (owner: "There should be no bugs")**
  (85840de … d4fff30; findings log: Audit/v037-audit/FINDINGS.md).
  - How: 4 read-only helpers (live workout, records/charts, notifications, branding) with the
    lesson's lens; NEW phone-test part W = one real workout on a phone set like the owner's
    (~360 dp, font 1.3) pinned to Monday 1 March 2027 IST with a ~500-workout Hevy history
    (qa/tools/make_big_hevy.py), every rest waited out, the shade checked after ticks (incl. what
    a watch gets: notif.py watch), screenshots read number-by-label; partial runs via
    qa-device.yml input only=w (named "(partial w)", never opens the release gate); one
    adversarial review round (9 findings, all fixed). ~60 defects fixed in all.
  - Live workout: typed numbers shrink to fit their box (22.5/102.5 were cut at 360 dp);
    Repeat/edit of an imported workout and routine rename keep "Same routine/folder" history;
    Create keeps ticked picks; no Name box on a Repeat of a routine workout; routines rebuilt from
    a Hevy export KEEP their warm-ups / drop / failure sets (found by part W: warm-up PREVIOUS never
    showed for them); import preview label/value no longer run together.
  - Records/charts: e1RM counts reps above 12 as 12 (a lighter high-rep set is no "Estimated
    1-rep max" record; stored records rebuilt once); Profile chart: no "No workouts yet" with
    history, "—" while loading, even bar gaps; chart taps (hold keeps, scroll restores, metric
    change clears); Set records wording (+ / each), rep-record line, Statistics "12 months";
    record subtitles wrap at large text.
  - Notifications: "Complete set" / "Done" work with ForgeAI closed (OfflineTick.kt + queued tick
    applied once at next start, with the tap's own time); "Rest is over" times out (2 min) and
    clears on foreground/tick so the live card returns; one-at-a-time for notes; "All sets done"
    after the last set; cards in the gym's accent. QA: alone fails when nothing shows, live-back,
    new part H3 (Complete set with the app killed).
  - Branding: looks change only at a safe moment (≥60 s away, no workout; under the logo),
    hourly foreground re-check, unlink deferred; palette checks (accent on tint, rounded hex,
    near-white accents); logo must be in the gym-logos bucket (0006_brand_logo_check.sql, applied
    live); logo prefetch; wide logos; widgets/reminders tinted; panel redeployed.
  - Kept/for the owner: Chip outline (frozen, waiting "yes"); shortcut icons orange; reboot
    mid-rest (needs a permission); "Best workout" can pop for a lighter but bigger-volume workout.
- 2026-10-13: **v0.37.0 — the owner's first real gym session, fixed** (7e91df6 … afe840b; owner used
  the app for a full workout and compared it with Hevy screen by screen).
  - Workout: rest starts after EVERY set type (warm-ups and before drops used to start none); warm-up
    rows show last time's warm-ups; RPE in PREVIOUS ("30 × 15 / @ 9") and the RPE column at every
    width (it hid under 380 dp — his Pixel at large display size); "Last: 3 Oct · Push 1A" and a
    first-time hint; Set type sheet ✓ beside ✕, RPE 3×3; target row aligned; Create in both
    add-exercise pickers.
  - "Previous values" setting (Any workout / Same routine / Same folder — his one-folder-per-gym
    setup), frozen per workout; scopes PREVIOUS, warm-ups, Target and notes (historyScope.ts).
  - Records: new "Rep record" (heavier for at least that many reps); "Most reps"/"Best set" only
    announce at no lighter weight; the bar never drops (review HIGH). Records are derived, so old
    workouts' counts can change.
  - Exercise page: Last time as a set table; chart point stays after one tap (every line chart);
    grouped numbers; range control in the chart card; chart on the History tab too.
  - Notifications: live workout card like Hevy's (exercise, next set, picture, Complete set;
    WorkoutCard.kt, channel workout-live, phone only); every "Rest is over" is CATEGORY_ALARM
    (Notification cooldown exemption) and vibrates. Watch buzz during a Pixel exercise: owner to
    turn off Notification cooldown and "Mute notifications from phone"; a watch app if not enough.
  - Review (9 findings) fixed with regression tests. 2,134 tests.
  - Also in this release: "ELAPSED" → "WORKOUT DURATION"; Finish asks for a name only without a
    routine + "Rename workout" on a workout's page; ONE ForgeAI workout notification at a time (the
    first phone run showed the live card and the rest card grouped and collapsed, hiding the rest
    buttons — 1608189); gym branding Level 1 (ed251eb: palette engine with WCAG nudging, colours
    read at draw time — ~75 load-time copies swept, logo opening, panel Settings → Branding with
    live preview, 0005_gym_theme.sql applied live, test gym RAMS01 = RAM'S FITNESS CLUB IMPACT with
    logo). 2,190 tests.
  - Process lesson: Brain/Lessons/forgeai-audits-missed-what-a-real-workout-shows.md + CLAUDE.md rule.
- 2026-10-12: **v0.36.2 — Profile chart shows the range's total; Statistics audit** (9f338ee + review
  fixes; owner: "I selected All Time … why is it showing the total KG lifted just for Oct", "gaps
  between the months not equal", "Last 12 Weeks … showing 0 for all 3 modes").
  - Root cause: the big number was the LATEST bar (this month / this week); on a Monday the new
    week is empty, so Last 12 weeks read 0. Now: the range's total ("Kg lifted since Jan 2023 ·
    509 workouts"), a tapped bar shows that bar, "Show all-time total" (or the same bar) goes
    back. A fixed one-line caption + a fixed-height hint/back line, so a tap never moves the bars.
    "Year" → "Last 12 months" (it always was). Bars pixel-snapped; empty periods get a faint
    baseline mark; the last x label sits under its bar. Real-SQL test: all-time workouts = header.
  - Review fixes: the bars carry the range they were read for (no old bars under a new range
    name); a tap resets when the bars change; the hint is plain text, not a disabled button.
  - Statistics (helper audit): sets chart starts on a whole week/month; an empty current bar is
    not highlighted; "N sets since <date>"; no "vs before" arrows when the log is younger than
    the earlier period; "Last 12 months, against the 12 months before"; dates with a year.
  - Left: Statistics "Year" chip vs "Last 12 months" naming (3 flows tap "^Year$"); All time by
    week is ~150+ bars in the frozen BarChart; the heading "Sets this period against the one
    before" stays when nothing compares (a flow anchors on it).
- 2026-10-12: **v0.36.1 — design pass on every screen** (7b4a085 … fbe7e00; owner, on his phone's
  Profile at large text: "are you not able to judge how assymtrical and bad this looks").
  - Owner's screenshot: name twice, title wrapping with the buttons floating, "Records" alone on a
    second row. Now: title "Profile", name once, Workouts · Streak · Records in one shrink-to-fit
    row; the chart's number gets a caption ("Kg lifted in Jan 2023 · 19 workouts") — 1,67,252 kg
    was checked against his Hevy export (Jan 2023, warm-ups not counted) and is correct.
  - A designer critique of all 46 tour screens + the large-text tour found 18 issues; fixed: one-
    row rest bar, even month-report cards, weekly goal stepper, no eyebrow over Up next, finish
    summary without the duplicate record, readable disabled finish button, tiles that never break
    words, a calm exercise chart (one point per day, inside its plot, metric picker sheet,
    segmented ranges), even Calendar cards with periods, Statistics switches on the title row,
    feed share in the card's top row, workout/product titles on their own row, one status per
    order card, the placed banner clearing, even shop rows, day-first dates everywhere.
  - Panel (deployed): 21 fixes from its own critique — even card grids, readable greys,
    clearer numbers, segmented section tabs, drawn icons, product cards with aligned buttons.
  - Process: Brain rule judge-every-screenshot-like-a-designer; impeccable skill updated and
    wired to every screen review. **Tests:** 2,000 vitest; panel 450. Phone run **38219118445 on
    fbe7e00: all 23 parts passed**; screenshots reviewed by hand at normal and large text.
- 2026-10-16: **End-to-end audit C3 (routines, suggestions) + C4 (import/export) fixed: 38 of 42**
  (97a10fd, 67f1259, 4a84120, 085b8c6, 91e34c6, 8cc33c0, 2461cf6, ff42681, adddfe5, d1a1ea7, 241b344,
  cac9909, 42c14c7, daf1bca; wave-1 review items 3d8f1bd, d30722c; ratchet f043732; ships with the
  next tag). Statuses: Audit/e2e-v2/C3-routines-suggestions.md, C4-import-export.md.
  - Targets: never more than one size step from his real weight (a 1400 kg typo, a 225 kg
    "dumbbell" or an old best are skipped; heavy/light days never teach a 20 kg step; Up walks from
    a clean rung after a unit switch; past the top a bar steps by the smallest plate pair so
    Weight jumps chooses). Back-off and top sets judged apart (their rows hint last time's set; a
    routine's own per-set numbers come first); longer breaks cut more (10/20/30%); a changed rep
    range is never "Reps fell" (rule R6); goals from the last full workout; an extra set never
    blocks; the reason names the shown weight; a routine's Target reads that routine first under
    "Any workout".
  - Routines: "Follow it" and re-opening a shared file keep his edits (file imports remembered per
    row like Hevy links); a Hevy link copied again keeps renamed/reordered routines and a deleted
    second copy; editor Sets then Warm-ups; Duplicate to My routines; "Other routines" label; names
    on 2 lines, steppers wrap; the coach sees every folder's routines, each card of a lift twice,
    the plan week's RPE, and no rep range on holds; warm-ups never under the bar.
  - Import/export: PREVIOUS by set type (a trailing W row reads last time's unclaimed drop;
    rebuilt routines take each set's usual type; old drafts pair by place); Repeat keeps every
    row's type; a time-zone move never re-imports bare "Push" workouts; lb export exact; .xlsx
    emoji/accents; restore says how many workouts go; Strong keeps every set note and blocks.
  - Wave-1 review: a lighter set never sets or holds a 1-rep-max record live, in the list or in
    personal_records (e1rmRecordOf shared by save, rebuild and import; once-per-install log fix);
    a second drop row takes the drop typed above; one-day chart bar "31 Oct 2025".
  - Owner decisions (safest default built): C3-3 routine-first Target under "Any workout" (setting
    line changed). Kept: C3-17 (Rep range sets every row), C4-8 (export keeps ForgeAI
    names). Skipped: C3-31 (not reproduced, frozen Chip), C4-10 (warm-up RPE needs a reader audit).
  - **Tests:** 2,778 vitest pass (69 in the new audit files, each failed before its fix); the 3
    failing source checks (liveCard, offlineTick, v0281) read another helper's uncommitted Kotlin.
    typecheck 0; silent-catch 302 and promise 0 at baseline.
  - Wave-2 review fixes (ebdd038, b8c06fe, d5b6382, da5928d, 738dfa5): a stale routine plan wins
    only on back-off / top-set rows (main rows follow the Target and the row above); a long break
    is judged from the lift's newest workout anywhere; R6 never after a workout at that weight
    reached the range, and a 1-rep-max test day (singles/doubles) is skipped; the one-time
    lighter-set record fix runs per lift in a transaction, marks done last, 5 s after start-up;
    TG-01 restored — the gym's smallest plates only with a custom Plates and bars setup (50 -> 55).
- 2026-10-16: **End-to-end audit C6 (gym side of the member app) fixed: 14 of 16** (5bbada1,
  d69284f, 0ba67af, 2895d7f; ships with the next tag). Statuses: Audit/e2e-v2/C6-gym-side.md.
  - **DB 0020 (`0020_gym_side_retries.sql`) — NOT applied live yet (owner applies).** Green in CI
    run 38878216376 (`0020_gym_side_retries.sql` RESULT PASS 25 checks; 0015-0019 + security
    unchanged). Optional new arguments only, so old apps keep working: `member_place_order(...,
    p_order_id uuid)` returns the member's existing order for a repeated id (C6-1; unique index
    on member + id; looked up after the gym lock); `member_join(..., p_join_id uuid)` gives back
    the same member with a new key within a day (C6-6; only a hash kept); `member_check_in` counts
    one typed number once a day per member and once an hour for the gym (C6-8; md5 tag of gym +
    number) and sends `checkedInAt: null` for a visit with no real time (C6-12). The 2-argument
    `member_place_order` and 3-argument `member_join` are dropped (two overloads would make old
    apps' calls ambiguous). The app retries without the new argument on PGRST202, so a new APK
    works before 0020 is applied.
  - App: order id kept (persisted) until confirmed and a lost answer also checks My orders (C6-1);
    Leave/Erase keep only the member key until the gym confirms (`shop/pendingLeave.ts`), retried
    in `refreshGymNow` (start + hourly), join card and Erase confirm say so (C6-2); new-price line
    (C6-3); list age + product page refresh on focus (C6-4); pasted invite link (C6-5); pending
    links saved 7 days (C6-7); strict invite code (C6-9); badge = orderable count (C6-10);
    "Join <gym>?" for a typed code (C6-11); no 1970 time (C6-12); emoji-safe tile (C6-13); inbox
    cleared with a lost key (C6-15); poster join returns to the check-in (C6-16).
  - Skipped C6-14 (per-card seen + seen marks across re-joins: needs member identity on the
    server). Kept: the 90-day server purge of idle members' numbers (C6-2, needs a scheduled job)
    and Leave keeping the public logo in the image cache (Erase already empties it).
  - **Tests:** 4 new vitest files (32 tests, each failed before its fix); full suite 2,808 pass —
    the 3 failures (memberWords, unitsCoach, coachNote) read another helper's uncommitted words.ts
    work. typecheck 0; silent-catch 302 and promise 0 at baseline.
  - Wave-4a review (4b8e7d9, 14d82bb): BLOCKER fixed — a kept order id is reused only for the same
    bag within 15 min and dropped once My orders shows its order (orders carry client_order_id);
    0020 hands back only an Ordered/Ready order from the last 24 h (index no longer unique). Join
    id kept in storage 15 min; pending Leaves retried after the gym check in the background (4 s);
    another site's link leaves the code box empty, www./:443/scheme-less ForgeAI links read; md5
    tag comment says it is reversible. CI run **38882279748** on 14d82bb all green (0020: 29
    checks). Full suite 2,851 pass, typecheck 0, ratchets at baseline.

- 2026-10-16: **End-to-end audit C5 (notifications, watch) fixed: 13 of 15, plus C1-10** (bd05f96
  phone, d90d16f watch; ships with the next tag — the WATCH app must be updated too). Statuses:
  Audit/e2e-v2/C5-notifications-watch.md. Cloud build wear-build run 38879158104 green (:app debug,
  :wear release, watch unit tests; phone permissions = the approved 38, unchanged).
  - C5-1: "Rest is over" carries the live card's "Complete set" (WorkoutCard.completeAction). The
    11 Oct removal of "Done" from this alert (run 38081757903) is the device risk: if Android
    removes it early, its delete intent brings the live card back.
  - C5-3: countdown on new DEFAULT channel `rest-card-live` (silent), bridge tag `rest-card`; LOW
    `rest-card-v2` only while a watch WITHOUT the ForgeAI watch app is connected (WearSync.probeWatch:
    capability `forgeai_watch_app` from wear/res/values/wear.xml, else NodeClient).
  - C5-4 + C1-10: app on screen → new channel `rest-over-open-sound` (rest sound, notification
    usage, no vibration); `CH_OVER_OPEN` renamed "Rest is over, sounds off". `restBell()` →
    "native" / "hold" (DND, ring-through off) / "app"; restCard.ts `ringerMode()` answers 'silent'
    for the first two (raw ringer: `phoneRingerMode()`), so restTimerStore's bell follows DND. Its
    own `success()` haptic is now the one buzz with the app open. DND + ring-through + app open now
    uses the alarm channel (heads-up).
  - C5-2 + C5-6: watch app shows its own Done / +15 s / Skip (countdown) and "Complete set" (its
    "Rest is over" and workout screen), sent as Wear messages `/forge/act/{done,add,skip}` →
    phone `WearActionService` → the same RestActionReceiver broadcasts. /forge/workout gains
    text + done, /forge/rest gains done. Bridging excludes "rest-over" and "rest-card" ALWAYS.
  - C5-5 `RestBootReceiver` (BOOT_COMPLETED, MY_PACKAGE_REPLACED → RestCard.recover); C5-7
    ring-through re-sent mid-rest, Data Layer pause 5 min; C5-8 same-start re-post keeps
    allDone; C5-9 watch Finish clears its "Rest is over"; C5-10 live card delete intent re-posts;
    C5-11 OfflineTick refuses a card over 1 h old; C5-14 every usable channel checked; C5-15 rest
    card delete intent → live card back (`cardGone`).
  - Open: C5-12 (live card re-posted after "Rest is over" — lessened, needs a one-notification
    redesign); skipped C5-13 (Health Connect, outside this packet's files).
  - **Tests:** auditC5RestBell (6) + 3 source-text tests updated; watch RestTextTest +1; full
    suite 2,800 pass; typecheck 0 apart from another helper's untracked test/_audit_probes;
    silent-catch native-kt 60 → 57. All phone/watch behaviour is [device]: checklist at the end of
    the C5 file.
  - **Review round** (9e5328c qa/notif.py, 8bd051d app; wear-build 38883332525 green; partial
    phone run 38883335192 `only=dnd,longrest` green): notif.py wants `rest-card-live` /
    `rest-over-open-sound`, over-locked FAILS with no card during the rest, requires "Complete set",
    and (asleep) re-snapshots 60 s after the end (`*-hold60.txt`). Both LONGREST alerts were still up
    at +60 s with the button: the 11 Oct removal did not recur on API 34. Watch: bridging excludes
    only while the watch app's notifications are allowed, else it skips its own buzz; allow chip
    beside Complete set. Countdown = lone child of group `forgeai-rest-countdown` with
    GROUP_ALERT_SUMMARY (a fresh post per rest never alerts / wakes the screen). restTimerStore's
    haptic held on restBell "hold". WorkoutCard.hide keeps the live card while the rest card is
    cleared. Watch probe per connected node, also at OnCreate.

- 2026-10-16: **End-to-end audit C9 (every word) fixed: 38 of 48** (e18ef9d, cf19fa4, 29e4f30,
  04272e1, 2a1c412, ab229e8, 03381b3; ships with the next tag). Statuses: Audit/e2e-v2/C9-words.md.
  - S2 Drive backup: new `src/cloud/backupWords.ts` (PlainError, DriveError with a logged
    `detail`, driveStatusWords by HTTP status, backupVersionWords, shownBackupError). drive.ts
    never shows SHA-1 / OAuth / Google JSON / raw sign-in text; a fetch failure is "check your
    internet". parseSnapshot accepts schema_version <= current (older backups restore, added
    columns come back NULL) and refuses only a NEWER one with "Update ForgeAI from the Play Store".
  - Guard (memberWords.test.ts): BANNED moved to `src/lib/words.ts` (BANNED_MEMBER_WORDS +
    usesBannedWord, case-insensitive PR, 1RM/e1RM/est-1RM, "notification volume" exempt), shared
    with coachNote's noteAllowed. New readers in test/helpers/visibleText.ts: kotlinTextOf (skips
    logs, comments, @Suppress, Regex, JSON keys), stringsXmlTextOf, appJsonTextOf, plus words
    given to countWord/tell/say. Allow entries `untilCoach` (engine, services) drop out when
    FEATURES.coach is true; src/ai and the seed chat are read always (swept: record, kg lifted,
    workout, estimated 1-rep max — the design-language term).
  - Admin app: test/crm/adminWords.test.ts (C9-7 guard, green); Close = "Rehne do", record
    cancel = "Cancel karo", "Sign in/out karo"; the owner's tool is "admin app" on screen (title,
    manifest "ForgeAI Admin", install card); "Join code" → "Gym code"; payments show the year
    when the range spans years. Member app: tinyDateWithYear on records, photos, measurements,
    chart readouts, undo bars, share text; routine-from-workout names use dateWithYear; import /
    routine-file errors through importProblem.ts / routineFileProblemText (raw text logged).
  - Deferred (files busy with other helpers): C9-23 (src/shop/checkIn.ts), C9-26 (RestCard.kt
    channel name), C9-34 (src/shop Invite/CheckIn buttons). Skipped: C9-19 (design language),
    C9-20 (Hevy "RPE" header), C9-25 (owner D10). Already fixed by C7: C9-37, 38, 39.
  - **Tests:** member 2,851 pass (+ backupWords 10, auditC9Words 4, guard +16); admin 806 + 4;
    typecheck 0 apart from another helper's untracked test/_audit_probes; tsc -b 0; silent-catch
    and promise ratchets at baseline.

- 2026-10-16: **Phone test green on the owner's phone; the release gate now needs it** (32ca5ae,
  daf8090, 020d173, 02d066b, cf2c080, dd9d1eb, 5938d85, 797a336, b796539 + this commit).
  - Whole runs on 77d5c5d, API 34: **owner profile + Monkey 38921849919 GREEN**, **default
    38921852434 GREEN**. scripts/ci/phone_gate.py: PHONES = default AND owner, each covered on its
    own (the commit or a paperwork-only parent); qa-device.yml names a whole owner run
    "Device QA (owner phone, api 34 ...)"; scripts/ci/test_phone_gate.py (unittest, 9 tests).
  - Flows: sub-find.yaml (scroll to a check's element, down then up, centred, then assert) at every
    below-the-fold check; header buttons brought back centred; chart captions found upward; `only`
    takes any whole-run part (a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r br inv invf p7
    p0 m; demo seeded first when `a` is absent). New app words picked up: C3-3 "Any workout" line,
    C6-11 "Join <gym>?". W3 types the drop set (C1-7: an empty drop row's tick opens the pad).
  - App: routine-import steps open at their top (each step its own keyed ScrollView;
    routineImportStepKey.ts + test); workout photo: a refused camera is info + plain words, not
    [ForgeErr] (permissionRefusal.ts + tests); admin receipt grey 3.9:1 -> 8.2:1 (receiptContrast test).
  - Settled, not app bugs: W3 keypad (flow ticked an empty drop row), I2 "Notifications are off"
    (cascade: reminders never turned on), P9 toast (cascade: 3 sets, so "2 sets below").
  - qa_report.py: three exact React Native touch-bookkeeping lines from Monkey are warnings.
  - Audit file: Audit/e2e-v2/B-gate-findings.md ("Resolved").
- 2026-10-16: **Drive backup/restore review fixes (3)** (ships with the next tag).
  - Repairs re-run after a restore: `RERUN_AFTER_RESTORE` (snapshot.ts) clears the marks
    pr_single_e1rm_fix / pr_long_set_e1rm_fix / pr_lighter_set_e1rm_fix / link_folder_repair_v1 in
    every `replaceAllInTransaction` (Drive restore, its Undo, import Undo); a Drive restore also runs
    them at once (backupStore `rerunRepairs`, after the clock repair). Not cleared on purpose:
    hevy_timed_backfill_done (a guard, not a repair), link_guessed_exercise_types (data).
  - Backups now carry `tracker_schema_version` (14) and `member_schema_version` (2); parseSnapshot
    refuses a newer one with backupVersionWords' "made by a newer ForgeAI"; absent = older, restores.
    Caveat: apps already installed still read only `schema_version` (still 1).
  - A step after the data swap failing (clearDemoFlag) throws `RestoredUntidyError` ("Restored. ...
    Tap Restore again to finish it."); BackupCard refreshes the screens and shows it as a note. The
    retry keeps the pre-restore safety copy (in-memory `untidyRestore`, unless a workout was saved since).
  - **Tests:** test/cloud/restoreRepairs.test.ts (7, failed first); full suite 226 files green;
    typecheck 0; silent-catch and promise ratchets at baseline.
- 2026-10-16: **v0.46.0 — audit v2 fixes, the Wear OS watch app, owner-phone release gate** (tag commit below).
  - Member app: audit v2 waves 1-4 (C1-C6, C9; Audit/e2e-v2/REGISTER.md), C9-23 membership line,
    C9-26 "Rest is over" channel name (3c330f7 keeps its full settings on rename), owner-profile
    fixes (camera refusal logged, routine-import step 2 opens at its top, receipt contrast).
  - Watch app: forgeai-v0.46.0-wear.apk, same key and lineage as the phone APK.
  - Gate: a release needs a whole API 34 phone run on BOTH profiles (default + owner 360 dp/1.3/IST).
  - Admin app (deployed, not in the APK): English only (Hinglish removed on the owner's word),
    Dark | Light switch where the language switch was (color.* are CSS variables; light palette
    4.5:1+ on every plane), ~300 sentences in plainer English, "Void" -> "Cancel receipt".

- 2026-10-17: **v0.47.0 — UAT finish (cloud session), the owner's asks of 16-17 Oct** (tag commit below).
  - Member app: Settings -> Your gym has "Join your gym" with the gym code for a member in no gym
    (U-G5; the join box was only on the Shop tab). RPE tap: the sheet closes, then the set's ✓ pops
    and ticks in front of the member, then the rest starts. A small drag bar on draggable exercise
    and routine cards. Phone icon in the admin app's look. Fixes: the save-problem banner no longer
    takes taps (U-M5); no ghost keyboard / missing tab bar after the app-icon shortcut + Minimise
    (U-M6); "Coming from Hevy or Strong?" wraps at big text; 4 controls given labels / 48 dp targets
    (WP13 lint); shop buttons say "Join this gym" / "Switch to this gym" / "Open the shop" (C9-34).
  - Tests: WP4b phone parts for the last high-risk member gaps (start-up error, auto-pause, "Ended
    at", refused Finish, edit while open, merge, widget/shortcuts, photo backup); WP7 phone
    conditions (qa-conditions.yml); WP13 label/touch-target lint; WP14 pairwise phone settings (11
    rows, docs/uat/ENV-MATRIX.md). Coverage 219/330 tasks on a real screen (66%, was 209).
  - Phone test split into 4 shards in one run (build once, sha256-checked; qa_shards.py check proves
    every part ran): a whole run ~2 h instead of ~3 h 30 min. Owner decision (OWNER-INBOX #14).
  - Owner tools: docs/OWNER-INBOX.md (every idea + answer first), the private Owner inbox page
    (pick and send answers), the /inbox desktop mod (plugins/owner-inbox).
  - Research only (no build): entry machines (P8), GGMS, QR at the gate, gym icon, machine-free
    times, faster CI. Open owner decisions: docs/OWNER-INBOX.md.
  - Admin app: no code change in this release (last deployed 1f2897c5 at 8672a6b).
  - Gate runs (commit 52e8f43, the split phone test): default 39020754722 (green on attempt 2:
    shard 1's part B0 died before its first step on attempt 1; B, H3B, H3C followed from it),
    owner 39020756689, journeys 39020758474. Release review: no blockers; 3 minor items logged
    (FINDINGS U-M7, U-M8, U-G6) for the next release.

- 2026-10-18: **v0.47.1 — the three items from v0.47.0's release review, and sturdier phone tests** (tag commit below).
  - Member app: the RPE tick's ✓ pop plays once (no replay after a drag or a reopen; never on an
    unticked set) — U-M7. The RPE auto-tick fills from the set as it is when it fires (numbers typed
    in the 0.35 s wait are kept) — U-M8. Switching gyms with open orders asks the new gym first: if it
    can't be reached nothing is cancelled and the member is told, naming the new gym — U-G6.
  - Phone tests (U-T1): J3 reads the order from the list's top when no name row is on screen; UF3
    waits for any Workout-tab part; C and G use sub-find for rows that can't be centred. Same checks.
  - Gate runs (commit b43a095, first attempt): default 39074784648, owner 39074786096, journeys
    39074787606. Release review of 7af1403: no blockers; its 3 minor items fixed in f349b7c.
  - v0.47.0 published 17 Oct (release run 39052565058): phone + watch APKs and the AAB.
- 2026-10-18: **Owner inbox #12 step 1 + #11 welcome join** (not released; for v0.48.0).
  - Check-in "You're in ✓" offers the next step (pure `afterCheckIn`, shop/checkIn.ts, from the
    Workout tab's own getTodayPlan): "Back to your workout" / "Start <routine>" / "Add Push Pull Legs"
    (opens programs/gym_ppl_intermediate, which asks follow or keep) / nothing after today's workout.
  - Welcome step 1: folded "Have a gym code? Join your gym" (onboarding/components/WelcomeGymCode.tsx)
    keeps the code in shop/pendingInvite.ts like an invite link; /j/CODE opens after setup. No network.
  - Gym logo home-screen shortcut (#11 icon A): forge-phone GymShortcut.kt (requestPinShortcut,
    adaptive bitmap from the logo, redraw without asking, grey out on leave), shop/gymShortcut.ts,
    once-per-gym offer on the Shop tab, Settings → Your gym row. Kotlin compiled only by CI.
  - Owner inbox page #17 (scripts/owner_inbox_page.py): mark as read, replies, comment-only answers,
    computed "Waiting for you", `--absorb` (CLAUDE.md rule).
- 2026-10-18: **v0.48.0 — gym workout plans end to end, kg to beat, My membership** (tag commit below).
  - Gym workout plans (#6, #19): a trainer builds a plan in the admin app (/workouts) with
    exercises, start sets and kg, or starts from a ready plan, and sends it to members or a whole
    membership plan in one tap. It arrives on the member's phone as a "From <gym> · <trainer>"
    folder; a first time says the routine's start weight. Server 0024 LIVE since 18 Oct (PC,
    tests pass); admin app deployed 3944c634.
  - Kg to beat (#9): Start / Resume shows the kg to beat per exercise with the % over last time and
    a per-set plan; during the workout "done of total · next". U-M9 (line moved while typing) fixed.
  - My membership (#6): plan, end date, days left, PT used, days at the gym this month (0023 LIVE).
  - Check-in offers the workout next (#12 step 1); welcome gym code and the gym-logo home-screen
    shortcut (#11); see the entry above.
  - U-M10 (S2): a routine's own per-set weights no longer come back as stale "back-off" numbers.
  - Release review fixes (2391daf): a deleted gym plan stays deleted; old gym folders say "No
    longer sent" after leaving / removal / switching; hand-typed admin exercises need a main
    muscle so they reach the member; dumbbell kg line wording.
  - Phone flows U-Q1 (4f9434c): INV-c Leave not centred; part B drags from the list edge. No check
    removed.
  - Gate: first runs on 2391daf red on two test steps (U-Q2 part D tap under the status bar; U-Q3
    J3 at 360 dp / font 1.3: first card taller than the list), fixed in the flows at 4d651d6. Green
    on 4d651d6: default 39120213047, owner 39120214610 (J3 found the next name row after 1 scroll,
    dragged, order kept after a restart), journeys 39120216807, CI 39120212122.
  - Tag commit is made directly on 4d651d6 (this entry + the version line), because main moved on
    with notes and the inbox page script (not paperwork to phone_gate); main carries the same two
    changes. The APK's code is the same.
  - Admin app: journey J27c covers the "Ending in 1-3 / 4-7 / 8-15 days" tiles (live since 15 Oct).
  - PUBLISHED 18 Oct (release run 39128079580, attempt 2 after a hand-started CI 39128144598 on the
    tag: ci.yml ignores v* tags and d62c4a4 is on no branch): phone APK 68,975,318 B and watch APK
    2,033,849 B answer 200.

- 2026-10-21: **v0.49.0 — join with 18+ and the terms, "new version ready", Send feedback, no microphone** (tag commit below).
  - Joining a gym (Shop tab and invite link) needs one tick first: "I'm 18 or older, and I agree to
    ForgeAI's terms and privacy notice", with links to both (launch D5/D6; shop/joinTerms.ts,
    JoinAgreement.tsx). A wrong gym code is still told first. Phone flows tick it (qa/sub-agree.yaml).
  - "A new version of ForgeAI is ready" card on the Workout tab (launch C6; lib/appUpdate.ts): GitHub's
    latest release, at most every 6 hours; Get it opens the phone APK; Later hides it until the next
    version. release-apk.yml now refuses a tag that differs from app.json (review MUST-FIX).
  - Settings → Send feedback (launch H7; lib/feedback.ts): typed or spoken with the keyboard's mic, to
    the panel Worker's /api/feedback (Cloudflare D1), no name or number.
  - Microphone permission removed (launch C5; manifest tools:node="remove", approved-permissions list).
  - Keyboard (U-M6b, S2): the screen is padded for the keyboard, and the tab bar hides, only while one
    of our text boxes has the focus; after the app-icon "Resume workout" shortcut the resumed workout
    no longer has a blank band and Minimise keeps the tab bar (KeyboardRoom, keyboardIfTyping).
  - Settings → Send feedback: a very fast double tap sends once.
  - Reviews: three subagent rounds; fixes applied (version check, invite-c scroll, logged update reads,
    Worker hardening, keyboard focus check reviewed clean). Test-script faults found by the gate and
    fixed: U-Q4 (sub-agree pressed Back), U-Q5 (Leave scroll could never be centred).
  - Gate on 28dcf00: default 39621314089, owner 39621317566, journeys 39621321348, CI 39621312862
    (all green). Tag commit = 28dcf00 + paperwork (HANDOFF, this entry). Earlier gate on 7d5ea4d was
    red (UK2, BR/INV, UR) and is the reason for U-M6b and U-Q5.
  - PUBLISHED 21 Oct (release run 39638183366, tag on main, no hand-started CI needed): phone APK
    68,991,702 B and watch APK 2,033,849 B answer 200; GitHub's latest release is v0.49.0.

- 2026-10-22: **v0.50.0 — Machine in use, rest change moves the timer, Save as routine, automatic Drive backup** (tag commit below; built overnight on the owner's R-51 "keep building").
  - "Machine in use": during rest, a tap on the rest clock fills the screen with "IN USE · Back in
    1:32", the machine's name (the lift whose tick started the rest) and the live timer; I'm back,
    Back or the end of the rest closes it (MachineInUse, RestTimerBar).
  - Changing an exercise's rest moves its running rest by the difference (2:30 -> 3:00 adds 30 s;
    Off leaves it alone; the old length is the running card's own) (restRules.runningRestShift).
  - Finish screen: a member with no routines who finished an empty workout can keep its exercises as
    a routine in My routines (a button, never a pop-up) (saveFirstRoutine).
  - Automatic Google Drive backup when leaving the finish screen, for members who linked Drive AND
    whose phone has backed up before (review MUST-FIX: a new phone must never bury the real backup);
    a Workout-tab card when the last backup is over 3 days old, with the error's own words; offline
    at start no longer shows a linked member as unlinked (cloud/autoBackup, BackupNudgeCard,
    backupStore.init).
  - "What's new" card (lib/whatsNew): the first version an install meets is remembered, never
    announced, so news shows from 0.50 -> 0.51 on.
  - Send feedback and the update check give up after 15 s (lib/fetchTimeout).
  - Reviews: two subagent rounds (one MUST-FIX, minors fixed). Test-script fault found by the gate:
    U-Q6 (UF5 looked under the wrong day when a run crossed midnight in India).
  - Gate on 5a8375b: default 39647353406, journeys 39647362273, CI 39647345689 (green); owner
    39647358581 red only on U-Q6, repeated on the same code as 39664337093 (tag qa-v050-owner).
    Tag commit = 5a8375b + this entry (main moved on with the U-Q6 script fix, not paperwork).
  - PUBLISHED 22 Oct (release run 39680117943; CI 39680118695 dispatched on the tag): phone APK
    69,012,182 B and watch APK 2,033,849 B answer 200; GitHub's latest release is v0.50.0.
- 2026-10-22: **Landing page live** (owner's yes, Project Tracker #40). deploy/panel wrangler.jsonc
  vars.LANDING "live"; Worker forgeai-panel version d88dc22f (no asset changed; dist built after the
  last admin change 0379acf). Checked deploy: tsc, vitest 929 (one unnamed red on the first run, then
  5 green), journeys 45 passed (E2E_CHROME = the installed Chrome: Playwright's own chromium-1187 is
  incomplete on this PC), build. Live: /home/ 200 with the CSP, no console errors at 375 px, the top
  form refuses a short number in the page; /api/lead 400 / 201 (bot) / 405 (GET). No test lead written.
  Tracker: "How it will work" column for every backlog row not built (R-52); "Several branches"
  Planned; decision #41 (branch pricing).
- 2026-10-22: **Landing page says what it is** (owner R-54): "Gym software + member progress app" as the
  tub's statement of identity directly under the headline (never above it: no kicker), English + Hindi;
  the same words lead the page title and og:title (the WhatsApp link preview). To keep "Call me for a
  free demo" on the first screen: hero spacing tightened, headline 16vw -> 15vw, the claim and the band
  hint shortened (same facts). Button bottom at 360 px wide: 749 of 757 (was 773, below the fold
  before this change). Checked deploy: tsc, vitest 929, build, journeys 45; Worker 4af80c65.

- 2026-10-22: **R-55 batch (owner: "all the planned features and to do tasks you can finish")** — admin side live,
  member side = v0.51.0 candidate 4e5983d (gate running).
  - Block-proof address: panel Worker /sb/* -> Supabase (deploy/panel/proxy.js, stamps answers X-Forge-Proxy);
    admin (on our domain) and member app use it, switching to the direct address for 10 min on no answer, an
    unstamped answer or (member) a 10 s hang, never resending; sessions kept under the old storage key; logos
    and photos SAVED with Supabase's address (review MUST-FIX), loaded through ours in the member app.
  - Admin: GST tax invoice (title, place of supply from the GSTIN, reverse charge No, signature line).
  - Offline front desk step 1 (live 23f1fb7d): IndexedDB copy of the online gym (savedCopy.ts, keyed by a hash of
    the key, cleared on sign-out / dead key), opens offline under an "Offline mode" bar, saves refused in plain
    words; service worker keeps the shell network-first. Step 2 (main, not deployed): desk check-ins kept offline
    and sent later with their own time (flushQueued), J34 covers it. Privacy notice EN + HI updated.
  - Landing (main, not deployed): dedicated played sections (workout + new record, shop order, free notices,
    lock screen + watch), impeccable finish review round fixed; captures in apps/dashboard/.impeccable/review.
  - Research: R-google-login.md (#43), R-brand-name.md (#44); found Drive backup hidden (googleWebClientId
    placeholder) -> owner task #42 with the release key's SHA-1 (97:F8:...:88).

- 2026-10-22: **v0.54.0 — one release for 0.52 + 0.53 + R-77 + R-78** (0.52.0 and 0.53.0 were never tagged on their own).
  - 0.52.0 lines: warm-ups keep last time's numbers, dumbbell totals split, last-done from any folder,
    the progress box at the top of each exercise, "Last" beside the rest timer, bodyweight reps to beat,
    Health Connect past-workouts question, In use after each set (Settings → Workouts).
  - 0.53.0 (R-75): the finish screen's comparison opens into a per-exercise list (CompareNote, workoutCompare
    deltaReason only gives a reason that moved with the row); muscle tips for groups the last 3 weeks left out
    (muscleTipsStore hydration wait, snooze/mute keep the weekly clock); the workout code for the desk
    (shop/claimCode, same file in the admin app; nothing leaves the phone).
  - R-77: joining a gym shows the welcome opening ("Welcome to <gym>", 1.8 s) then the home-screen icon
    pop-up once per gym (GymIconOfferHost: add → confirm → how to remove the plain icon; Android cannot
    swap the app's own icon for a downloaded logo); no gym = no third tab, Gym tab, Shop once the gym lists a
    product (shop/gymTab); GymOnly guards bag, product, orders; Settings → Your gym has its own Leave row.
  - R-78: one tab-bar highlight that slides to the tapped tab, its leading edge faster than its trailing edge
    so it stretches as it moves (lib/tabPill, Reanimated springs; reduce motion jumps).
  - Undone: f98d8df made number boxes ignore touches until opened (so a drag on a box scrolls); it broke
    typing in 15 phone-test parts (run 39758056150) and was reverted in 9258c49. Known issue kept in
    CLAUDE-NOTES: a drag that starts on a box does not scroll; P7BIG falls back to a side swipe.
  - Gate on 9258c49: default 39772408594, owner 39772411860, journeys 39772415575, CI 39772408248 (all green).
    Tag commit = 9258c49 + this entry.
  - PUBLISHED 22 Oct (release run 39789841069; CI 39789833624 on main): phone APK 69,508,190 B, watch APK
    2,033,849 B, AAB 56,641,375 B; the APK link answers 200; GitHub's latest release is v0.54.0.
  - Admin + landing deployed the same evening (version bc42db80): offers step 1, claim-code check, R-76 holding
    pages (/privacy.html and /terms.html checked live), offline step 2, landing sections.

- 2026-10-23: **v0.54.1 — a drag that starts on a set box scrolls the workout page** (R-79, built while the owner rested).
  - Cause: on Android a one-line TextInput with centred text counts as able to scroll sideways (its layout is
    VERY_WIDE), so ReactEditText.onTouchEvent never gives the drag back to the ScrollView. The set boxes
    (SetRow) are multi-line now: the layout is exactly the box's width; Enter still blurs (submitBehavior
    blurAndSubmit), a pasted line break is dropped. Not pointerEvents (that broke typing, run 39758056150).
  - Proof: P7BIG swipes FROM the set 1 weight box and asserts the page moved; on the owner profile both
    navigation modes took 03a-swiped-from-box and passed (the default phone already showed the link).
  - Gate on 2385142: default 39814847937, owner 39814851301, journeys 39814871703, CI 39814846871 (all green).
    Tag commit = 2385142 + this entry (main moved on with CLAUDE.md + owner_inbox_page.py, not paperwork).
  - PUBLISHED 23 Oct (release run 39834068476; CI 39834082014 dispatched on the tag): phone APK 69,508,190 B;
    the APK link answers 200; GitHub's latest release is v0.54.1.

- 2026-10-23: **#47 AI import live (admin app)** (owner R-82: cheapest AI first, Claude fallback).
  - Panel Worker /api/ai/match-columns (deploy/panel/aiMatch.js): owners only (staff_me via the device key),
    masked headers + 5 rows (phones in any script, emails, ID numbers hidden twice), Gemini gemini-3.1-flash-lite
    (thinking minimal, 8192 out) then claude-haiku-5-5 (effort low, JSON format), 10 s each; 20 reads a gym an
    India day + 1,000 total, one atomic D1 statement (forgeai-web migration 0003_ai_usage applied 23 Oct).
  - Admin: AI fills only columns the rules left empty (marked AI); extra columns kept in the member record;
    Aadhaar/PAN columns by content (60%), numbers cut out of every value; manual matching always works.
  - Review (subagent): 1 MUST-FIX (ID column dropped by its name) + 2 SHOULD-FIX (masking gaps, Gemini thinking)
    + 4 NITs, all fixed (fc063d7). Checks: tsc -b, vitest 1032, playwright 50, panel node --test 37.
  - Deployed 23 Oct (version a2f535d8). Keys not set yet: the endpoint answers "not switched on" (503).
  - Keys set by the owner 23 Oct (GEMINI_API_KEY, ANTHROPIC_API_KEY secrets). Proved live: qa-journeys 39895450334
    step XJ7 (e2e-live/xj-aiimport.live.mjs; vite preview proxies /api to the panel Worker) matched a test
    register with Hindi column names in 6 s.

- 2026-10-23: **#49 offers step 2 built** (owner R-82: A + automatic or manual giving). Not switched on.
  - Server: supabase/migrations/0025_workout_offer.sql (NOT APPLIED; offers, members, counted dates, consent/
    reward log, group + timed messages); tests supabase/tests/0025_workout_offer.sql (71 checks on PGlite).
  - Member app: Gym tab offer card, consent first, dates only after Join, same set at most once a day; hidden
    while the server lacks 0025. Admin: Messages & offers → Workout offer (auto/manual, Ready, one-tap Give,
    owner take-back), group and timed messages; old server = "not switched on".
  - Review: 1 MUST-FIX (desk could re-give a taken-back reward) + 4 SHOULD-FIX + NITs, all fixed (30b7c36,
    a8b2928, 22f6d29). Checks: mobile 3186, dashboard 1053, journeys 53. Admin deployed 23 Oct (4d5be99a).
  - Next: owner OKs the consent words (#49) -> apply 0025 + its test in the SQL editor -> privacy notice lines ->
    member release (version bump, phone gate).

- 2026-10-23: **#49 step 2 switched on**: 0025_workout_offer.sql applied LIVE from the SQL editor (pasted in
  parts, sha256 prefix 32a6d47197e9f34a checked in the browser before running); tests on LIVE: 0025 RESULT PASS
  (71 checks), security.sql as of 22f6d29 RESULT PASS (9 checks; main's copy already lists the not-yet-live HQ
  functions). Privacy notice EN + HI got the 4 approved lines (Last updated 23 Oct). Member app v0.55.0 (offer
  card) bumped; gate dispatched.
- 2026-10-23: **#51 HQ server parts 2 and 3 LIVE** (owner R-87: "yes, apply the owner panel database parts 2 and 3").
  0027_hq_actions.sql (sha256 86004f236272103b) and 0028_hq_breakglass_and_logs.sql (abd06ca14fd6faf6) applied from
  the SQL editor; all 217 existing gyms = 'active'. Live tests: 0027 RESULT PASS (64), 0028 RESULT PASS (49);
  security.sql (main) fails ONLY on the 3 not-yet-live 0029 functions. Public key: hq_* = permission denied;
  owner_hq_access answers BAD_KEY. D1 0004_ai_limits applied. Admin app deployed (version c6fbc814: ForgeAI access
  card). HQ Worker deployed (1a94b03f) at forgeai-hq.aakashpahuja.in, fail-closed 503 until SUPABASE_HQ_KEY +
  GOOGLE_CLIENT_ID/SECRET (owner task #52); HQ_ALLOWED_EMAIL + HQ_SESSION_SECRET set. 0029 asked as #53.
- 2026-10-23: **HQ sign-in live + 0029 reminders LIVE** (owner: "B, HQ Keys are in", "yes to #53"). HQ secrets all set
  (owner pasted SUPABASE_HQ_KEY + GOOGLE_CLIENT_SECRET, type Secret); Google returned the Chrome profile account, so
  HQ_ALLOWED_EMAIL = both owner accounts; signed in, gym list loads (223 gyms, most are QA journey gyms). 0029 applied
  (sha256 8bb3d9a2725ada57); live tests 0029 PASS (60), security.sql (main) PASS (9).
- 2026-10-24: **v0.55.0 released** (tag on the PROGRESS commit after e0f701a; only notes after the tested commit).
  Member app: the workout offer card on the Gym tab (#49 step 2), automatic gym reminders scheduled by the phone with
  the owner's switches (R-86, 0029 live), paused-gym words (HQ #51), and U-M6c (no ghost keyboard room after the app was
  away or a typing screen closed: Keyboard.dismiss on background + a 0.5 s focus check). Gate on e0f701a: default
  40019013968, owner 40034087489 (rerun via qa-e0f701a-owner; first owner run's emulator never booted), journeys
  40019021892, CI 40019026334. On the way: 5 test races/infra fixes (brand-welcome pop-up, part L sheet, J38b
  headings, aiMatch hang on Node 22.23, UR typing check) and run-device-qa.sh retries a part once on Maestro's
  DeviceServerDiedException only.

- 2026-10-24: **R-97 live (web): free 3-month trial + public prices + HQ trial controls** (commit 9b3fc87, panel
  661f4677, HQ b0a35c8a). Landing: trial is the first door (hero + lid "Start free" -> /start), one layout for every
  played section (words left, stage right; phone: words, stage, list), scenes loop while on screen (stop off screen on
  the finished state, tap to pause), loosened spacing, desk-work list, "moving in privately" (AI import; claim true to
  aiMatch.js), "Pick your pack" (Starter 999 / Pro 1,999 / AI 2,999 coming / founding lifetime 29,999; prices decided
  by Claude, #30, after a 12-product market check). Finish review (impeccable-finish-reviewer, 4 captures) fixes
  applied. Admin app: /start opens Start my gym; Today trial banner (after 0030); manifest linked only once signed in.
  HQ: summary, search, filters, sort, gym CSV export (gym facts only, audited), trial and plan controls, confirms;
  works before 0030. **0030_plans_and_trials.sql NOT APPLIED** (tracker #55). Tests: dashboard vitest 1081, e2e 62,
  HQ 48, panel 40, PGlite migrations 20 files (0030 PASS 41).
- 2026-10-24: **R-98: member-facing English** — every What's new line (0.44-0.55) rewritten in plain words and checked by
  a fresh-reader subagent; lines carry an optional `go` button (opens the screen/setting); Settings -> What's new and
  the card show the last 3 updates. Global skills: obra writing-clearly-and-concisely + own `member-words` (Gemini
  second opinion via gemini_rewrite.py once the owner sets GEMINI_API_KEY, tracker #56). App 0.55.1 prepared.
- 2026-10-24: App 0.56.0 prepared (MettleUp rebrand: package com.mettleup.app, E Forged icons, Release A layout with 4 tabs, Health Connect fix, Play-install detection, APK published as mettleup-<tag>.apk). Domains mettleup.fit + mettleup.in moved to Cloudflare (registry confirmed). Gate: CI + Device QA default/owner api 34 + journeys.
- 2026-10-24: **0.56.0 gate red, all test-side (Release A flows had never run on a phone).** Device QA 40097554901
  (default) + 40097556274 (owner) and journeys 40101624114 read part by part, no app bug found:
  (1) Back from a Settings page lands on Settings mid-page, where sub-settings-open saw none of its rows and waited
  for the tab bar Settings hides (parts B, I, W1; I2 failed after it as part I never turned reminders on): it now
  looks UP for "Your profile" first. (2) Gym tab "No gym? Everything else works without one." sits below the edge
  at 360 dp / font 1.3 / font 2.0 (R, UE, BR, INV-e, INV-f3, P7BIG, P7NAV3, journeys J1 and so J2-J6):
  sub-gym-none scrolls to it, then back to the top. (3) Leaving a gym (Settings since Release A) redraws the app
  (RootFrame keyed on the theme epoch) and Settings comes back at its top: BR-WELCOME, BR, INV-c and xj-5-leave
  accept "Your profile" too. (4) Part D: "Weeks in a row" is on the Profile tab, Charts on Progress: tap Profile
  first. (5) Part UD: the export is mettleup-history-<date>.csv since R-105. Owner BR "start-up screen not
  switched" = BR stopped before its join. mobile vitest 3395 pass, typecheck 0.
- 2026-10-24: **0.56.0 gate round 2 (56880ca): default Device QA + journeys green; owner Device QA red, all test-side.**
  Owner run 40107401680: BR's Gym tab "Shop" heading and R's first product ("Whey protein 1 kg") sit below the edge
  at 360 dp / font 1.3 (membership, Check in, My orders come first): scroll to them. BR stopping there left the phone
  in RAMS01, so INV-a..f3 all met "You're in RAM'S ... Switching" (cascade; their screenshots show it) and P7BIG's
  clean-up Leave (branded: Settings comes back at its top) waited for "Join your gym": it accepts "Your profile" too.
  CI J26 (desk2.spec, 7 vs 6 pushes, also on 318905b; green on b69cf0d/6b397d6): the extra push is the desk's own
  receipt-series claim (`deskseries-2`, cloud.ts ensureDesk, sent when a money sheet opens), landing after the
  count; the refused payments sent nothing (trace). The test now waits for both claims, then also asserts no
  payment dated 7 Sep / 18 Oct ever reached the server. J26 x6 locally green.
- 2026-10-25: **0.56.1 prepared: no USE_EXACT_ALARM (Google Play blocked the closed test over it).** Play allows
  USE_EXACT_ALARM only for alarm-clock / calendar apps. Removed from forge-rest's manifest and approved-permissions.txt;
  the app manifest strips any library's copy (`tools:node="remove"`); release_checks.py FORBIDDEN fails on it even if
  re-approved (+ test_release_checks ForbiddenPermissionTests, vitest phase2RestTimer guard). Without "Alarms &
  reminders" (SCHEDULE_EXACT_ALARM, OFF by default on Android 14+) the rest's alarm stays inexact (setAndAllowWhileIdle,
  unchanged). The rest bar asks 'Hear "Rest is over" on time' (Allow opens ACTION_REQUEST_SCHEDULE_EXACT_ALARM; Not now
  waits 7 days: restAlertPrefs.exactAskedAt + shouldAskExact cooldown); Settings → Rest timer and sounds keeps the
  "Rest alerts: May be late" row. RestBootReceiver now takes SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED and re-arms
  a running rest exactly (getState already re-armed on return). QA: device/journeys/conditions allow the app-op before
  every Maestro flow; C6a denies it, checks no USE_EXACT_ALARM is installed, and the ask (new qa/xc-6-ask-rest.yaml),
  waits up to 15 min for the inexact alert. What's new 0.56.1: one line. The watch APK (sideloaded, not in the AAB)
  still declares USE_EXACT_ALARM: change it before the watch app ever goes to Play.
- 2026-10-25: **0.57.0 prepared: backup FILE for every member (R-123).** Settings → Back up and restore → "Save a backup"
  writes ONE stored ZIP (src/backup/zipStore.ts, chunked, no new native module; expo-file-system File handles) =
  backup.json (format mettleup-backup v1, packVersion 1: pack.ts records 'w' 'r' 'x' 'p' 'b' 'm' 'u' + hiddenExercises and
  libraryEdits by ref + import meta + meals/chat rows + settings per SETTINGS_KEYS) + photos/ (progress, workout, profile,
  exercise media) and opens the share sheet; free space checked first, "Saving 37 of 210 photos…". "Restore from a backup"
  (also on the welcome screen, which makes the profile from the backup): summary + who made it, Replace (wipe except
  library, photos, gym folders and gym link; same ids so order and routine links stay) or Add (same id / same content /
  isAlreadyHere start rule skip), records rebuilt (reconcilePrsForExercises), settings through each store's merge,
  Health Connect never switched on by a restore, Undo via importSafety's safety copy. Guard test backupCoverage.test.ts
  derives every stored key/field/table from the source. Tests: test/backup/* (round trip on sql.js with non-default
  next-weight rules, ForgeAI-made file, Add, Undo, no space, junk/newer refused). QA part UBK (qa/uat-bk.yaml, fixture
  qa/tools/make_backup_zip.py). copyLocal applyInTransaction caches library refs. What's new 0.57.0 +2 lines.
- 2026-10-25: **Drive backup = the backup file (R-123, coordinator).** Settings -> Backup -> "Back up now" now makes the
  same ZIP as "Save a backup" (photos + settings) and uploads it with Drive's resumable upload straight from disk
  (cloud/drive.ts uploadBackupFile, FileSystem.uploadAsync BINARY_CONTENT; mettleup-backup-<date-time>.zip, 5 kept);
  "Restore from Drive" downloads the newest to disk (downloadNewestBackup) and restores it with backup/backupRestore.ts;
  the 24-hour "Undo the last restore" copy also records the photo rows, picture files and settings it added. Old
  database-only forgeai-backup-*.json copies are still listed and restored the old way. Restoring a backup file never
  lets the import clock repair move its workouts again (import_clock_real_v1 defaults to done). Tests:
  test/backup/driveBackup.test.ts (back up -> restore on a second phone -> undo), driveUpload.test.ts.
- 2026-10-25: **0.57.0 review fixes (review subagent, 8 findings, 7 fixed).** The automatic Drive backup waits for
  Wi-Fi (the file holds every photo); a phone short of room for its photos still backs up the rest; Drive builds its
  file in cache/drive-upload/ so it never deletes a file "Save a backup" is sharing; a Drive restore checks room before
  replacing the last undo copy; a welcome-screen restore that fails removes the profile it made (no stray "Member");
  Back is held while a welcome restore runs; save and restore pause between 1 MB chunks (no frozen screen on a video);
  utf8Encode writes into one Uint8Array (no number list). Left: a failed records rebuild after Replace is only logged.
  Phone test: part W (clock in 2027) excuses only its own certificate errors (the account calls run since R-128).
- 2026-10-25: **v0.57.0 RELEASED** (tag on b0befd4, pushed from the owner's PC: the cloud session's proxy refused tag
  pushes). Play upload did not start by itself (workflow_run never fired); run by hand it crashed in the AAB upload
  (httplib2 followed Google's 308 "Resume Incomplete" as a redirect): play_common.service() drops 308 (aeef836, guard
  test). Then 57000 committed on internal + alpha. APK: releases/download/v0.57.0/mettleup-v0.57.0.apk
- 2026-10-29: **"Your growth" BUILT on branch feat/business-growth (on top of feat/owner-analytics; not merged, not deployed).**
  Owner, 30 Oct: "does buying our system truly impact their revenue and growth?" Owner-only page `/growth` (canOpen:
  seeTotals), reached from a link under "Your numbers" on Today, More, and the side menu; `/growth/print` = one A4 page
  (gym name + logo from ownerGym brand, summary, before/since table, 2 charts, months) for browser Print / PDF.
  Logic `logic/businessGrowth.ts` (pure): per month money (non-voided receipts by paidOn), active members on month end
  (gym terms, not cancelled, >= 7 days; archived members kept in the past), joined, renewed/lost/waiting by the month
  the plan ended (renewed = a later plan starting <= endsOn + 15 days, early renewal included), visits / active.
  Start = gym createdAt or the earliest non-imported member/membership/payment createdAt. Before = up to 6 months before
  the start month that have a plan ending in them (a day-one roster has none, so it never fakes an empty past); needs 2,
  else "first N vs latest N finished months" (N <= 3) and an "Add old records" card -> /members/import. Since = finished
  months after the start month (latest 12); renewals/lost use only months past the 15-day window, and the table/charts
  show "–" for those. Summary lines only with both sides; "since", never "because of"; season/prices note. CSV of every
  month. Demo: gym made 214 days ago, everything dated before marked with one importId, plus check-ins 60-400 days back
  from a second PRNG (register rows before the start, checkedInAt 0). Coordinator follow-up: the demo is what prospects
  see, so its story is a believable success: plans ending before the start lapse at 33% (+14% break), since at 20%
  (+6%), joins lean less to recent months (curve 1.1). Demo story (today 17 Oct): money +27%, active 55 -> 78,
  renewals 60% -> 76%, members lost 2.8 -> 2.2 a month, visits 6.1 -> 7.9; Sep still has a high-loss month.
  Words: member-words + Gemini 3.8 Flash pass. Research: docs/overhaul/research/R-business-growth.md.
  Checks: tsc -b 0, vitest 1356 (businessGrowth.test.ts 27 new; demo.test.ts register rows have no time), playwright
  103 passed + 1 skipped (growth.spec.mjs J-G1..3 new), crawl 33 pages x 2 widths clean, axe 0 serious.
- 2026-10-28: **0.58.1 prepared: gym notices pop up on the phone (R-153 step 1, no Firebase).** Root cause of R-151:
  push was never built (no FCM token, no sender; the inbox was read only while the app ran). expo-background-task +
  expo-task-manager (new native modules, autolinked): task mettleup-gym-notices (shop/noticeTask.ts, imported by
  index.js), registered every 15 min while in a gym with "Messages from my gym" on (Settings → Reminders; carried in
  backups); runs refreshInbox() and pops one local notification per new notice on channel gym-messages (HIGH), >3 = one
  summary; first look / notices > 7 days old are marked without a pop-up; never twice; foreground marks without a
  pop-up; tap opens /shop/inbox. Step 2 (real FCM push) planned in CLAUDE-NOTES R-153.
- 2026-10-28: **R-153 step 2 BUILT (not live): gym messages AND offers push to members' phones (Firebase FCM).**
  Sender in the HQ Worker (deploy/hq/push.js: own RS256 JWT, FCM HTTP v1 data-only messages, cron every minute + POST
  /push/run kicked by the panel proxy after owner_send_message / owner_save_offer via service binding HQ_PUSH). Server
  0038_member_push.sql NOT APPLIED (member_push_tokens, push_jobs by triggers, member_save/clear_push_token,
  hq_push_next/drop). App: google-services plugin + google-services.json, shop/pushToken.ts (save/refresh/clear the
  FCM address), push task in noticeTask.ts (marks shown so the 15-min check never repeats it). Left: live 0038 (owner
  yes), FCM_SERVICE_ACCOUNT secret, privacy line OK, release. Details CLAUDE-NOTES R-153.
- 2026-10-29: **v0.60.0 RELEASED to testers; watch app NOT on Play yet (owner must answer Play's health question).**
  Tag on af5dd2c = tested 81697eb + one release self-test fix (tracker page test read the old Waiting filter after R-184).
  Phone gate on 81697eb: Device QA default+clip 40799027591 green, owner 40824664436 green, journeys 40799034012 green,
  CI 40795951095 green. Two real app bugs found by the gate and fixed first: the feedback button covered the Calendar's
  Sunday column (hidden on Calendar) and a row's "More" button (default spot moved). Flaky steps shipped under the
  test-only rule (same step passed on the same commit, cause outside the app): owner part R (shared test gym stock 25 vs
  24, the parallel default run ordered the same shaker), owner part J ("Save and add to workout" not found; passed on
  the same commit before and after), UK2/UK3 shortcut (passed alone on 0.60.0 both profiles and on v0.59.0), journeys
  J1/J5 (passed on 81697eb). Release run 40838435757: gate, build, publish green; phone 60000 on Play internal + alpha.
  Tag was re-made lightweight (an annotated tag made the Play job's tag fetch refuse; deleting it drafted the release,
  re-published). Watch: Play answered "Track not found: wear:qa" (Google's docs name) - Play's own list for this app is
  wear:production / wear:beta / wear:internal, so the upload now targets wear:internal (50035a8). Re-run 40843843284
  uploaded the watch bundle (1000060000) to wear:internal, then Play refused the commit: "You must let us know whether
  your app includes any health features." Nothing changed on Play. After the owner answers that in Play Console (App
  content), re-run "Play upload" for tag v0.60.0 with dry run off. Admin app deployed (forgeai-panel b1724ef3); HQ unchanged.
  APK: https://github.com/aucksy/ForgeAI/releases/download/v0.60.0/mettleup-v0.60.0.apk
- 2026-10-29: **0.60.0 prepared (R-187): seven built branches on main, cherry-picked in order onto 0cafe18.** Feedback button
  (R-149), progress trio (finish-screen kg vs last time, kg per workout on exercise History, body-weight moves read every
  workout), how busy the gym is (0039 live), gym-mate profiles (0040 live), admin What's new + crash/outage alerts (#34),
  exercise clip player (lateral_raise + incline_dumbbell_press v6), watch app (next set with last time, ambient, signed Wear
  OS AAB in the release, Play track wear:qa). Conflicts: main's APPLIED LIVE 0039/0040 files and main's approved privacy
  text kept (branch PROPOSAL blocks dropped; legal_pages.py stripping kept); security.sql has both 0039 and 0040 lines.
  Watch track name checked against developers.google.com/android-publisher/tracks (prefix "wear", internal "qa"):
  play_upload.py refuses phone-style lookalikes (wear:internal...) and an unlisted custom wear: track; the watch step
  is no longer continue-on-error (red job + error annotation), it runs after the phone edit is committed.
  FEEDBACK.md release rule = R-175. Review subagents (2, one round), fixed: a mate could divide a shared workout's kg by
  its reps to get body weight (share bar weight only); busy answer >30 min old hid offline; "Fewer reps" wording; watch
  buzz late in ambient without exact alarms (partial wake lock until the rest ends) and heart-rate sensor off in ambient;
  card re-sent when only the watch lines change; crash reports never send a non-Error's details, keep stack columns,
  public crash issues carry no reported text; a failed gh call no longer skips the watch upload. Left (low): release
  run does not repeat wear-build's watch-APK permission checks; clip QA "moving" check compares whole screenshots.
  Gate: mobile vitest 3751 pass + typecheck 0; dashboard tsc -b 0, vitest 1322, e2e 99 (+1 skipped); panel 70+, HQ 53,
  watch scripts 5, CI Python 80. Release route (R-175): testers first (Play internal + alpha only), shared parts changed.
- 2026-10-28: **v0.59.0 RELEASED** (tag on c6131ba). J7 had failed on the live AI import (Gemini 3.1 Flash-Lite 503
  "high demand", Claude fallback out of credit): panel Worker now asks a busy Gemini again after 1.5 s, then
  gemini-3.5-flash-lite and gemini-3.5-flash on the same key (timeouts move to the next model, 32 s budget), then Claude
  (73b4ed6, 717958f; deployed forgeai-panel b9b74a67; live log showed 503 then ok on the retry). Journeys 40695620891 green,
  release run 40751061345 green incl. play-upload (59000 on internal + alpha).
  APK: https://github.com/aucksy/ForgeAI/releases/download/v0.59.0/mettleup-v0.59.0.apk
- 2026-10-28: **0.59.0 prepared (replaces 0.58.1, which was tagged on fecd97b but never published: its phone gate failed
  and journeys 40678520480 died on a Gradle transform flake).** Holds R-153 step 1 (15-min check + local pop-up) and
  step 2 (FCM push for gym messages and offers; 0038 live, HQ FCM secret set, admin app deployed), R-138 kg to beat =
  PREVIOUS's last time (57f3639), R-143, R-146, R-138 tail, R-145, R-152. Review subagent (one round): 3 findings, 2 fixed:
  a push before the first look whose inbox read failed saved only that notice, so the next 15-min check popped up every
  older unread one (now saves nothing; test added); the root sync acted on empty defaults after a 5 s hydration timeout
  (forgot shown notices; now waits for the real load). Left (product, LOW): the switch is on by default but permission is
  asked only when flipped. Device-only unknown: data-only push with the app fully closed. typecheck 0, vitest 3651 pass.
  What's new 0.59.0 replaces 0.58.1's line (member-words, Gemini 3.8 Flash pass).
  NOT TAGGED: Device QA default 40695609894 + owner 40695615918 green on c6131ba; journeys 40695620891 red on J7 only
  (live AI import: Gemini 503 high demand + Anthropic credit balance too low). Details CLAUDE-NOTES R-162.
- 2026-10-26: **v0.58.0 RELEASED** (tag on 33cabec; CI, Device QA default + owner, journeys all green after the
  brand-welcome flow fix). Release run 40302380878: phone-gate, build, update-proof, publish and the NEW job
  "play-upload / upload" all green: Play upload ran BY ITSELF for the first time (58000 on internal + alpha).
  APK: https://github.com/aucksy/ForgeAI/releases/download/v0.58.0/mettleup-v0.58.0.apk
- 2026-10-26: **Gym leaderboard + challenges (R-133): server 0037 LIVE, admin app deployed; member app next release.**
  Spec docs/research/R-leaderboard.md. Server: gym_member_days (per day workouts + kg, 31 days, plausibility: <=3
  workouts, <=60000 kg a day), gym_member_board (name opt-in, hidden by the gym), gym_challenges (+ results kept in
  gym_challenge_hits at the end), deletes on leave (trigger) and after 62 days (on push and reads, once a minute per gym),
  push throttle 15 s. Live tests 0037 PASS 221, security PASS 9 (CI database job too). Admin app: Challenges page.
  Member app: Gym tab card, day push after a save / on start / foreground / Gym tab, Settings → Your gym → What my gym
  can see, join screen line. Privacy notice EN + HI (owner "as written"), privacy.html rebuilt. Review: 18 findings fixed.
  Deployed forgeai-panel version ef1ac74f from a clean worktree of 835a2da.
- 2026-10-26: **v0.57.1 RELEASED** (tag on 6eef21a; CI, Device QA default + owner, journeys all green after the
  flow fixes in 6eef21a). Release run 40225623184; play-upload again did not start by itself (workflow_run never
  fires: open item), run by hand 40228526554: 57001 committed on internal + alpha.
  APK: https://github.com/aucksy/ForgeAI/releases/download/v0.57.1/mettleup-v0.57.1.apk
- 2026-10-25: **0.57.1 prepared (R-131, R-132).**
  - Welcome start view before the 3 steps: "Sign in with Google" (WelcomeGoogle: Drive for everyone,
    drive.peekNewestDriveBackup without making a folder, "We found your backup from <day> with N workouts" ->
    checkForBackup + restoreFound + refreshAfterRestore + boot; "Not now" keeps it on offer; "Use another Google
    account"; gym members keep the server-copy sign-in), "Do you train at a gym?" (WelcomeGymCode inSection), "Already
    have workouts?" (backup file, From Hevy / From Strong -> step 1), "Start fresh", demo link. A running Google restore
    holds Back and the rest of the start view; a restore forgets a Hevy/Strong pick. Words: welcomeStart.ts (Gemini).
  - Progress: SegmentedTabs Kg lifted / Sets / Duration on top; TodayGoalCard = today's Up next (getTodaysWorkoutWithTargets)
    Targets summed by the one volume rule (volumeService.plannedVolumeKg) vs the last workout of that routine with a
    working set (getLastRoutineTotals); new / pyramid (topSetOnly) / version-switch lifts are left out and named; assisted
    keeps its negative help; easy week said. History chart: 'sets' metric (SessionTotals.sets), chips hidden on Progress;
    Profile maps a stored 'sets' back to Kg lifted; the chart is read again only when the history stamp changes.
  - Review subagent (19 findings): fixed the welcome restore race, double taps, refresh after restore, the Hevy pick after a
    restore, assisted/pyramid/new-lift math, the load-mode lookup (removed), untrue lines, Profile 'sets', empty last
    workouts, chart re-reads. Left: dead WELCOME_GYM_ASK path; gym members can't pick Drive on the welcome.
  - Phone flows: 12 welcome flows walk the start view (helper). What's new 0.57.1: 3 lines (fresh-reader checked).
- 2026-10-24: **v0.55.1 RELEASED** (tag on 4aa917b; CI, Device QA default + owner api 34, journeys all green).
  APK: https://github.com/aucksy/ForgeAI/releases/download/v0.55.1/forgeai-v0.55.1.apk

- 2026-10-24: **#41 multi-branch + #36 import that never fails + #38 terms online (built, NOT APPLIED, not committed).**
  - Server: `supabase/migrations/0031_branches.sql` (gym_groups + gyms.group_id/receipt_prefix/branch_no; a branch is a gym;
    owners own every branch, desk staff per branch; owner_branches/add/open/rename_group; branch_* visitor check-in;
    B2/ receipt series enforced by trigger; member_check_in accepts another branch's QR for allBranches members;
    hq_groups). `0033_terms_acceptance.sql` (append-only acceptance with version, how, sha256(gym:ip);
    gym_create_online gains p_terms_version). Tests: 0031 PASS 115, 0033 PASS 27, all 23 suites pass on PGlite.
  - Admin app: `src/crm/branches/*` (provider + keyring, switch at the top, All branches page, Settings -> Branches,
    Visits -> Member from another branch), receipts.ts prefixes, member "Can train at every branch", TermsGate +
    Create my gym tick box, Settings line. Import (subagent): branch column / sheet per branch, Rows to check, every
    extra column kept, 13 fixtures. HQ: groups with branches and members per branch, price per branch as info.
  - Review fixes (same day): "Paid" column read by its contents (money <= Amount / yes-no flag / dates; new
    paidFlag field); paused branch no longer blocks owner removal; one lock per business for people changes;
    visitor look-ups 30/hour/branch; terms versions only from _terms_versions(); new branch copies HQ status,
    plan, trial and GSTIN. Terms check waits at most 4 s, then opens the panel (offline desks) and asks next
    open; old admin apps are not refused by the server (a gym made without a version is asked later).
  - Checks: dashboard vitest 1157, e2e 72 (+1 skipped), HQ 51, panel 40, crawl clean, ratchets at baseline.
  - Waiting: owner yes for 0031 + 0033 live; terms/privacy pages are still holding pages and have no gym-owner
    data agreement text (owner wording); deploy admin app + HQ + panel Worker (AI branch field) after the yes.

- 2026-10-29: **Gym colour from its logo (R-160), branch `feat/gym-colour-webcam` (not merged, not deployed).**
  - `packages/theme/src/logoColour.ts` (pure, no AI): opaque pixels -> 5-bit-per-channel boxes -> drop near white
    (OKLCH L>0.93), near black (L<0.17), greys (C<0.04) -> merge look-alikes (OKLab dE<12) -> score share x (1 + 0.5
    vividness), drop <2 % -> top 4. `suggestBrandColour` = the shared palette engine's own dark-app nudge (lightness
    only, hue kept) so the suggestion is exactly what members get; reports text-in-colour ratio on the dark planes
    (4.5), the colour as a shape on white (3, the printed ID card bar; yellow is reported pale, not hidden) and the
    words on it (4.5).
  - Admin app, Settings -> Branding: the logo is read from a 64 px canvas while it uploads (`readLogoColours`); a box
    under Colour shows the suggestion, "Use this colour", the logo's other colours as swatches, and plain checks;
    a saved logo can be read with "Suggest a colour from my logo" (fetches the public logo, CORS). Nothing auto-saves.
  - Storage: the existing brand accent (owner_set_brand, 0005). No server change, no migration. The member app
    already repaints with the gym accent (apps/mobile theme/brandTokens.ts), so no mobile code changed.
  - Tests: dashboard vitest +14 (`test/crm/logoColour.test.ts`), e2e `e2e/logocolour.spec.mjs` (2 journeys).
- 2026-10-29: **Webcam photo at the desk: NOT built, stopped.** No member-photo storage exists: `Member.photoUri` is
  never set (not in the form, import sets null) and only the ID card reads it; there is no member-photos bucket (only
  public `product-photos` and `gym-logos`); records are capped at 20 kB each and pulled whole, and the privacy notice
  does not cover gym-held member photos. Needed first: a PRIVATE bucket + staff-session upload/read rules (migration),
  a retention/delete rule with member delete, and the owner's privacy-notice wording.
- 2026-10-29: **Offline front desk step 3 finish (#7, R-185/R-186), branch feat/offline-desk-3, not merged/deployed.**
  - Found: step 3 itself (payments, sales, new members, edits offline; per-device receipt series D1/D2; conflicts) was
    built 24 Oct (9c832be) and is in the live admin bundle; the tracker row was stale.
  - Added: bar headline "Offline: N waiting to send." + "See what is waiting" list (outbox.ts waitingList, DeskState.list,
    ui/offline.tsx); over-paid note when two desks took money for one plan (outbox.ts overPaidP in replayRecords).
  - Server: 0041_offline_desk_receipts.sql (NOT APPLIED LIVE): an offline-series receipt of a claimed desk skips
    OVER_DUE. Test 0041 PASS 18 on PGlite; fails 4 against the 0021 rule.
  - Design doc: docs/overhaul/OFFLINE-DESK.md. Checks: tsc -b, vitest 1311, panel 63, e2e (J34b list + phone fit).
- 2026-10-30: **Message calm (R-195), branch feat/message-calm, NOT merged, 0042 NOT APPLIED.** (1) Admin app Messages:
  messages.calmNudge = one calm line above "Send in the app" from the 3rd in-app message of the India day (or the 8th in
  the 7 days ending that day); counted like capProblem (appear day, taken-back not counted); the pop-up sentence only
  once the server's rows carry "quiet" (0042 live); Sent list pill "No phone pop-up". (2) Quiet after 2 a day:
  supabase/migrations/0042_message_calm.sql adds gym_messages.quiet (BEFORE INSERT trigger: 2+ not-taken-back messages
  already on its India day), _push_job_message finishes a quiet message's push job at once ('quiet'), _message_json
  carries "quiet"; member app noticeAlerts.planNoticeAlerts never pops up a quiet one (the 15-minute check; needs the
  next member release, older apps still pop it up from that check). (3) DAY_MAX and the server's TOO_MANY 20 -> 10
  (0025's owner_send_message copied, one number changed). Tests: 0042 PASS 22 and all 32 DB suites on PGlite (0038 test
  moves its first two messages to yesterday before the paging step); dashboard vitest 1331, e2e J35c (nudge + shot).

## Next (pre-B2B2C, still valid)
- The release key is made privately on the owner's PC (never in this repo or a workflow log);
  only its encrypted Actions secrets reach GitHub.
- Candidate follow-ups: full lb unit support, richer AI coaching prompts,
  onboarding for a real (non-seeded) member, Play Store prep.

## Deliberately deferred (not bugs - scoped for the demo)
- (Pounds and miles shipped in v0.27.0 — no longer deferred.)
- A/B plan-day tie-break when a chat log contains only exercises shared by both
  variants (LOW, self-corrects on the next full log; rotation fix mitigates).
- Strength-benchmark name-matching could over-match accessories IF a main lift
  is missing (unreachable with the seed; hardening item if real onboarding lands).

## Gotchas / lessons
- CI: the `secrets` context is NOT allowed inside a step `if:` -> route it via a
  job-level `env:` and gate on `env.X != ''` (else the run is a 0-job startup fail).
- `@react-navigation/bottom-tabs` isn't hoisted - TabBar uses a structural type.
- Keep `chart.series` order (CVD-validated). Dark-only UI.
- Demo must impress with NO API key: provider defaults to `local`, seeded data.
- Seed is DELETE-first + idempotent; reset uses forceReseed() (bypasses memo).
- Commit messages with inner double-quotes: use `git commit -F <file>`, not a
  PowerShell here-string (the quotes word-split the -m arg).
- Node not on default PATH: prepend `%LOCALAPPDATA%\nodejs`.

- 2026-10-29: **Admin branches merged to main and deployed.** Merged in order: feat/owner-analytics, feat/business-growth, feat/gym-colour-webcam, feat/offline-desk-3, feat/message-calm (mobile test files of message-calm kept; they ship in the next phone release). Conflicts: crawl.mjs route list (kept /settings/news and the numbers routes), PROGRESS.md (kept both sides), migrations 0041/0042 add/add (kept main's "applied live" copies; no SQL run). Landing page: the lock-screen messages line now shows as available (English + Hindi). Checks: tsc -b 0, vitest 1396 pass, build 0, e2e 107 pass + 1 skipped (Edge via E2E_CHROME). Deployed with wrangler from deploy/panel.
- 2026-10-29: **0.61.0 prepared.** Contents since v0.60.0: spoken feedback through our Worker to Groq Whisper (R-206; his own
  Groq key, ZDR on), crash reports kept 90 days (#72 A), quiet gym messages never pop up (R-195; 0042 live), watch Ring
  redesign (R-207, glance-only), watch buzz long-pause-short. Adversarial review (1 HIGH, 3 MED, 6 LOW): fixed the HIGH
  (a 2-minute note read length 0 after expo-audio's own stop and was deleted as too short), privacy line matches the
  approved notice (#73 A), watch rest screens beat "phone not connected", "Rest alerts" also asks Alarms & reminders
  once (askedExact), double start/finish guards, clip deleted on leave even if stop fails. LOW left: dimmed phone check,
  late-answer retry, long "Rest is over" with an old phone app. Play Data safety updated and sent for review (voice
  ephemeral optional; crash logs + diagnostics). Checks: tsc 0, vitest 3761 pass.
- 2026-10-29: **F67 Install the watch app from the phone, branch feat/watch-install-from-phone (not merged).**
  - Native (modules/forge-rest, NOT compiled locally): WearSync.watchAppState (NodeClient connected nodes + CapabilityClient
    "forgeai_watch_app" FILTER_REACHABLE -> none / installed / missing; unknown on error or 8 s) and WearSync.installOnWatch
    (RemoteActivityHelper + market://details?id=<phone package = com.mettleup.app, the watch's id> on each connected watch
    without the app -> opened / installed / none / failed after 15 s / unknown); pure WearWire.watchAppState / installTargets /
    playStoreUri with JVM tests; ForgeRestModule AsyncFunctions watchAppState, installOnWatch. wear.xml already declared the capability.
  - JS: tracker/services/watchInstall.ts (pure watchCardShows etc., meta `watch_install_card` = 'done' after Not now, the Play
    Store opening, or the app seen); components/WatchInstallCard.tsx in the Workout tab's one notice slot (NOTICE_ORDER: link,
    update, whatsNew, watch, backup); Settings -> Reminders and phone -> "Your watch" (Installed / Install on watch; left out
    with no watch or no answer). Every failure shows "Open Play Store on your watch and search MettleUp." The watch app is
    not on Play yet: the link is right for when it is.
- 2026-11-06: **T79 Pay MettleUp built, NOT live.** Owner dashboard Settings -> "Pay MettleUp" (/settings/mettleup, owner only; also a
  "Pay MettleUp" link on the trial line, and a plan-due line 7 days before paidUntil): pick Starter/Pro and month/year (approved
  #30 A prices only), UPI QR + "Pay with a UPI app" (upi://pay ... tn=MettleUp <gym code>), bank details, "I have paid" (UTR +
  amount) saved as pending; status Waiting / Confirmed until <date> / Not confirmed (reason). HQ (apps/hq + deploy/hq Worker):
  new Payments page (pending/confirmed/rejected list, Confirm, Not confirmed with a reason, payment-details form) and a
  "payments to confirm" needs line.
  - Migration 0060_pay_mettleup.sql (NOT APPLIED; needs the owner's yes): platform_payment_details (one row, created EMPTY; the
    real UPI/bank details are never in git, HQ or the SQL editor fills them live), mettleup_payments, gym_payment_ledger
    (unique source+reference). ALL plan activation goes through ONE function, apply_gym_payment(gym, plan, billing, source,
    reference, amount, actor): writes the ledger row and sets plan + billing + paid_until (later of today or current paidUntil,
    + 1 or 12 months, end of IST day). HQ Confirm calls it with source 'manual'; a future gateway webhook calls it with its own
    source, and the same payment can never apply twice (ALREADY_APPLIED). No plan-based feature gating built (separate design).
  - Tests: supabase/tests/0060_pay_mettleup.sql, security.sql allow-list, dashboard payMettleUp.test.ts, hq logic + Worker
    tests, e2e/pay-mettleup-uat.spec.mjs (fake values only: test@upi / 000000000000 / TEST0000000).
  - Gaps: no receipt or GST invoice; multi-branch totals say "message MettleUp"; Pro + AI and the lifetime pack not payable
    here; any owner key (demo gyms too) can read the payment details, so use a UPI handle without the phone number.
  - TODO at deploy: add the ADMIN_NEWS entry (whatsNew.ts) for Pay MettleUp; apply 0060; deploy the HQ Worker; save the details.
- 2026-11-06: **F187 sign-in codes by WhatsApp built, SWITCHED OFF (no token yet), NOT live.** (R-383)
  - Worker (deploy/panel/phoneCode.js, routes /api/phone-code/status|send|verify in worker.js): 6-digit crypto-random
    codes kept only as HMAC-SHA256(PHONE_CODE_SECRET, id+code) in D1 (migrations/0012_phone_codes.sql, NOT applied),
    10 minutes, 5 wrong tries then dead, one use, constant-time compare. Sends Meta's copy-code authentication template
    login_code (en) via Graph v27.0 /<WHATSAPP_PHONE_NUMBER_ID>/messages. Limits on the server: per number 1/min, 3/h,
    5/day; per IP 10/h; PHONE_CODE_DAILY_CAP (200) per India day, logs "DAILY CAP REACHED" and hides the option;
    Indian mobiles only; hidden "website" bot box. Forgot PIN: same neutral answer for every number, asks counted
    whether sent or not, a never-sent code stored for numbers with no account (wrong-code answers look the same), the
    WhatsApp call runs after the answer (ctx.waitUntil) so timing says nothing. Off unless WHATSAPP_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID, PHONE_CODE_SECRET and D1 exist and PHONE_CODES != off. Logs never hold the code, number or token.
  - A right code gives a proof "v1.<purpose>.<phone>.<exp>.<nonce>.<hmac>" (15 min). Supabase 0061_phone_codes.sql
    (NOT APPLIED, needs his yes) checks it itself with the same secret (phone_code_settings row, set live, never in
    git): staff_reset_pin_with_proof(proof, pin) sets the PIN for every staff row of that number (clears tries, lock,
    lock_streak); phone_code_has_account(phone, at, sig) is the Worker's HMAC-signed "has an account?" question;
    gym_create_online gains p_phone_proof: a checked number gets a free trial only once (trial_phones) and never when it
    already owns a gym (trial ends at once; 0030: nothing locks); signup_check_required (default false) makes the check
    compulsory. Re-running 0034 puts back the old gym_create_online: re-run 0061 after it.
  - Admin app: Sign in shows "Forgot your PIN? Get a code on WhatsApp" (auth/ForgotPin.tsx: number -> code + new PIN
    -> signed in) only when /api/phone-code/status says available; Set up a new gym asks "Get code on WhatsApp" first,
    then the code box, then makes the gym with the proof (PHONE_CHECK from the server -> ask again). Hinglish lines
    added. Off = the screens are exactly as before (e2e support + crawl stub the status as off).
  - Set-up: .github/workflows/whatsapp-setup.yml (register the number with WHATSAPP_PIN, print number + template
    status, wrangler secret put WHATSAPP_TOKEN [+ PHONE_CODE_SECRET] into forgeai-panel with CLOUDFLARE_API_TOKEN,
    which may be read-only today). Owner steps: docs/WHATSAPP-SETUP.md.
  - Tests: deploy/panel/phoneCode.test.mjs (16, run locally: pass), supabase/tests/0061_phone_codes.sql, security.sql
    allow-list, e2e/whatsapp-code-uat.spec.mjs (off / forgot PIN / sign-up, phone + computer, Worker faked).
  - Gaps: members' app sign-in (join by gym code + name, member_join 0020) not changed; "no free trial for this number"
    is not explained on screen (only the trial line says it ended); device QA makes gyms without a code, so it breaks
    when signup_check_required is on; no SMS fallback; ADMIN_NEWS entry to add at the deploy that switches it on.
