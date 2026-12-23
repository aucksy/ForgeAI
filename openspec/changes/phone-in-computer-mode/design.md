# Design: the gym QR works on every phone

## Facts (read 23 Dec 2026)

- Live, 17:37 IST: app.mettleup.fit/j/3A9DE2 with "X11; Linux x86_64" -> 200, device "other" (the computer page). With an
  Android "; wv" name -> 200, device "android".
- Chrome source (chromium main): in computer mode only the User-Agent, the client hints and the viewport rule change.
  `navigator.platform` on Android stays "Linux armv81" (navigator_base.cc, GetReducedNavigatorPlatform). Touch points and the
  coarse pointer stay.
- Chrome source, ExternalNavigationHandler.java: an `intent://` link whose app is missing and whose fallback is a
  play.google.com/store/apps/details address opens the Google Play APP (`market://details?` + the fallback's query, so the
  referrer with the gym code stays). It needs a tap. With no Google Play app on the phone the tap does nothing.
- A scanner app that shows the page itself (WebView) knows only http and https by default. An `intent://` link then replaces
  the page with an error page, unless that app handles it.

## Decisions

D1 One function, `phoneKind(nav, coarse, shortSide)`, answers 'android' | 'ios' | 'computer'. It sits in a block
  `/* PHONE */ ... /* /PHONE */` with the same text in join.html, get-app.html and checkin.html (a test compares them), like
  the LINKS block. Order of the rules:
  1. User-Agent has "Android" -> android. 2. "iPhone", "iPad" or "iPod" -> ios. 3. No touch points, or "CrOS" -> computer.
  4. platform starts with "Linux arm" or "Linux aarch" -> android. 5. "Macintosh" with more than 1 touch point -> ios.
  6. coarse main pointer, and ("Linux" in the User-Agent, or the short side of the screen under 600) -> android.
  7. everything else -> computer.
  A laptop with a touch screen has a fine main pointer, so rule 6 does not take it. A Chromebook keeps the computer page.
D2 The server cannot see touch, so the Worker's answers do not change. The page decides.
D3 /j/ for an Android phone in computer mode: the existing "phone" card, with the existing button link
  (`joinIntent(code, playForGym(code))`). No automatic jump: Chrome refuses to start an app without a tap.
D4 /j/ in a scanner's or app's own view: the Worker already knows it (inAppBrowser). appBoot writes `inApp: true` into
  window.__APP__. On the page the button's tap is handled by script: `openInApp(urls, late)` in the PHONE block. It puts
  each address into one hidden iframe, so a refused address can never replace the page. Steps: `mettleup://j/CODE` at once;
  if the page is still in front after 1200 ms, `market://details?id=com.mettleup.app&referrer=gym%3DCODE`; if still in front after
  2500 ms, the help (D5). `mettleup://` and not `intent://`: many scanner apps answer a missing app in `intent://` with a plain
  Play link, and that loses the gym code.
D5 Help when the button did not work, all Android phones on /j/: 2000 ms after the tap (2500 ms in an app's own view) with the page
  still in front: the existing link "Get it on Google Play" (https, the way without the Play app), the new lines `byHand` and
  `oldPhone`, and the existing "Gym not showing in the app?" block opened with the gym code. When the page comes back to
  the front after a tap on the button: only the "Gym not showing in the app?" block opens.
D6 iPhone or iPad in computer mode: appBoot also writes `iphone`: iphoneTarget(env), the App Store or the TestFlight link.
  join.html and get-app.html send an ios visitor there with location.replace. The `appStore` field stays as it is, so a computer
  never shows TestFlight as "App Store". The pages accept only https://apps.apple.com/ and https://testflight.apple.com/join/.
D7 /app for an Android phone in computer mode: the existing words "Get the MettleUp app" and one button, Google Play. The
  "App Store coming soon" box and the QR are hidden. The button's link is `playApp(PLAY)`:
  `intent://details?id=com.mettleup.app#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=<PLAY encoded>;end`.
  2000 ms after a tap with the page still in front, its link becomes the plain https Play address, so the second tap opens
  the web page of Google Play. An Android phone whose User-Agent says Android keeps today's `location.replace(PLAY)`.
D8 /c/ (check-in poster): an Android phone in computer mode gets the Android page. In an app's own view, the button uses
  openInApp with `mettleup://c/CODE`; 1200 ms later with the page still in front, the page shows its "Get the MettleUp app
  first" state (the same as ?noapp=1). Its Google Play button there uses openInApp with the market address, then the https
  Play address with location.href after 1200 ms.
D9 deploy/panel/phoneVisitors.mjs holds the list: name, User-Agent, platform, touch points, coarse pointer, short side, `phone`
  true or false, and for the links j, app, c, m the answer: 'play', 'testflight', 'page:android', 'page:ios', 'page:computer',
  'page:same' (one page for everybody) or 'page:preview'.
D10 Words are fixed here. A builder changes none.

| Key (join.html) | English | Hinglish |
|---|---|---|
| byHand | Google Play did not open? Open the Play Store app on your phone, search for "MettleUp" and install it. | Google Play nahi khula? Apne phone mein Play Store app kholein, "MettleUp" search karein aur install karein. |
| oldPhone | If the Play Store says the app does not work on your phone, ask your gym's front desk to add you as a member. | Agar Play Store kahe ki app aapke phone par kaam nahi karta, to apne gym ke front desk se kahein ki aapko member ke taur par add karein. |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| deploy/panel/appLink.js appBoot | app page on a computer; check-in page on an iPhone | still works: app page on a computer; still works: check-in page on an iPhone | apps/dashboard/e2e/r579-uat.spec.mjs, r911-uat.spec.mjs, deploy/panel/appLink.test.mjs |
| apps/dashboard/public/join.html | gym QR page on a computer; Android Chrome gym link; wrong gym link; gym server down | still works: gym QR page on a computer; still works: Android Chrome gym link goes to Google Play; still works: wrong gym link; still works: gym server down | r911-uat.spec.mjs R911-1 and R911-2, appLink.test.mjs |
| apps/dashboard/public/get-app.html | app page on an iPhone | still works: app page on an iPhone | r579-uat.spec.mjs R579-3 |
| apps/dashboard/public/checkin.html | check-in poster on Android; older ForgeAI app | still works: check-in poster on Android, older ForgeAI app too | r911-uat.spec.mjs R911-3, poster-checkin-visit.spec.mjs |
| gym code help block | member site language switch | still works: language switch | r911-uat.spec.mjs R911-1 |
| "Become a member" link | online join page | still works: online join page link | r911-uat.spec.mjs R911-1 (become-wrap) |
| whatsNew.ts, helpArticles.js | panel news card; help page | still works: panel news and help page | apps/dashboard/test/crm/whatsNew tests, deploy/panel help tests |

## Who sees what

| Person, state | What they see | What they can do |
|---|---|---|
| New member, Android, computer mode | "Join {gym} on MettleUp", one button | Tap: Google Play app, with the gym kept |
| Member with the app, Android, computer mode | The phone opens the app by itself (App Link); in the browser, the same page | Tap: the app on the gym |
| New member, scanner's own view | The same page | Tap: MettleUp or the Google Play app |
| New member, no Google Play app, or a scanner that blocks other apps | The help lines, the web link, the gym code | Install by hand, type the code |
| Old Android phone | "ask your gym's front desk to add you as a member" | Desk adds them |
| iPhone or iPad, computer mode | TestFlight | Install |
| Offline | The browser's own page; when only the gym server is down, the "Try again" page with the button | Try again |
| Real computer, touch laptop, Chromebook | The QR page | Scan with the phone |
| Owner, desk | One line in "What's new" and one sentence in the poster help | Nothing to do |

Not apply: verified, paused, request pending, plan expired, signed out (these pages know no account).

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Member joins after the install | Desk and owner | The join, as today (F482 is the plan for a better alert) | As today | As today |
| Member with an old phone asks the desk | Desk | The desk adds the member by hand, as today | In person | At once |

## Source of truth and refresh

The gym's name and code: gym_preview, read by the Worker at each visit. The kind of phone: the page itself, at each visit.
Nothing is saved, no cookie, nothing personal in an address.

## Android and iPhone differences

Android: the button starts the Google Play app and the gym code goes with it. iPhone: Apple keeps no gym code through an
install, as today.
