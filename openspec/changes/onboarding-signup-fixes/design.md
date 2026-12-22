# Design: onboarding-signup-fixes (1a)

All member-app code is shared by Android and iPhone (React Native). Paths under apps/mobile/ start at src/.

## Decisions (every choice made here; tasks only follow them)

- D1 (F397, review A1) The join screen takes a name that arrives late. Cause (proven by code, review A1): the real
  Google sign-in marks the account signed in (store/accountStore.ts:216) before its reads finish (:222); the welcome
  draws the join screen at once (onboarding/signFirst.ts:120, WelcomeScreen.tsx:956-963); JoinQuiet reads its `start`
  name only in its first `useState` (JoinQuiet.tsx:144-146); the name arrives later (WelcomeScreen.tsx:1024-1026) and
  is dropped. The same happens on InviteScreen (profile read finishes after open, InviteScreen.tsx:110-125, 325, 333).
  Fix in JoinQuiet only (both screens use it): two refs `typedFirst`, `typedLast` (false at start, true on the first
  `onChangeText` of that box). A `useEffect` on `[start.first, start.last]`: when a box is empty and not typed and no
  held name (`keep`) is in use, set it to the new `start` value. `nameOpen` is not changed by this effect. Apple sign-in
  feeds the same `start` props (Apple may share no name: then the boxes stay empty, as today). No new store.
- D1b (F397) The fake sign-in used by tests and QA flows (SignFirst.tsx:236-241 stand-in) gains a QA-only "late name"
  mode: `EXPO_PUBLIC_QA_LATE_NAME=1` marks the account signed in first and hands the name over 1,500 ms later, the same
  order as the real Google sign-in. Off in store builds (the flag is read only when `qa` is true).
- D2 (F397) No email-code sign-in exists in the app; "after the email verification" is the Google account pick. The
  restored-profile path (welcome back) keeps its own name (WelcomeBack.firstName) as today.
- D3 (F399, promises review 2) JoinQuiet, not verified, not back mode: heading = `plus.verifyTitle`, lead =
  `plus.verifyLead(gym)`. New fields in `PlusWords` (onboarding/plusWords.ts):
  - PLUS.verifyTitle "Verify your gym membership to unlock MettleUp Plus"
  - PLUS.verifyLead(gym) "{gym} members get MettleUp Plus free while their gym plan is active."
    Drawn as today's three-part text: verifyLeadPre(gym) "{gym} members get ", accent "MettleUp Plus free",
    verifyLeadPost " while their gym plan is active."
  - EVERY (iPhone, IPHONE_PAYMENTS_LIVE false: verifying unlocks nothing, plusWords.ts:5 rule "never point to a way to
    unlock features it does not sell there"): verifyTitle "Verify your gym membership", verifyLead(gym) "Send one WhatsApp
    message to verify your number and link the app to {gym}." (no accent part: verifyLeadPre = the whole line, accent "", post ""). This also
    replaces today's iPhone lead (JoinQuiet.tsx:312), which made the same false claim.
  The gym logo stays above the heading. Verified face (from Find my gym) keeps "Join {gym}" and its verified
  line. Back mode keeps "Welcome back, {first}". Button unchanged: "Join and verify with WhatsApp".
- D4 (F422) New phase 'opening' in `src/onboarding/waCheckPhase.ts`: `waCheckPhase(backAt, now, problem, openedAt)`
  returns 'opening' when `openedAt != null`, the app has not left yet (`backAt === null`), no problem, and
  `now - openedAt < OPENING_MS` (4,000 ms). After 4 s still in the app: 'send' (WhatsApp did not open). `openedAt` is set
  when the app opens WhatsApp by itself (gymFirstApi.startChecked, find-gym.tsx, PhoneBackup.tsx, WelcomePhone.tsx) and
  when the member taps "Open WhatsApp". `useWaCheckPhase(active, problem, openedAt)` wakes once at openedAt + 4,000 ms.
  WaCheckWaiting draws 'opening' as a spinner row with "Opening WhatsApp…" and the small "Start again" (no big button).
  The R-972 save-failed path never sets openedAt (send look at once, as today).
  Review B2: "left the app" = AppState is 'background' OR 'inactive' (iPhone's "Open in WhatsApp?" prompt keeps the app
  'inactive'); `backAt` is set on the first change to either. Android with no WhatsApp: the link opens a browser, the
  app goes to the background, and on return the member sees today's "We have not got your message yet" look with
  "Open WhatsApp" (unchanged); no new case is built for it.
- D5 (F405) Words: see "Words". Every line on the number step in the app, the join web page and the panel sign-in.
- D6 (F421) On the join path (shop/VerifyMembership.tsx and onboarding/components/WelcomePhone.tsx), the 'saving' step
  shows the same busy line as 'checking': GYM_FIRST_WORDS.checking (new words "Verifying your number…"). If the sign-in
  with the proof ends in failure (gymFirstApi.signInWithProof: the sign-in promise itself resolves with
  `r.kind === 'error'`; review B1: passing the 20 s cap is NOT a failure, because the sign-in keeps going,
  gymFirstApi.ts:665-671), the app shows PHONE_ACCOUNT_WORDS.backupOff once as the later note after landing
  (`showLaterNote`), never on the waiting card. components/settings/PhoneBackup.tsx keeps PHONE_ACCOUNT_WORDS.saving (Settings backup, asked by the member).
- D7 (F423, review C1) The logo offer comes after the first finished workout since the gym link, from any source
  (phone or watch). New file `src/shop/workoutDone.ts`: tiny store `useWorkoutDone` (`bump()` raises `count`), and
  `lastFinishedAt()` = `SELECT MAX(ended_at) AS t FROM workout_sessions WHERE ended_at IS NOT NULL` (null when none).
  GymIconOfferHost: when it first sees a gym link on this phone it saves meta key `gym_icon_link_seen:<CODE>` = now
  (never overwritten). It no longer offers on a new link. It looks again when the app comes to the front, when `count`
  rises (src/app/session/finish.tsx calls `bump()` on unmount after a saved workout), and when the link changes. It
  offers when `lastFinishedAt() > linkSeen`, a gym link exists, `canAddGymShortcut(link)`, `shortcutOffered(code)` is
  false, and no other sheet is up (the R-782 verify prompt hold stays). Offered once per gym, as today. A watch workout
  is seen at the next app-to-front.
- D8 (F427) One helper `phoneBoxProps()` in `src/components/phoneBox.ts` returns
  `{ keyboardType: 'phone-pad', autoComplete: 'tel', textContentType: 'telephoneNumber', importantForAutofill: 'yes' }`.
  Every phone TextInput spreads it (the 8 files in the table of touched parts below plus components/settings/ProfileCard.tsx:634,
  promises review 7). Name boxes: first `autoComplete="given-name"` + `textContentType="givenName"`; last
  `family-name`/`familyName`; one full-name box `name`/`name`. Name boxes to cover: JoinQuiet, WelcomeScreen,
  app/edit-profile.tsx:374, shop/InviteScreen.tsx:393, app/find-gym.tsx:338, onboarding/components/WelcomePhone.tsx:396.
  Email boxes: none in the member app today (checked 17 Dec). The test (task 1.10) scans every .tsx under src/ for a
  TextInput whose props hold `phone-pad` or a name placeholder, not a fixed file list. `mobileInput` keeps the 10-digit rule (L11).
- D9 (F433, review A4) The Gym part shows one loading row until its parts are ready. New file
  `src/shop/gymSectionReady.tsx`: a React context `GymReadyContext` and `GymReadyGate({ gymCode, children })`, plus
  hook `useReportReady(key)`. The gate's state lives in the gate component (no global store), so it starts fresh each
  time the Gym part draws (each visit) and for each gym (ShopScreen renders `<GymReadyGate key={joinCode}>`). It starts
  when the Gym part draws, not when the Shop screen opens (the Shop part may show first). Keys: 'membership', 'busy',
  'tip', 'offer', 'friend', 'hours', 'message', 'diet'. Each of MembershipCard, GymBusyCard, MachineTipCard, OfferCard,
  BringFriendCard, the opening-hours row (ShopScreen.tsx:219), "Message your gym" and the Diet plan row
  (ShopScreen.tsx:330-364) calls `useReportReady(key)` with `true` after its first answer (shown, hidden or failed). A
  part that does not fetch (its server switch is off, or it has no read) reports ready on its first draw. Outside a
  gate the hook does nothing (the cards are used on other screens too). While not ready the gate draws its children in
  a View with `opacity: 0`, `pointerEvents="none"`, `accessibilityElementsHidden` and
  `importantForAccessibility="no-hide-descendants"` (review C2), and above it one row: spinner + "Loading your gym…"
  (testID gym-section-loading). Ready = all keys ready, or 4,000 ms after the gate drew, whichever is first. A pull to
  refresh never hides the parts again. A kept answer (membership kept copy) counts as ready.
- D10 (F437) The no-gym door with a remembered gym shows: PendingGymCard, then a text link "Join a different gym"
  (testID gym-door-other-gym). The JoinGymCard, perks list and "Recommend" show only after that tap (or when no gym is
  remembered). The remembered card's button opens `/j/<code>?from=door` as today.
  Review A2: "Verify later" and Back drop the held join and its WhatsApp step on purpose (joinVerified.ts:41 "never a
  number kept", gymFirstApi.ts:486-496), so the step the member resumes is the join screen itself. To carry the name:
  `PendingGym` (onboarding/pendingGym.ts) gains optional `first` and `last` (name only, never the number);
  `savePendingGym` takes them from the join screen's boxes; `laterPlan` passes them. JoinQuiet's `start` name on a
  `from=door` open = the pending gym's name when the account gives none. The number box starts empty (no number is
  kept, as today). The WhatsApp step starts again when the member taps "Join and verify with WhatsApp".
- D11 (F437, L9) "Used MettleUp before? Bring back your workouts" goes: SIGN_IN.returning and its two uses in
  WelcomeScreen.tsx (the phone view link and the start view item), and 'returning' in welcomeStart.ts's lists.
- D12 (F398, critic SERIOUS, promises 1, 4, 6) deploy/panel:
  - Android in a real browser (the camera's QR scan opens Chrome): `JOIN_LINK_PLAY` "on" in wrangler.jsonc gives the
    302 to `playForGym(code)` for a known code. Android in-app browsers (WhatsApp, Instagram) keep today's page with its
    Play button (R-579 rule, appLink.js `inAppBrowser`): a 302 there opens the Play web page inside the chat app, not
    the Play app. A wrong code keeps the gym page (404). Bots keep the preview page. A computer keeps the QR page.
  - The switch flips only after a gate task reads, in Play Console (simpleapps108 window), that the PRODUCTION track
    is "Available on Google Play" with version 0.83.0 or newer (appLink.js:15 rule). If not, the switch stays "off",
    the task stops and the build reports it (no decision for the builder).
  - iPhone (owner decision, 17 Dec 2026, proposal Gate): the TestFlight public link until the App Store listing is
    live. New Worker var `IPHONE_TEST_URL` (wrangler.jsonc, default ""). New PURE `iphoneTestUrl(env)`: the trimmed
    value only when it is `https://testflight.apple.com/join/<letters and digits>`, else '' (a typo never sends people
    elsewhere, as `appStoreUrl`). New PURE `iphoneTarget(env)` = `appStoreUrl(env) || iphoneTestUrl(env)` (the App
    Store wins). `joinRedirect` and `handleAppLink` use `iphoneTarget` in place of `appStoreUrl` for 'ios', so /j/<code>
    and /app both send every iPhone (Safari and in-app browsers alike, as the App Store rule does today) with a 302.
    The 302 stays before the gym lookup, as today (worker.js:116): a wrong code also goes to TestFlight, and the app's
    own gym search handles it. `appBoot` keeps `appStore: appStoreUrl(env)` only, so the pages'
    "App Store coming soon" words do not change. The gym cannot ride through an iPhone install (no install referrer):
    after install the app's existing iPhone step opens (R-1060 D15: setup steps, then "Find your gym" with "Scan the
    gym's QR again", "Type a gym code" and "Skip"), as the App Store path will.
  - The var is set only by task 4.3, after it reads through the App Store Connect API (cloud job, as
    scripts/ci/asc_beta.py) that group "Friends test" has its public link on, holds a build with this change whose
    Beta App Review state is APPROVED, and its tester limit (question 1). Until then it stays "" and iPhone keeps
    today's page. Each iPhone build still reaches the link only on his "release" (rule 10).
  - The old "internal TestFlight only" line in docs/ios/APP-STORE-LISTING.md is changed by his decision: the three
    Apple items block the App Store only (F439). He accepts the 90-day life of a test build: each iPhone release puts a
    new build on the link.
  - Removal named for his yes: Android Chrome visitors who are not yet members no longer see the web "Become a member"
    page from the gym QR; they reach the same page from the app's "Become a member" button (R-950). In-app browsers and
    iPhone keep it.
  /checkin pages stay as today (out of scope).

## Words (member-words rules; old lines named by file and key)

| Where | Key | New words |
|---|---|---|
| src/onboarding/gymFirst.ts | GYM_FIRST_WORDS.checking | Verifying your number… |
| src/onboarding/gymFirst.ts | verifyWaitingBody | After you send the WhatsApp message, come back here. We verify your number as soon as the message arrives. |
| src/onboarding/gymFirst.ts | verifyError | We could not verify your number. Please try again. |
| src/onboarding/waCheckPhase.ts | WA_CHECK_WORDS.checkingTitle | Verifying your number… |
| src/onboarding/waCheckPhase.ts | WA_CHECK_WORDS.stillChecking | Still waiting for your WhatsApp message… |
| src/onboarding/waCheckPhase.ts | WA_CHECK_WORDS.opening (new) | Opening WhatsApp… |
| src/onboarding/plusWords.ts | verifyTitle, verifyLead (new) | see D3 |
| src/shop/ShopScreen.tsx | Gym section loading (new) | Loading your gym… |
| src/onboarding/pendingGym.ts | otherGym (new) | Join a different gym |
| apps/dashboard/public/join-online.html | waChecking (English) | Verifying your number… This takes a few seconds. |
| apps/dashboard/public/join-online.html | waStillChecking (English) | Still waiting for your WhatsApp message… |
| apps/dashboard/public/join-online.html | PROOF_AGAIN (English) | Please verify your number with WhatsApp again. |
| apps/dashboard/public/join-online.html | waChecking (Hindi) | आपका नंबर वेरिफ़ाई हो रहा है… इसमें बस कुछ सेकंड लगते हैं। |
| apps/dashboard/public/join-online.html | verifyWhy (English, lines 170 and 372) | We verify that this number is yours. You send one WhatsApp message to MettleUp. It is free. |
| apps/dashboard/public/join-online.html | verifyWhy (Hindi, line 483) | first sentence becomes "हम वेरिफ़ाई करते हैं कि यह नंबर आपका ही है।"; the rest unchanged |
| apps/dashboard/public/join-online.html | V_OFF (English, line 392) | We cannot verify numbers right now. Please try again later, or join at the gym desk. |
| apps/dashboard/public/join-online.html | V_OFF (Hindi, line 503) | first sentence becomes "अभी नंबर वेरिफ़ाई नहीं हो पा रहे हैं।"; the rest unchanged |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | checkingTitle (line 58) | Verifying your number… |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | checkingDesk (line 60) | Verifying your number… The code works for {time} more minutes. |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | stillChecking (line 62) | Still waiting for your WhatsApp message… |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | stillCheckingDesk (line 63) | Still waiting for your WhatsApp message. The code works for {time} more minutes. |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | line 108 (service off) | Verifying by WhatsApp is not working right now. Please try again later. |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | line 215 (done label) | Number verified |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | line 235 (offline) | Can’t reach the internet. We keep trying when it is back. |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | step 3 | 3. Come back here. We verify it in a few seconds. |
| apps/dashboard/src/crm/auth/ForgotPin.tsx | line 270 | First we verify that this mobile number is yours. You send us one WhatsApp message. It is free. |
| apps/dashboard/src/crm/auth/changeNumber.ts | line 21 | the same line with "You check the number on WhatsApp" replaced by "You verify the number on WhatsApp" |
| apps/dashboard/src/crm/auth/changeNumber.ts | confirmLineMe (line 28) | Saving does not switch it yet. Your current number keeps working until you verify the new one on WhatsApp. |
| apps/dashboard/public/privacy.html, docs/legal/privacy.body.html | privacy notice, Apple row (TestFlight) | What for: after "…made on iPhone for us" add ". Gives you the iPhone test version of MettleUp through Apple's TestFlight app, and sends us any crash reports or feedback you choose to share". What data: after "…the purchase code of a MettleUp Plus purchase" add "; through TestFlight: the crash reports your iPhone shares with app makers, and any feedback (text and screenshots) you choose to send, with your iPhone model and iOS version. TestFlight does not give us your name or email when you install from our public test link". |
| deploy/panel/helpArticles.js | line 237 | "verify their number with one WhatsApp message" in place of the old phrase; and "They pay at the desk, not online" becomes "They pay online on the page or at the desk." (JOIN_PAY is live) |
| docs/legal/privacy.body.html | lines 183 and 188 | "Number checks" becomes "Number verification"; "phone checks" becomes "phone verification" |
| docs/legal/privacy-hi.body.html | the two rows that translate lines 183 and 188 | "जाँच" becomes "वेरिफ़िकेशन" in those two rows only |
| apps/dashboard/src/crm/auth/signin.ts | CHECK_RAN_OUT | This verification has run out. Tap "Verify with WhatsApp" to verify your number again. |
| apps/dashboard/src/crm/auth/signin.ts | PHONE_CHECK_WORDS | We could not verify your mobile number. Ask for a new code on WhatsApp and try again. |
| apps/dashboard/src/crm/auth/signin.ts | the line at 514 (17 Dec) that uses the word for checking about the number | the same line with that word replaced by "verify" |
| apps/dashboard/src/crm/auth/SignInForms.tsx | the two sign-in lines | You sign in with this number. You verify it by sending us one WhatsApp message. It is free. / You sign in with this number. We verify it with a code on WhatsApp. |
| apps/dashboard/src/crm/lang/hinglish.ts | the twin of each panel line above (lines 200-217 and any other key equal to an old English line above) | the key becomes the new English line; in the value "check ho raha hai" becomes "verify ho raha hai", "check ho gaya" becomes "verify ho gaya", "check kar" becomes "verify kar", "intezaar hai" stays; nothing else changed |
| apps/dashboard/e2e: r448-uat (346, 365, 382, 421, 429), r658-uat (67, 71), r658-life-uat (35, 37), whatsapp-code-uat (214, 236), whatsapp-verify-uat (186, 301), every r653-* spec line with an old line | the expected text | the new line from this table, in the same commit |

Lines that stay: PHONE_ACCOUNT_WORDS.saving in Settings backup (D6); every "check in" line (gym visits).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| WaCheckWaiting + waCheckPhase (new 'opening') | Find my gym, Settings phone backup, welcome phone sign-in, verify membership | still works: WhatsApp step on every screen | test/onboarding/waCheckPhase.test.ts; u658 and find-gym flows |
| JoinQuiet heading and lead | welcome join, InviteScreen app join, back mode, verified face | still works: verified join from Find my gym; still works: welcome back | test/onboarding/joinQuiet.test.ts; u1059 and u1061 flows |
| plusWords new fields | MembershipCard, Gym tab door | still works: Plus words on the Gym tab | test/onboarding/plusWords.test.ts |
| JoinQuiet late name (D1) and QA late-name stand-in (D1b) | WelcomeScreen join, InviteScreen app join, setup steps (name step skip) | still works: setup steps skip the name when known; still works: held join name after "Not your gym?" | JoinQuiet render tests (1.1); u1011 flows; uat-1a-signup with late name |
| PendingGym name (D10) | Gym tab door card, Verify later toast, 60-day expiry | still works: old saved pending gym without a name still shows | pendingGym test (1.9) |
| GymIconOfferHost trigger | Settings Your gym "Add to your home screen", gym unlink notice | still works: logo in Settings; still works: gym unlink notice | test/shop/gymIconOffer.test.ts; r77 flow |
| finish.tsx bump | summary, "Update routine?" question, milestones | still works: finish summary and its questions | test/app/session finish tests |
| phoneBoxProps on 8 phone boxes | find-gym, verify membership, JoinQuiet, WelcomePhone, WelcomeScreen, PhoneBackup, CheckInScreen, StaffDoorCard | still works: 10-digit clean-up on paste and autofill | test/components/phoneBox.test.ts; existing mobileInput tests |
| Gym section ready gate | MembershipCard, GymBusyCard, MachineTipCard, OfferCard, BringFriendCard, pull to refresh | still works: pull to refresh links a number the desk added | test/shop/gymSectionReady.test.ts; u966 flow |
| No-gym door one card | Gym added you card (F239), scan QR, type a code, Find my gym | still works: Gym added you card; still works: join with a typed code | test/shop door tests; u1060 flows |
| SIGN_IN.returning removal | welcome phone view, start view lists (QA builds), Google restore, old phone-number accounts (privacy notice line 57 promise) | still works: Google sign-in brings workouts back; still works: an old phone-number account signs in from the restore screen's phone button (SignFirst.tsx:449) | test/onboarding/welcomeStart.test.ts; u1061 flows; new step in uat-1a-signup |
| join-online.html words | the join web page (Become a member) | still works: join web page WhatsApp step | dashboard join-online words test; journeys join flow |
| panel auth words + Hinglish | owner, desk and trainer sign-in | still works: panel sign-in with WhatsApp | apps/dashboard/test/crm/auth tests |
| appLink.js / worker.js / wrangler | /j/ links in WhatsApp shares, posters, /app, /checkin | still works: link previews in WhatsApp; still works: computer QR page | deploy/panel/appLink.test.mjs, linkPages.test.mjs |
| help article | help library answers about joining | still works: help answer on joining | deploy/panel/helpArticles.test.mjs |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| New member, gym QR, Android | Play page for MettleUp, then sign-in, then "Verify your gym membership to unlock MettleUp Plus" with the name filled | Join and verify with WhatsApp |
| New member, gym QR, Android in WhatsApp or Instagram | today's gym page with the Play button (unchanged) | open Play |
| New member, gym QR, iPhone | Apple's TestFlight page "Join the MettleUp beta" (once task 4.3 sets the link; before that, today's gym page), then install, sign-in, setup steps, "Find your gym" ("Scan the gym's QR again" or "Type a gym code"), "Verify your gym membership" | install from TestFlight |
| New member, gym QR, iPhone, link full | Apple's page "This beta is full" (only while the tester limit is 5; question 1 asks to raise it) | none: the reason for question 1 |
| Returning member with a gym link | the same heading as a new member, name from Google or Apple | Join and verify with WhatsApp |
| Returning member, no gym link | "Welcome back, {first}" (unchanged) | Verify with WhatsApp |
| Member who left on the join screen | Gym tab: only "Join {gym}" card + "Join a different gym" link | reopen the join screen with the name filled (number empty) |
| Member in a gym | one "Loading your gym…" row, then all cards | as today |
| Desk, owner, trainer | panel sign-in words only | as today |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Member verifies and joins | the gym's desk | "Joined in the app" list (unchanged) | as today (bell) | unchanged |
| Member leaves on the join screen | nobody (nothing joined) | nothing | none | n/a |

## Sources of truth and refresh

The sign-in name: the Google or Apple answer, kept in `useSignInName` until the welcome ends. The remembered gym: meta
key `pending_gym` (this phone). The Gym section: each card's own server read, on focus and pull to refresh (unchanged).

## Android and iPhone differences

iPhone heading and lead use the EVERY words of D3 (no unlock claim, L8). Android Chrome QR scans go to Play with the
gym kept; iPhone QR scans go to the TestFlight link, and after install the member gets "Find your gym" (R-1060 D15) (Apple has no
install referrer); Android in-app browsers keep today's gym page (D12).
`importantForAutofill` is Android only (ignored on iPhone); `textContentType` is iPhone only.

## User states per spec (moved from the spec files, 18 Dec 2026, for openspec validate --strict)

- member-signup: User states that apply: new, returning (with a gym link, and with no gym link), signed out, unverified, verified (from Find my gym), offline, slow network, app killed mid-step, the name arriving after the screen draws. Not apply: paused, plan expired, request pending (change 1b), second phone (no new rule here; a second phone signs in as today).
- gym-tab-door: User states that apply: no gym, gym remembered after "Verify later" or Back (half-done sign-up), in a gym (verified, not verified, plan expired), offline, slow network, app killed mid-step. Not apply: request pending (change 1b adds it).
- gym-join-link: States that apply: Android real browser (Chrome, and Chrome tabs opened by Google Lens or the Google app), Android in-app browser (a web view: user agent with "; wv)", e.g. WhatsApp, Instagram), iPhone/iPad, computer, link preview bot, wrong code, app installed (Android App Link), Play production not ready. Not apply: member account states (the link runs before the app).
