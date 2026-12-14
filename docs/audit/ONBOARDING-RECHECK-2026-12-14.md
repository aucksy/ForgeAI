# Onboarding re-check against the approved prototype, both phones (14 Dec 2026, v2 after the 360 review)

Chat 52546b4b (re-check side session of main chat local_115cbe37). Status: **PLAN ONLY. No card, no design, no code.**
Waits for the owner's yes on section 8 and his answers in section 11.

- Prototype: artifact ef9e5b51-e9e0-4e88-a59b-28d3bc1c096f, live version 1796836800-d909 (the version he approved,
  9 Dec 2026 22:47 IST: "you can get to building it on good with what we have"). Read in full (1104 lines).
- App code: origin/main d4d330a3e (no app, panel or database change since; later commits are notes only).
- Old audits re-used and corrected (side-session notes of local_115cbe37, 14 Dec 2026):
  onboarding-gap-audit-android-2026-12-14.md (63 rows G01-G63), onboarding-gap-audit-iphone-2026-12-14.md
  (39 rows I1-I39), onboarding-build-plan-2026-12-14.md (6 cards, 3 picks). Their base was a1b0a8de4; only two app
  commits came after (f97e44ae7, 1c96c5143, both the R-1054 restore screen).
- 360 review (G2): goldfish-critic and goldfish-promises, 14 Dec 2026, both at medium effort. Their finds are applied
  below (section 12 lists them).
- Proof level, said plainly: every row is **code-read**, except the rows marked **LIVE** (checked on the live website
  with a phone browser's identity, 14 Dec 2026 ~22:00 IST). No row was run on a cloud phone in this pass. Each build
  card proves its rows on a cloud run (Android emulator and iPhone simulator) before it closes.

## 0. HIS ANSWERS (14 Dec 2026, ~23:00 IST) - these win over anything below

His words: "I will go with your recommendations, except for the issue about using without an account. We decided that we have to take their email address as mandatory for backup reasons. We have to have some ID, either email or phone number, to ensure that we have some ID to restore their backup if they come back later on a different phone or reinstall the app or for any other reason. So signing in with the email is mandatory. This is also because if someone is coming to the app without a gym membership, so they may not need to give their phone number or verify gym membership, they can just install it. That is a scenario in the prototype. So you can now update the detailed plan of implementation, and go ahead and follow the aisd framework and build it."

- **Q1 = A:** keep the 8 Dec rule (auto bring-back). "Welcome back, Priya" shows with no choice while the workouts come back. Card 4a, size S. Privacy notice unchanged.
- **Q2 = A:** R-808 (one number, one account) comes off hold. Card 4b builds recovery by phone (L) and "number on another account" (M), with migration 0143 as a live step.
- **Q3 = B (his named yes to the removal):** sign-in is mandatory on both phones. "Other ways to start" > "Use without an account" leaves the sign-in screen (G11 removal, card 1). Every member has an ID: an email (Google or Apple) or a checked phone number. A member with no gym signs in with Google or Apple only; no phone number and no gym check are asked (prototype scenario G).
  Kept: the offline card "Start a workout" (prototype N); the workout is saved to the account once she signs in.
  Apple risk handled in card 5: Apple rule 5.1.1(v) allows a required account when the app's features depend on it (backup and restore on a new phone). The review notes give Apple a demo account and say why sign-in is needed; the iPhone listing loses "You do not need an account" (APP-STORE-LISTING.md:65,98,126); the privacy notice "two ways" line (privacy.body.html:57) is rewritten. Members already using the app with no account (upgrade path): card 1 plan must say what they see (a one-time sign-in screen; their workouts stay on the phone and go to the account after sign-in; nothing is deleted).
- **Go-ahead:** follow the AISD order for every card: card, plan, 360 review, Claude Design board, HIS yes on the designs, then build.
## 1. Counts

| Phone | Rows | SAME | DIFFERENT | MISSING | BUG | UNSURE |
|---|---|---|---|---|---|---|
| Android (old) | 63 | 28 | 20 | 9 | 2 | 4 |
| **Android (now)** | 63 | **30** | **22** | **9** | **2** | **0** |
| iPhone (old) | 39 | 5 | 15 | 17 | 1 | 1 |
| **iPhone (now)** | 39 | **6** | **15** | **17** | **1** | **0** |

Rows to build: **Android 30** (G18, G19, G20 need no work on the main path, see section 6; G52 and G53 wait on Q1),
plus two C1 items that are not rows (the old join path and the verify screen's "Verify later", card 2).
**iPhone 33.** Many rows are the same work on both phones (section 8 joins them into cards).

## 2. What changed from the old audits (and from my first draft of this note)

1. **Welcome back is missing, not dangerous.** The old audit (G52 SAME, G53 "Not now offers delete") and my first
   draft were wrong. The app never asks: `shouldAsk` always returns false (`restoreAsk.ts:191-197`), by his 8 Dec rule
   R-942 ("Once the phone number is connected or the email is connected, we just bring the data back
   automatically"). Saved workouts come back by themselves after sign-in. The delete step cannot open. The privacy
   notice already says so (`docs/legal/privacy.body.html:251,364`; Hindi `privacy-hi.body.html:308`).
   The prototype (approved 9 Dec, later) shows "Welcome back, Priya" with "Bring back my workouts" / "Not now".
   This is a real conflict between two of his decisions: **Q1**.
2. **The intro slides are already gone.** The old Android row G06 and my first draft were wrong. Only "We found your
   watch" is left, and only when a watch is connected (`introSlides.ts:135-142`, his 5 Dec words "keep it"). No
   question is needed. The real defect: on Android the app shows a **blank screen for up to 2.5 seconds** while it
   asks Wear OS about a watch, before the sign-in screen (`introSlides.ts:34-38`, `IntroSlides.tsx:83-112`).
   G06 is now that bug. On iPhone the lookup has nothing to find; the simulator run checks that it adds no wait.
3. **"Checked number first" holds only on one path.** The Quiet join screen (number checked before joining) shows only
   on Android, signed in, with a gym code (`joinQuiet.ts:55-57`). Everywhere else (every iPhone; Android not signed
   in) the old path runs: join first, then the verify screen with "Verify later" (`WelcomeScreen.tsx:817-821`,
   `VerifyMembership.tsx:137`). His 10 Dec decision C1 forbids that for a gym join. Card 2 closes it.
4. **The old plan's pick 1 ("Join now, verify later", recommended) is dropped.** C1 (10 Dec) is later than the
   prototype (9 Dec). **Pick 3 (no Apple on Android) is dropped**: it came from the R-1011 lead's list (D4), not from
   him; the prototype carries his words, Apple button "on iPhone and on Android. Owner, 6 Dec 2026."
5. **Unsure rows closed** (section 3). **G27** is new: "Skip for now" on the not-on-the-list screen goes to the setup
   questions, not the Gym tab.
6. **ON-G (in-app receipt)** is not part of the member onboarding prototype. It stays its own card after ADM-1.

## 3. Unsure rows closed

| Row | Prototype | App now | Result | Proof |
|---|---|---|---|---|
| G21 / I25 message | "MettleUp code 482913. After you send this, go back to the MettleUp app." | same words (`deploy/panel/phoneInbound.js:60`) | SAME (I25 stays DIFFERENT for its other words) | code |
| G27 | notOnList: carry on to the Gym tab | "Skip for now" calls `verifyLater` (`WelcomeScreen.tsx:504-510`): "Skip backup?" when not signed in, else the setup questions | DIFFERENT | code |
| G54 | "Bringing back your backupâ€¦" | same words (`welcomeStart.ts:29`) | SAME | code |
| G63 | gym mode "Verify your gym membership" / "Use the phone number you gave Crispy Curves. It takes one WhatsApp message." / "Verify later" | same words (`gymFirst.ts:67-72`, `VerifyMembership.tsx:104-137`) | SAME words; "Verify later" breaks C1 (card 2) | code |
| E after "Switch to" | joinSwitch, then the verify screen | "Switch to" opens `/verify-gym` (`InviteScreen.tsx:184`) | SAME; C1 knock-on (card 2) | code |
| I15 | "iPhone app coming soon" / "This link will open the app when it's ready. Until then, your gym's front desk can add you as a member." | same words on `app.mettleup.fit/j/3A9DE2` for an iPhone browser; the page gets `"appStore":""` | SAME | **LIVE** |

## 4. The three serious finds from the brief, re-checked

**(a) "Not now" on Welcome back offers to delete everything: NOT TRUE TODAY.** The question never opens (section 2,
item 1). No member can reach the delete step. Nothing to fix now. Q1 decides the Welcome back screen.

**(b) "Find my gym" misses a member whose plan ended or has not started: TRUE. Serious: many members get a wrong
answer.** Both phone searches on the server keep only plans that run today: `member_find_gyms` (find my gym) and
`phone_sign_in_find` (phone sign-in). Migration 0133 says so itself: "Not changed: the plan-today searches
(member_find_gyms, phone_sign_in_find)" (`0133_claim_recent_member.sql:21`). The app's own words say it too:
"We look only for a plan that runs today" (`findGym.ts:187`). A member whose plan ended last week is told her gym is
not on MettleUp. The prototype finds her (tag "anyplan").
Related live risk, already known (R-917, waits for his yes): 0133 is "NOT APPLIED LIVE", so the claim step can link a
recycled number to an old member's record. Widening the searches before 0133 is live would make that worse (a
recycled number would find the old owner's gym). So 0133 goes live first (section 10).
Proof: code-read. The live database was not opened (it needs his personal Chrome window).

**(c) The gym QR and WhatsApp link open the gym web page on Android, not Google Play: TRUE. Not serious (one extra
tap).** Live check, 14 Dec 2026: an Android phone browser on `https://app.mettleup.fit/j/3A9DE2` gets the web page
(HTTP 200, "Join Crispy Curves on MettleUp", "Get it on Google Play"). The switch `JOIN_LINK_PLAY` is "off"
(`deploy/panel/wrangler.jsonc:97`; rule `appLink.js:66-69`); its note keeps it off until the in-app "Become a member"
(0.83.0+) is in production. Proof: **LIVE**.

## 5. Journeys end to end (first failing step)

| Journey | Android | iPhone |
|---|---|---|
| A QR, active plan | FAIL at "play": web page, not Play (c). | FAIL at "appStore": coming-soon page (I14); in the app, no sign-in first (I2). |
| B plan ended, renew | FAIL as A. Later: renew card words (G37). | FAIL as A. |
| C no plan | FAIL as A. | FAIL as A. |
| D not on list, join online | FAIL as A. Later: waiting card body (G35); "Skip for now" lands on setup (G27). | FAIL as A. notOnList exists (I28, not run). |
| D2 desk adds number | FAIL as A. | FAIL as A. |
| E app installed, switch gym | PASS against the prototype (code-read). Breaks C1: "Verify later" after the switch (card 2). | FAIL: the link cannot open the app; the iPhone link file (apple-app-site-association) is not served (N7). |
| F WhatsApp invite | FAIL at "waInvite": extra code line (G02). | FAIL: coming-soon page (I2). |
| O link page fallback | FAIL at the page: extra line (G04). | FAIL: App Store link empty (I14). |
| P iPhone from App Store | n/a | FAIL at "appStore" (I14); no Apple button (I3); no "Find your gym" when the code is lost (I16). |
| G no gym, find by phone | FAIL at the first screen: blank wait (G06). Then "Connect your gym" page (G46), no phone button on the gym door (G42), extra step (G49). | FAIL at the first screen: no sign-in first (I1); find my gym missing (I17). |
| K no gym, not found | FAIL at G06. Then G42, G50 words. | FAIL at I1; I37. |
| H reinstall, welcome back | FAIL at G06. Then no Welcome back screen (G52, Q1); no "Ways back" (G61). | FAIL at I1; no Welcome back screen (I30, Q1). |
| L lost Google, recover by phone | FAIL at G06. No "Lost access" link (G12); recover screens missing (G55-G57). | FAIL: I5, I31. |
| M number on another account | FAIL as A. No numberTaken screen (G58). | FAIL: I29. |
| N offline | FAIL at G06 (blank wait before the offline card). | FAIL: the offline card never shows on iPhone (I8). |
| I iPhone today (desk, link) | n/a | PASS (**LIVE**, I15). |

## 6. Decision conflicts, settled from the record (later wins)

| # | Conflict | Record | Settled |
|---|---|---|---|
| C1 | Prototype "Join now, verify later" vs a checked number before joining | Prototype approved 9 Dec 22:47 IST. Admin prototype v2 decision 1, his "Yes, all 3", 10 Dec night (later): "Joining a gym from the app needs a checked phone number ('Verify later' only for non-gym browsing)". | **Checked number first, on every path.** The Quiet path already does it (G18-G20 no work). Card 2 makes the old path and the verify screen follow it. His C1 words name the removal of "Verify later" for gym joins, so that removal has his yes. |
| C1 knock-on | Prototype E (switch) keeps "Verify later"; prototype M says "You are still in Crispy Curves. You can verify later on the Gym tab."; G27 "Skip for now" after a held join | All three are a gym join without a checked number. | These states change. They need a design board and his yes (section 9, items 7-9). |
| Welcome back | Auto bring-back (his 8 Dec, R-942) vs "Bring back my workouts" / "Not now" (prototype, 9 Dec) | The 9 Dec approval was for the whole prototype; the 8 Dec rule was a specific decision with a data-safety reason. | **Asked: Q1.** |
| Apple 5.1.1(v) | Prototype sign-in screen has no "use without an account" | The app has "Other ways to start" > "Use without an account" (G11). The iPhone listing promises "You do not need an account" (`docs/ios/APP-STORE-LISTING.md:65`); the review notes tell Apple to use that path (`:126`). Apple rejects apps that force a sign-in for features that do not need one. | **Asked: Q3** (keeping it differs from the prototype). |
| Apple on Android | Prototype (his words, 6 Dec) vs R-1011 D4 | D4 was the build lead's list, never his decision. | **Build it** (card 5). |
| Name step | Inline First/Last boxes (prototype v2.6, 9 Dec) vs a sheet (join board, 6 Dec) | Prototype is later. | **Inline boxes**, with "From your Apple account. One letter is fine for the last name." |
| Plus words on iPhone | "MettleUp Plus is free while your plan is active" while iPhone sells no Plus (30 Nov, Apple 3.1.1) | Words are mine; hiding anything is his. | **Card 6 rewords, hides nothing.** |
| R-1054 restore screen | Built under a "no new design" note; his "A" answered a question, not a design board; F390 called an earlier version "absolutely ugly". | His rule (14 Dec): a new screen needs its own design yes. | Belongs to the R-1054 chat; the main chat asks it for a Claude Design board and his named yes before release. |

## 7. Where the prototype is silent

- Built, keep: P1 Google sign-in closed (`signFirst.ts:24`); P2 WhatsApp not received after 20 seconds
  (`WaCheckWaiting.tsx:7`); P3 join screen offline (`joinQuiet.ts:50`); P4 gym takes no online joins
  (`frontDesk.ts:165`); P5 join request declined (`frontDesk.ts:158-160`); P7 shared or different number
  (`membership.ts:170-198`).
- Built, now rare: P6 "Skip backup?" sheet (`WelcomeScreen.tsx:330`).
- Not built: Apple sign-in cancelled (I9); Apple sign-in failed or offline mid-sign-in (I11); Google cancelled on
  iPhone (I10); Apple hides the name, so the name boxes start empty (I12); Apple "Hide My Email" relay address in
  Profile "Ways back" (I13); under 18 at sign-in (I34: the tick blocks with no next step); a "Done" key on the
  iPhone number pad (I22: the pad cannot close and can cover the button).

## 8. Corrected build plan (cards by family)

All cards are **Full lane** (sign-in, member data) unless marked. Each runs the AISD order: card, plan, 360 review,
Claude Design board (card id in the version label) where a screen changes, his named yes, build, cloud proof on the
Android emulator AND the iPhone simulator. Code goes through `land/*` only. Every card changes, in the same commit,
the help articles, privacy notice (English and Hindi), terms, store listing and review notes its change makes untrue.

| # | Card | Closes | Size | Phones | Waits on | Shared files (message first) |
|---|---|---|---|---|---|---|
| 1 | Entry and first screen | G02, G03 (live switch), G04, G06 blank wait (the watch screen keeps its place, his 5 Dec "keep it"), G08/I6 words, G11 per Q3 | M | both | Q3; 0.84+ in production for the switch | _layout.tsx, IntroSlides.tsx, SignFirst.tsx, signFirst.ts (R-1054); deploy/panel join page (R-1055) |
| 2 | Join, verify and Gym tab cards | C1 on every path: the old join path waits for the WhatsApp proof; "Verify later" leaves the gym verify screen (G63, E); G17, G22, G27, G34, G35, G37, G41, G44; I18, I19, I20, I21, I23, I25, I26; I22 Done key (both phones); help article "join your gym" (`helpArticles.js:554-559`) | M | both | design board (section 9, items 6-9) | JoinQuiet.tsx, VerifyMembership.tsx, gymFirst.ts (R-1055); WelcomeScreen.tsx, InviteScreen.tsx (R-1054) |
| 3 | No-gym path and Find my gym | G42, G46, G49, G50/I37, G51 (both server searches widened: live step 4), the words at `findGym.ts:187`, G48 privacy line, I16, I17, I27 | M | both | 0133 live first (his R-917 yes); a reused-number test | findGym.ts, connectGym.ts, gym door; supabase (R-1054 "maybe next") |
| 4a | Welcome back screen | G52, G53, I30 per Q1; privacy notice section 7 and change log if Q1 = B | S (A) / M (B) | both | Q1; design board | restoreAsk.ts, RestoreChoiceHost.tsx, accountStore.ts (R-1054 area) |
| 4b | Account recovery and one number, one account (ON-E) | G12/I5, G55-G57/I31, G58/I29, G61/I32 | L | both | Q2 (R-808 off hold); design board | cloud/account*.ts, accountMeta.ts, phoneSignIn*.ts, supabase 0143 (R-1054 "maybe next") |
| 5 | **Sign in with Apple on both phones; iPhone sign-in first (ON-F, mandatory)** | I1, I2, I3, I4, I7, I8, I9-I13, I14 (live: App Store link), I34, I39, N7 link file; G10 Apple on Android; G60 name step when the account gives no name | L | both | Apple Services ID, key and Supabase secret (live step 6); design board items 1-5 | signFirst.ts, SignFirst.tsx, cloud/googleHere.ts, cloud/config.ts (R-1054); app.json; new Apple sign-in file |
| 6 | iPhone policy words (Standard lane) | I36, I18 Plus words, and the same words in `APP-STORE-LISTING.md:86` and `helpArticles.js:275` | S | iPhone | nothing | gym door, JoinQuiet words (R-1055) |

**Card 5 must also do** (360 review): name Apple in the privacy notice (section 5, the "two ways" line at
`privacy.body.html:57`, English and Hindi), the terms (`terms.body.html:48,50`) and `docs/legal/data-flows.json`;
on "Delete my account", cancel the Apple sign-in link on Apple's side (token revoke, Apple rule 5.1.1(v)) and add an
Apple path on the delete page; keep "Use without an account" per Q3 and update the listing and review notes; add a
machine check (a scheduled CI job) that warns 30 days before the Apple secret runs out (every 6 months).
Build notes to settle in its plan step: `expo-apple-authentication` is not installed; `app.json` needs the
`com.apple.developer.applesignin` entitlement and the Google `iosUrlScheme`; check whether
`@react-native-google-signin` v16 sends a nonce on iPhone (Supabase "skip nonce" is OFF); remove the iPhone gate
`googleSignInHere(iphone) = !iphone` (`cloud/googleHere.ts:9`). If Q2 = B, Apple sign-in adds one more way for one
person to end up with two accounts (phone number on one, Apple on the other); card 5's plan must say how it links them.
Done already, not redone: Apple App ID with Sign In with Apple ON; Google iOS client "MettleUp iPhone"; Supabase Google
provider with 4 client ids; Supabase Apple provider enabled with client id com.mettleup.app.

**Order:** 5 first (longest, native work) with 1 and 2 beside it. Then 3 (after 0133 is live), then 4a and 4b.

## 9. Screens and states not in the prototype (each needs a Claude Design board, light and dark, iPhone shown separately where it differs, and his named yes)

1. Apple sign-in cancelled (I9) and Google cancelled on iPhone (I10).
2. Apple sign-in failed or offline in the middle (I11).
3. Apple hides the name: empty name boxes with the Apple note (I12).
4. Apple "Hide My Email" address in Profile "Ways back" (I13).
5. Under 18 at sign-in: a kind stop with a next step, in the same words as the privacy notice
   ("only for people aged 18 or over", `privacy.body.html:270,334`); nothing of theirs is kept (I34).
6. iPhone number pad with a "Done" bar (I22).
7. Switch gym (E) under C1: no "Verify later"; Back keeps her at the old gym.
8. Number on another account (M) under C1: no "You are still in Crispy Curves"; the join waits.
9. Not on the list (D) "Skip for now" under C1: what happens to the waiting join.
10. Welcome back per Q1.
11. R-1054 restore sign-in screen (owned by the R-1054 chat).

## 10. Live steps (main chat "MettleUp Audit Fix Manager", local_115cbe37, only)

1. `JOIN_LINK_PLAY` on, after 0.84+ is in Android production; the same day, update every page, help article and
   poster line that describes the web page. Proven off on 14 Dec 2026.
2. `APP_STORE_URL` set, with card 5's iPhone App Store release.
3. Serve the iPhone link file (apple-app-site-association) from the panel Worker, with card 5's release (N7).
4. Server, in this order, in one release with card 3: check in his personal Chrome window which of 0133 and the
   searches are live; apply 0133 (his R-917 yes); then a new migration that widens `member_find_gyms` AND
   `phone_sign_in_find` to the 0133 rule; a reused-number test runs in CI first.
5. Server: 0143 one number, one account, only if Q2 = A.
6. Apple Services ID and key (Apple Developer, simpleapps108 window) and the Supabase Apple secret (his personal
   window), for Apple sign-in on Android. Renewed every 6 months (card 5's check warns).

## 11. Questions for him (3)

- **Q1. Welcome back screen.** On 8 Dec he said saved workouts come back by themselves after sign-in. On 9 Dec he
  approved the prototype, where "Welcome back, Priya" asks "Bring back my workouts" or "Not now".
  A: keep the 8 Dec rule. Show "Welcome back, Priya" with no choice, while the workouts come back. Cost: small.
  B: the prototype exactly. "Not now" keeps the saved copy safe and offers it again later from Profile. Cost: medium;
  the privacy notice changes in English and Hindi.
  My pick: A. Fewer taps, nothing to get wrong, and the greeting stays.
- **Q2. R-808 (one number, one account) is on hold.** Without it, two prototype journeys cannot be built: L (lost
  Google, get back in with your phone number) and M (this number is on another account).
  A: take R-808 off hold. Card 4b builds both, with one live database step. Cost: about 2-3 days.
  B: keep it on hold. Cost: the onboarding is not the exact prototype; a member who loses Google access cannot get
  back to her workouts; Apple sign-in adds one more way to end up with two accounts.
  My pick: A, because his ask is the exact prototype and the lost-access case loses data.
- **Q3. "Use without an account" on the sign-in screen.** The prototype's sign-in screen has no way to skip. The app
  has "Other ways to start" > "Use without an account", and the iPhone listing promises "You do not need an account".
  A: keep it, on both phones. Cost: one small link the prototype does not show.
  B: remove it, as in the prototype. Cost: Apple can reject the iPhone app (rule 5.1.1(v)); the listing must change.
  My pick: A, because Apple review is a real risk and keeping it removes nothing.

## 12. 360 review finds and what changed (14 Dec 2026)

goldfish-critic: (1) Welcome back never asks, so the "data loss" find was wrong: fixed (sections 2, 4, Q1);
(2) C1 holds only on the Quiet path: card 2 now covers every path; (3) intro slides already removed: Q1 (old) dropped,
G06 is the blank wait; (4) both server searches must widen, the words at `findGym.ts:187` change, and 0133 goes first
with a reused-number test: card 3 and live step 4; (5) Apple without R-808 can split accounts: Q2 and card 5;
(6) the Apple secret needs a machine check: card 5; (7) counts corrected; (8) G27 and the live steps' release named.
goldfish-promises: (1) the privacy notice is right today (the ask never opens); it changes only if Q1 = B; (2) Apple
sign-in must be named in the privacy notice, terms and data-flows: card 5; (3) Apple token revoke on account
delete: card 5; (4) intro: as above; (5) help article "join your gym" promises "Verify later": card 2;
(6) Apple secret check: card 5; (7) "no account needed" promise and review notes: Q3 and card 5; (8) the link switch
needs its pages updated the same day: live step 1; (9) Plus words also in the listing and a help article: card 6;
(10) under-18 words match the privacy notice: section 9 item 5. No find touches money.
