# Onboarding re-check against the approved prototype, both phones (14 Dec 2026)

Chat 52546b4b (re-check side session of main chat local_115cbe37). Status: **PLAN ONLY. No card, no design, no code.**
Waits for the owner's yes on section 8 and his answers in section 10.

- Prototype: artifact ef9e5b51-e9e0-4e88-a59b-28d3bc1c096f, live version 1796836800-d909 (the version he approved,
  9 Dec 2026 22:47 IST: "you can get to building it on good with what we have"). Read in full (1104 lines).
- App code: origin/main d4d330a3e (no app, panel or database change since; d1994aafb is notes only).
- Old audits re-used and corrected (side-session notes of local_115cbe37, 14 Dec 2026):
  onboarding-gap-audit-android-2026-12-14.md (63 rows G01-G63), onboarding-gap-audit-iphone-2026-12-14.md
  (39 rows I1-I39), onboarding-build-plan-2026-12-14.md (6 cards, 3 picks). Their base was a1b0a8de4. Only two app
  commits came after (f97e44ae7, 1c96c5143: both the R-1054 restore screen), so their rows still hold except where
  this note corrects them.
- Proof level, said plainly: every row is **code-read**, except the three rows marked **LIVE** (checked on the live
  website with a phone browser's identity, 14 Dec 2026 ~22:00 IST). No row was run on a cloud phone in this pass.
  Each build card proves its rows on a cloud run (Android emulator and iPhone simulator) before it closes.

## 1. Counts

| Phone | Rows | SAME | DIFFERENT | MISSING | BUG | UNSURE |
|---|---|---|---|---|---|---|
| Android (old) | 63 | 28 | 20 | 9 | 2 | 4 |
| **Android (now)** | 63 | **31** | **21** | **9** | **2** | **0** |
| iPhone (old) | 39 | 5 | 15 | 17 | 1 | 1 |
| **iPhone (now)** | 39 | **5** | **15** | **17** | **2** | **0** |

After his later decisions (section 6), 3 Android rows need no work: G18, G19, G20 (the app already follows his
10 Dec rule "joining a gym needs a checked number"). So **Android has 29 rows to build** (19 different, 8 missing,
2 bugs) and **iPhone has 34** (15 different, 17 missing, 2 bugs; I20 is only partly settled, see section 6).
Many rows are the same work on both phones (section 8 joins them into cards).

## 2. What changed from the old audits

1. **Intro slides show on iPhone too (old iPhone row I38 said SAME; it is a BUG).** The intro slides gate has no
   phone check: `_layout.tsx:510` wraps the welcome in `IntroGate`; `IntroSlides.tsx:47-69` shows the slides
   whenever the "seen" mark is empty (`introSlides.ts:153`). Every fresh install on both phones sees the slides
   before the sign-in screen. The prototype removed them (tag "nointro"). The slides include "Install on my watch".
2. **The old plan's pick 1 recommended the prototype's "Join now, verify later".** He decided the other way later
   (10 Dec night, admin prototype v2, decision 1: "Joining a gym from the app needs a checked phone number
   ('Verify later' only for non-gym browsing)"). The later decision wins. The app already follows it
   (`JoinQuiet.tsx:7`: "No 'verify later'"). Pick 1 is dropped; no build.
3. **The old plan's pick 3 recommended no Apple button on Android.** That came from the R-1011 lead's list of
   differences (D4), not from him. His own words are in the prototype: Apple button "on iPhone and on Android.
   Owner, 6 Dec 2026." His words win. Pick 3 is dropped; Apple on Android is built (card 5).
4. **Four Android unsure rows and one iPhone unsure row are closed** (section 3).
5. **New row G27 result:** on the not-on-the-list screen, "Skip for now" goes to the setup questions (or the
   "Skip backup?" sheet when not signed in), not to the Gym tab as in the prototype (DIFFERENT).
6. **ON-G (in-app receipt) is not part of the member onboarding prototype.** It stays its own card after ADM-1
   and is out of this plan.

## 3. Unsure rows closed

| Row | Prototype | App now | Result | Proof |
|---|---|---|---|---|
| G21 / I25 message | "MettleUp code 482913. After you send this, go back to the MettleUp app." | "MettleUp code {code}. After you send this, go back to the MettleUp app." (`deploy/panel/phoneInbound.js:60`) | SAME (I25 stays DIFFERENT for its other words) | code |
| G27 | notOnList: carry on to the Gym tab (joined, not verified) | "Skip for now" calls `verifyLater` (`WelcomeScreen.tsx:504-510`): "Skip backup?" when not signed in, else `stepsAfterJoin` = setup questions | DIFFERENT | code |
| G54 | "Bringing back your backup…" | same words (`welcomeStart.ts:29`) | SAME | code |
| G63 | gym mode: "Verify your gym membership" / "Use the phone number you gave Crispy Curves. It takes one WhatsApp message." / "Verify later" | same words (`gymFirst.ts:67-72`, used by `VerifyMembership.tsx:104-137`) | SAME | code |
| E after "Switch to" | joinSwitch, then the verify screen (gym mode) | "Switch to" goes to `/verify-gym` (`InviteScreen.tsx:184`), the same screen as G63 | SAME (but see section 6, C1 knock-on) | code |
| I15 | "iPhone app coming soon" / "This link will open the app when it's ready. Until then, your gym's front desk can add you as a member." | same words on the live page `app.mettleup.fit/j/3A9DE2` for an iPhone browser; the page gets `"appStore":""` | SAME | **LIVE** |

## 4. The three serious finds, re-proved

**(a) "Not now" on Welcome back offers to delete everything. TRUE. Serious (data loss).**
Prototype: "Not now" on "Welcome back, Priya" goes on to the setup questions and keeps the account.
App: "Not now" opens a second step on the same sheet, "Delete your saved data?", with a red
"Delete and start fresh" (`restoreAsk.ts:69-74`, `RestoreChoiceHost.tsx:5`). After that tap the saved workouts
leave the account and every other signed-in phone at once; they are deleted for good after 7 days, and the only
way back is an email to contact@mettleup.fit. It is live today (R-680, since late November).
Who it hits: any member who reinstalls or changes phone and taps "Not now" to look around first.
Proof: code-read. Card 4a fixes it first.

**(b) "Find my gym" misses a member whose plan ended or has not started. TRUE. Serious (many members get a wrong
answer).** The phone search finds only plans that run today (`findGym.ts:187`, server `member_find_gyms` in
0068/0103). Migration 0133 widened only the claim step and says so: "Not changed: the plan-today searches
(member_find_gyms, phone_sign_in_find)". 0133 itself is marked "NOT APPLIED LIVE". So a member whose plan ended
last week is told her gym is not on MettleUp. The prototype finds her (tag "anyplan").
Related live risk, already known (R-917, waits for his yes to apply 0133): until 0133 is live, the claim step links
a number to any record at the gym, including an old member's record when the number was recycled.
Proof: code-read. The live database was not opened in this pass (it needs his personal Chrome window); the main
chat checks it before the server change.

**(c) The gym QR and WhatsApp link open the gym web page on Android, not Google Play. TRUE. Not serious (one extra
tap), but it is a journey gap.** Live check, 14 Dec 2026: an Android phone browser on
`https://app.mettleup.fit/j/3A9DE2` (Crispy Curves) gets the web page (HTTP 200, "Join Crispy Curves on MettleUp",
"Get it on Google Play"), not a jump to Play. The switch is `JOIN_LINK_PLAY` = "off" (`deploy/panel/wrangler.jsonc:97`;
rule in `appLink.js:66-69`). Its own note says it stays off until the in-app "Become a member" (0.83.0+) is in
production. The prototype (v2.2) sends the QR and the link straight to the app or the store.
Proof: **LIVE**.

## 5. Journeys end to end (first failing step)

Fresh-install journeys now fail at the intro slides on BOTH phones (section 2, item 1).

| Journey | Android | iPhone |
|---|---|---|
| A QR, active plan | FAIL at "play": web page, not Play (c). Then intro slides. | FAIL at "appStore": coming-soon page (I14). In the app: intro slides, no sign-in first (I2). |
| B plan ended, renew | FAIL as A. Later: renew card words (G37). | FAIL as A. |
| C no plan | FAIL as A. | FAIL as A. |
| D not on list, join online | FAIL as A. Later: waiting card body (G35); "Skip for now" lands on setup (G27). | FAIL as A. notOnList exists (I28, not run). |
| D2 desk adds number | FAIL as A. | FAIL as A. |
| E app installed, switch gym | PASS (code-read; but C1 knock-on, section 6). | FAIL: the link cannot open the app; the iPhone link file (apple-app-site-association) is not served (N7). |
| F WhatsApp invite | FAIL at "waInvite": extra code line (G02). Then as A. | FAIL: coming-soon page (I2). |
| O link page fallback | FAIL at the page: extra line (G04). Then intro slides. | FAIL: App Store link empty (I14). |
| P iPhone from App Store | n/a | FAIL at "appStore" (I14); then no Apple button (I3); no "Find your gym" when the code is lost (I16). |
| G no gym, find by phone | FAIL at intro slides. Then "Connect your gym" page (G46), no phone button on the gym door (G42), extra step (G49). | FAIL at intro slides; no sign-in first (I1); find my gym missing on iPhone (I17). |
| K no gym, not found | FAIL at intro slides. Then G42, G50 words. | FAIL at intro slides; I1; I37. |
| H reinstall, welcome back | FAIL at intro slides. Then "Not now" offers delete (a); no "Ways back" (G61). | FAIL at intro slides; Welcome back only through phone sign-in (I30). |
| L lost Google, recover by phone | FAIL at intro slides. No "Lost access" link (G12); recover screens missing (G55-G57). | FAIL: I5, I31. |
| M number on another account | FAIL as A. No numberTaken screen (G58). | FAIL: I29. |
| N offline | FAIL at intro slides (before the offline card). | FAIL: the offline card never shows on iPhone (I8). |
| I iPhone today (desk, link) | n/a | PASS (**LIVE**, I15). |

## 6. Decision conflicts, settled from the record (later wins)

| # | Conflict | Record | Settled |
|---|---|---|---|
| C1 | Prototype "Join now, verify later" vs a checked number before joining | Prototype approved 9 Dec 22:47 IST. Admin prototype v2 decision 1, his "Yes, all 3", 10 Dec night (later). | **Checked number first.** No "Join now, verify later". App already does this (G18-G20 need no work). |
| C1 knock-on | Prototype E (switch) keeps "Verify later"; prototype M (number taken) says "You are still in Crispy Curves. You can verify later on the Gym tab." | Both are a gym join without a checked number, which C1 forbids. | These two states change. They need a design board and his yes (section 9, items 7 and 8). |
| Apple 5.1.1 | Prototype note: "Apple wants the phone to stay optional" | C1 needs the phone only to join a gym. Workouts, routines and backup work with no phone. | Compatible: the phone is asked only for the gym feature it serves. Card 5 keeps every non-gym path phone-free on iPhone. |
| Apple on Android | Prototype (his words, 6 Dec) vs R-1011 D4 | D4 was the build lead's list, never his decision. | **Build it** (card 5). Cost: Apple web sign-in needs a Services ID and a key; the Supabase Apple secret made from that key runs out every 6 months and must be renewed (a dated reminder goes in the notes). |
| Name step | Inline First/Last boxes (prototype v2.6, 9 Dec) vs a sheet (join board, 6 Dec) | Prototype is later. | **Inline boxes**, with the note "From your Apple account. One letter is fine for the last name." |
| Plus words on iPhone | "MettleUp Plus is free while your plan is active" while iPhone sells no Plus (30 Nov, Apple 3.1.1) | Words are mine; hiding anything is his. | **Card 6 rewords, hides nothing.** The benefit line stays; the words are checked against App Review 3.1.1 and 3.1.3. |
| R-1054 restore screen | Built under a "no new design" note; his "A" answered a question, not a design board; F390 called an earlier version "absolutely ugly". | His rule (14 Dec): a new screen needs its own design yes. | Belongs to the R-1054 chat. The main chat asks it for a Claude Design board and his named yes before that screen is released. |

## 7. Where the prototype is silent

States the prototype does not show. Built ones keep their code words until a card changes them; the rest need a
design board (section 9).

- Built, keep: P1 Google sign-in closed (`signFirst.ts:24`); P2 WhatsApp not received after 20 seconds
  (`WaCheckWaiting.tsx:7`); P3 join screen offline (`joinQuiet.ts:50`); P4 gym takes no online joins
  (`frontDesk.ts:165`); P5 join request declined (`frontDesk.ts:158-160`); P7 shared or different number
  (`membership.ts:170-198`).
- Built, now rare: P6 "Skip backup?" sheet (`WelcomeScreen.tsx:330`): everyone signs in first, so it shows only
  when sign-in is not set up.
- Not built: Apple sign-in cancelled (I9); Apple sign-in failed or offline mid-sign-in (I11); Google cancelled on
  iPhone (I10); Apple hides the name, so the name boxes start empty (I12); Apple "Hide My Email" relay address in
  Profile "Ways back" (I13); under 18 at sign-in (I34: today the tick blocks with no next step); a "Done" key on
  the iPhone number pad (I22: the pad cannot close and can cover the button).

## 8. Corrected build plan (cards by family)

All cards are **Full lane** (sign-in, member data, notifications) unless marked. Each card runs the AISD order:
card, plan, 360 review, Claude Design board (card id in the version label) where a screen changes, his named yes,
build, cloud proof on Android emulator AND iPhone simulator. Code goes through `land/*` only.

| # | Card | Closes | Size | Phones | Waits on | Shared files (message first) |
|---|---|---|---|---|---|---|
| 4a | **"Not now" keeps the account** (do first: live data risk) | G53, I30 part | M | both | nothing (restores the approved behaviour) | restoreAsk.ts, RestoreChoiceHost.tsx: R-1054 area, message it first |
| 1 | Entry and first screen | G02, G03 (live switch), G04, G06 + I38 intro slides, G08/I6 words, G11 extra buttons | M | both | his answer Q1 (watch screen); 0.84+ in production for the switch | _layout.tsx, IntroSlides.tsx, SignFirst.tsx, signFirst.ts (R-1054); deploy/panel join page (R-1055) |
| 2 | Join screen and Gym tab cards | G17, G22, G27, G34, G35, G37, G41, G44; I18, I19, I20 (footer, minus "verify later"), I21, I23, I25, I26; I22 Done key (both phones) | M | both | nothing | JoinQuiet.tsx, VerifyMembership.tsx, gymFirst.ts (R-1055); WelcomeScreen.tsx (R-1054) |
| 3 | No-gym path and Find my gym | G42, G46, G49, G50/I37, G51 (+ server search widened: live step), G48 privacy line (mine), I16, I17, I27 | M | both | server change (main chat); G48 words follow Q2 | findGym.ts, connectGym.ts, shop gym door; supabase (R-1054 "maybe next") |
| 4b | Account recovery and one number, one account (ON-E) | G12/I5, G55-G57/I31, G58/I29, G61/I32; C1 knock-on M state | L | both | his answer Q2 (R-808 off hold); design board | cloud/account*.ts, accountMeta.ts, phoneSignIn*.ts, supabase 0143 (R-1054 "maybe next") |
| 5 | **Sign in with Apple, both phones; iPhone sign-in first (ON-F, mandatory)** | I1, I2, I3, I4, I7, I8, I9-I13, I14 (live: App Store link), I30, I34 under 18, I39, N7 link file; G10 Apple on Android; G60 name step when the account gives no name | L | both | Supabase Apple secret + Services ID (live, his window); design board for I9-I13 | signFirst.ts, SignFirst.tsx, cloud/googleHere.ts, cloud/config.ts (R-1054); app.json; new apple sign-in file |
| 6 | iPhone policy words (Standard lane) | I36, I18 Plus words | S | iPhone | nothing | gym door, JoinQuiet words (R-1055) |

Order: 4a first (live data risk). Then 5 (longest, needs native work) alongside 1 and 2. Then 3 and 4b.
Card 5 build notes, from the brief, to settle in its plan step: `expo-apple-authentication` is not installed;
`app.json` needs the `com.apple.developer.applesignin` entitlement and the Google `iosUrlScheme`; check whether
`@react-native-google-signin` v16 sends a nonce on iPhone (Supabase "skip nonce" is OFF, so a missing nonce fails);
remove the iPhone gate `googleSignInHere(iphone) = !iphone` (`cloud/googleHere.ts:9`).
Done already, not redone: Apple App ID with Sign In with Apple ON; Google iOS client "MettleUp iPhone"; Supabase
Google provider with 4 client ids; Supabase Apple provider enabled with client id com.mettleup.app.

## 9. Screens and states not in the prototype (each needs a Claude Design board, light and dark, iPhone shown separately where it differs, and his named yes)

1. Apple sign-in cancelled (I9) and Google cancelled on iPhone (I10).
2. Apple sign-in failed or offline in the middle (I11).
3. Apple hides the name: empty name boxes with the Apple note (I12).
4. Apple "Hide My Email" address in Profile "Ways back" (I13).
5. Under 18 at sign-in: a kind stop with a next step (I34).
6. iPhone number pad with a "Done" bar (I22).
7. Switch gym (E) under C1: no "Verify later"; what Back does (stay at the old gym).
8. Number on another account (M) under C1: no "You are still in Crispy Curves"; the join waits.
9. R-1054 restore sign-in screen (owned by the R-1054 chat).

## 10. Live steps (main chat "MettleUp Audit Fix Manager", local_115cbe37, only)

1. `JOIN_LINK_PLAY` on, after 0.84+ is in Android production. Proven off on 14 Dec 2026.
2. `APP_STORE_URL` set, the day the iPhone app is on the App Store.
3. Serve the iPhone link file (apple-app-site-association) from the panel Worker (N7).
4. Server: widen `member_find_gyms` to the 0133 rule (ended within 12 months, future plans, pass members), in a
   new migration; apply 0133 with his yes (R-917). Check first, in his personal Chrome window, which of them is live.
5. Server: 0143 one number, one account, only if he takes R-808 off hold (Q2).
6. Apple Services ID and key (Apple Developer, simpleapps108 window) and the Supabase Apple secret (his personal
   window), for Apple sign-in on Android. Renew the secret every 6 months.

## 11. Questions for him (2)

- **Q1. Intro slides.** The prototype removes the intro slides on both phones. One of them is "Install on my watch".
  A: remove all, as in the prototype; a watch owner then installs the watch app from Profile only. Cost: watch
  owners may never find the watch app.
  B: remove all but the watch screen, and show it only when a watch is connected. Cost: one extra screen for watch
  owners only.
  My pick: B, because the watch is a key feature and only people with a watch see it.
- **Q2. R-808 (one number, one account) is on hold.** Without it, two prototype journeys cannot be built: L
  (lost Google, get back in with your phone number) and M (this number is on another account).
  A: take R-808 off hold. Card 4b builds both, with one server change. Cost: about 2-3 days and one live database step.
  B: keep it on hold. Cost: the onboarding is not exactly the prototype; a member who loses Google access can lose
  her workouts.
  My pick: A, because his ask is the exact prototype and the lost-access case is a data-loss case.
