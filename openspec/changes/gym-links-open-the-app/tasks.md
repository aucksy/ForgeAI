# Tasks: a gym link opens the app on a phone that has it (F396, R-1085)

Read design.md first: every choice is made there (D1 to D12). Nothing heavy on the laptop: tests run in GitHub
Actions; locally at most one small test file. Commit with `git commit -F <file>`, author simpleapps108@gmail.com,
stage path-scoped. Lane Full. A serious find goes at the top of your report.

## 0. Before the build

- [ ] 0.1 (all) Confirm the Gate in proposal.md holds `Owner yes:` with his words. No yes = stop and report.
- [ ] 0.2 (deploy/panel) Read Play Console in the simpleapps108 Chrome window: MettleUp (com.mettleup.app) -> Test and
  release -> App integrity -> "App signing key certificate" -> SHA-256 certificate fingerprint. Write it on this line
  as `Play app signing SHA-256: <value>` and save a picture to openspec/changes/gym-links-open-the-app/proof/0.2-play-signing.png.
  Serves: "Android file on the app host". Proof: the line and the picture.

## 1. Panel Worker (deploy/panel)

- [ ] 1.1 (deploy/panel) New file deploy/panel/wellKnown.js, exactly as design D1 to D4: a header comment
  "F396 (R-1085, 18 Dec 2026): the 2 files phones and stores fetch to trust our links. The Worker answers them itself
  (worker.js, first step): the static files never served the hidden .well-known folder (LIVE-FILE-NEVER-READ).";
  `export const RELEASE_KEY_SHA256 = 'B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2';`
  `export const PLAY_SIGNING_SHA256 = '<the value from 0.2>';`
  `export const ASSET_LINKS` (an array: com.mettleup.app with `[...new Set([RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256])]`,
  then com.forgeai.app with `[RELEASE_KEY_SHA256]`, both relation `['delegate_permission/common.handle_all_urls']`,
  namespace 'android_app'); `export const APPLE_APP_SITE_ASSOCIATION` (D4, word for word);
  `export function wellKnownResponse(pathname, method)` (D1, D2: GET and HEAD only; the 2 exact paths; else null).
  Serves: requirement "The panel serves the link files as data". Proof: 1.4.
- [ ] 1.2 (deploy/panel) worker.js: import `wellKnownResponse` from './wellKnown.js'; in `fetch`, directly after
  `const url = new URL(request.url);` add:
  `// F396 (R-1085): the app-link files, before any host rule (wellKnown.js).`
  `const known = wellKnownResponse(url.pathname, request.method);`
  `if (known) return known;`
  In the header comment, replace "Android's link check (/.well-known/assetlinks.json) is a plain static file." with
  "The app-link files (/.well-known/assetlinks.json, /.well-known/apple-app-site-association): wellKnown.js, answered
  first (F396)." Proof: 1.4.
- [ ] 1.3 (deploy/panel, apps/dashboard, docs, apps/mobile) Delete apps/dashboard/public/.well-known/assetlinks.json and
  docs/ios/apple-app-site-association.json (`git rm`). deploy/panel/hosts.test.mjs line 222: read
  `ASSET_LINKS` from './wellKnown.js' instead of the deleted file (same assertions). apps/mobile/test/lib/r716AppleBasics.test.ts:
  the test "the link file in the repo names the app and the Android paths" imports `APPLE_APP_SITE_ASSOCIATION` from
  '../../../../deploy/panel/wellKnown.js' instead of reading the deleted JSON (same assertions; rename the test to
  "the iPhone link file the Worker serves names the app and the Android paths"). If vitest cannot import the .js file,
  write the question under "Open from build" and stop. Serves: "still works: the app's link list matches the hosts".
  Proof: both tests green in the CI run of 6.1.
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
  (f) "still works: the old ForgeAI app": com.forgeai.app entry with RELEASE_KEY_SHA256;
  (g) Cache-Control is "public, max-age=3600" and X-Content-Type-Options is "nosniff".
  Before 1.1 and 1.2, (a) to (d) fail (the stub answers text/html): note that in the commit message. Proof: the
  "Panel Worker tests" step of the CI run of 6.1 (`node --test deploy/panel/*.test.mjs ...`).

## 2. Live check (scripts/ci, .github)

- [ ] 2.1 (scripts/ci) New scripts/ci/live_links_check.py, standard library only, exactly design D9: `HOSTS =
  ("app.mettleup.fit", "forgeai.aakashpahuja.in")`; `problems(fetch, skip_apple=False)` pure; problem lines exactly:
  `"<host>/.well-known/<file>: <content type>, not application/json"`, `"<host>/.well-known/<file>: HTTP <status>"`,
  `"<host>/.well-known/<file>: not JSON"`, `"<host>/.well-known/assetlinks.json: no com.mettleup.app"`,
  `"<host>/.well-known/apple-app-site-association: no 6LR22K4WZ9.com.mettleup.app"`,
  `"Google does not link it: com.mettleup.app <fingerprint>"`, `"Apple's copy for app.mettleup.fit: <status or 'no appID'>"`.
  The real fetch uses urllib with redirects NOT followed (a 3xx is a problem: "HTTP 301") and a 20 s timeout.
  main(): `--skip-apple`; prints lines; exit 1 if any, else prints "Live app-link files: OK" and exits 0.
- [ ] 2.2 (scripts/ci) New scripts/ci/test_live_links_check.py (unittest, fake fetch, no network). Cases named after
  the 4 scenarios of "The live files are checked every night" plus: a 301 answer is a problem; `skip_apple=True` gives
  no Apple line. Proof: green in the CI run of 6.1.
- [ ] 2.3 (.github) ci.yml, step "Landing robot and pre-push self-tests (R-929)": add the line
  `python3 -m unittest discover -s scripts/ci -p 'test_live_links_check.py'` after the test_ios_flow_lint.py line.
- [ ] 2.4 (.github) nightly.yml: add the job `live-links` exactly as design D10, after the job `start`.
  Proof: task 4.5 (its first nightly run).
- [ ] 2.5 (scripts/ci) Root-cause proof (gap LIVE-FILE-NEVER-READ): on the laptop run
  `python scripts/ci/live_links_check.py --skip-apple` against production BEFORE the deploy. It must print
  "app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json" and exit 1. Paste the output under
  this line. Serves: "the live check flags today's server".

## 3. iPhone test flows (apps/mobile/qa, .maestro/ios, scripts/ci)

- [ ] 3.1 (apps/mobile/qa) New apps/mobile/qa/ios-sub-open-link.yaml, exactly design D6.
- [ ] 3.2 (apps/mobile/qa) Replace each custom-scheme openLink with the subflow (design D6) and remove the optional
  "^Open$" tapOn that directly follows it, if one does. The 34 lines (file:line on 18 Dec 2026 main):
  ios-gate-qr.yaml 67, 99, 109, 211; ios-r1014-declined.yaml 25, 33, 62, 119, 171; ios-r1023-join.yaml 25;
  ios-r1060-door-light.yaml 59, 63, 147; ios-r783-cards.yaml 15, 27, 34; ios-r862-help.yaml 37, 51;
  ios-r866-new-person.yaml 22, 29, 72, 79; ios-r878-camera-b.yaml 71, 136; ios-r908-terms.yaml 23;
  ios-r917-join.yaml 29; ios-r942-backup.yaml 26, 63, 86; ios-r950-not-on-list.yaml 23, 31; ios-sub-join-gym.yaml 11, 19, 45.
  In ios-r950-not-on-list.yaml also delete the `extendedWaitUntil: "^__never__$"` 3-second pause after the first link
  (the subflow replaces it). Change nothing else in these flows.
- [ ] 3.3 (.maestro/ios) .maestro/ios/plus-restore.yaml line 20 and .maestro/ios/plus-sub-open-plan.yaml line 8: the
  same, with `file: ../../apps/mobile/qa/ios-sub-open-link.yaml`.
- [ ] 3.4 (scripts/ci) scripts/ci/test_ios_flow_lint.py: add the openLink check of design D7 (also reading
  .maestro/ios/*.yaml), a test that the subflow file itself is allowed, and a test with a 2-line sample that holds one
  bare `- openLink: "forgeai://j/AB12CD"` (a problem) and one inside a comment (not a problem). Before 3.2 and 3.3 the
  check lists 36 lines in 15 files: paste that count in the commit message. Serves: "the lint catches today's flows",
  "the lint passes after the change", "the subflow file itself is allowed". Proof: green in the CI run of 6.1.
- [ ] 3.5 (apps/mobile/qa) Proof on the iPhone: the landing robot's iPhone trials for the land branch (6.1) run the
  changed flows (flows_to_check.py picks them; ios-r950 and ios-r1014 run alone). Each must pass on the big and the
  small iPhone. From the ios-r950 big-iPhone artifact's maestro.log, write under this line the seconds from each
  "Open <link> RUNNING" to the following "Tap on (Optional) "^Open$" COMPLETED" (expected under 20 s; if any wait
  is over 40 s, write it under "Open from build" and stop). Serves: "still works: every iPhone trial".
  ios-r908-terms.yaml is run by no workflow today: the lint covers it; write "not run by any workflow" here.

## 4. Android app side, in the cloud (apps/mobile/qa)

- [ ] 4.1 (apps/mobile/qa) New flow apps/mobile/qa/uat-f396-https-join.yaml: copy the first steps of
  uat-rel-r1023-a-join.yaml up to and including `- openLink: "mettleup://qa-plan?find=${FIND}&findGym=QA&findCode=${TCODE}"`,
  then:
  `- openLink:` / `    link: "https://app.mettleup.fit/j/${TCODE}"` / `    autoVerify: true`,
  `- extendedWaitUntil:` / `    visible: "^Sign in to join ${TGYM}$"` / `    timeout: 60000`,
  `- assertNotVisible: "(?i).*app\\.mettleup\\.fit.*"` (no browser address bar),
  `- takeScreenshot: ${SHOT}-01-https-join`.
  Header comment: what it proves (the app opens an https gym link on the gym; the live server is proven apart, task 5.3).
  No `env:` default (trap 22). Serves: "Android, new member, https join link (his F396 case, Android side)".
- [ ] 4.2 (apps/mobile/qa) run-device-qa.sh, function part_u1023: after the uatr1023c3 line, inside the same
  `if qa_gym shop; then` block, add
  `uat_flow uatf396a uat-f396-https-join.yaml -e TCODE="$TCODE" -e TGYM="$TGYM" -e FIND=found -e SHOT=f396 || rc=1`,
  and add uatf396a to that part's failure line "(flows uatr1023a-c3, uatf396a)". scripts/ci/qa_shards.py: the time of
  "u1023" goes from 6.0 to 7.5.
- [ ] 4.3 (apps/mobile/qa) New flow apps/mobile/qa/uat-f396-https-checkin.yaml (CODE and GYM passed by the script; no
  env default): `- openLink:` / `    link: "https://app.mettleup.fit/c/${CODE}"` / `    autoVerify: true`, then
  `- extendedWaitUntil:` / `    visible: "^Check in at ${GYM}$"` / `    timeout: 45000`, the same assertNotVisible as 4.1,
  `- takeScreenshot: uat-f396-02-https-checkin`, then `- tapOn: "Not now"` with `optional: true`. In
  run-device-qa.sh, function part_uat_gym: add as the LAST uat_flow line inside its `if [ $rc = 0 ]; then` block:
  `uat_flow uatf396b uat-f396-https-checkin.yaml -e "CODE=$code" -e "GYM=QA UAT Gym" || rc=1`.
  Serves: "Android, member, https check-in link". Proof: the landing robot's Android runs (6.1), both phone profiles;
  read both pictures.

## 5. Docs, map, fault log (docs, openspec)

- [ ] 5.1 (docs) docs/qa/test-faults.jsonl row TF-116: verdict "WRONG_TEST", cause "flow-timing", "fix": the commit of
  3.2, "lock": the commit of 3.4; append to "what": " Cause found 18 Dec 2026 (change gym-links-open-the-app): iOS asked
  'Open in MettleUp?' for the gym link 17.6 s after the test opened it; the test had stopped looking after about 11 s,
  so the gym link never reached the app." Run `python scripts/ci/test_faults.py check` if it exists, else
  `python -c "import sys; sys.path.insert(0,'scripts/ci'); import test_faults as t; print(t.row_problems(<the row>))"`
  -> no problems. docs/TIME-LOST/time-lost-to-faulty-tests.md already has the TF-116 row (written at planning):
  replace its "Fix planned" words with the 2 commits.
- [ ] 5.2 (docs) docs/system-map/features.json: F-web-105's entry list: replace
  "apps/dashboard/public/.well-known/assetlinks.json:1" with "deploy/panel/wellKnown.js:1"; add
  "deploy/panel/wellKnown.js:1" to F-server-104 too. Run `python scripts/ci/test_system_map.py` if it is quick
  (seconds); else leave it to CI.
- [ ] 5.3 (docs) docs/ios/PARITY.yaml, id verified-links: `ios: done`, reason "F396 (R-1085): the panel Worker serves
  both files (deploy/panel/wellKnown.js); live proof <date>: Google statements:check linked, Apple's copy present
  (scripts/ci/live_links_check.py)." Do this only after 6.4 passes (the parity line must be true).

## 6. Land, deploy, live proof, real phones

- [ ] 6.1 (all) Push to `land/f396-gym-links`; `python scripts/ci/land.py status land/f396-gym-links`; read the CI run
  and the robot's phone runs (Android both profiles, iPhone trials). Write the run ids under this line. Every red run
  gets its fault-log row the same day.
- [ ] 6.2 (deploy/panel) After it lands: the panel deploys only through its normal deploy gate with his yes naming
  this deploy (global rule 10). No ADMIN_NEWS line in this deploy (design D11, D12; nothing owners see changes yet).
- [ ] 6.3 (deploy/panel) Within 1 hour of the deploy: `python scripts/ci/live_links_check.py --skip-apple` -> "Live
  app-link files: OK". Paste the output. Serves: "Android file on the app host", "iPhone file on the old host".
- [ ] 6.4 (deploy/panel) 1 day after the deploy: `python scripts/ci/live_links_check.py` (with Apple) -> OK. Paste.
  If Apple still answers 404 after 3 days, write it under "Open from build" and stop.
- [ ] 6.5 (all) His Android phone (the owner's 2-minute check; global rule 13 lets only him hold the phone): update or
  reinstall MettleUp from Google Play (internal testing) AFTER 6.3, then scan the Crispy Curves join QR with the
  phone camera: the app opens on Crispy Curves; then scan the check-in QR: the app opens on "Check in at Crispy
  Curves". Write his words and the date. Serves: "iPhone, new member, camera QR" (Android twin) and the switch gate.
- [ ] 6.6 (all) The iPhone check (borrowed iPhone with the TestFlight app, after 6.4): scan the Crispy Curves join QR
  with the camera: "Open in MettleUp", then the app on the gym; tap the invite link in WhatsApp: the app, not Safari.
  Write the result and date. Serves: "iPhone, new member, camera QR (his F396 case)", "iPhone, WhatsApp tap".
- [ ] 6.7 (openspec) After 6.3 and 6.5: in openspec/changes/onboarding-signup-fixes/tasks.md add under task 4.2:
  "Gate (gym-links-open-the-app): may deploy now; live check OK <date>, his Android phone opened the app from the
  QR <date>." After 6.4 and 6.6, the same under its task 4.3. Until then both stay held (requirement "The store
  switches wait for the live proof").
- [ ] 6.8 (docs) Do task 5.3 now.

## 7. After the proof: owners are told (apps/dashboard, deploy/panel)

- [ ] 7.1 (apps/dashboard) apps/dashboard/src/crm/logic/whatsNew.ts: a new ADMIN_NEWS entry at the top, id = the next
  panel deploy day, one line with the exact D12 text, no `feature`, no `deviceFix`, comment "F396 (R-1085): gym links
  open the installed app; proof: tasks 6.5 and 6.6. Words: member-words with Gemini, 18 Dec 2026."
- [ ] 7.2 (deploy/panel) deploy/panel/helpArticles.js, article 'invite-poster-and-gym-code': insert the D12 sentence.
  Run the help article tests (they run in CI). Serves: "the line after proof". Proof: CI green; the panel's What's
  new picture after that deploy.

## 8. Verify and archive

- [ ] 8.1 (openspec) A fresh agent (not the builder) runs openspec-verify-change for gym-links-open-the-app and writes
  verify.md: one row per scenario title in specs/app-links/spec.md and specs/test-trust/spec.md, with built, proof
  (run id, test name, picture, or the live check output) and PASS. No proof = FAIL.
- [ ] 8.2 (openspec) After verify.md is all PASS: openspec-archive-change; the archive adds the app-links spec to
  openspec/specs and updates docs/system-map.

## Open from build
