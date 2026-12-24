# Proposal: sign-up screens and the Gym tab, fixed (change 1a of Group 1)

Tracker rows: F397, F398, F399, F405, F421, F422, F423, F427, F433, F437. Change 1b (desk-adds-missing-member) holds
F400, F425 and F426 and is built after this one lands.

## Owner summary

**What you asked (your words).**
- 16 Dec: "The user's name is not automatically filled in after the email verification." 17 Dec: "Users name is not
  pre-filled from their Google sign in."
- 17 Dec: "for Android phones, it should lead directly to the Google Play Store. Regarding iPhones, I would like users
  to be directed to the invite link for the time being."
- 17 Dec: the second screen "should be updated to state 'Verify your gym membership to unlock MettleUp Plus,'
  followed by the remaining steps" (for a returning or a new member).
- 17 Dec: the line about saving workouts to the number "is really inappropriate ... Remove this message."
- 17 Dec: "we are momentarily showing them a screen that shows a button to open WhatsApp.. why is that needed?"
- 17 Dec: the gym logo pop-up "is coming after users number is verified ... just fix the pop sequence to be shown later".
- 17 Dec: "I would love it if all the fields can talk to the Google database on the phone to auto suggest".
- 17 Dec: "the GYM section loads different sections one by one slowly ... Verify membership will come to replace it."
- 17 Dec: after a half-done sign-up the Gym tab shows two join cards; "The returning member workflow should be removed".
  Your answer to #105, 17 Dec evening: "Yes, remove it".

**My view, in 3 lines.**
1. All ten are real and small on their own; together they are the first two minutes of every new member. One change,
   one test round, both phones.
2. Two of them were agreed before and still slipped (the name, the Play link). The root cause section says why, and
   the fix adds a test that runs the real path, not a stand-in.
3. I keep the button "Join and verify with WhatsApp" and every other step; only the heading and one line change.

**What changes for a member (Android and iPhone).**
- After Google (or Apple) sign-in, the first and last name are already filled in on the join screen.
- The join screen heading says "Verify your gym membership to unlock MettleUp Plus". iPhone says "Verify your gym
  membership" with "Send one WhatsApp message to verify your number and link the app to {gym}." (verifying unlocks nothing on iPhone while iPhone
  payments are off, so no unlock promise). The gym's name and logo stay on the screen.
- Tapping "Join and verify with WhatsApp" goes straight to WhatsApp. A short "Opening WhatsApp…" shows for that moment.
  The "Open WhatsApp" button shows only if WhatsApp did not open, or the member comes back without sending.
- Every waiting line on the number step says "Verifying your number…" (phone app, the join web page, the panel
  sign-in), never the old word.
- After WhatsApp, no line about saving workouts to the number. A line shows only if saving fails.
- No gym logo pop-up during sign-up. It comes once, when the member leaves the summary of their first finished workout.
  It stays in Settings, Your gym.
- Every name and phone box tells the phone what it is for, so the keyboard offers the saved name or number.
- The Gym tab shows one "Loading your gym…" line, then all its cards at once. Nothing pops in or jumps.
- After a half-done sign-up the Gym tab shows only the gym they started with ("Join Crispy Curves", "Verify with
  WhatsApp"). It opens the join screen again with their name filled in (the number is never kept, as today). A small
  "Join a different gym" link opens the other ways.
- "Used MettleUp before? Bring back your workouts" goes from the welcome. Google or Apple sign-in brings workouts back.
- Scanning the gym QR with an Android camera opens MettleUp on Google Play with the gym kept (only once the public Play
  app is 0.83.0 or newer; the build reads that first). In WhatsApp or Instagram's own browser on Android, today's gym
  page stays.
- Scanning the gym QR with an iPhone opens Apple's TestFlight page for the MettleUp test app (your decision, 17 Dec),
  once the iPhone test version with these fixes has passed Apple's beta review. An iPhone cannot carry the gym through
  the install (Apple has no install referrer), so after install the app's existing iPhone step "Find your gym" offers "Scan the gym's QR again" and "Type
  a gym code" (R-1060). The
  day the App Store listing is live, the App Store address takes over with no code change.

**Who sees what and the other side:** design.md. Gym staff see nothing new; the join web page and the panel sign-in
only change words.

**Design:** no new design. Same screens, same layout; only words, one loading line and which card shows (before and
after words in design.md, section "Words").

**Time and money.** About 2 days of build and checks, both phones. Rs 0.

**Questions (each with my pick).**
1. DECIDED by you (17 Dec): iPhones that scan the gym QR go to the TestFlight public link (Apple's test-app link,
   https://testflight.apple.com/join/g6kf32E3, group "Friends test") until the App Store listing is live. The 3 App
   Store items (cancel "Sign in with Apple" when a member deletes the account; get an account back after a lost
   sign-in; a test phone number for Apple's reviewer) go to the backlog as F439, to build before the App Store. You
   accept the 90-day limit of test versions. NEW question: that link lets only 5 people join today, so the 6th
   iPhone member who scans the QR sees Apple's page "This beta is full" and cannot get the app. A: I raise the limit
   to 1,000 (Apple allows up to 10,000; it costs nothing and needs no review). B: keep 5; members after the 5th wait
   for the App Store. My pick: A, because every iPhone member who scans the QR should get the app.
2. When the app offers "Add {gym} to your home screen" (a home-screen icon with the gym's logo). Today the pop-up
   comes right after a member links the gym, in the middle of sign-up (F423). A: show it once, after the member's
   first finished workout. B: never as a pop-up; only as a button in Settings. My pick: A, because after a workout
   the member has time and a reason to keep the gym close.
3. What an Android phone opens when it scans the gym's QR code with the camera. Today it opens our web page "Become
   a member" with a Play Store button. A: go straight to the Play Store (one tap less; the member still finds
   "Become a member" inside the app). WhatsApp and Instagram scans keep the web page, because a jump from there
   opens Play inside the chat app. B: keep today's web page. My pick: A, because that is what you asked for (F398).
## Mentor view

- Right problem: yes. Every new member passes these screens; each flaw costs trust in the first two minutes.
- Is the fix the whole family? F405 fixes every old-word line on the number step in all three surfaces (app, join web
  page, panel sign-in, English and Hinglish), not only the two he saw. F427 covers every name and phone box, not only
  the Gym tab. F433 covers every card of the Gym section, not only the membership card.
- Simpler way: the F398 Android link needs only a switch turned on, after one read in Play Console. The iPhone gets one
  new setting (the TestFlight address); the App Store address wins over it the day the listing is live.
- What I would not build: a "Did WhatsApp open?" question, or a separate F399 screen. The heading change is enough.
- Risk: in-app browsers (WhatsApp, Instagram) open the Play web page inside the chat app, not the Play app, so they
  keep today's page with its Play button. A camera scan opens Chrome, so the gym QR goes to Play as he asked.
- Risk: if the public Play app is older than 0.83.0 or not live, a redirect would strand members; the build reads Play
  Console first and keeps the switch off if not.
- Recommendation: build as planned, Android and iPhone together, after his yes.

## Agreed-behaviour lock

- L1 "Android goes straight to the Google Play Store" from the gym QR or link (R-1013, his "Yes to all", 6 Dec 2026,
  prototype v2.2 point 1; F398 row; R-1080 #19, 17 Dec).
- L2 iPhone opens "the invite link for the time being" (R-1080 #19, 17 Dec 2026): the TestFlight public link, once a
  build with this change has passed Beta App Review. His decision, 17 Dec 2026, overrides the old "internal TestFlight
  only" line in docs/ios/APP-STORE-LISTING.md (now changed): the 3 Apple items block the App Store only (F439).
- L3 The join screen keeps the approved Quiet list layout (board pick "Quiet list", 6 Dec 12:09; prototype v1796836800-d909).
- L4 Second screen heading "Verify your gym membership to unlock MettleUp Plus", then the same steps, for a returning
  or a new member (F399 row, 16 Dec; R-1080 #20, 17 Dec).
- L5 Joining a gym needs a verified number (his decision C1, 10 Dec 2026). Nothing here joins before the proof.
- L6 The name is filled in when the app knows it (F397 row, 16 Dec; R-1080 #4, 17 Dec). The member can change it.
- L7 A member verifies with WhatsApp; never the word "check" for that step (his words rule, CLAUDE.md MettleUp rules).
- L8 iPhone words never say "Plus" while iPhone payments are off (R-1063, Apple 3.1.1; plusWords.ts).
- L9 Remove "Used MettleUp before? Bring back your workouts" and show one join card after a half-done sign-up: "Yes,
  remove it" (#105 question 1, 17 Dec 2026 evening, intake chat; main 11f6b1b09).
- L10 The gym logo offer stays in Settings, Your gym (R-77, 22 Oct 2026; F423 row).
- L11 Every phone box keeps only the 10-digit number (phone-fields-keep-ten-digits).
- L12 Sign-in is required (his 14 Dec answer Q3); Google and Apple bring workouts back (R-1061 Welcome back, D21, D33).

## Root cause

One block per gap. Counted against what was agreed (the 2-per-build target) only where the build differed from an
agreement; his new asks are marked "new ask".

- F397 name empty after sign-in. Against agreed (L6). Stage: tests (and user states). Why: the only flows that cover
  it use the Google stand-in, which hands over the account and the name at the same moment (type TRIP-FAKED, already
  in the register, F406 row). Second why (proven by code in review A1): the real Google sign-in marks the account
  signed in before the name arrives; the join screen draws at once and reads the name only once, so the late name is
  dropped. No plan named "the name arrives after the screen draws" as a state (new type LATE-DATA-IGNORED). Repeat
  type: the stage redesign is F406 2.2 (stand-ins only at the far edge). Fix to the stage here: the stand-in gains a
  "late name" mode in the real order, and the test draws the screen first and hands the name over after.
- F398 Play link. Against agreed (L1). Type SWITCH-OFF-IN-TESTED-BUILD (in the register): tests force the switch on, his
  build runs the live setting (off). Repeat: the stage fix is F406's "switch truth" list. Here: the Gate lists every
  switch this change needs on, and the live check reads the live Worker setting, not a test copy.
- F399 heading. Against agreed only from 16 Dec (F399 row); new on 16 Dec. Type PLAN-STATE-MISSING (repeat; F406 1.1
  plan grid): the returning member from a gym QR had no scenario. Here: every scenario names new and returning.
- F405 old word on the number step. My find, 16 Dec. Type WORDS-RULE-NOT-SCANNED (new): the words guard reads only new
  lines, so old lines that broke the rule stayed. Fix: the change's last task greps the whole step's words in all three
  surfaces.
- F421 saving line. New ask (17 Dec).
- F422 WhatsApp flash. Type PLAN-STATE-MISSING (repeat): the R-658 plan had "before leaving" as one state; the app
  opening WhatsApp by itself was never split from "WhatsApp did not open". Here: the 'opening' state has its own
  scenario and test.
- F423 logo pop-up. New ask (R-77 agreed "right after joining").
- F427 autofill. New ask.
- F433 Gym tab loads in pieces. Type PLAN-STATE-MISSING (repeat): no plan named the Gym section's loading state.
  Here: a scenario for the first open, a pull to refresh and a slow network.
- F437 two cards. Type PLAN-STATE-MISSING (repeat): "half-done sign-up, then the Gym tab" had no scenario in R-1060.
  Here: scenarios for each step left (join screen, waiting for WhatsApp).
- Build 0.85.0 tally: against agreed in this change: F397, F398 (2; F399 counted from 16 Dec in the F406 review).
  Register rows: D:/Brain/Dev-Framework/gap-register.md, two new types (LATE-DATA-IGNORED,
  WORDS-RULE-NOT-SCANNED) with this change id.

## What Changes

- Member app (Android and iPhone, shared code): the join screen heading and lead line; the sign-in name taken when it
  arrives after the screen draws; a WhatsApp "opening" state on every screen that runs the WhatsApp step; "Verifying" words;
  no saving line on the join path; the logo offer after the first finished workout; autofill hints on every name and
  phone box; one loading state on the Gym section; one join card after a half-done sign-up; "Used MettleUp before?"
  removed.
- Join web page (apps/dashboard/public/join-online.html) and panel sign-in (apps/dashboard crm/auth): number-step words.
- Panel Worker (deploy/panel): Android Chrome to Play from /j/<code>, after the Play production read; iPhone (any
  browser) to the TestFlight public link from /j/<code> and /app, after the Beta App Review read; Android in-app
  browsers unchanged.

## Out of scope

- F400, F425, F426 (change 1b). Pay to join, requests and alerts, check-in by location, routine save (Groups 2-6).
- F424 (the gym logo as the app's own icon; backlog research).
- Apple Watch and Wear OS: none of these screens exist on a watch.

## Removals (his yes needed first)

- "Used MettleUp before? Bring back your workouts" on the welcome: his yes "Yes, remove it" (17 Dec 2026, #105 Q1).
- The second join card ("Join your gym") under the remembered gym's card: same yes. It stays one tap away behind
  "Join a different gym".
- The saving line after the WhatsApp step on the join path: his own ask (R-1080 #2). Settings, "Backup and restore"
  keeps its line (the member asked to save there).
- The gym logo pop-up right after joining moves (not removed): it comes after the first finished workout.
- Android Chrome visitors from the gym QR no longer see the web "Become a member" page (owner question Q3). They reach
  it from the app's "Become a member" button. Android in-app browsers keep it.
- iPhone visitors from the gym QR no longer see the gym web page ("Become a member" on the web, the front desk line);
  they go to the TestFlight link. His decision covers it: "Regarding iPhones, I would like users to be directed to the
  invite link for the time being" and "this link can be used in the interim after the QR scan" (17 Dec 2026).

## Capabilities

- New: `member-signup` (how sign-up and the join screen work today, then these changes).
- New: `gym-tab-door` (the Gym tab with no gym and with a gym, loading and join cards).
- New: `gym-join-link` (the /j/<code> link by phone kind).

## Impact

apps/mobile (onboarding, shop, components/settings, app/_layout and session finish), apps/dashboard (join web page,
auth words, Hinglish), deploy/panel (appLink.js, worker.js, wrangler.jsonc), .maestro and apps/mobile/qa flows, help
article (deploy/panel/helpArticles.js), docs/system-map rows.

## Gate

- Lane: Full (login and member data)
- Source: his test (0.85.0, 16 and 17 Dec 2026)
- Chat: local_2181c11d (planning side session of local_3a80703d); build chat 57d86346-3e0a-49f0-bd46-7bd8a8d69910 (build side session started by local_2181c11d, 17 Dec 2026); landing and release chat eec228c8-e94a-48f6-8dff-0b7f449d46f0 (22 Dec 2026)
- Preview: yes: it changes what a member sees in the Android app
- Critic review: review.md (goldfish-critic and goldfish-promises, 17 Dec 2026); every A and SERIOUS finding fixed in
  the plan; B3 "No new design" kept (one text link and one loading row on existing screens)
- No new design: same screens and layouts; words, one loading line and which card shows (design.md "Words")
- Owner yes (removal only): "Yes, remove it" (17 Dec 2026, intake chat; #105 question 1; main 11f6b1b09). It covers
  only the removal of "Used MettleUp before? Bring back your workouts" and the one pending-gym card (F437); it is not
  his yes for the whole plan.
- Owner decision (iPhone QR, question 1): "So all those 3 items, can we just not backlog them and still release the
  iPhone app on the public link for testing? ... this link can be used in the interim after the QR scan" and "I want
  the onboarding journey perfected on both the phones" (17 Dec 2026, this chat). It decides question 1 only; it is
  not his yes for the whole plan, and each iPhone build still goes to the link only on his "release".
- Owner yes: "Yes, build 1a" (17 Dec 2026 21:01 IST, planning chat, transcript 94e9afeb-3149-4288-9c1e-fd6b5d98ef55), with my picks: question 1 A (raise the TestFlight
  link limit to 1,000), question 2 A (logo pop-up once after the first finished workout), question 3 A (Android
  camera QR straight to Play)
