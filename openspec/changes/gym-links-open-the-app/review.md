# Review: gym-links-open-the-app (18 Dec 2026)

Two fresh read-only reviewers: goldfish-critic (Full lane) and goldfish-promises. Each finding, then what the plan
does now.

## goldfish-critic

- **S1 (serious) Holding 1a's switch does not protect Android phones that never re-check.** Android checks the links at
  install or update; this change ships no app. FIXED: the switch (JOIN_LINK_PLAY, now "off" on the 1a branch, commit
  6e573d5fe) turns on only after (a) the live check passes, (b) the first Android release made after the panel deploy
  is on Play production for 7 days, and (c) a phone that was NOT updated since before the deploy still gets the web
  page with its working "Join" (design D11, tasks 6.5, 6.7; new scenario "Android, app installed, not re-verified").
- **A1 No change card.** FIXED: task 0.3 makes docs/changes/R-1085.json (same keys as R-1081.json); every commit subject
  starts "R-1085"; G6 = CI + tests, G7 = the live check and the phone proofs.
- **A2 hosts.test.mjs expects one fingerprint.** FIXED: task 1.3 gives the new assertions.
- **A3 Maestro autoVerify may not open the app.** FIXED: design D8 and tasks 4.1, 4.2 use
  `adb shell pm set-app-links-user-selection --user cur --package com.mettleup.app true all` before the flow and save
  `pm get-app-links` as proof; the flow asserts the app's own screen.
- **A4 "reinstall" can wipe his workouts.** FIXED: never reinstall; his phone check waits for a normal Play update.
- **A5 1a task ids differ between main and the 1a branch.** FIXED: task 6.7 names the 1a branch, the value and the file
  (deploy/panel/wrangler.jsonc JOIN_LINK_PLAY), not task numbers.
- **A6 Scenarios without a proof.** FIXED: every scenario names its proof in tasks 4.x and 6.x.
- **A7 Check-in step placement in part_uat_gym.** FIXED: the https check-in step moved into the same new flow in
  part_u1023 (a fresh phone that is not a member: the heading "Check in at {gym}" and "Join this gym").
- **B1 Root cause wrong.** FIXED: the file WAS live (14 Oct 2026, PROGRESS history: "Google's checker accepts it"); it
  broke when the panel deploy moved to the CI copy (actions/upload-artifact v4 leaves hidden folders out). Root cause
  and gap row rewritten (type stays LIVE-FILE-NEVER-READ).
- **B2 Apple and Google checked for one host only.** FIXED: both hosts (D9).
- **B3 iPhone timing said two ways.** FIXED: one statement; 6.6 installs or updates the TestFlight app after 6.4.
- **B4 Old ForgeAI app gets the links.** FIXED: com.forgeai.app is left out of the new file (the owner retired the
  old app on 5 Dec 2026, join.html:23-24); scenario changed.
- **B5 Stale references.** FIXED in task 5.2 (system map source line, ci_scope.py:73 comment, AndroidManifest comments
  are generated: left alone).
- **B6 Owners told later breaks "help in the change's commit".** FIXED: the Gate states the exception and its reason.
- **C1 Lint misses the 2-line openLink form.** FIXED: D7 also catches `link: "forgeai://` and `link: "mettleup://`.
- **C2 Bot protection could block Apple or Google.** Covered by the nightly live check.

## goldfish-promises

- **S1 TestFlight link breaks the store note.** NOT A FINDING: the owner overruled that note on 17 Dec 2026 ("whatever
  it takes, let's do it"; 1a question 1 decided). The reviewer read main, where 1a's owner decision has not landed
  yet (it rides on build/r1081-onboarding, commits d6f35c100, f5c1439c8). Re-check at extra high (18 Dec 2026): 1a build
  note 16 holds the TestFlight link until this change says go, so task 6.4 now writes that go line (Apple's copy
  live on both hosts, about 1 day after the deploy); the link no longer waits for the Android 7-day rule.
- **S2 Same as critic S1.** FIXED as above.
- **A1 The owner line would be false for members not updated.** FIXED: the line goes out only after (b) of D11, and it
  says "with the latest app".
- **A2 WhatsApp and Google Lens on Android not proven.** FIXED: task 6.5 adds a WhatsApp tap and a Google Lens scan; if
  WhatsApp opens its own browser, the owner line drops "or taps your invite link" (D12 says so).
- **A3 Panel words already promise the camera opens the app.** FIXED: the impact map lists NewGymReady.tsx:103,
  hinglish.ts:254, CheckInQrScreen.tsx:125, checkin.ts:28, whatsNew.ts:357; they become true with this change; the
  owner line no longer says "Before, ... a web page" (we do not announce a past gap as news).
- **B1 Members with the app skip the web page's "Become a member".** FIXED: named under Removals, covered by L3 (R-1013);
  still-works scenario: a member not on the list reaches the app's "Become a member" (proof: 1a/R-950 flows).
- **B2 Wrong 1a task ids.** FIXED (critic A5).
- **C1 Remote check-in by a forwarded link.** Noted in the impact map; same as Android today; the desk sees every visit.
- **C2 Old ForgeAI entry.** FIXED (critic B4).
- **C3 checkin.html:113 "on Android phones for now".** Out of scope here (1a and the iPhone store work change that page).
- **C4 Check-in help incomplete.** FIXED: D12 adds one sentence to the check-in help article.
- **C5 Process rule bundled into the feature yes.** FIXED: the config.yaml line is now its own question with "hard
  rule, normal rule, or only this task?".
