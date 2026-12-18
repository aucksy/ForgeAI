# Proposal: a gym link opens the app on a phone that has it (F396)

Tracker row: F396 (build row R-1085). Change id: gym-links-open-the-app. Group 1 (onboarding), after 1a
(onboarding-signup-fixes) and before 1b (desk-adds-missing-member).

## Owner summary

**What you asked (your words).**
- 16 Dec 2026, on F396: "Fix the iphone bug later..add it to backlog".
- 17 Dec 2026: "I want the onboarding journey perfected on both the phones and made as same as possible as the
  platform allow. Now, whatever it takes, let's fucking do it."
- 18 Dec 2026 (main chat): "Plan it now".

**What I found (proven, 18 Dec 2026).**
1. The F396 test failure was a faulty test, not an app bug. On the big iPhone (run 49709860963) the iPhone asked
   "Open in MettleUp?" 17.6 seconds after the test opened the gym link. The test had stopped looking for that question
   after 11 seconds. Nobody tapped "Open", so the app never got the gym link. The phone logs prove it, line by line.
2. A real, bigger problem sits under it: on BOTH phones, a gym link never opens the app straight away, even when the
   member already has the app. The live site sends the 2 small files that tell Android and iPhone "this link belongs
   to the MettleUp app" as a web page instead of as data. Google's own link checker says: "expected 'Content-Type:
   application/json' but found text/html". Apple has no copy of the iPhone file at all.
3. Today a member with the app who scans the gym QR gets a web page first. On Android, one more tap ("Join") opens
   the app. On iPhone there is no way into the app from that page.
4. SERIOUS for change 1a: when 1a's Android switch goes live (the gym QR in Chrome goes straight to Google Play), a
   member who ALREADY has the app, on a phone that has not re-checked the links, goes to the store page. The store's
   "Open" button opens the app WITHOUT the gym. Android re-checks the links only when the app installs or updates.
   The switch is back to "off" on the 1a branch (18 Dec), so no member is hurt today.

**My view, in 3 lines.**
1. Fix the real cause: the panel server sends the 2 link files itself, as data, on every address. No app release is
   needed: the apps already ask for these links.
2. Then a gym QR or invite link opens the app straight on the gym, on Android and iPhone, the standard way most apps
   use for their links. The check-in QR does the same.
3. Keep 1a's Android switch off until this is live AND an Android app update installed after it has reached members
   (decided 18 Dec 2026; see Decisions). Fix the faulty iPhone tests as one
   family (36 places), and add a nightly check of the live files so this can never go quiet again.

**What changes for each person.**
- A member who already has the app (Android or iPhone) scans the gym's join QR or taps the gym's invite link: the
  app opens straight on that gym. Before: a web page first.
- The same member scans the gym's check-in QR with the phone camera: the app opens on the check-in. Before: a web
  page (Android: one more tap; iPhone: "ask at the front desk").
- A member without the app: no change. Today's page, or after 1a, the store.
- Gym owner and desk: no change on any screen. The same poster and link. After a real-phone proof, the panel's
  "What's new" gets one line (words below).
- Android needs each phone to check the link once. It happens when the app is installed or updated, so it reaches
  members with the next Android app update. iPhone reads Apple's copy when the app is installed or updated, and about
  once a week after that.

**Who sees what** (from design.md)

| Person, state | What they see | What they can do |
|---|---|---|
| Member with the app, scans the join QR (camera) | The app opens on "Sign in to join {gym}" or their gym | Join or carry on |
| Member with the app, taps the invite link in WhatsApp | The app opens on the gym | Same |
| Member with the app, scans the check-in QR (camera) | The app opens on the check-in | Check in |
| Member without the app | Today's page; after 1a: TestFlight (iPhone); Google Play (Android Chrome) after task 6.7 | Install, then join |
| Member in Instagram's own browser | The web page (Instagram blocks app links) | Tap the page's button |
| Gym owner, desk | Nothing new on screen; later one "What's new" line | Nothing to do |

**Other side** (from design.md)

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Member joins from the opened app | The gym's desk | The same join request or new member as today | Today's bell and push | Today's speed (under 10 s) |
| Member checks in from the opened app | The desk | The visit in the register with the "App" tag, as today | The register | Under 10 s, as today |

**Words that change** (no new screen, no design board).
- Panel "What's new" (only after the next Android update has reached members): "When a member with the latest MettleUp app scans your join poster or taps your invite link, the app opens straight on your gym's join screen. Your poster and link stay the same, so you do not need to print a new one."
- Help article "Put up the join poster so members join in the app", after "Members scan the poster with their phone
  camera, get the MettleUp app, and tap Join.": "If a member already has the latest app, scanning the poster opens it straight on your gym's join screen."
- Help article on check-in, after "A member scans it with the MettleUp app.": "When a member with the latest MettleUp app scans your check-in poster with their phone camera, the app opens straight on the check-in screen where they tap "Check in"."

**Decisions (18 Dec 2026; his words read in the main intake chat's own record, 10:06 IST).**
1. 1a's Android switch timing: decided by me. His words: "So you don't have to ask me when it does go on. It is the
   priority. So anything that has to do, with getting the onboarding journey out, we are doing all of it." Decision:
   option A, made as fast as it can safely be. The switch stays off until (a) the live check passes, (b) an Android
   update that members installed AFTER this fix went live has been on Google Play production for 7 days (or Play
   Console shows at least 90% of active Android phones on it, whichever comes first) and his phone opened the app
   from the QR, and (c) the gym's join web page still has its "Join" button. Faster: Android re-checks the links at
   ANY install or update, so this fix goes live before 1a's Android release reaches Google Play; then 1a's own update
   re-checks every phone that installs it, and no extra release cycle is needed. Expected: the switch goes on about
   10 days after the 1a release is uploaded (3 days open testing, then 7 days production). Why not B: a member who
   already has the app but has not updated would land on the Play page, and Play's "Open" opens the app without the
   gym; members who come back to scan at the desk are the most likely to hit that.
2. The planning rule: his words "Okay, pick it as a normal rule, but if it has costed us time and money, then I just
   want to ensure that normal rule will be followed." Saved by the main chat as rule live-server-proof (normal):
   openspec/config.yaml on main e9cc58db9 (a tasks rule, and the archive rule asks for the dated live read in
   verify.md). This change follows it: every live-server scenario names its live read (tasks, "Live reads").
3. From now on, every onboarding timing call is decided, logged on the change, and not asked (his words in 1).

## Mentor view

- **Right problem?** Partly. F396 as written ("a gym link opened while the app is starting may be lost") is not real:
  the logs show a faulty test. Fixing only the test would hide the bigger problem: the app-link files were never
  live, so no phone ever opened the app from a gym link. That is the real onboarding gap, and it is on both phones.
- **Do most users need it?** Yes. Every member who installs the app first (from a friend, an ad or the store) and
  then scans the desk QR hits it, and every member who scans the check-in poster with the camera. Most apps open the
  installed app straight from their own links; members expect it.
- **Simpler way?** This is already the simplest: one small server change, no app release. A custom "Open the app"
  button on the web page would add a tap and an iPhone "Open in MettleUp?" question; the standard links need none.
- **What not to build.** No new screen. No "Open in app" banner on the web page. No change to the store redirects
  1a built. No Instagram workaround (Instagram blocks app links for every app; the page's button stays).
- **Cost and risk.** About 25 small tasks, panel-only deploy, low risk: the 2 paths only ever answered a wrong web
  page. Android phones verify at install or update, so the full effect needs one app update per phone. The faulty
  iPhone tests get fixed as a family, which also makes every iPhone trial more stable.
- **Recommendation.** Build it now, before 1a's link switches go live.

## Agreed-behaviour lock

| # | What he agreed | His words, date, where | Becomes |
|---|---|---|---|
| L1 | A member who scans the gym QR on an iPhone lands on the gym's own sign-in screen every time | F396 target line, docs/OWNER-INBOX.md (16 Dec 2026, his "add it to backlog") | spec app-links: iPhone with the app |
| L2 | Onboarding the same on both phones, as far as each platform allows | "I want the onboarding journey perfected on both the phones and made as same as possible as the platform allow" (17 Dec 2026, this chat) | both phones in every requirement |
| L3 | The QR and the WhatsApp link skip the web page: they open the app, or the store | R-1013, his "Yes to all", member onboarding prototype v2.2 point 1 (6 Dec 2026), docs/changes/R-1013.json | spec app-links: installed app opens; 1a keeps the store part |
| L4 | iPhone QR goes to the TestFlight public link for now | his decision 17 Dec 2026 (1a question 1, "whatever it takes, let's do it") | unchanged; it goes live 1 day after this fix is live (Apple's copy, task 6.4), so new iPhone members' camera scans open the app |
| L5 | Android QR in Chrome goes straight to Google Play | 1a question 3, his "Yes, build 1a" (17 Dec 2026 21:01 IST) | unchanged; held by Q1 until the Android update reaches members (task 6.7) |
| L6 | iPhone TestFlight 0.85.0 stays held until F396 is understood | docs/CLAUDE-NOTES.md 16 Dec 2026 | the TF-116 cause is now proven; the hold's reason is recorded in tasks 5.1 and 6.7 |

## Root cause

**Gap 1: the app-link files stopped being live (date unknown; Google accepted the Android file on 14 Oct 2026).**
- What happened: a member with the app who opened a gym link got the web page, not the app. Nobody reported it; I
  found it on 18 Dec 2026 while checking F396. docs/ios/PARITY.yaml marks Android "verified links: done". The most
  likely cause: the panel deploy moved to the CI copy of the built site, and actions/upload-artifact v4 leaves hidden
  folders such as ".well-known" out unless include-hidden-files is set (.github/workflows/ci.yml:92-100, 601-607).
- Stage that should have caught it: verify (R-579, R-1013 and R-716 were closed with proof) and tests.
- Why it missed: tool blind. hosts.test.mjs reads apps/dashboard/public/.well-known/assetlinks.json from the repo;
  r716AppleBasics.test.ts reads docs/ios/apple-app-site-association.json from the repo. No test or verify step read
  the live address, so the day the hidden folder fell out of the deploy, nothing noticed (the live site answers that
  path with the panel's web page). Why no live read: no rule says a behaviour that lives on a server
  needs a live read as proof. Process cause: no rule.
- Gap type: LIVE-FILE-NEVER-READ (new): a file the outside world fetches from our server was proven only by tests of
  the repo copy. The register has no such type (closest: SWITCH-OFF-IN-TESTED-BUILD, a different stage).
- Fix to the stage: (1) tests: scripts/ci/live_links_check.py runs in nightly.yml and reads both files on both
  hosts plus Google's checker; red with plain words. (2) verify and archive: rule live-server-proof (normal, his yes 18 Dec 2026), openspec/config.yaml on main
  e9cc58db9.
- Proof the fixed stage flags it: task 2.5 runs live_links_check.py against production BEFORE the deploy; it must
  print "app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json" and exit 1.

**Gap 2: TF-116, the faulty iPhone test (did not reach a member; held TestFlight 0.85.0 for 2 days).**
- Stage: tests. Why: wrong judgement: every iPhone flow looks for the "Open" question for at most about 8 to 11 seconds after
  a custom-scheme link; the big iPhone simulator took 17.6 seconds to ask. Type: FLOW-WAIT-SHORTER-THAN-SYSTEM (a repeat of the
  "flow-timing" cause in docs/qa/test-faults.jsonl). Fix: one shared step waits up to 45 seconds for the question,
  and the iPhone flow lint refuses a bare custom-scheme openLink. Proof: the lint fails on today's tree (36 lines).

## What changes

- deploy/panel: a new module wellKnown.js holds the Android and iPhone link files; worker.js answers
  /.well-known/assetlinks.json and /.well-known/apple-app-site-association itself, first, on every host, as JSON.
  The 2 repo copies (apps/dashboard/public/.well-known/assetlinks.json, docs/ios/apple-app-site-association.json)
  are deleted; their tests read the module.
- The Android file adds Google Play's app signing key fingerprint (read from Play Console), keeps today's key, and
  drops the retired old ForgeAI app (com.forgeai.app).
- apps/mobile/qa: one shared iPhone step ios-sub-open-link.yaml; the 36 custom-scheme openLink lines in 15 iPhone
  flows use it. A new Android flow opens the https gym and check-in links in the app.
- scripts/ci: the iPhone flow lint gets the openLink rule; live_links_check.py (nightly).
- docs: PARITY.yaml "verified-links" becomes done on both phones after the live proof; the system map; the fault log
  (TF-116) and the time-lost file.
- After the hold check (task 6.7), one more commit and panel deploy: the ADMIN_NEWS line, 2 help sentences, and 1a's
  Android switch JOIN_LINK_PLAY on (tasks section 7).

## Roles and surfaces

Member (Android app, iPhone app, phone camera, WhatsApp, the phone's browser); gym owner, staff and trainer (panel:
no change except the later "What's new" line and help sentence); HQ: none. Surfaces: the panel Worker
(app.mettleup.fit, forgeai.aakashpahuja.in, mettleup.fit), Google's and Apple's link checkers.

## Out of scope

- 1a's store redirects (they stay as built; only the Android one's go-live waits, Decisions 1).
- Instagram, Facebook and other in-app browsers: they block app links for every app; the web page stays.
- TF-117 (ios-r998 on the big iPhone, a blank saved screen): a different symptom; it stays on the fault log.
- An "Open in the app" banner on the web pages.

## Removals

- Members who have the app no longer see the gym's join web page (its "Become a member" link) when they open a gym
  link: the app opens instead. Covered by his yes to "the QR and the WhatsApp link skip the web page. They open the
  app" (R-1013, 6 Dec 2026, lock L3). In the app, "Become a member" stays for a member who is not on the gym's list.
- The Android file no longer lists the old ForgeAI app (com.forgeai.app), retired by the owner on 5 Dec 2026
  (join.html:23-24). Its links never worked anyway (the file was not live).
- The 2 deleted repo files were not served; their content moves into wellKnown.js.

## Linked changes, in order

1. onboarding-signup-fixes (1a): built on build/r1081-onboarding; it lands FIRST. Its Android switch JOIN_LINK_PLAY
   stays "off" (commit 6e573d5fe) until this change's task 6.7 passes; tasks section 7 turns it on (Decisions 1). This change's build starts
   only after 1a has landed (they edit some of the same test files).
2. gym-links-open-the-app (this change): about 35 tasks, 2 panel deploys (the fix; later the owner words and the
   switch), no app release of its own (the Android proof rides on the next normal release).
3. desk-adds-missing-member (1b): after 1a lands.

## Gate

- Lane: Full (member onboarding and sign-in journey; both phones)
- Chat: 94e9afeb-3149-4288-9c1e-fd6b5d98ef55 (side session local of "MetalUp onboarding and routine issues")
- Source: my find (while checking F396; F396 itself came from the iPhone trial, TF-116)
- Critic review: goldfish-critic and goldfish-promises, 18 Dec 2026; every finding fixed or answered in review.md
- Preview: no: no app code changes; the Preview app has its own package name, so gym links can never open it
- No new design: no screen, card or layout changes; the only new words are the 3 owner lines above
- Owners told after proof: the What's new line and the 2 help sentences ship in the panel deploy after the Android
  update has reached members (design D11), not in this change's first commit, because before that they are not true
  for most members (exception to "help article in the change's commit", with this reason)
- Owner yes: "Okay, so okay, I approve the F396 plan, trusting your decisions there." (18 Dec 2026 10:06 IST, main
  intake chat local_3a80703d, read in its own record)
