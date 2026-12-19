# Tasks: a gym link opens the app on a phone that has it (F396, R-1085)

Read design.md first: every choice is made there (D1 to D12). Nothing heavy on the laptop: tests run in GitHub
Actions; locally at most one small test file. Commit with `git commit -F <file>`, author simpleapps108@gmail.com,
stage path-scoped (never `git add -A`). Every commit subject that touches apps/ or deploy/ starts "R-1085". Lane Full.
A serious find goes at the top of your report. Fixes from the 2 reviews are in review.md (already folded in here).

Live reads (rule live-server-proof, his normal rule, 18 Dec 2026; openspec/config.yaml): every scenario about what
the live server does is proven only by reading the live server after the deploy. Each live read written in this
file has 3 parts: the exact command or URL, the date and time (IST, from `date`), and what came back (status,
Content-Type, Location if any, and the body line that matters). A test of our own copy is never that proof.
verify.md quotes each live read. The map before section 8 says which scenario uses which read.
<CC> below = the Crispy Curves gym code (his test gym, standing yes): the panel, Crispy Curves, More, "Invite
members", the 6-letter code. UA_ANDROID = `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36`.
UA_IPHONE = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1`.
UA_INSTAGRAM = `Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 300.0.0.0`.

## 0. Before the build

- [x] 0.1 (all) Confirm the Gate in proposal.md holds `Owner yes:` with his words (it does: 18 Dec 2026 10:06 IST),
  and read proposal.md "Decisions" (the Android switch timing is decided; never ask him about it).
- [x] 0.2 (all) Confirm change 1a (openspec/changes/onboarding-signup-fixes, branch build/r1081-onboarding) has LANDED
  on origin/main (`git log origin/main --oneline | grep R-1081`). Not landed = stop and report: both changes edit
  ios-r1023-join.yaml, ios-r866-new-person.yaml, ios-r917-join.yaml, ios-sub-welcome-quiet.yaml, run-device-qa.sh and
  uat-rel-r1023-a-join.yaml. Then make a fresh worktree of origin/main for this build.
  Build note (18 Dec 2026 21:30 IST, build chat): 1a had NOT landed (fa735e489 not on origin/main). The main chat
  (local_3a80703d, owner away: "if there are any decisions to be taken, you will have to take them") told this build
  to branch `build/f396-links` from `origin/build/r1081-onboarding`, so F396 sits on top of 1a and the shared flows
  merge once. Done that way; the 0.5 count and every line in 3.2 were re-found on that base.
- [x] 0.3 (docs) New card docs/changes/R-1085.json, same keys as docs/changes/R-1077.json: id "R-1085", title "A gym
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
- [x] 0.4 (deploy/panel) Read Play Console in the simpleapps108 Chrome window: MettleUp (com.mettleup.app) -> Test and
  release -> App integrity -> App signing -> "App signing key certificate" -> SHA-256 certificate fingerprint. Write
  it on this line as `Play app signing SHA-256: <value>` (a public value) and save a picture to
  openspec/changes/gym-links-open-the-app/proof/0.4-play-signing.png. Serves: "Android file on the app host".
  Play app signing SHA-256: 55:97:BA:38:CA:29:A1:88:37:06:9E:A1:49:70:64:07:93:54:BC:3A:9F:63:9D:58:41:C1:A3:F9:AC:0A:0C:2F
  (read 18 Dec 2026 21:25 IST, simpleapps108 Chrome window, each value taken with Play's own "Copy" button).
  Build decision (owner away): the page shows MORE than the plan expected. The app signing key "In use" is a
  quantum-ready upgraded key (classical 55:97..., post-quantum 77:B1:6A:DE:...); "Previous app signing keys" holds
  27:AF:2C:F0:B8:02:7C:E0:8E:81:A4:A2:DF:B2:56:C7:54:43:5D:0B:FE:20:5B:A9:54:C2:3E:15:05:00:C2:B2 (first used 24 Oct
  2026), and Play's own "Digital Asset Links JSON" snippet on that page names only 27:AF... The upload key is
  B2:B0... (our release key, as planned). A phone keeps the signature it installed with, so the file lists all 3
  classical keys: B2:B0 (release), 55:97 (Play now), 27:AF (Play before). The post-quantum key is left out (Android
  App Links check the classical certificate). wellKnown.js adds PLAY_PREVIOUS_SIGNING_SHA256; the tests check all 3.
  Picture: proof/0.4-play-signing.png (Play's Digital Asset Links snippet).
- [x] 0.5 (apps/mobile/qa) Re-grep the iPhone link lines on the fresh main: `grep -n "openLink\|link: \"\(forgeai\|mettleup\)://" apps/mobile/qa/ios-*.yaml .maestro/ios/*.yaml`.
  Write the new count under this line. Task 3.2's list is from 18 Dec main; the lint (3.4) is the final judge.
  Count on build/f396-links (1a base), 18 Dec 2026 21:30 IST: 36 lines in 15 files, the same lines as task 3.2 lists
  (34 in apps/mobile/qa, 2 in .maestro/ios). 1a added none.

## 1. Panel Worker (deploy/panel)

- [x] 1.1 (deploy/panel) New file deploy/panel/wellKnown.js, exactly as design D1 to D4: a header comment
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
- [x] 1.2 (deploy/panel) worker.js: import `wellKnownResponse` from './wellKnown.js'; in `fetch`, directly after
  `const url = new URL(request.url);` add:
  `// F396 (R-1085): the app-link files, before any host rule (wellKnown.js).`
  `const known = wellKnownResponse(url.pathname, request.method);`
  `if (known) return known;`
  In the header comment (line 53 today), replace "Android's link check (/.well-known/assetlinks.json) is a plain
  static file." with "The app-link files (/.well-known/assetlinks.json, /.well-known/apple-app-site-association):
  wellKnown.js, answered first (F396)." Proof: 1.4.
- [x] 1.3 (deploy/panel, apps/dashboard, docs, apps/mobile) `git rm apps/dashboard/public/.well-known/assetlinks.json
  docs/ios/apple-app-site-association.json`. deploy/panel/hosts.test.mjs, the test at lines 222-226 today: import
  `ASSET_LINKS, RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256` from './wellKnown.js' instead of reading the deleted file;
  assert the package list equals `['com.mettleup.app']` (was `['com.forgeai.app', 'com.mettleup.app']`) and the
  fingerprint set holds RELEASE_KEY_SHA256 and PLAY_SIGNING_SHA256. Lines 31, 45 and 58 (paths that keep working)
  stay unchanged. apps/mobile/test/lib/r716AppleBasics.test.ts: the test "the link file in the repo names the app and
  the Android paths" imports `APPLE_APP_SITE_ASSOCIATION` from '../../../../deploy/panel/wellKnown.js' instead of
  reading the deleted JSON (same assertions; rename it "the iPhone link file the Worker serves names the app and the
  Android paths"). If vitest cannot import the .js file, write that under "Open from build" and stop.
  Serves: "still works: the app's link list matches the hosts". Proof: both green in the CI run of 6.1.
  Build note: the member app's typecheck has no allowJs, so deploy/panel/wellKnown.d.ts (types beside the .js, the
  same pattern as gymPage.d.ts) lets the TypeScript test import it. hosts.test.mjs also checks the 3rd key (0.4).
- [x] 1.4 (deploy/panel) New test deploy/panel/wellKnown.test.mjs (node:test, same style as appLink.test.mjs; import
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
  Built: committed with wellKnown.js (data only) in 73fcddf62, before worker.js asks it (a3195984d), so the reason
  for the failure is the text/html answer, not a missing file. CI run 50332834233: "Panel Worker tests" failed
  exactly (a), (b), (c), (d) and (g); (e) and (f) passed (546 pass, 5 fail). Written in G3.
- [x] 1.5 (deploy/panel, scripts/ci, apps/dashboard) Added 19 Dec 2026 (owner ask via the 1b chat: the Crispy Curves QR
  opens the Preview app). wellKnown.js: `PREVIEW_KEY_SHA256` and a second ASSET_LINKS statement for
  com.mettleup.app.preview with only that key (design D3, added note); wellKnown.d.ts exports it. Tests:
  wellKnown.test.mjs new case "the Preview app opens the gym links too" (with the
  negative: the preview key is not in the real app's list, the real app keeps the same 3 keys) and (f) now expects
  the 2 packages; hosts.test.mjs expects the 2 packages and the 4 keys. live_links_check.py checks both packages
  (`PACKAGES`), asks Google per package, and says "no com.mettleup.app.preview" when the Preview app is missing;
  test_live_links_check.py 3 new cases (12 pass on the laptop, one small file). apps/dashboard/README.md app-link
  lines brought up to date. Proof: CI on build/f396-links (run id in G3).

## 2. Live check (scripts/ci, .github)

- [x] 2.1 (scripts/ci) New scripts/ci/live_links_check.py, standard library only, exactly design D9: `HOSTS =
  ("app.mettleup.fit", "forgeai.aakashpahuja.in")`; `problems(fetch, skip_apple=False)` pure; problem lines exactly:
  `"<host>/.well-known/<file>: <content type>, not application/json"`, `"<host>/.well-known/<file>: HTTP <status>"`,
  `"<host>/.well-known/<file>: not JSON"`, `"<host>/.well-known/assetlinks.json: no com.mettleup.app"`,
  `"<host>/.well-known/apple-app-site-association: no 6LR22K4WZ9.com.mettleup.app"`,
  `"Google does not link it: <host> com.mettleup.app <fingerprint>"`,
  `"Apple's copy for <host>: <HTTP status, or 'no appID'>"`.
  Google and Apple are asked for BOTH hosts. The real fetch uses urllib with redirects NOT followed (a 3xx is a
  problem: "HTTP 301") and a 20 s timeout. main(): `--skip-apple`; first prints the UTC date and time, then one line
  per read, `read <url>: HTTP <status>, <content type>` (the live-read record), then the problem lines; exit 1 if
  any, else prints "Live app-link files: OK" and exits 0.
- [x] 2.2 (scripts/ci) New scripts/ci/test_live_links_check.py (unittest, fake fetch, no network). Cases named after
  the 4 scenarios of "The live files are checked every night" plus: a 301 answer is a problem; `skip_apple=True` gives
  no Apple line; a problem on forgeai.aakashpahuja.in only is caught (both hosts). Proof: green in the CI run of 6.1.
- [x] 2.3 (.github) ci.yml, step "Landing robot and pre-push self-tests (R-929)": add the line
  `python3 -m unittest discover -s scripts/ci -p 'test_live_links_check.py'` after the test_ios_flow_lint.py line.
- [ ] 2.4 (.github) nightly.yml: add the job `live-links` exactly as design D10, after the job `start`.
  Proof: its first nightly run after 6.2 is green (write the run id under 6.4).
  Built 18 Dec 2026 (job added word for word); stays open until that green nightly run id is written.
- [x] 2.5 (scripts/ci) Root-cause proof (gap LIVE-FILE-NEVER-READ): on the laptop run
  `python scripts/ci/live_links_check.py --skip-apple` against production BEFORE the deploy. It must print
  "app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json" and exit 1. Paste the output under
  this line. Also record today's answers for the negative scenario (planning read 18 Dec 2026 10:16 IST: 200
  text/html and 405): `curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://app.mettleup.fit/.well-known/security.txt`
  and `curl -s -o /dev/null -w "%{http_code}\n" -X POST https://app.mettleup.fit/.well-known/assetlinks.json`.
  Serves: "the live check flags today's server", "another well-known path is untouched (negative)" (before).
  Live read, before the deploy (laptop, build chat):
  ```
  $ date; python scripts/ci/live_links_check.py --skip-apple; echo "exit $?"
  18 Dec 2026 21:32:40 IST
  Live app-link files, read 2026-12-18 16:02:41 UTC
  read https://app.mettleup.fit/.well-known/assetlinks.json: HTTP 200, text/html
  read https://app.mettleup.fit/.well-known/apple-app-site-association: HTTP 200, text/html
  read https://forgeai.aakashpahuja.in/.well-known/assetlinks.json: HTTP 200, text/html
  read https://forgeai.aakashpahuja.in/.well-known/apple-app-site-association: HTTP 200, text/html
  app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json
  app.mettleup.fit/.well-known/apple-app-site-association: text/html, not application/json
  forgeai.aakashpahuja.in/.well-known/assetlinks.json: text/html, not application/json
  forgeai.aakashpahuja.in/.well-known/apple-app-site-association: text/html, not application/json
  exit 1
  $ date; curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://app.mettleup.fit/.well-known/security.txt
  18 Dec 2026 21:32:45 IST
  200 text/html
  $ curl -s -o /dev/null -w "%{http_code}\n" -X POST https://app.mettleup.fit/.well-known/assetlinks.json
  405
  ```
  Note for 2.4: the nightly `live-links` job runs on main only. Between this change landing and its panel deploy it
  goes red every night with the lines above. That red is the real live fault (not a faulty test): no test-fault row.

## 3. iPhone test flows (apps/mobile/qa, .maestro/ios, scripts/ci)

- [x] 3.1 (apps/mobile/qa) New apps/mobile/qa/ios-sub-open-link.yaml, exactly design D6.
- [x] 3.2 (apps/mobile/qa) Replace each custom-scheme openLink (1-line `- openLink: "forgeai://..."` and 2-line
  `- openLink:` / `link: "forgeai://..."`, also `mettleup://`) with the subflow (design D6) and remove the optional
  "^Open$" tapOn that directly follows it, if one does. The 34 lines on 18 Dec 2026 main (re-found in 0.5):
  ios-gate-qr.yaml 67, 99, 109, 211; ios-r1014-declined.yaml 25, 33, 62, 119, 171; ios-r1023-join.yaml 25;
  ios-r1060-door-light.yaml 59, 63, 147; ios-r783-cards.yaml 15, 27, 34; ios-r862-help.yaml 37, 51;
  ios-r866-new-person.yaml 22, 29, 72, 79; ios-r878-camera-b.yaml 71, 136; ios-r908-terms.yaml 23;
  ios-r917-join.yaml 29; ios-r942-backup.yaml 26, 63, 86; ios-r950-not-on-list.yaml 23, 31; ios-sub-join-gym.yaml 11, 19, 45.
  Any extra line 1a added: the same. In ios-r950-not-on-list.yaml also delete the `extendedWaitUntil: "^__never__$"`
  3-second pause after the first link (the subflow replaces it). Change nothing else in these flows.
  Built 18 Dec 2026: 34 lines in 13 apps/mobile/qa files (block form `- runFlow:` / `file:` / `env:` / `LINK:`, the
  repo's own style; same meaning as design D6's one-line form). 1a added no line.
- [x] 3.3 (.maestro/ios) .maestro/ios/plus-restore.yaml line 20 and .maestro/ios/plus-sub-open-plan.yaml line 8: the
  same, with `file: ../../apps/mobile/qa/ios-sub-open-link.yaml`.
  Build decision: plus-sub-open-plan.yaml had its own "wait 10 s for Open, then tap it" block (run 47615156005)
  right after the link, not a directly following tap. The subflow does the same with 45 s, so that block is removed
  too (left in, it would add a 10 s empty wait on every run).
- [x] 3.4 (scripts/ci) scripts/ci/test_ios_flow_lint.py: add the check of design D7 (both forms; also reading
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
  ios-r908-terms.yaml: not run by any workflow.
  Try-out trials (lab/f396-links e97fd95cb, 18 Dec 2026): ios-r950 50337047696 GREEN (big and small), ios-r1014
  50337055081 GREEN, ios-r862-help 50337656425 GREEN; group 50337649202: gym (ios-gate-qr, ios-r1060-door-light,
  ios-r783-cards, ios-r878) GREEN; plus (ios-r899-plus) RED before any F396 step: ios-sub-welcome.yaml found no "Use
  without an account" on the welcome (a step F396 did not change; 1a changed the welcome); join group: see below.
  ios-r950 seconds from "Open ${LINK} RUNNING" to "Tap on (Optional) "^Open$" COMPLETED" (maestro.log):
  big iPhone 14.7 s (qa-plan link) and 6.1 s (gym link); small iPhone 9.9 s and 4.0 s. All under 20 s.
  Join group (same run 50337649202): ios-r942 (both), ios-r866-new-person, ios-r866-verify, ios-r878 (small),
  ios-r917 (small) and ios-r1023 (big) GREEN. ios-r917 big and ios-r1023 small RED, both AFTER the subflow did its
  job (iOS asked "Open", the test tapped it, the question went away). Device logs: iOS then took 82 s (r1023 small:
  tap 18:41:41, link to the app 18:43:05) and 97 s (r917 big: tap 17:18:18, link 17:19:55) to hand the gym link to
  the app, while "trustd still busy after 8 minutes" ran on that simulator; the flows' own 80-90 s wait for the
  gym screen ended 3 to 6 s before the app got the link. The app received the link both times: test timing on a
  busy simulator (cause flow-timing), not a lost link and not this change's step. Not fixed here (a framework fix:
  reported to the faulty-tests session for F406 change 12). Under "Open from build".

## 4. Android app side, in the cloud (apps/mobile/qa, scripts/ci)

- [x] 4.1 (apps/mobile/qa) New flow apps/mobile/qa/uat-f396-https-links.yaml. Header comment: "F396 (R-1085): the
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
  Build decision (18 Dec 2026, owner away; a plan gap): a phone that is NOT set up keeps a check-in link for after
  setup (apps/mobile/src/app/_layout.tsx, the welcome effect: "a check-in poster scanned before setup opens 'Check in
  at <gym>' after it"), so the planned second half (check-in link on the fresh phone, right after the join link)
  could never see "Check in at <gym>". Split in two flows: uat-f396-https-links.yaml = the steps above up to picture
  01 (join link on the fresh phone); new uat-f396-https-checkin.yaml = launchApp, the https /c/ link, "^Check in at
  ${TGYM}$", "^Check in$|^Join this gym$", no address bar, picture f396-02-https-checkin, "Not now". It runs on the
  phone that has just joined the gym (after uatr1023a), which is the spec's "Android, member, https check-in link"
  state. It never taps "Check in".
  Try-out (lab/f396-links, qa_dispatch.py, part u1023, API 34; 19 Dec 2026 00:30 IST):
  round 1 (50336962175 default, 50336997266 owner): uatf396c red, a test fault: its plain launchApp restarted the app
  and dropped the QA set-up state, so the https /c/ link met the sign-in screen (the app, not a browser, answered).
  Fix 17e000b1e (launchApp stopApp: false). Round 2 (50348594863, 50348626788): uatf396c green on both profiles;
  uatf396 never ran (1a's uat1a red before it). c67ded4e5 moves uatf396 before uatr1023b. Round 3 (50360344805
  default, 50360377662 owner): uatf396c AND uatf396 green on both tries of both profiles (2 clean runs each).
  Pictures read: f396-01-https-join = the app's "Sign in to join QA Test Gym" with "Gym code ..." (no address bar);
  f396-02-https-checkin = the app's "Gym check-in" page, "Check in at QA Test Gym", "Check in", "Not now" (owner
  profile, large text). Rounds: uatf396c 3 (target 2: one over), uatf396 1.
- [x] 4.2 (apps/mobile/qa, scripts/ci) apps/mobile/qa/run-device-qa.sh, function part_u1023: after the uatr1023c3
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
  Built as planned, plus (4.1 decision): after uatr1023a the links are approved and uatf396c runs; f396-app-links.txt
  gets one block per approval; the failure line names uatr1023a-c3, uat1a, uatf396c, uatf396; the f396-*.png pictures
  are copied into uat-release (as 1a's pictures are). After round 2, uatf396 runs right after uatf396c (c67ded4e5).
  f396-app-links.txt (round 3): both blocks list app.mettleup.fit and forgeai.aakashpahuja.in under "Enabled".
  Each u1023 run stays red for a reason outside F396: 1a's own uat1a ("join-quiet" shown; 1a task 5.1 is still open
  on build/r1081-onboarding). Told the main chat.

## 5. Docs, map, fault log (docs, scripts/ci)

- [x] 5.1 (docs) docs/qa/test-faults.jsonl row TF-116: verdict "WRONG_TEST", cause "flow-timing", "fix": the commit of
  3.2, "lock": the commit of 3.4; append to "what": " Cause found 18 Dec 2026 (change gym-links-open-the-app): iOS asked
  'Open in MettleUp?' for the gym link 17.6 s after the test opened it; the test had stopped looking after about 11 s,
  so the gym link never reached the app." Then `python scripts/ci/test_faults.py check --ref WORKTREE` -> "ok".
  docs/TIME-LOST/time-lost-to-faulty-tests.md already has the TF-116 row (written at planning): replace its
  "Fix planned" words with the 2 commits.
  Done 18 Dec 2026: fix 4ebab782a, lock cf4ea3bac; `test_faults.py check --ref WORKTREE` -> ok.
- [x] 5.2 (docs, scripts/ci) Stale references: docs/system-map/features.json, F-web-105: in "entry" replace
  "apps/dashboard/public/.well-known/assetlinks.json:1" with "deploy/panel/wellKnown.js:1" and in "sources" replace
  "file#apps/dashboard/public/.well-known/assetlinks.json" with "file#deploy/panel/wellKnown.js"; add
  "deploy/panel/wellKnown.js:1" to F-server-104's "entry". scripts/ci/ci_scope.py line 73: the comment
  "(apple-app-site-association.json)" becomes "(PARITY.yaml; the iPhone link file moved to deploy/panel/wellKnown.js)".
  Leave apps/mobile/android/app/src/main/AndroidManifest.xml comments alone (generated). The system-map check runs in
  CI.
  Done 18 Dec 2026; F-web-105 also lists file#deploy/panel/wellKnown.d.ts. gaps.json and GAPS.md are left to the
  system-map job on main ("never edit by hand").
- [ ] 5.3 (docs) docs/ios/PARITY.yaml, id verified-links: `ios: done`, reason "F396 (R-1085): the panel Worker serves
  both files (deploy/panel/wellKnown.js); live proof <date>: Google statements:check linked and Apple's copy present
  for both hosts (scripts/ci/live_links_check.py); a real iPhone opened the app from the gym QR <date>." Do this only
  after 6.4 and 6.6 pass (the parity line must be true).

## 6. Land, deploy, live proof, real phones

- [ ] 6.1 (all) Push to `land/f396-gym-links`; `python scripts/ci/land.py status land/f396-gym-links`; read the CI run
  and the robot's phone runs (Android both profiles, iPhone trials). Write the run ids under this line and in the
  card's G4 and G6. Every red run gets its fault-log row the same day.
- [ ] 6.2 (deploy/panel) After it lands: the panel deploys with his next "release" (global rule 10; never ask him to
  release; the main chat lists this deploy on the Release approval tab), through `python scripts/ci/deploy_gate.py`
  (card gates G0 to G6 done). If that "release" also carries 1a's Android upload to Google Play, this panel deploy goes
  FIRST, the same day (design D11 step 5). No ADMIN_NEWS line and no help sentence in this deploy. Write the deploy
  time (IST) here.
- [ ] 6.3 (deploy/panel) Within 1 hour of the deploy, the live reads (paste each with `date` before it):
  (r1) `curl -sS -D - https://app.mettleup.fit/.well-known/assetlinks.json` -> 200, `content-type: application/json`,
  body: 2 entries: com.mettleup.app with its 3 keys, and com.mettleup.app.preview with only the preview key
  (task 1.5); no com.forgeai.app;
  (r2) `curl -sS -D - https://forgeai.aakashpahuja.in/.well-known/apple-app-site-association` -> 200 JSON, no
  `location:` header, appIDs ["6LR22K4WZ9.com.mettleup.app"], /j/* and /c/*;
  (r3) `curl -sS -D - -o /dev/null https://www.mettleup.fit/.well-known/apple-app-site-association` -> 200, JSON
  content type, no `location:`;
  (r4) `curl -sSI https://app.mettleup.fit/.well-known/assetlinks.json` -> 200, the same headers, `content-length: 0`
  or no body;
  (r5) the 2 commands of task 2.5 again -> the same answers as before the deploy (200 text/html; 405);
  (r6) `curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -A "$UA_ANDROID" https://app.mettleup.fit/j/<CC>` ->
  `200` and no redirect (switch off: the gym page), and `curl -s -A "$UA_ANDROID" https://app.mettleup.fit/j/<CC> | grep -c 'id="open"'` -> 1 (the page's "Join in the app"
  button; its label is set by the page's script, apps/dashboard/public/join.html:85);
  (r7) the same with "$UA_IPHONE" -> 200, no redirect (the coming-soon page) while 1a's IPHONE_TEST_URL is "";
  (r8) the same with "$UA_INSTAGRAM" -> 200, no redirect (the gym page);
  (r9) `python scripts/ci/live_links_check.py --skip-apple` -> its read lines and "Live app-link files: OK".
- [ ] 6.4 (deploy/panel) 1 day after the deploy: (r10) `python scripts/ci/live_links_check.py` (with Apple, both
  hosts) -> its read lines (Google's statements:check per host and fingerprint, Apple's
  https://app-site-association.cdn-apple.com/a/v1/<host> per host) and "Live app-link files: OK". Paste it with the
  date and time, and the first green nightly `live-links` run id with its read lines. If Apple still answers 404 after
  3 days, write it under "Open from build" and stop. Then, in openspec/changes/onboarding-signup-fixes/tasks.md,
  directly under its build note 16, add: "Go for 4.3 (gym-links-open-the-app task 6.4, <date>): Apple's copy is live
  for both hosts. 4.2 and the Android switch: see gym-links-open-the-app tasks 6.7 and section 7." Serves: requirement
  (a), "iPhone TestFlight link waits for Apple's copy".
- [ ] 6.5 (all) His Android phone (only him: the phone is his). Before any step of 6.5 or 6.6 goes to him (normal rule
  preview-proof-before-link, his yes 19 Dec 2026; MettleUp rules step 6): a fresh high-effort agent, not the builder,
  runs openspec-verify-change on the live system (the link files, a QR scan through the cloud phone's camera path, not
  adb) and on the built app; each row has a picture or a dated live read; only PASS rows go to him, and every step not
  run the same way goes as "untested, try it". Phone parts start through `python scripts/ci/qa_dispatch.py --ref
  <branch> --only <parts>` until the 12a try-out lane is on main. Then: Wait for the counting update (design D11 step 5: the
  first Android version that reaches Google Play on or after the 6.2 deploy day; 1a's own release when 6.2 went first)
  to reach his phone as a NORMAL Google Play update. Never uninstall or reinstall: his workouts live on the phone.
  Then, with the date and time of each and his words (a phone screenshot if he sends one): (1) scan the Crispy Curves
  join QR with the phone camera: the app opens on Crispy Curves; (2) tap the Crispy Curves invite link in WhatsApp: the
  app opens on the gym (if WhatsApp opens its own browser instead, write that: D12 then drops "or taps your invite
  link"); (3) scan the join QR with Google Lens: the app opens on the gym; (4) scan the check-in QR with the camera: the
  app opens on "Check in at Crispy Curves"; (5) he taps "Check in" there (a real visit at his own test gym); then the
  builder opens the live panel in his personal Chrome window, Crispy Curves, Visits, and writes the visit row's time,
  its "App" tag and the seconds from his tap (expected under 10). Serves: "Android, new member, https join link" and
  "Android, member, https check-in link" (real phone), "other side: the desk sees the check-in as today",
  requirement (b) in part.
  (6) Added 19 Dec 2026 (owner ask): with the MettleUp Preview app on his phone, scan the Crispy Curves join QR: the
  Preview app opens on Crispy Curves (no Play update is needed for this one: the Preview app already has the link
  filters; Android re-checks links within about a day of the deploy, or at once after Preview app > Open by default >
  Add links). If the phone asks which app opens the link (both apps on one phone), he picks the Preview app. Serves
  "the Preview app opens the gym links too".
- [ ] 6.6 (all) The iPhone check (only him: an iPhone in hand). After 6.4, update or install the TestFlight app on
  the iPhone (an iPhone reads Apple's copy at install or update). Then, with the date and time of each: scan the
  Crispy Curves join QR with the camera: "Open in MettleUp", then the app on the gym; tap the invite link in WhatsApp:
  the app, not Safari. If the iPhone's person is not yet a Crispy Curves member, they go on: sign in, tap "Join and
  verify with WhatsApp", send the message; the builder then opens the live panel (Crispy Curves, Today) and writes the
  join's time and the seconds from the send (expected under 10). If they are already a member, write "join other side:
  not at hand" under "Open from build" (the planning chat gives the next step). Serves: "iPhone, new member, camera QR
  (his F396 case)", "iPhone, WhatsApp tap", "other side: the desk sees the join as today".
- [ ] 6.7 (all) Hold check for 1a's Android switch (requirement "The Android store switch waits for the live proof";
  decided, never asked). Write PASS lines here for: (a) 6.4 OK <date>; (b) the counting update's first production day
  <date>, and either 7 days have passed <date> or (r11) Play Console (simpleapps108 Chrome window, MettleUp,
  Statistics, active devices by app version) shows at least 90% of active Android phones on it or later <date time,
  the percent, a picture to openspec/changes/gym-links-open-the-app/proof/6.7-play-versions.png>, whichever comes
  first; and 6.5 passed; (c) (r12) task 6.3's (r6) read again today -> 200, no redirect, the button found. Until all 3 are
  PASS, deploy/panel/wrangler.jsonc keeps `"JOIN_LINK_PLAY": "off"` with its comment saying it waits for
  gym-links-open-the-app task 6.7. Serves: "switch held before proof", "1a's own release re-checks the phones",
  "Android, app installed, not re-verified, switch off".

## 7. After the hold check: owners told, Android switch on (apps/dashboard, deploy/panel)

All 3 in ONE commit "R-1085 gym links open the app: owners told, Android QR to Play on", through a land/ branch, and
ONE panel deploy with his next "release" (design D11 step 7). Only after 6.7 is all PASS. Before it, (r13): open the
live panel's What's new (his personal Chrome window, Crispy Curves) and save a picture with the date and time to
proof/7.0-no-line-before.png: no line about gym links. Serves: "no promise before proof".
- [ ] 7.1 (apps/dashboard) apps/dashboard/src/crm/logic/whatsNew.ts: a new ADMIN_NEWS entry at the top, id = that
  deploy day, one line with the exact D12 text (minus " or taps your invite link" if 6.5 (2) failed), no `feature`,
  no `deviceFix`, comment "F396 (R-1085): gym links open the installed app; proof: tasks 6.5 and 6.6. Words:
  member-words with Gemini, 18 Dec 2026."
- [ ] 7.2 (deploy/panel) deploy/panel/helpArticles.js: the 2 D12 sentences, in 'invite-poster-and-gym-code' and
  'check-in-at-the-desk', at the exact places D12 names. The help article tests run in CI.
- [ ] 7.3 (deploy/panel) deploy/panel/wrangler.jsonc: `"JOIN_LINK_PLAY": "on"`; its comment says "on since <date>:
  gym-links-open-the-app task 6.7 PASS". Update docs/system-map row F-server-623 (its switch line) in the same commit.
- [ ] 7.4 (all) Within 1 hour of that deploy, the live reads (date and time with each): (r14) the live panel's What's
  new shows the D12 line (picture proof/7.4-whats-new.png); (r15) the live panel's "Help and feedback" (Crispy Curves)
  asked "If a member already has the app, what happens when they scan our join poster?" and "... our check-in
  poster?": paste both replies (each must say the app opens on the join screen / the check-in screen); (r16)
  `curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -A "$UA_ANDROID" https://app.mettleup.fit/j/<CC>` -> 302 to
  `https://play.google.com/store/apps/details?id=com.mettleup.app&referrer=gym%3D<CC>`; (r17) the same with
  "$UA_INSTAGRAM" -> 200, no redirect. Serves: "the line after proof", "Android, app installed, not re-verified,
  switch on (why it waits)" (the redirect it describes), "in-app browser keeps the page".

## Scenario to proof map (for the builder and verify.md)

| Scenario (exact title) | Proof |
|---|---|
| still works: the app's link list matches the hosts | r716AppleBasics.test.ts (1.3), CI run of 6.1 |
| the live check flags today's server | live read, task 2.5 |
| Android file on the app host | wellKnown.test.mjs (a); live read r1 |
| iPhone file on the old host | wellKnown.test.mjs (b); live read r2 |
| a redirect host never redirects these paths | wellKnown.test.mjs (c); live read r3 |
| HEAD answers without a body | wellKnown.test.mjs (d); live read r4 |
| another well-known path is untouched (negative) | wellKnown.test.mjs (e); live reads 2.5 (before) and r5 (after) |
| the old ForgeAI app is left out | wellKnown.test.mjs (f); live read r1 body |
| a web page instead of data is caught | test_live_links_check.py (2.2) |
| Google does not link a fingerprint | test_live_links_check.py (2.2) |
| Apple has no copy | test_live_links_check.py (2.2) |
| all good | test_live_links_check.py (2.2); live read r10 |
| Android, new member, https join link (his F396 case, Android side) | uat-f396-https-links.yaml picture 01 (4.1, 4.2); his phone 6.5 (1)-(3) |
| Android, member, https check-in link | uat-f396-https-links.yaml picture 02; his phone 6.5 (4) |
| iPhone, new member, camera QR (his F396 case) | task 6.6 |
| iPhone, WhatsApp tap | task 6.6 |
| app already open | uat-f396-https-links.yaml: the app is open on the welcome screen when the https link arrives (4.1) |
| member of this gym | part INV invite-b.yaml (run again in 6.1) |
| member of another gym | part INV invite-c.yaml (run again in 6.1) |
| offline | part u1023 uat-rel-r1023-c-offline.yaml (run again in 6.1) |
| Android phone not yet verified | live reads r6 and r12 (the gym page with "Join") |
| iPhone, app installed before Apple's copy had the file | live read r7 (Safari's answer before 1a's TestFlight link) |
| still works: "Become a member" for a member not on the list | the R-950 and 1a not-on-list flows (run again in 6.1) |
| in-app browser keeps the page | live reads r8 and r17 |
| still works: no app installed | live read r6 |
| still works: install referrer after a Play install | part u1023 flows and the installReferrer tests (run again in 6.1) |
| still works: iPhone code lost after a TestFlight install | ios-gate-qr.yaml, ios-r1060-door-light.yaml (3.5) |
| switch held before proof | task 6.7 PASS lines; live read r12 |
| 1a's own release re-checks the phones | task 6.5 (the counting update is the one his phone installed) and 6.7 (b) |
| iPhone TestFlight link waits for Apple's copy | live read r10; the go line of 6.4 |
| still works: a new iPhone member scans the QR again inside the app | ios-r1060-door-light.yaml (3.5) |
| Android, app installed, not re-verified, switch off | live reads r6 and r12 |
| Android, app installed, not re-verified, switch on (why it waits) | live read r16 (the Play redirect it describes) |
| other side: the desk sees the join as today | task 6.6 (live panel, Today) |
| other side: the desk sees the check-in as today | task 6.5 (5) (live panel, Visits) |
| no promise before proof | live read r13 |
| the line after proof | live reads r14 and r15 |
| the lint catches today's flows | test_ios_flow_lint.py, the count in the 3.4 commit message |
| the lint catches the 2-line form | test_ios_flow_lint.py (3.4) |
| the lint passes after the change | test_ios_flow_lint.py green in the CI run of 6.1 |
| the subflow file itself is allowed (negative) | test_ios_flow_lint.py (3.4) |
| still works: every iPhone trial | the robot's iPhone trials (3.5, 6.1) |

## 8. Verify and archive

- [ ] 8.1 (openspec) A fresh agent (not the builder) runs openspec-verify-change for gym-links-open-the-app and writes
  verify.md: one row per scenario title in specs/app-links/spec.md and specs/test-trust/spec.md (the map above), with
  built, proof (run id, test name, picture) and PASS. A live-server scenario quotes its live read: the exact command
  or URL, the date and time, and what came back. No proof = FAIL.
- [ ] 8.2 (openspec) After verify.md is all PASS: openspec-archive-change; the archive adds the app-links spec to
  openspec/specs and updates docs/system-map.

## Open from build
- 19 Dec 2026, owner find #3 (Preview app, Crispy Curves QR opened the web join page although he set "Open by default
  > Add link"). Live reads 19 Dec 03:41-03:44 UTC: the 4 link files answer 200 text/html (F396 not live, so no phone
  verifies the links); https://app.mettleup.fit/j/3A9DE2 answers 200 "Join Crispy Curves on MettleUp" with its
  "Join in the app" button (id="open"), for Android and iPhone; /c/3A9DE2 answers 200, no redirect. The page's button
  targets package com.mettleup.app (the real app) with Play as fallback, never the Preview app. The manual "Add link"
  approval is proven to open the app when the link reaches it as an open-link request (runs 50360344805, 50360377662,
  real app, same manifest); a scanner that opens the link in its own browser tab never hands it to an app. Which
  scanner he used is not known yet (asked through the main chat). Task 1.5 (CI 50434655990 green) lists the Preview
  app, so after the deploy the Preview app is verified like the real app.

- 3.5 (18-19 Dec 2026, build chat): 2 iPhone try-out reds outside F396's step: (1) ios-r917 big and ios-r1023 small:
  iOS handed the gym link to the app 82-97 s after the "Open" tap on a busy simulator; the flows wait 80-90 s for
  the gym screen after it. Needs a longer wait or a "simulator quiet" gate (faulty-tests plan, F406 change 12).
  (2) ios-r899-plus: ios-sub-welcome.yaml found no "Use without an account" on the 1a welcome (1a changed the
  welcome; for the 1a build chat). The robot's iPhone trials of 6.1 must pass before 3.5 is ticked.
- 4.2: every u1023 run on this base stays red for 1a's own uat1a ("join-quiet" shown, 1a task 5.1 open); the F396
  flows before it are green. 6.1 cannot land green until 1a fixes uat1a.
- Waits for his words or the live server: 2.4 (green nightly after the deploy), 5.3 (after 6.4 and 6.6), 6.1 (a
  land/ push needs his words; 1a lands first), 6.2 (his "release" for the panel deploy), 6.3 to 6.7 (live reads and
  his phones), section 7 (after 6.7), 8.1 and 8.2 (verify and archive after the live proof).
