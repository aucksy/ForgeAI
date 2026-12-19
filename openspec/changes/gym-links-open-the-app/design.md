# Design: a gym link opens the app on a phone that has it (F396, R-1085)

## Evidence (read 18 Dec 2026; the builder does not repeat it)

**TF-116 (run 49709860963, flow apps/mobile/qa/ios-r950-not-on-list.yaml, big iPhone).** From the run's
iphone-screens artifact, maestro-r950-big/.../logs (device-simulator.log, maestro.log, commands.json):
- 04:14:29.9 the test opens `mettleup://qa-plan?find=none`; iOS asks "Open in "MettleUp"?" at 04:14:30.3; the test
  taps "Open" (alert "Will deactivate ... reason: Button Pressed" at 04:14:35.4).
- 04:14:41.3 to 04:14:51.3 the test opens `forgeai://j/13CF39` (Maestro's openLink step took 10 s).
- 04:14:49.5 to 04:14:50.6 iOS delivers the FIRST link: SpringBoard "[0x9e2d] Received request to open
  "com.mettleup.app" with url "mettleup:<private>"", then the app's only "Received action(s) in scene-update:
  UIOpenURLAction" (04:14:50.58). That is the qa-plan link (scheme mettleup), 15 s after its "Open" tap.
- 04:14:51.3 to 04:15:02.6 the test looks for "Open" twice (the flow's own optional tap, then the one inside
  ios-sub-welcome-quiet.yaml); "Element not found" both times.
- 04:15:07.98 iOS asks "Open in "MettleUp"?" for the gym link (a new question, reply port 139859). Nobody taps it.
- 04:15:02.6 to 04:16:22 the test waits for "Sign in to join QA Invite Gym"; the app shows the welcome screen that
  the qa-plan link leaves ("Get stronger every week"). FAILED.
- The app received exactly one link in the whole run (the qa-plan one). The gym link never reached it. Verdict: the
  test is wrong (cause "flow-timing"): it waited about 11 s for a question that came after 17.6 s. The small iPhone
  passed the same flow in the same run.

**The live link files (curl, 18 Dec 2026 ~09:20 IST).**
- `https://app.mettleup.fit/.well-known/assetlinks.json` -> 200 `text/html` (the panel's index.html).
- `https://app.mettleup.fit/.well-known/apple-app-site-association` -> 200 `text/html` (the same page).
- `https://forgeai.aakashpahuja.in/.well-known/apple-app-site-association` -> 200 `text/html`.
- Google: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://app.mettleup.fit&relation=delegate_permission/common.handle_all_urls`
  -> "Error: unavailable: Wrong content type in HTTP response headers while fetching statements from
  https://app.mettleup.fit./.well-known/assetlinks.json ...: expected 'Content-Type: application/json' but found
  text/html".
- Apple: `https://app-site-association.cdn-apple.com/a/v1/app.mettleup.fit` -> 404 "Not Found".
- Why: deploy/panel/wrangler.jsonc serves apps/dashboard/dist as static files with not_found_handling
  "single-page-application". The Android file WAS live once (PROGRESS history, 14 Oct 2026: "Google's checker accepts
  it"). The panel deploy now takes the built site from a CI copy, and actions/upload-artifact v4 leaves hidden
  folders such as ".well-known" out unless `include-hidden-files: true` is set; .github/workflows/ci.yml:96-99 and
  603-606 do not set it (the uploads at 673-720 do). So the path falls to index.html. The iPhone file exists only as
  docs/ios/apple-app-site-association.json and was never served. Serving both from the Worker (D1) does not depend on
  any copy step.
- The apps are ready: apps/mobile/app.json has Android intentFilters (autoVerify, https, app.mettleup.fit and
  forgeai.aakashpahuja.in, /j/ and /c/) and iOS associatedDomains (applinks: the same 2 hosts);
  .github/workflows/ios-release.yml fails a build that loses the associated-domains entitlement. expo-router maps
  https://app.mettleup.fit/j/CODE to apps/mobile/src/app/j/[code].tsx and /c/CODE to apps/mobile/src/app/c/[code].tsx.

## Decisions

**D1. The Worker answers the 2 link files itself.** deploy/panel/wellKnown.js (new) exports the 2 files as data and
`wellKnownResponse(pathname, method)`. worker.js calls it as the FIRST step of `fetch`, before `routeFor`, so no host
redirect, gym page or static file can ever answer these 2 paths. Only GET and HEAD; any other method falls through to
today's code. Every host gets the same answer (Android and Apple only ask the 2 hosts in app.json; answering on the
others is harmless and keeps one rule).

**D2. The answer.** Status 200, no redirect, headers exactly: `Content-Type: application/json`,
`Cache-Control: public, max-age=3600`, `X-Content-Type-Options: nosniff`. Body: `JSON.stringify(<file>)`. HEAD:
same status and headers, no body. Paths matched exactly: `/.well-known/assetlinks.json` and
`/.well-known/apple-app-site-association` (no ".json" on the Apple one; Apple asks for that exact name).

**D3. The Android file.** One entry: com.mettleup.app, relation `delegate_permission/common.handle_all_urls`. The old
com.forgeai.app entry is left out (the owner retired the old app on 5 Dec 2026, apps/dashboard/public/join.html:23-24;
its links never worked, because the file was not live). com.mettleup.app's fingerprint list = today's release key
`B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2` (GitHub APK and
upload key, docs/RELEASE-SIGNING.md) PLUS Google Play's "App signing key certificate" SHA-256 from Play Console
(App integrity page). Phones that installed from Play carry Google's signature; without its fingerprint they never
verify. If Play's value equals B2:B0..., the list keeps one entry. The builder reads Play's value from Play Console
(simpleapps108 Chrome window, MettleUp, Test and release, App integrity, App signing, "SHA-256 certificate
fingerprint"); it is a public value, safe to commit.
Build note (18 Dec 2026, build chat, owner away): Play Console showed an upgraded ("quantum-ready") app signing key
in use (classical 55:97:BA:38...) and a previous app signing key (27:AF:2C:F0..., first used 24 Oct 2026; Play's own
"Digital Asset Links JSON" snippet still names it). A phone keeps the signature it installed with until it updates,
so the list holds 3 classical keys: B2:B0 (release), 55:97 (Play now), 27:AF (Play before). The post-quantum key is
left out. wellKnown.js names them RELEASE_KEY_SHA256, PLAY_SIGNING_SHA256, PLAY_PREVIOUS_SIGNING_SHA256 (tasks 0.4).
Added 19 Dec 2026 (owner ask, relayed by the 1b build chat: "make it so that scanning the crispy curves Gym QR code
actually links and opens the preview app."): a second statement for the Preview app, com.mettleup.app.preview, with
only PREVIEW_KEY_SHA256 `05:E8:88:2B:5B:FD:DF:32:35:2E:F6:4E:AB:0B:E4:C2:3D:62:70:9D:C8:75:A3:7A:3A:F3:F8:C3:66:71:CB:6A`
(openspec/changes/preview-phone-builds/design.md D4; scripts/ci/preview_build.py PREVIEW_SHA256 checks every preview
APK is signed with it). The Preview app is built from the same manifest, so it already has the /j/ and /c/ link
filters. The key itself sits only in GitHub secrets, so no one else can claim our links with it. The real app's
statement stays the same 3 keys. Members never have the Preview app, so they see no change. A phone with BOTH apps
(only his) verifies both, and Android may ask which app opens the link; he picks the Preview app once.

**D4. The iPhone file.** `{"applinks":{"details":[{"appIDs":["6LR22K4WZ9.com.mettleup.app"],"components":[{"/":"/j/*","comment":"Join a gym (same as the Android app link pathPrefix /j/)"},{"/":"/c/*","comment":"Check in at a gym (same as the Android app link pathPrefix /c/)"}]}]}}`
(today's docs/ios copy, word for word). Team id 6LR22K4WZ9 = docs/ios/APP-STORE-SETUP.md and ios-release.yml.

**D5. One source.** wellKnown.js is the only copy. apps/dashboard/public/.well-known/assetlinks.json and
docs/ios/apple-app-site-association.json are deleted. deploy/panel/hosts.test.mjs (lines 222-226 today read the deleted file and expect
`['com.forgeai.app', 'com.mettleup.app']`) and apps/mobile/test/lib/r716AppleBasics.test.ts read the module instead.
hosts.test.mjs lines 31, 45 and 58 list `/.well-known/assetlinks.json` among paths that must keep working: they stay.

**D6. The iPhone test step.** New subflow apps/mobile/qa/ios-sub-open-link.yaml, env LINK:
```yaml
# F396 (R-1085, 18 Dec 2026, TF-116): open a custom-scheme link on the iPhone simulator. iOS asks
# "Open in "MettleUp"?" for every such link; on the big iPhone the question came 17.6 s late (run 49709860963) while
# an earlier link was still being delivered. Wait up to 45 s for it (2.5 x the slowest seen), tap it, and wait until
# it is gone. LINK is passed by the caller; no `env:` default here (trap 22).
appId: com.mettleup.app
---
- openLink: "${LINK}"
- extendedWaitUntil:
    visible: "^Open$"
    timeout: 45000
    optional: true
- tapOn:
    text: "^Open$"
    optional: true
- extendedWaitUntil:
    notVisible: "^Open$"
    timeout: 15000
    optional: true
```
Every `openLink:` of a `forgeai://` or `mettleup://` link in apps/mobile/qa/ios-*.yaml and .maestro/ios/*.yaml
becomes `- runFlow: {file: ios-sub-open-link.yaml, env: {LINK: "<the same link>"}}` (for .maestro/ios the file path is
`../../apps/mobile/qa/ios-sub-open-link.yaml`), and the optional "^Open$" tap that directly follows it (if any) is
removed. iOS asked for both links in run 49709860963, so the 45 s wait normally ends within 1 s; task 3.5 measures it.

**D7. The lint.** scripts/ci/test_ios_flow_lint.py gets a second check: in apps/mobile/qa/ios-*.yaml and
.maestro/ios/*.yaml, a non-comment line matching `^\s*-?\s*openLink:\s*["']?(forgeai|mettleup)://` (the 1-line form)
or `^\s*link:\s*["']?(forgeai|mettleup)://` (the 2-line form, `- openLink:` then `link: "..."`) is a problem,
except in apps/mobile/qa/ios-sub-open-link.yaml. Message: `<file>:<line>: open custom links through
ios-sub-open-link.yaml (it waits for the iPhone's "Open" question; TF-116)`.

**D8. Android proof in the cloud.** Maestro's `autoVerify` is not reliable on API 34, so the run approves the links
itself before the flow (build note, tasks 4.1: the check-in link runs on the phone that has just joined, because a
phone not set up keeps a check-in link for after setup): `adb shell pm set-app-links-user-selection --user cur --package com.mettleup.app true all`,
then saves `adb shell pm get-app-links com.mettleup.app` to the run's output as proof. The flow opens the https link
and asserts the app's own screen (a web page cannot show it). This proves the APP side (an https gym or check-in link
opens the right screen) without the live server. The LIVE side is proven by the live reads (D9) and the owner's
phones (tasks 6.5, 6.6).

**D9. The live check.** scripts/ci/live_links_check.py (new, standard library only). `problems(fetch)` is pure:
`fetch(url) -> (status, content_type, body_text)` (no redirects followed). HOSTS = ("app.mettleup.fit",
"forgeai.aakashpahuja.in"), the 2 hosts in apps/mobile/app.json. For each host in HOSTS and
forgeai.aakashpahuja.in: both paths must answer 200, a content type starting with application/json, and parse as JSON;
the Android file must hold com.mettleup.app; the iPhone file must hold appID 6LR22K4WZ9.com.mettleup.app. Then, for
each host in HOSTS and each fingerprint of com.mettleup.app in that host's LIVE Android file, Google's
`https://digitalassetlinks.googleapis.com/v1/statements:check?source.web.site=https://<host>&relation=delegate_permission/common.handle_all_urls&target.android_app.package_name=com.mettleup.app&target.android_app.certificate.sha256_fingerprint=<fp>`
must answer JSON with `"linked": true`. Then, for each host in HOSTS, Apple's
`https://app-site-association.cdn-apple.com/a/v1/<host>` must answer 200 JSON holding the appID. Each problem is one plain line, for example
`app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json`. main() prints the lines and exits 1
when any; prints "Live app-link files: OK" and exits 0 when none. `--skip-apple` leaves out the Apple step (used only
in task 6.3, the day of the deploy, before Apple's copy refreshes). Runs in .github/workflows/nightly.yml as a new
job `live-links` (D10).

**D10. Nightly job (exact).**
```yaml
  live-links:
    # F396 (R-1085): the 2 app-link files phones and stores fetch from the live panel (LIVE-FILE-NEVER-READ).
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - name: Live app-link files (Android and iPhone)
        run: python3 scripts/ci/live_links_check.py
```

**D11. Order of going live** (Android timing decided by Claude on 18 Dec 2026 under his standing instruction, 10:06
IST: "So you don't have to ask me when it does go on. It is the priority."; option A, made as fast as it can safely
be; logged in proposal.md "Decisions").
1. This change lands (land/ branch, CI green). Its panel deploy goes out with his next "release" (global rule 10: his
   18 Dec words removed the timing question, not the release word), through deploy_gate.py. The main chat lists this
   deploy on the tracker's Release approval tab so that "release" covers it.
2. Same day: `python scripts/ci/live_links_check.py --skip-apple` passes (both hosts, Google's check included).
3. Next day: the full live check passes (Apple's copy, both hosts).
4. iPhone proof (task 6.6): the TestFlight app is updated or installed after step 3; the camera QR and a WhatsApp tap
   open the app on the gym.
5. Android proof (task 6.5). Android re-checks the links at ANY install or update, whatever the app version. So the
   counting update is the first Android version that reaches Google Play (open testing or production) on or after the
   deploy day of step 1. When step 1 goes out in the same "release" as 1a, or before 1a's Android upload, 1a's own
   release is that update: no extra release cycle. Step 1 goes first in that release (panel, then the Android
   upload). If 1a's Android release went out before step 1, 1a is not held; the counting update is then the next
   Android release. His phone gets it as a normal Play update (never a reinstall: his workouts live on the phone).
   Then the camera QR, a WhatsApp tap and a Google Lens scan open the app on the gym.
6. Hold check (task 6.7): the counting update has been on Google Play production for 7 days, OR Play Console
   (simpleapps108 Chrome window, MettleUp, Statistics, active devices by app version) shows at least 90% of active
   Android phones on it or a later version, whichever comes first; AND a live read of the gym's /j/ page with an
   Android Chrome user agent still answers today's join web page with its "Join" button. Expected: about 10 days
   after the 1a release is uploaded (3 days open testing, then up to 7 days production).
7. Only after step 6: 1a's Android switch (deploy/panel/wrangler.jsonc `"JOIN_LINK_PLAY": "off"` to `"on"`, on main
   after 1a has landed) goes on, with the ADMIN_NEWS line and the 2 help sentences (D12), in one panel deploy that
   goes out with his next "release". No question to him about the timing.
1a's iPhone TestFlight link (1a task 4.3, IPHONE_TEST_URL; 1a build note 16 holds it until this change says go)
waits only for step 3. An iPhone reads Apple's copy when the app is installed, so every member who installs from
TestFlight after step 3 has working camera gym links from the first day; one who installed before would wait up to
a week. Task 6.4 writes the go line. The owner's TestFlight decision (17 Dec 2026) is unchanged; only its day follows
step 3, about 1 day after this change's deploy. (A new iPhone member's "Scan the gym's QR again" uses the app's own
scanner, find-gym.tsx, so it never needs the link files.)

**D12. Owner words** (member-words with Gemini, re-run 18 Dec 2026; phone kinds left out, so no deviceFix is needed;
"Check in" is the button's exact label, apps/mobile/src/shop/CheckInScreen.tsx:265). They ship only at D11 step 7.
- ADMIN_NEWS (apps/dashboard/src/crm/logic/whatsNew.ts), new entry `id: '<deploy day YYYY-MM-DD>'`, one line, no
  `feature` flag:
  "When a member with the latest MettleUp app scans your join poster or taps your invite link, the app opens straight on your gym's join screen. Your poster and link stay the same, so you do not need to print a new one."
  If task 6.5 shows that a WhatsApp tap opens WhatsApp's own browser instead of the app, drop " or taps your invite
  link" from the line.
- deploy/panel/helpArticles.js, article id 'invite-poster-and-gym-code', insert after
  `'Members scan the poster with their phone camera, get the MettleUp app, and tap Join. ' +` the line
  `'If a member already has the latest app, scanning the poster opens it straight on your gym\'s join screen. ' +`
- deploy/panel/helpArticles.js, article id 'check-in-at-the-desk', insert after
  `'A member scans it with the MettleUp app. The app finds them by their mobile number, so that number must be in your Members list. ' +`
  the line `'When a member with the latest MettleUp app scans your check-in poster with their phone camera, the app opens straight on the check-in screen where they tap "Check in". ' +`
- No "Before, ... a web page" sentence: we do not announce a past gap as news (goldfish-promises A3).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| worker.js fetch entry (first step) | every request on every host | still works: every other path answers as today | deploy/panel/hosts.test.mjs, appLink.test.mjs, switches.test.mjs, webKey.test.mjs (whole panel suite) |
| /.well-known/* other paths | static files | still works: static files on other /.well-known/ paths fall through to today's answer | wellKnown.test.mjs "another well-known path is untouched" (CI 50434655990 green); live read r5 in task 6.3 |
| /j/CODE gym page and redirects (appLink.js, join.html; 1a's store redirects) | members without the app; link previews | still works: the gym link without the app | appLink.test.mjs (unchanged, runs again) |
| /c/CODE check-in page (checkin.html) | members without the app | still works: the check-in link without the app | hosts.test.mjs and the panel crawl (unchanged) |
| App join route j/[code].tsx (InviteScreen) | Android and iPhone | an https gym link opens "Sign in to join {gym}" | new uat-f396-https-links.yaml (Android, cloud); his phone checks (6.5, 6.6) |
| App check-in route c/[code].tsx (CheckInScreen) | Android and iPhone | an https check-in link opens "Check in at {gym}" | new uat-f396-https-links.yaml (Android, cloud); his phone check (6.5) |
| Install referrer after a Play install (R-782, installReferrer.ts) | Android new installs | still works: Android new installs from Play get the gym | flow uatr1023a in part u1023 (unchanged) passed in try-out runs 50360344805 and 50360377662 (19 Dec) |
| iPhone code-lost path (R-1060 D15, find-gym iphonecode) | iPhone new installs from TestFlight | still works: a new iPhone member finds the gym | ios-gate-qr.yaml, ios-r1060-door-light.yaml (run again, through the new subflow) |
| r716AppleBasics.test.ts (hosts and paths agree) | iPhone build settings | still works: iPhone build settings (app.json hosts) and the link files agree | r716AppleBasics.test.ts in the mobile job, CI 50434655990 green |
| hosts.test.mjs line 222 (Android file fingerprints) | Android signing | still works: Android signing keys: the file names the release key and Play's 2 keys, and the preview key only for the Preview app | hosts.test.mjs and wellKnown.test.mjs, panel job, CI 50434655990 green |
| 36 openLink lines in 15 iPhone flows | every iPhone trial and the iPhone part of releases | still works: every iPhone flow passes | ios.yml trial run of all 15 flows (task 3.5) |
| docs/ios/PARITY.yaml verified-links | the parity check in CI | parity: done on both phones with the live proof | the parity check (ci.yml) |
| 1a's Android switch (deploy/panel/wrangler.jsonc JOIN_LINK_PLAY) | Android Chrome QR | still works: an Android Chrome QR scan gets today's gym page while the switch is off; it goes on only after task 6.7 (tasks section 7) | live read 19 Dec 03:43 UTC: /j/3A9DE2 with an Android browser = 200, no redirect, the gym page; task 6.3 r6 after the deploy; task 6.7 PASS lines; the wrangler.jsonc comment |
| Old ForgeAI app (com.forgeai.app) | none (retired 5 Dec 2026) | its entry is left out; the old app opens no gym links (it never did) | wellKnown.test.mjs asserts the 2 packages |
| MettleUp Preview app (com.mettleup.app.preview, preview.yml) | only him and testers | added 19 Dec: gym links open the Preview app after the deploy; the real app's keys unchanged | wellKnown.test.mjs, hosts.test.mjs, test_live_links_check.py; his phone (6.5) |
| Panel words that already say the camera opens the app: apps/dashboard/src/crm/ui/NewGymReady.tsx:103, apps/dashboard/src/crm/lang/hinglish.ts:254, apps/dashboard/src/crm/shop/CheckInQrScreen.tsx:125, apps/dashboard/src/crm/shop/checkin.ts:28, apps/dashboard/src/crm/logic/whatsNew.ts:357 | owners, desk | still works: owners' panel words are not edited (they become true with this change); the desk sees the join and the check-in as today (spec "other side" scenarios) | owners: none: no owner screen or word changes, only the words come true, proven by the live proofs (tasks 6.5, 6.6); desk: task 6.5 (5) reads the visit row, its "App" tag and the seconds |
| Join web page "Become a member" (join.html) | members without the app | still works: members without the app get today's page with its "Join in the app" button; members WITH the app skip the page, and in the app "Become a member" stays for a member not on the gym's list | live read 19 Dec 03:43 UTC: /j/3A9DE2 = 200 "Join Crispy Curves on MettleUp" with id="open" (Android and iPhone browsers); task 6.3 r6-r8 after the deploy; the R-950 and 1a flows (run again) |
| Remote check-in by a forwarded https check-in link | members | same as the forgeai:// link today: the app checks the member by number; the desk sees every visit with the "App" tag | CheckInScreen tests (unchanged) |

## Who sees what

| Person, state | What they see | What they can do |
|---|---|---|
| Member with the app, Android, phone verified the links (installed or updated after the deploy) | Camera QR or WhatsApp tap opens the app on the gym | Join, or carry on as a member |
| Member with the app, Android, not updated since before the deploy, 1a switch off | The web page, as today (Android checks links at install or update) | Tap the page's "Join", as today |
| Member with the app, Android, not updated, IF 1a's switch were on | Google Play; Play's "Open" opens the app without the gym | This is why the switch waits for D11 step 6 |
| Member with the app, iPhone, app installed or updated after Apple's copy has the file | Camera QR shows "Open in MettleUp"; WhatsApp tap opens the app on the gym | Join, or carry on |
| Member with the app, iPhone, app installed before Apple's copy had the file | The web page, as today, until the iPhone re-reads Apple's copy (next app update, or within about a week) | Tap the page's button, as today |
| Member with the app, iPhone, once chose "Open in Safari" for our links | The web page (iOS remembers that choice) | Tap the page's button; long-press a link and pick "Open in MettleUp" to undo |
| Member without the app | Today's page; after 1a: TestFlight (iPhone); Google Play (Android Chrome) after task 6.7 | Install |
| Member in Instagram's or Facebook's own browser | The web page | Tap the page's button |
| Member already joined to this gym | The app on their gym (InviteScreen's member state, as today) | Nothing extra |
| Member joined to another gym | The app's switch-gym join screen (as today) | Switch, or keep their gym |
| Member offline | The app opens; InviteScreen's offline line with "Try again" (as today) | Try again |
| Gym owner, staff, trainer | Nothing new; later one "What's new" line | Nothing to do |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Member joins from the opened app | Gym desk and owner | The join request or the new member, as today | Today's bell and push | Under 10 s, as today |
| Member checks in from the opened app | Desk | The visit with the "App" tag, as today | The register | Under 10 s, as today |

No new request kind: the app runs today's join and check-in code; only the way into it changes.

## Source of truth and refresh

- The link files: deploy/panel/wellKnown.js, served by the Worker. Google re-reads within about 10 minutes (maxAge
  600 s on its checker). Android phones verify at install or update.
- iPhone timing (the one statement this change uses): Apple's copy picks up the file within about a day. Each iPhone
  reads Apple's copy when the app is installed or updated, and about once a week after that.
- Gym data on the opened screen: today's gym preview call (InviteScreen, CheckInScreen), fresh on every open.

## Android and iPhone differences

- Android verifies per phone at install or update; until then that phone keeps the web page. iPhone: see the iPhone
  timing statement above (install, update, or about once a week).
- iPhone's camera shows an "Open in MettleUp" button for the QR; Android's camera opens the app directly.
- Both: in-app browsers such as Instagram keep the web page.

## Design call

No new design: no screen, card, pop-up or layout changes. The opened screens are today's join and check-in screens.


## Spec preamble (app-links, moved here 18 Dec 2026 for openspec --strict)

# app-links

How a gym's https link (the join QR and invite link /j/CODE, the check-in QR /c/CODE) reaches the installed MettleUp
app on Android and iPhone, and what the live server must answer for the phones to trust those links.

States that apply: app installed or not; Android phone that verified the links (installed or updated after the files
went live) or not yet; iPhone with the app, and an iPhone whose owner once chose "Open in Safari"; link opened from
the phone camera, from WhatsApp, or inside an in-app browser (Instagram, Facebook); member new (signed out), signed in
with no gym, already a member of this gym, member of another gym; offline; app closed or already open. Not apply:
paused, request pending and plan expired (the opened screens handle those exactly as today; this change only opens
them); second phone (each phone verifies on its own, covered by "not yet verified").


## Spec detail moved for --strict (18 Dec 2026; the requirement texts point here, unchanged in meaning)

The panel serves the link files as data:
The panel Worker SHALL answer GET and HEAD on /.well-known/assetlinks.json and /.well-known/apple-app-site-association
itself, before any host redirect or static file, on every host: status 200, no redirect, Content-Type
application/json, Cache-Control public, max-age=3600, X-Content-Type-Options nosniff, body the file from
deploy/panel/wellKnown.js. The Android file names com.mettleup.app with the release key fingerprint and Google Play's
app signing key fingerprints, and the Preview app com.mettleup.app.preview with only the private preview key, and no
other package (the old com.forgeai.app was retired on 5 Dec 2026). The iPhone
file names
6LR22K4WZ9.com.mettleup.app with the paths /j/* and /c/*.

The Android store switch waits for the live proof:
1a's Android switch (deploy/panel/wrangler.jsonc JOIN_LINK_PLAY, the gym QR in Android Chrome goes to Google Play)
SHALL stay "off" until all 3 hold: (a) the full live check passes; (b) the first Android version that reached Google
Play on or after this change's panel deploy day has been on production for 7 days, or Play Console shows at least 90%
of active Android phones on it or later (whichever comes first), and a real Android phone that got it as a normal
update opened the app from the gym QR; (c) a live read of a gym's /j/ page still shows today's web page with its
"Join" button. Decided by Claude on 18 Dec 2026 under the owner's standing instruction ("So you don't have to ask me
when it does go on. It is the priority."): option A, because B would send members who have the app but have not
updated to the Play page, where "Open" loses the gym. 1a's iPhone TestFlight link waits only for Apple's copy on both hosts (task 6.4).
