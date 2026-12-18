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
4. SERIOUS for change 1a: when 1a's two link switches go live (Android QR straight to Google Play, iPhone QR to the
   TestFlight link), a member who ALREADY has the app and scans the gym QR goes to the store page. The store's
   "Open" button opens the app WITHOUT the gym. Nothing is live yet, so no member is hurt today.

**My view, in 3 lines.**
1. Fix the real cause: the panel server sends the 2 link files itself, as data, on every address. No app release is
   needed: the apps already ask for these links.
2. Then a gym QR or invite link opens the app straight on the gym, on Android and iPhone, the standard way most apps
   use for their links. The check-in QR does the same.
3. Hold 1a's two link switches until this is live and proven on a real phone. Fix the faulty iPhone tests as one
   family (36 places), and add a nightly check of the live files so this can never go quiet again.

**What changes for each person.**
- A member who already has the app (Android or iPhone) scans the gym's join QR or taps the gym's invite link: the
  app opens straight on that gym. Before: a web page first.
- The same member scans the gym's check-in QR with the phone camera: the app opens on the check-in. Before: a web
  page (Android: one more tap; iPhone: "ask at the front desk").
- A member without the app: no change. Today's page, or after 1a, the store.
- Gym owner and desk: no change on any screen. The same poster and link. After a real-phone proof, the panel's
  "What's new" gets one line (words below).
- Android needs each phone to check the link once. It happens when the app is installed or updated. iPhone gets
  Apple's copy within about a day.

**Who sees what** (from design.md)

| Person, state | What they see | What they can do |
|---|---|---|
| Member with the app, scans the join QR (camera) | The app opens on "Sign in to join {gym}" or their gym | Join or carry on |
| Member with the app, taps the invite link in WhatsApp | The app opens on the gym | Same |
| Member with the app, scans the check-in QR (camera) | The app opens on the check-in | Check in |
| Member without the app | Today's page; after 1a: Google Play or TestFlight | Install, then join |
| Member in Instagram's own browser | The web page (Instagram blocks app links) | Tap the page's button |
| Gym owner, desk | Nothing new on screen; later one "What's new" line | Nothing to do |

**Other side** (from design.md)

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Member joins from the opened app | The gym's desk | The same join request or new member as today | Today's bell and push | Today's speed (under 10 s) |
| Member checks in from the opened app | The desk | The visit in the register with the "App" tag, as today | The register | Under 10 s, as today |

**Words that change** (no new screen, no design board).
- Panel "What's new" (added only after the real-phone proof): "When a member who already has the MettleUp app scans
  your join QR poster or taps your invite link, the app now opens straight on your gym's join screen. Before, their
  phone opened a web page first. Your poster and link stay the same, so you do not need to print the poster again."
- Help article "Put up the join poster so members join in the app", one new sentence after "Members scan the poster
  with their phone camera, get the MettleUp app, and tap Join.": "If a member already has the app on their phone,
  scanning the poster opens the app straight on your gym's join screen."

**Questions (1).**
1. 1a's two link switches (Android QR straight to Google Play; iPhone QR to the TestFlight link) are built and wait
   for your "release". If they go live before this fix, a member who already has the app and scans the gym QR lands
   on the store page, and the store's "Open" button opens the app without the gym. Option A: hold both switches
   until this fix is live and a real phone proves it (about 1 extra day for Android; iPhone already waits for
   F396). Option B: let them go live first; members who already have the app lose the gym on a QR scan until this
   fix is live. My pick: A, because those members are exactly the ones who come back to scan at the desk.

**Your yes also covers 1 change to how I plan** (global rule 9): one new line in openspec/config.yaml, under
"verify": "A behaviour that lives on a live server (a file phones or stores fetch, a Worker setting) is proven only by
a live read (curl, or the vendor's own checker) with its date; a test of the repo copy is not proof." Reason: this
gap hid for a month because every test read the repo copy.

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
| L4 | iPhone QR goes to the TestFlight public link for now | his decision 17 Dec 2026 (1a question 1, "whatever it takes, let's do it") | unchanged; held by Q1 until proof |
| L5 | Android QR in Chrome goes straight to Google Play | 1a question 3, his "Yes, build 1a" (17 Dec 2026 21:01 IST) | unchanged; held by Q1 until proof |
| L6 | iPhone TestFlight 0.85.0 stays held until F396 is understood | docs/CLAUDE-NOTES.md 16 Dec 2026 | the TF-116 cause is now proven; the hold's reason is recorded in tasks 5.1 and 6.7 |

## Root cause

**Gap 1: the app-link files were never live (reached members on Android since R-579, 15 Nov 2026).**
- What happened: a member with the app who opened a gym link got the web page, not the app. Nobody reported it; I
  found it on 18 Dec 2026 while checking F396. docs/ios/PARITY.yaml marks Android "verified links: done".
- Stage that should have caught it: verify (R-579, R-1013 and R-716 were closed with proof) and tests.
- Why it missed: tool blind. hosts.test.mjs reads apps/dashboard/public/.well-known/assetlinks.json from the repo;
  r716AppleBasics.test.ts reads docs/ios/apple-app-site-association.json from the repo. No test or verify step read
  the live address, and the Worker's static files never included the hidden ".well-known" folder (the live site
  answers that path with the panel's web page). Why no live read: no rule says a behaviour that lives on a server
  needs a live read as proof. Process cause: no rule.
- Gap type: LIVE-FILE-NEVER-READ (new): a file the outside world fetches from our server was proven only by tests of
  the repo copy. The register has no such type (closest: SWITCH-OFF-IN-TESTED-BUILD, a different stage).
- Fix to the stage: (1) tests: scripts/ci/live_links_check.py runs in nightly.yml and reads both files on both
  hosts plus Google's checker; red with plain words. (2) verify: the config.yaml line in the owner summary (his yes).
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
- The Android file adds Google Play's app signing key fingerprint (read from Play Console), keeping today's key.
- apps/mobile/qa: one shared iPhone step ios-sub-open-link.yaml; the 36 custom-scheme openLink lines in 15 iPhone
  flows use it. A new Android flow opens the https gym and check-in links in the app.
- scripts/ci: the iPhone flow lint gets the openLink rule; live_links_check.py (nightly).
- docs: PARITY.yaml "verified-links" becomes done on both phones after the live proof; the system map; the fault log
  (TF-116) and the time-lost file; after the real-phone proof, the ADMIN_NEWS line and the help sentence.

## Roles and surfaces

Member (Android app, iPhone app, phone camera, WhatsApp, the phone's browser); gym owner, staff and trainer (panel:
no change except the later "What's new" line and help sentence); HQ: none. Surfaces: the panel Worker
(app.mettleup.fit, forgeai.aakashpahuja.in, mettleup.fit), Google's and Apple's link checkers.

## Out of scope

- 1a's store redirects (they stay as built; only their go-live waits, question 1).
- Instagram, Facebook and other in-app browsers: they block app links for every app; the web page stays.
- TF-117 (ios-r998 on the big iPhone, a blank saved screen): a different symptom; it stays on the fault log.
- An "Open in the app" banner on the web pages.
- The old ForgeAI package (com.forgeai.app): its entry stays in the Android file, unchanged.

## Removals

Nothing a user sees goes away. The 2 deleted files were never served to anyone (the live site answered those paths
with the panel's web page); their content moves into wellKnown.js.

## Linked changes, in order

1. onboarding-signup-fixes (1a): built; its tasks 4.2 and 4.3 (the link switches) wait for this change's tasks 6.3 to 6.7
   (question 1).
2. gym-links-open-the-app (this change): about 30 tasks, one panel deploy, no app release.
3. desk-adds-missing-member (1b): after 1a lands.

## Gate

- Lane: Full (member onboarding and sign-in journey; both phones)
- Chat: 94e9afeb-3149-4288-9c1e-fd6b5d98ef55 (side session local of "MetalUp onboarding and routine issues")
- Source: my find (while checking F396; F396 itself came from the iPhone trial, TF-116)
- Critic review: pending
- Preview: no: no app code changes; the Preview app has its own package name, so gym links can never open it
- No new design: no screen, card or layout changes; the only new words are the 2 owner lines above
- Owner yes: pending
