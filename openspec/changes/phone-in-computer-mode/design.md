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
- Cloud phones, run 51337929530 (Android 9, 14, 16; read by the Websites chat, 23 Dec 2026): in a scanner's own view that blocks
  other apps, a plain https Google Play link ends on an error page on Android 14 and 16, because Google's page itself jumps to an
  intent:// address. Chrome 69 in normal mode: our 302 without a tap opens Google Play as a web page inside Chrome; after a tap on
  the page the Play app opens. Chrome 113 and 133: the 302 opens the Play app. In a WebView document.hasFocus() is always true and
  no blur comes.

## Decisions

D1 One function, `phoneKind(nav, coarse, shortSide)`, answers 'android' | 'ios' | 'computer'. It sits in a block
  `/* PHONE */ ... /* /PHONE */` with the same text in join.html, get-app.html and checkin.html (a test compares them), like
  the LINKS block. Order of the rules:
  1. User-Agent has "Android" -> android. 2. "iPhone", "iPad" or "iPod" -> ios. 3. No touch points, or "CrOS" -> computer.
  4. platform starts with "Linux arm" or "Linux aarch", and (coarse main pointer or short side under 600) -> android.
  5. "Macintosh" with `navigator.maxTouchPoints > 1` -> ios. 6. Coarse main pointer, and ("Linux" in the User-Agent, or the short
  side under 500) -> android. 7. Everything else -> computer.
  The code reads `nav.maxTouchPoints`; keep one comment line with the words "navigator.maxTouchPoints > 1" beside rule 5, because
  appLink.test.mjs:418 looks for that text.
  A laptop with a touch screen has a fine main pointer, so rule 6 does not take it. A Chromebook keeps the computer page.
D2 The server cannot see touch, so for a browser the Worker's answers do not change (but D13: an old Chrome). The page decides.
D3 /j/ for an Android phone in computer mode in a real browser: the existing "phone" card, with the existing button link
  (`joinIntent(code, playForGym(code))`). No automatic jump: Chrome refuses to start an app without a tap.
D4 "Own view" = a scanner or app that shows the page itself. appLink.js gets `ownView(userAgent)`: inAppBrowser(userAgent) and not
  `/Instagram|FB_IAB|FBAN\/|FBAV\/|\bGSA\//i`. Instagram, Facebook and the Google app keep today's way on every page: their link
  handling works today, and a change there is not proven. appBoot writes `inApp: ownView(UA)` into window.__APP__.
  The page adds the own views that call themselves a computer: `inApp = APP.inApp === true || (kind === 'android' &&
  !/Android|Firefox|SamsungBrowser|EdgA?\/|OPR\//i.test(ua) && !window.chrome)`. A real Chrome has window.chrome; a WebView has not
  (task 1.4 measures both; if that is false, stop and report).
D5 In an own view the button's tap is handled by script. `openInApp(steps, lateMs, late)`, steps = [[address, ms], ...], puts each
  address into one hidden iframe, so a refused address can never replace the page. Steps on /j/:
  0 ms `mettleup://j/CODE`; 1200 ms `intent://details?id=com.mettleup.app&referrer=gym%3DCODE#Intent;scheme=market;package=com.android.vending;end`;
  1800 ms `market://details?id=com.mettleup.app&referrer=gym%3DCODE`; 2500 ms the help (D7). The intent address names the Google Play
  app, so a phone maker's own store cannot take it. `mettleup://` and not `intent://` first: many scanner apps answer a missing
  app in `intent://` with a plain Play link, and that loses the gym code. /j/ gets no MettleUp `intent://` step until the cloud
  phone result (task 4.2); /c/ has one (D10), because no gym code can be lost there. The page stops the link itself
  (preventDefault) in an own view, and only there.
D6 One timer rule for all pages, in the PHONE block: `afterTap(ms, fn)`. A new tap clears the timers of the older tap and sets
  left = false. visibilitychange to hidden, or pagehide, sets left = true and clears all timers. A step waits only when
  the window lost the focus (blur) after THIS tap and document.hasFocus() is false now (the phone is asking "Open with?"). After
  the focus is back no step runs for 600 ms, also when its timer fires later than the focus, and then only if left is still
  false; more steps that waited keep their distance to each other. A page that never had the focus gets no blur, so it goes on with all steps and the help. So
  Google Play does not open over the MettleUp app or in the middle of a question (the one exception: Known limits).
D7 Help on /j/, all Android phones that see the page.
  - At the tap: the button's words become `opening` at once and the button gets aria-busy="true". They change back when the help
    shows or when the page comes back to the front.
  - The page is still in front 2000 ms after the tap (2500 ms in an own view): "Get it on Google Play" (https, the way without the
    Play app), the lines `byHand` and `oldPhone`, and the "Gym not showing in the app?" block opened with the gym code.
  - The member left the page after the tap and comes back: "Get it on Google Play" and `oldPhone`. `byHand` is hidden and the gym
    code stays closed behind "Gym not showing in the app?" (his words of 5 Dec; main manager, 23 Dec: hidden until a tap fails).
  - The help is on the page, and the member leaves (to install by hand) and comes back: the whole help is still there.
  - `openCodeHelp()` opens the block and never closes it. It writes `gym ? gym.joinCode : code`, so it also works when the gym
    server is down: only then the block, hidden in that state today, becomes visible.
  - In an own view the help has no "Get it on Google Play", after a failed tap and on return: it cannot work there (Facts). The
    rest of the help is the same: `byHand`, `oldPhone` and the gym code. No link on the page holds an https Google Play address there, also not as
    a fallback inside another address: `#open` is `mettleup://j/CODE`. Every other visitor keeps the link.
D8 iPhone or iPad in computer mode: appBoot also writes `iphone`: iphoneTarget(env), the App Store or the TestFlight link.
  join.html and get-app.html send an ios visitor there with location.replace as soon as the kind is known, before render and
  before any fetch, so it also works when the gym server is down (like every iPhone today). The page accepts only
  https://apps.apple.com/ and https://testflight.apple.com/join/. When `iphone` is empty, the existing `location.replace(STORE)` line
  stays as the second choice. The `appStore` field stays as it is, so a computer never shows TestFlight as "App Store".
D9 /app. The Worker: an Android phone in an own view gets the page, not the 302 (all others as today). The page: an Android phone
  whose User-Agent says Android, that is not in an own view, and that the Worker did not itself call 'android' (it took it for a
  preview) keeps `location.replace(PLAY)`. All other Android phones see the existing
  words `plainTitle` and `plainLead` (section #plain stays visible) and one button, Google Play. The "App Store coming soon" box and
  the QR are hidden. The button in a real browser: `playApp(PLAY)` =
  `intent://details?id=com.mettleup.app#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=<PLAY encoded>;end`.
  In an own view: openInApp with the intent address of D5 at 0 ms and the market address at 600 ms, both without a referrer.
  At the tap the button gets aria-busy="true" and the class `busy` (opacity .6). 2000 ms after a tap with the page still in front:
  the button's link becomes the plain https Play address, the busy state ends, and the line `byHand` shows under the button. In an
  own view the link never becomes the https address: it stays the intent address, and the next tap tries the same steps again.
D10 /c/ (check-in poster): an Android phone in computer mode gets the Android page. The old chain (MettleUp, then `?try=old` for the older
  ForgeAI app, then `?noapp=1`) is unchanged in a real browser. In an own view: no jump of the page to `?try=old` (checkin.html line
  236 is skipped) and the older ForgeAI app is not tried; the button uses openInApp with `mettleup://c/CODE` at 0 ms and
  `intent://c/CODE#Intent;scheme=mettleup;package=com.mettleup.app;end` (no fallback) at 600 ms, for a scanner that opens only
  `intent://`; 1200 ms after the tap with the page still in front the page shows its "Get the MettleUp app first" state (the same as ?noapp=1). Its Google
  Play button in an own view uses openInApp with the two Play addresses of D5 at 0 and 600 ms; with the page still in
  front at 2000 ms the line `byHand` shows under that button. The page never goes to an https Google Play address there (Facts).
D11 deploy/panel/phoneVisitors.mjs holds the list: name, User-Agent, platform, touch points, coarse pointer, short side, chrome
  (window.chrome present), `phone` true or false, and for the links j, app, c, m the answer: 'play', 'testflight',
  'page:ios>testflight' (the Worker gives the page, the page goes to TestFlight), 'page:android', 'page:android-own' (own view),
  'page:ios', 'page:computer', 'page:same' (one page for everybody) or 'page:preview'.
D12 Words are fixed here. A builder changes none. `codeHow` replaces words from 5 Dec: today's steps are wrong, because the app
  has no "Join" button there (JoinGymCard.tsx: "Type a gym code", then "Next").
D13 An old Chrome in normal mode. appLink.js: `SKIP_FROM_CHROME = 100`. An Android browser with a "Chrome/<n>" under it in its name
  (Chrome, Samsung Internet, Edge and others) gets no 302 on /j/ and /app: it gets the page with one button, like a phone in
  computer mode. 69 fails, 113 works, the exact number is being measured. A browser with no Chrome number (Firefox) and every newer one
  keep the 302: the owner's rule "skip the web page" (6 Dec) stays for them. Instagram, Facebook and the Google app keep today's
  way (D4). /c/ has no 302: it always gives the page, so nothing changes there.

| Key (page) | English | Hinglish |
|---|---|---|
| byHand (join, get-app, checkin) | Google Play did not open? Open the Play Store app on your phone, search for "MettleUp" and install it. | Google Play nahi khula? Apne phone mein Play Store app kholein, "MettleUp" search karein aur install karein. |
| oldPhone (join) | If the Play Store says the app does not work on your phone, ask your gym's front desk to add you as a member. | Agar Play Store kahe ki app aapke phone par kaam nahi karta, to apne gym ke front desk se kahein ki aapko member ke taur par add karein. |
| opening (join) | Opening... | Khul raha hai... |
| codeHow (join) | Open the MettleUp app and finish the first steps. Tap "Gym", tap "Type a gym code", type this code, and tap "Next": | MettleUp app kholein aur shuru ke steps poore karein. "Gym" par tap karein, "Type a gym code" par tap karein, yeh code type karein, aur "Next" par tap karein: |

## Known limits (written down, not hidden)

- An Android browser in normal mode (from Chrome 100, D13) goes straight to Google Play and never sees this page or its help, as he decided on 6 Dec. Google
  Play itself tells the owner of an old phone that the app does not work there. Firefox can show Play as a web page; not tested.
- A Raspberry Pi with a small touch screen gets the phone page. A browser that hides its touch points gets the computer page.
- A phone with little memory can close the page while Google Play is in front. The page then loads new and shows only the button,
  without the "ask your gym's front desk" line. Nothing is saved on the phone, so the page cannot know about the tap.
- In a scanner's own view no blur comes, so the page cannot see an "Open with?" question there: only leaving the page stops the
  steps. MettleUp starting slower than 1.2 seconds, or an open question, can get Google Play on top. The other way would be no help.
- A scanner that loads every address as its own page (test scanner L, cloud phones, run 51344913397) ends on "Webpage not available" after
  the tap, on /j/, /app and /c/. A page cannot stop that: it cannot see this kind of scanner. How many real scanners do this is not known.
- In a scanner that opens only intent addresses, a member who has MettleUp gets Google Play from "Join in the app" (3 cloud phones).
  Google Play shows "Open" there.
- Not proven until his phone check: Google gives the app the tap time on this new way (installReferrer.ts needs it to trust
  the gym code). Without it the member sees the app's welcome and joins with the gym code.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| deploy/panel/appLink.js appBoot | app page on a computer; check-in page on an iPhone | still works: app page on a computer; still works: check-in page on an iPhone | apps/dashboard/e2e/r579-uat.spec.mjs, r911-uat.spec.mjs, deploy/panel/appLink.test.mjs |
| apps/dashboard/public/join.html | gym QR page on a computer; Android Chrome gym link; wrong gym link; gym server down | still works: gym QR page on a computer; still works: Android Chrome gym link goes to Google Play; still works: wrong gym link; still works: gym server down | r911-uat.spec.mjs R911-1 and R911-2, appLink.test.mjs |
| apps/dashboard/public/get-app.html | app page on an iPhone | still works: app page on an iPhone | r579-uat.spec.mjs R579-3 |
| apps/dashboard/public/checkin.html | check-in poster on Android; older ForgeAI app | still works: check-in poster on Android, older ForgeAI app too | r911-uat.spec.mjs R911-3 (today only ?noapp=1) and the new R911-4 steps for no query, ?try=old and ?noapp=1 |
| gym code help block | member site language switch | still works: language switch | r911-uat.spec.mjs R911-1 |
| "Become a member" link | online join page | still works: online join page link | r911-uat.spec.mjs R911-1 (become-wrap) |
| whatsNew.ts, helpArticles.js | panel news card; help page | still works: panel news and help page | apps/dashboard/test/crm/whatsNew tests, deploy/panel help tests |

## Who sees what

| Person, state | What they see | What they can do |
|---|---|---|
| New member, Android, computer mode | "Join {gym} on MettleUp", one button | Tap: Google Play app, with the gym kept |
| Member with the app, Android, computer mode | The phone opens the app by itself (App Link); in the browser, the same page | Tap: the app on the gym |
| New member, scanner's own view | The same page | Tap: MettleUp or the Google Play app |
| New member, scanner that blocks other apps | "Opening..." at once, then the help lines, the web link, the gym code | Install by hand, type the code |
| Member who tapped, left and came back | The button, "Get it on Google Play", the old-phone line | Tap again, or "Gym not showing in the app?" |
| Old Android phone | "ask your gym's front desk to add you as a member" | Desk adds them |
| iPhone or iPad, computer mode | TestFlight, also when the gym server is down | Install |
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
