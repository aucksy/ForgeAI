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
  "single-page-application". The hidden ".well-known" folder never reaches the live static files, so the path falls
  to index.html. The iPhone file exists only as docs/ios/apple-app-site-association.json and was never served.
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

**D3. The Android file.** Same 2 entries as today's repo file (com.mettleup.app and the old com.forgeai.app, relation
`delegate_permission/common.handle_all_urls`). com.mettleup.app's fingerprint list = today's release key
`B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2` (GitHub APK and
upload key, docs/RELEASE-SIGNING.md) PLUS Google Play's "App signing key certificate" SHA-256 from Play Console
(App integrity page). Phones that installed from Play carry Google's signature; without its fingerprint they never
verify. If Play's value equals B2:B0..., the list keeps one entry. com.forgeai.app keeps only B2:B0... (unchanged).

**D4. The iPhone file.** `{"applinks":{"details":[{"appIDs":["6LR22K4WZ9.com.mettleup.app"],"components":[{"/":"/j/*","comment":"Join a gym (same as the Android app link pathPrefix /j/)"},{"/":"/c/*","comment":"Check in at a gym (same as the Android app link pathPrefix /c/)"}]}]}}`
(today's docs/ios copy, word for word). Team id 6LR22K4WZ9 = docs/ios/APP-STORE-SETUP.md and ios-release.yml.

**D5. One source.** wellKnown.js is the only copy. apps/dashboard/public/.well-known/assetlinks.json and
docs/ios/apple-app-site-association.json are deleted. deploy/panel/hosts.test.mjs (line 222) and
apps/mobile/test/lib/r716AppleBasics.test.ts read the module instead.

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
.maestro/ios/*.yaml, a non-comment line matching `^\s*-?\s*openLink:\s*["']?(forgeai|mettleup)://` is a problem,
except in apps/mobile/qa/ios-sub-open-link.yaml. Message: `<file>:<line>: open custom links through
ios-sub-open-link.yaml (it waits for the iPhone's "Open" question; TF-116)`.

**D8. Android proof in the cloud.** Maestro's `openLink` with `autoVerify: true` approves the app's links on the
emulator, so the flow proves the APP side (an https gym link opens the right screen) without the live server. The
LIVE side is proven by the live reads (D9) and the owner's phone.

**D9. The live check.** scripts/ci/live_links_check.py (new, standard library only). `problems(fetch)` is pure:
`fetch(url) -> (status, content_type, body_text)` (no redirects followed). For host in app.mettleup.fit and
forgeai.aakashpahuja.in: both paths must answer 200, a content type starting with application/json, and parse as JSON;
the Android file must hold com.mettleup.app; the iPhone file must hold appID 6LR22K4WZ9.com.mettleup.app. Then, for
each fingerprint of com.mettleup.app in the LIVE Android file, Google's
`https://digitalassetlinks.googleapis.com/v1/statements:check?source.web.site=https://app.mettleup.fit&relation=delegate_permission/common.handle_all_urls&target.android_app.package_name=com.mettleup.app&target.android_app.certificate.sha256_fingerprint=<fp>`
must answer JSON with `"linked": true`. Then Apple's `https://app-site-association.cdn-apple.com/a/v1/app.mettleup.fit`
must answer 200 JSON holding the appID. Each problem is one plain line, for example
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

**D11. Order of going live.** (1) This change lands and the panel deploys with his yes. (2) Same day: live check with
`--skip-apple`, then Google's check. (3) Next day: the full live check (Apple's copy). (4) His phone checks (tasks
6.5 and 6.6). (5) Only then: 1a task 4.2 (JOIN_LINK_PLAY on) and 1a task 4.3 (the TestFlight link) may go (question 1, my
pick A); (6) the ADMIN_NEWS line and the help sentence go in with the next panel deploy after (4).

**D12. Owner words** (member-words with Gemini, 18 Dec 2026; phone kinds left out, so no deviceFix is needed):
- ADMIN_NEWS, new entry `id: '<deploy day YYYY-MM-DD>'`, one line, no `feature` flag:
  "When a member who already has the MettleUp app scans your join QR poster or taps your invite link, the app now
  opens straight on your gym's join screen. Before, their phone opened a web page first. Your poster and link stay
  the same, so you do not need to print the poster again."
- deploy/panel/helpArticles.js, article id 'invite-poster-and-gym-code', insert after
  `'Members scan the poster with their phone camera, get the MettleUp app, and tap Join. ' +` the line
  `'If a member already has the app on their phone, scanning the poster opens the app straight on your gym\'s join screen. ' +`

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| worker.js fetch entry (first step) | every request on every host | still works: every other path answers as today | deploy/panel/hosts.test.mjs, appLink.test.mjs, switches.test.mjs, webKey.test.mjs (whole panel suite) |
| /.well-known/* other paths | static files | still works: another /.well-known/ path falls through to today's answer | wellKnown.test.mjs (negative) |
| /j/CODE gym page and redirects (appLink.js, join.html; 1a's store redirects) | members without the app; link previews | still works: the gym link without the app | appLink.test.mjs (unchanged, runs again) |
| /c/CODE check-in page (checkin.html) | members without the app | still works: the check-in link without the app | hosts.test.mjs and the panel crawl (unchanged) |
| App join route j/[code].tsx (InviteScreen) | Android and iPhone | an https gym link opens "Sign in to join {gym}" | new uat-f396-https-join.yaml (Android, cloud); his iPhone check |
| App check-in route c/[code].tsx (CheckInScreen) | Android and iPhone | an https check-in link opens "Check in at {gym}" | new uat-f396-https-checkin.yaml (Android, cloud); his phone check |
| Install referrer after a Play install (R-782, installReferrer.ts) | Android new installs | still works: a new member from Play gets the gym | the u1023 part and its flows (unchanged, run again) |
| iPhone code-lost path (R-1060 D15, find-gym iphonecode) | iPhone new installs from TestFlight | still works: a new iPhone member finds the gym | ios-gate-qr.yaml, ios-r1060-door-light.yaml (run again, through the new subflow) |
| r716AppleBasics.test.ts (hosts and paths agree) | iPhone build settings | still works: app.json hosts and the link files agree | the updated test |
| hosts.test.mjs line 222 (Android file fingerprints) | Android signing | still works: the file names the release key | the updated test |
| 36 openLink lines in 15 iPhone flows | every iPhone trial and the iPhone part of releases | still works: every iPhone flow passes | ios.yml trial run of all 15 flows (task 3.5) |
| docs/ios/PARITY.yaml verified-links | the parity check in CI | parity: done on both phones with the live proof | the parity check (ci.yml) |
| 1a tasks 4.2, 4.3 (link switches) | Android Chrome QR, iPhone QR | the switches go live only after this proof | 1a's tasks.md gate line (task 6.7) |
| Old ForgeAI app (com.forgeai.app) | phones still on the old package | still works: its entry stays | wellKnown.test.mjs |

## Who sees what

| Person, state | What they see | What they can do |
|---|---|---|
| Member with the app, Android, phone verified the links (installed or updated after the deploy) | Camera QR or WhatsApp tap opens the app on the gym | Join, or carry on as a member |
| Member with the app, Android, not updated since before the deploy | The web page, as today (Android checks links at install or update) | Tap the page's "Join", as today |
| Member with the app, iPhone | Camera QR shows "Open in MettleUp"; WhatsApp tap opens the app on the gym | Join, or carry on |
| Member with the app, iPhone, once chose "Open in Safari" for our links | The web page (iOS remembers that choice) | Tap the page's button; long-press a link and pick "Open in MettleUp" to undo |
| Member without the app | Today's page; after 1a: Google Play (Android Chrome) or TestFlight (iPhone) | Install |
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
  600 s on its checker); Android phones verify at install or update; Apple's copy refreshes about once a day and iPhones
  read Apple's copy at install, update and about once a week.
- Gym data on the opened screen: today's gym preview call (InviteScreen, CheckInScreen), fresh on every open.

## Android and iPhone differences

- Android verifies per phone at install or update; until then that phone keeps the web page. iPhone reads Apple's
  copy, so it works for every iPhone with the app within about a day.
- iPhone's camera shows an "Open in MettleUp" button for the QR; Android's camera opens the app directly.
- Both: in-app browsers such as Instagram keep the web page.

## Design call

No new design: no screen, card, pop-up or layout changes. The opened screens are today's join and check-in screens.
