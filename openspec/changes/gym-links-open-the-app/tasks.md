# Tasks: a gym link opens the app on a phone that has it (F396, R-1085)

Read design.md first: every choice is made there (D1 to D12). Nothing heavy on the laptop: tests run in GitHub
Actions; locally at most one small test file. Commit with `git commit -F <file>`, author simpleapps108@gmail.com,
stage path-scoped (never `git add -A`). Every commit subject that touches apps/ or deploy/ starts "R-1085". Lane Full.
A serious find goes at the top of your report. Fixes from the 2 reviews are in review.md (already folded in here).

## 0. Before the build

- [ ] 0.1 (all) Confirm the Gate in proposal.md holds `Owner yes:` with his words, and question 1's answer. No yes =
  stop and report.
- [ ] 0.2 (all) Confirm change 1a (openspec/changes/onboarding-signup-fixes, branch build/r1081-onboarding) has LANDED
  on origin/main (`git log origin/main --oneline | grep R-1081`). Not landed = stop and report: both changes edit
  ios-r1023-join.yaml, ios-r866-new-person.yaml, ios-r917-join.yaml, ios-sub-welcome-quiet.yaml, run-device-qa.sh and
  uat-rel-r1023-a-join.yaml. Then make a fresh worktree of origin/main for this build.
- [ ] 0.3 (docs) New card docs/changes/R-1085.json, same keys as docs/changes/R-1077.json: id "R-1085", title "A gym
  link opens the installed app on the gym (Android and iPhone)", lane "full", family "LIVE-FILE-NEVER-READ: the
  app-link files were never read live; plus TF-116 flow-timing", findings ["openspec/changes/gym-links-open-the-app",
  "F396", "TF-116"], approved_by = his words and date from the Gate, status "active", session_id = this build chat's
  id, dark false, file_boundary = every file this tasks.md names (one per line, sorted), screens [] (no screen
  changes), neighbour_screens ["Sign in to join <gym>", "Check in at <gym>"], touches [], iphone {machine_tag "",
  tag "flows", why "iPhone flows wait for the Open question; iPhone link file served", parity "verified-links",
  real_iphone ["task 6.6"]}, gates G0 to G7 all `{"done": false, "evidence": ""}` except G0_family `{"done": true,
  "evidence": "proposal.md Root cause"}`, G1_design (design.md) and G2_goldfish (review.md, 18 Dec 2026), escapes [].
  G3 = 1.4 and 3.4 fail before; G4 = the CI run of 6.1 green; G5 = "pictures of 4.1 read (no changed screen)";
  G6 = the robot's Android and iPhone runs of 6.1 green; G7 = tasks 6.3 to 6.7. Fill each gate as it passes.
- [ ] 0.4 (deploy/panel) Read Play Console in the simpleapps108 Chrome window: MettleUp (com.mettleup.app) -> Test and
  release -> App integrity -> App signing -> "App signing key certificate" -> SHA-256 certificate fingerprint. Write
  it on this line as `Play app signing SHA-256: <value>` (a public value) and save a picture to
  openspec/changes/gym-links-open-the-app/proof/0.4-play-signing.png. Serves: "Android file on the app host".
- [ ] 0.5 (apps/mobile/qa) Re-grep the iPhone link lines on the fresh main: `grep -n "openLink\|link: \"\(forgeai\|mettleup\)://" apps/mobile/qa/ios-*.yaml .maestro/ios/*.yaml`.
  Write the new count under this line. Task 3.2's list is from 18 Dec main; the lint (3.4) is the final judge.

## 1. Panel Worker (deploy/panel)

- [ ] 1.1 (deploy/panel) New file deploy/panel/wellKnown.js, exactly as design D1 to D4: a header comment
  "F396 (R-1085, 18 Dec 2026): the 2 files phones and stores fetch to trust our links. The Worker answers them itself
  (worker.js, first step), so no copy or deploy step can drop them (the CI copy of the built site left the hidden
  .well-known folder out; LIVE-FILE-NEVER-READ).";
  `export const RELEASE_KEY_SHA256 = 'B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2';`
  `export const PLAY_SIGNING_SHA256 = '<the value from 0.4>';`
  `export const ASSET_LINKS` = an array with ONE entry: relation `['delegate_permission/common.handle_all_urls']`,
  target `{ namespace: 'android_app', package_name: 'com.mettleup.app', sha256_cert_fingerprints: [...new Set([RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256])] }`
  (no com.forgeai.app: design D3); `export const APPLE_APP_SITE_ASSOCIATION` (D4, word for word);
  `export function wellKnownResponse(pathname, method)` (D1, D2: GET and HEAD only; the 2 exact paths; else null).
  Serves: requirement "The panel serves the link files as data". Proof: 1.4.
- [ ] 1.2 (deploy/panel) worker.js: import `wellKnownResponse` from './wellKnown.js'; in `fetch`, directly after
  `const url = new URL(request.url);` add:
  `// F396 (R-1085): the app-link files, before any host rule (wellKnown.js).`
  `const known = wellKnownResponse(url.pathname, request.method);`
  `if (known) return known;`
  In the header comment (line 53 today), replace "Android's link check (/.well-known/assetlinks.json) is a plain
  static file." with "The app-link files (/.well-known/assetlinks.json, /.well-known/apple-app-site-association):
  wellKnown.js, answered first (F396)." Proof: 1.4.
- [ ] 1.3 (deploy/panel, apps/dashboard, docs, apps/mobile) `git rm apps/dashboard/public/.well-known/assetlinks.json
  docs/ios/apple-app-site-association.json`. deploy/panel/hosts.test.mjs, the test at lines 222-226 today: import
  `ASSET_LINKS, RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256` from './wellKnown.js' instead of reading the deleted file;
  assert the package list equals `['com.mettleup.app']` (was `['com.forgeai.app', 'com.mettleup.app']`) and the
  fingerprint set holds RELEASE_KEY_SHA256 and PLAY_SIGNING_SHA256. Lines 31, 45 and 58 (paths that keep working)
  stay unchanged. apps/mobile/test/lib/r716AppleBasics.test.ts: the test "the link file in the repo names the app and
  the Android paths" imports `APPLE_APP_SITE_ASSOCIATION` from '../../../../deploy/panel/wellKnown.js' instead of
  reading the deleted JSON (same assertions; rename it "the iPhone link file the Worker serves names the app and the
  Android paths"). If vitest cannot import the .js file, write that under "Open from build" and stop.
  Serves: "still works: the app's link list matches the hosts". Proof: both green in the CI run of 6.1.
- [ ] 1.4 (deploy/panel) New test deploy/panel/wellKnown.test.mjs (node:test, same style as appLink.test.mjs; import
  worker from './worker.js'; env `{ ASSETS: { fetch: async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }) } }`,
  the same `ctx` stub as appLink.test.mjs). Cases, each named after its scenario:
  (a) "Android file on the app host": GET https://app.mettleup.fit/.well-known/assetlinks.json -> 200, content-type
  application/json, JSON equals ASSET_LINKS, com.mettleup.app lists RELEASE_KEY_SHA256 and PLAY_SIGNING_SHA256;
  (b) "iPhone file on the old host": GET https://forgeai.aakashpahuja.in/.well-known/apple-app-site-association -> 200
  JSON, no Location header, appIDs ['6LR22K4WZ9.com.mettleup.app'], paths ['/j/*', '/c/*'];
  (c) "a redirect host never redirects these paths": https://www.mettleup.fit/.well-known/apple-app-site-association -> 200 JSON;
  (d) "HEAD answers without a body": HEAD -> 200, same headers, empty body;
  (e) negative "another well-known path is untouched": GET /.well-known/security.txt and POST /.well-known/assetlinks.json
  -> wellKnownResponse returns null (call it directly);
  (f) "the old ForgeAI app is left out": ASSET_LINKS has exactly 1 entry and no 'com.forgeai.app' anywhere;
  (g) Cache-Control is "public, max-age=3600" and X-Content-Type-Options is "nosniff".
  Commit 1.4 FIRST, alone, on the land branch; (a) to (d) must fail there (the stub answers text/html). Write that
  run id in G3. Proof: the "Panel Worker tests" step of the CI runs (`node --test deploy/panel/*.test.mjs ...`).

## 2. Live check (scripts/ci, .github)

- [ ] 2.1 (scripts/ci) New scripts/ci/live_links_check.py, standard library only, exactly design D9: `HOSTS =
  ("app.mettleup.fit", "forgeai.aakashpahuja.in")`; `problems(fetch, skip_apple=False)` pure; problem lines exactly:
  `"<host>/.well-known/<file>: <content type>, not application/json"`, `"<host>/.well-known/<file>: HTTP <status>"`,
  `"<host>/.well-known/<file>: not JSON"`, `"<host>/.well-known/assetlinks.json: no com.mettleup.app"`,
  `"<host>/.well-known/apple-app-site-association: no 6LR22K4WZ9.com.mettleup.app"`,
  `"Google does not link it: <host> com.mettleup.app <fingerprint>"`,
  `"Apple's copy for <host>: <HTTP status, or 'no appID'>"`.
  Google and Apple are asked for BOTH hosts. The real fetch uses urllib with redirects NOT followed (a 3xx is a
  problem: "HTTP 301") and a 20 s timeout. main(): `--skip-apple`; prints the lines; exit 1 if any, else prints
  "Live app-link files: OK" and exits 0.
- [ ] 2.2 (scripts/ci) New scripts/ci/test_live_links_check.py (unittest, fake fetch, no network). Cases named after
  the 4 scenarios of "The live files are checked every night" plus: a 301 answer is a problem; `skip_apple=True` gives
  no Apple line; a problem on forgeai.aakashpahuja.in only is caught (both hosts). Proof: green in the CI run of 6.1.
- [ ] 2.3 (.github) ci.yml, step "Landing robot and pre-push self-tests (R-929)": add the line
  `python3 -m unittest discover -s scripts/ci -p 'test_live_links_check.py'` after the test_ios_flow_lint.py line.
- [ ] 2.4 (.github) nightly.yml: add the job `live-links` exactly as design D10, after the job `start`.
  Proof: its first nightly run after 6.2 is green (write the run id under 6.4).
- [ ] 2.5 (scripts/ci) Root-cause proof (gap LIVE-FILE-NEVER-READ): on the laptop run
  `python scripts/ci/live_links_check.py --skip-apple` against production BEFORE the deploy. It must print
  "app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json" and exit 1. Paste the output under
  this line. Serves: "the live check flags today's server".

## 3. iPhone test flows (apps/mobile/qa, .maestro/ios, scripts/ci)

- [ ] 3.1 (apps/mobile/qa) New apps/mobile/qa/ios-sub-open-link.yaml, exactly design D6.
- [ ] 3.2 (apps/mobile/qa) Replace each custom-scheme openLink (1-line `- openLink: "forgeai://..."` and 2-line
  `- openLink:` / `link: "forgeai://..."`, also `mettleup://`) with the subflow (design D6) and remove the optional
  "^Open$" tapOn that directly follows it, if one does. The 34 lines on 18 Dec 2026 main (re-found in 0.5):
  ios-gate-qr.yaml 67, 99, 109, 211; ios-r1014-declined.yaml 25, 33, 62, 119, 171; ios-r1023-join.yaml 25;
  ios-r1060-door-light.yaml 59, 63, 147; ios-r783-cards.yaml 15, 27, 34; ios-r862-help.yaml 37, 51;
  ios-r866-new-person.yaml 22, 29, 72, 79; ios-r878-camera-b.yaml 71, 136; ios-r908-terms.yaml 23;
  ios-r917-join.yaml 29; ios-r942-backup.yaml 26, 63, 86; ios-r950-not-on-list.yaml 23, 31; ios-sub-join-gym.yaml 11, 19, 45.
  Any extra line 1a added: the same. In ios-r950-not-on-list.yaml also delete the `extendedWaitUntil: "^__never__$"`
  3-second pause after the first link (the subflow replaces it). Change nothing else in these flows.
- [ ] 3.3 (.maestro/ios) .maestro/ios/plus-restore.yaml line 20 and .maestro/ios/plus-sub-open-plan.yaml line 8: the
  same, with `file: ../../apps/mobile/qa/ios-sub-open-link.yaml`.
- [ ] 3.4 (scripts/ci) scripts/ci/test_ios_flow_lint.py: add the check of design D7 (both forms; also reading
  .maestro/ios/*.yaml), a test that the subflow file itself is allowed, a sample with one bare
  `- openLink: "forgeai://j/AB12CD"` (a problem), one 2-line `- openLink:` / `    link: "mettleup://qa-plan"` (a
  problem) and one inside a comment (not a problem). Commit the check before 3.2 and 3.3 and paste its count (36
  lines in 15 files on 18 Dec main, or the 0.5 count) in the commit message. Serves: "the lint catches today's flows",
  "the lint passes after the change", "the subflow file itself is allowed". Proof: green in the CI run of 6.1.
- [ ] 3.5 (apps/mobile/qa) Proof on the iPhone: the landing robot's iPhone trials for the land branch (6.1) run the
  changed flows (flows_to_check.py picks them; ios-r950 and ios-r1014 run alone). Each must pass on the big and the
  small iPhone. From the ios-r950 big-iPhone artifact's maestro.log, write under this line the seconds from each
  "Open <link> RUNNING" to the following "Tap on (Optional) "^Open$" COMPLETED" (expected under 20 s; if any wait
  is over 40 s, write it under "Open from build" and stop). Serves: "still works: every iPhone trial".
  ios-r908-terms.yaml is run by no workflow today: the lint covers it; write "not run by any workflow" here.

## 4. Android app side, in the cloud (apps/mobile/qa, scripts/ci)

- [ ] 4.1 (apps/mobile/qa) New flow apps/mobile/qa/uat-f396-https-links.yaml. Header comment: "F396 (R-1085): the
  Android app opens an https gym link and an https check-in link on the gym (the run approves the links with adb
  first, part_u1023; the live server is proven apart, tasks 6.3 to 6.5). TCODE, TGYM, SHOT passed by the script; no
  `env:` default (trap 22)." Steps, in order:
  `- launchApp` (NO clearState: the script cleared the app before it approved the links);
  `- tapOn:` / `text: "Wait"` / `optional: true`;
  `- extendedWaitUntil:` / `visible: "^Skip$|Get stronger every week|Sign in to join.*"` / `timeout: 60000`;
  `- tapOn:` / `text: "^Skip$"` / `optional: true`;
  `- openLink:` / `link: "https://app.mettleup.fit/j/${TCODE}"` (no autoVerify);
  `- extendedWaitUntil:` / `visible: "^Sign in to join ${TGYM}$"` / `timeout: 60000`;
  `- assertNotVisible: ".*app\\.mettleup\\.fit/j/.*"` (no browser address bar);
  `- takeScreenshot: ${SHOT}-01-https-join`;
  `- openLink:` / `link: "https://app.mettleup.fit/c/${TCODE}"`;
  `- extendedWaitUntil:` / `visible: "^Check in at ${TGYM}$"` / `timeout: 60000`;
  `- assertVisible: "^Join this gym$"` (a fresh phone is not a member: CheckInScreen.tsx line 254);
  `- assertNotVisible: ".*app\\.mettleup\\.fit/c/.*"`;
  `- takeScreenshot: ${SHOT}-02-https-checkin`;
  `- tapOn:` / `text: "^Not now$"` / `optional: true`.
  Serves: "Android, new member, https join link (his F396 case, Android side)", "Android, member, https check-in
  link" (the check-in screen opens; a fresh phone sees "Join this gym", the member path is today's code).
- [ ] 4.2 (apps/mobile/qa, scripts/ci) apps/mobile/qa/run-device-qa.sh, function part_u1023: after the uatr1023c3
  line, inside the same `if qa_gym shop; then` block, add exactly:
  ```
      # F396 (R-1085): approve the app's https links (Maestro autoVerify is not reliable on API 34), keep the proof.
      adb shell pm clear com.mettleup.app >/dev/null 2>&1 || true
      adb shell pm set-app-links-user-selection --user cur --package com.mettleup.app true all >/dev/null 2>&1 || true
      adb shell pm get-app-links --user cur com.mettleup.app > "$OUT/uat-release/f396-app-links.txt" 2>&1 || true
      uat_flow uatf396 uat-f396-https-links.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e SHOT=f396 || rc=1
  ```
  and change that part's failure line to "PART U1023 FAILED (flows uatr1023a-c3, uatf396)". scripts/ci/qa_shards.py:
  the time of "u1023" goes from 6.0 to 7.0. Proof: the robot's Android runs (6.1), both phone profiles: both pictures
  read (the app's own screen, no browser), and f396-app-links.txt shows app.mettleup.fit and forgeai.aakashpahuja.in
  under the user's enabled selection. If the flow lands in Chrome, read f396-app-links.txt first: a selection that
  did not hold is a WRONG_TEST row, not an app bug.

## 5. Docs, map, fault log (docs, scripts/ci)

- [ ] 5.1 (docs) docs/qa/test-faults.jsonl row TF-116: verdict "WRONG_TEST", cause "flow-timing", "fix": the commit of
  3.2, "lock": the commit of 3.4; append to "what": " Cause found 18 Dec 2026 (change gym-links-open-the-app): iOS asked
  'Open in MettleUp?' for the gym link 17.6 s after the test opened it; the test had stopped looking after about 11 s,
  so the gym link never reached the app." Then `python scripts/ci/test_faults.py check --ref WORKTREE` -> "ok".
  docs/TIME-LOST/time-lost-to-faulty-tests.md already has the TF-116 row (written at planning): replace its
  "Fix planned" words with the 2 commits.
- [ ] 5.2 (docs, scripts/ci) Stale references: docs/system-map/features.json, F-web-105: in "entry" replace
  "apps/dashboard/public/.well-known/assetlinks.json:1" with "deploy/panel/wellKnown.js:1" and in "sources" replace
  "file#apps/dashboard/public/.well-known/assetlinks.json" with "file#deploy/panel/wellKnown.js"; add
  "deploy/panel/wellKnown.js:1" to F-server-104's "entry". scripts/ci/ci_scope.py line 73: the comment
  "(apple-app-site-association.json)" becomes "(PARITY.yaml; the iPhone link file moved to deploy/panel/wellKnown.js)".
  Leave apps/mobile/android/app/src/main/AndroidManifest.xml comments alone (generated). The system-map check runs in
  CI.
- [ ] 5.3 (docs) docs/ios/PARITY.yaml, id verified-links: `ios: done`, reason "F396 (R-1085): the panel Worker serves
  both files (deploy/panel/wellKnown.js); live proof <date>: Google statements:check linked and Apple's copy present
  for both hosts (scripts/ci/live_links_check.py); a real iPhone opened the app from the gym QR <date>." Do this only
  after 6.4 and 6.6 pass (the parity line must be true).

## 6. Land, deploy, live proof, real phones

- [ ] 6.1 (all) Push to `land/f396-gym-links`; `python scripts/ci/land.py status land/f396-gym-links`; read the CI run
  and the robot's phone runs (Android both profiles, iPhone trials). Write the run ids under this line and in the
  card's G4 and G6. Every red run gets its fault-log row the same day.
- [ ] 6.2 (deploy/panel) After it lands: the panel deploys only through its normal deploy gate
  (`python scripts/ci/deploy_gate.py`, card gates G0 to G6 done) with his yes naming this deploy (global rule 10).
  No ADMIN_NEWS line and no help sentence in this deploy (design D11, D12). Write the deploy time here.
- [ ] 6.3 (deploy/panel) Within 1 hour of the deploy: `python scripts/ci/live_links_check.py --skip-apple` -> "Live
  app-link files: OK". Paste the output. Serves: "Android file on the app host", "iPhone file on the old host",
  requirement (a) in part.
- [ ] 6.4 (deploy/panel) 1 day after the deploy: `python scripts/ci/live_links_check.py` (with Apple, both hosts) -> OK.
  Paste it, and the first green nightly `live-links` run id. If Apple still answers 404 after 3 days, write it under
  "Open from build" and stop. Then, in openspec/changes/onboarding-signup-fixes/tasks.md, directly under its build
  note 16, add: "Go for 4.3 (gym-links-open-the-app task 6.4, <date>): Apple's copy is live for both hosts. 4.2 and
  the Android switch: see gym-links-open-the-app tasks 6.7 and section 7." Serves: requirement (a), "iPhone
  TestFlight link waits for Apple's copy".
- [ ] 6.5 (all) His Android phone (only him: the phone is his). Wait for the first Android release made after 6.2 (it
  needs his "release", like every release) to reach his phone as a NORMAL Google Play update. Never uninstall or
  reinstall: his workouts live on the phone. Then: (1) scan the Crispy Curves join QR with the phone camera: the app
  opens on Crispy Curves; (2) tap the Crispy Curves invite link in WhatsApp: the app opens on the gym (if WhatsApp
  opens its own browser instead, write that: D12 then drops "or taps your invite link"); (3) scan the join QR with
  Google Lens: the app opens on the gym; (4) scan the check-in QR with the camera: the app opens on "Check in at
  Crispy Curves". Write his words and the date for each. Serves: "Android, new member, https join link" (real
  phone), requirement (b) in part.
- [ ] 6.6 (all) The iPhone check (only him: an iPhone in hand). After 6.4, update or install the TestFlight app on
  the iPhone (an iPhone reads Apple's copy at install or update). Then: scan the Crispy Curves join QR with the
  camera: "Open in MettleUp", then the app on the gym; tap the invite link in WhatsApp: the app, not Safari. Write
  the result and date. Serves: "iPhone, new member, camera QR (his F396 case)", "iPhone, WhatsApp tap".
- [ ] 6.7 (all) Hold check for 1a's Android switch (requirement "The Android store switch waits for the live proof").
  Write PASS lines here for: (a) 6.4 OK <date>; (b) the 6.5 release has been on Google Play production for 7 days
  <first production date> and 6.5 passed; (c) `curl -s https://app.mettleup.fit/j/<the QA shop gym code>` today
  answers the join web page with its "Join" button (paste the matching line). Until all 3 are PASS, deploy/panel/
  wrangler.jsonc keeps `"JOIN_LINK_PLAY": "off"` with its comment saying it waits for gym-links-open-the-app task 6.7.

## 7. After the hold check: owners told, Android switch on (apps/dashboard, deploy/panel)

All 3 in ONE commit "R-1085 gym links open the app: owners told, Android QR to Play on", through a land/ branch, and
ONE panel deploy with his yes naming it (design D11 step 7). Only after 6.7 is all PASS.
- [ ] 7.1 (apps/dashboard) apps/dashboard/src/crm/logic/whatsNew.ts: a new ADMIN_NEWS entry at the top, id = that
  deploy day, one line with the exact D12 text (minus " or taps your invite link" if 6.5 (2) failed), no `feature`,
  no `deviceFix`, comment "F396 (R-1085): gym links open the installed app; proof: tasks 6.5 and 6.6. Words:
  member-words with Gemini, 18 Dec 2026."
- [ ] 7.2 (deploy/panel) deploy/panel/helpArticles.js: the 2 D12 sentences, in 'invite-poster-and-gym-code' and
  'check-in-at-the-desk', at the exact places D12 names. The help article tests run in CI.
- [ ] 7.3 (deploy/panel) deploy/panel/wrangler.jsonc: `"JOIN_LINK_PLAY": "on"`; its comment says "on since <date>:
  gym-links-open-the-app task 6.7 PASS". Update docs/system-map row F-server-623 (its switch line) in the same commit.
  Serves: "the line after proof". Proof: CI green; pictures of the panel's What's new and both help articles after
  the deploy; a live `curl -sI https://app.mettleup.fit/j/<QA code>` with an Android Chrome user agent answers the
  Play redirect.

## 8. Verify and archive

- [ ] 8.1 (openspec) A fresh agent (not the builder) runs openspec-verify-change for gym-links-open-the-app and writes
  verify.md: one row per scenario title in specs/app-links/spec.md and specs/test-trust/spec.md, with built, proof
  (run id, test name, picture, or the live check output) and PASS. No proof = FAIL.
- [ ] 8.2 (openspec) After verify.md is all PASS: openspec-archive-change; the archive adds the app-links spec to
  openspec/specs and updates docs/system-map.

## Open from build
