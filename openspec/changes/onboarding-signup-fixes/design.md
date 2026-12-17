# Design: onboarding-signup-fixes (1a)

All member-app code is shared by Android and iPhone (React Native). Paths under apps/mobile/ start at src/.

## Decisions (every choice made here; tasks only follow them)

- D1 (F397) The sign-in name lives in a store, not in screen memory. New zustand store `useSignInName` in
  `src/onboarding/signInName.ts`: `{ first: string | null; last: string | null; full: string | null }`, memory only
  (never saved to disk), set by WelcomeScreen's SignFirst `onDone` (the same values that go to `setGoogleName` and
  `patch({name})` today), cleared by `clearJoined()`/`forgetGymFirst()` and when the welcome finishes. WelcomeScreen
  reads it on mount: `googleName` starts from the store, and `draft.name` starts from `useSignInName.full` when empty.
  This survives the gym-colour redraw (app/_layout.tsx RootFrame key={epoch}). Apple sign-in fills it the same way.
- D2 (F397) No email-code sign-in exists in the app; "after the email verification" is the Google account pick. The
  restored-profile path (welcome back) keeps its own name (WelcomeBack.firstName) as today.
- D3 (F399) JoinQuiet, not verified, not back mode: heading = `plus.verifyTitle`, lead = `plus.verifyLead(gym)`.
  New fields in `PlusWords` (onboarding/plusWords.ts):
  - PLUS.verifyTitle "Verify your gym membership to unlock MettleUp Plus"
  - EVERY.verifyTitle "Verify your gym membership to unlock every MettleUp feature"
  - PLUS.verifyLead(gym) "{gym} members get MettleUp Plus free while their plan is active."
  - EVERY.verifyLead(gym) "{gym} members get every MettleUp feature free while their plan is active."
  The lead is drawn as today's three-part text: the part "MettleUp Plus free" / "every MettleUp feature free" in the
  accent colour (verifyLeadPre(gym) = "{gym} members get ", accent = plus.lead, verifyLeadPost = " while their plan is
  active."). The gym logo stays above the heading. Verified face (from Find my gym) keeps "Join {gym}" and its verified
  line. Back mode keeps "Welcome back, {first}". Button unchanged: "Join and verify with WhatsApp".
- D4 (F422) New phase 'opening' in `src/onboarding/waCheckPhase.ts`: `waCheckPhase(backAt, now, problem, openedAt)`
  returns 'opening' when `openedAt != null`, the app has not left yet (`backAt === null`), no problem, and
  `now - openedAt < OPENING_MS` (4,000 ms). After 4 s still in the app: 'send' (WhatsApp did not open). `openedAt` is set
  when the app opens WhatsApp by itself (gymFirstApi.startChecked, find-gym.tsx, PhoneBackup.tsx, WelcomePhone.tsx) and
  when the member taps "Open WhatsApp". `useWaCheckPhase(active, problem, openedAt)` wakes once at openedAt + 4,000 ms.
  WaCheckWaiting draws 'opening' as a spinner row with "Opening WhatsApp…" and the small "Start again" (no big button).
  The R-972 save-failed path never sets openedAt (send look at once, as today).
- D5 (F405) Words: see "Words". Every line on the number step in the app, the join web page and the panel sign-in.
- D6 (F421) On the join path (shop/VerifyMembership.tsx and onboarding/components/WelcomePhone.tsx), the 'saving' step
  shows the same busy line as 'checking': GYM_FIRST_WORDS.checking (new words "Verifying your number…"). If the sign-in
  with the proof fails (gymFirstApi.signInWithProof: `r.kind === 'error'` or the 20 s cap passed with no account), the
  app shows PHONE_ACCOUNT_WORDS.backupOff once as the later note after landing (`showLaterNote`), never on the waiting
  card. components/settings/PhoneBackup.tsx keeps PHONE_ACCOUNT_WORDS.saving (Settings backup, asked by the member).
- D7 (F423) The logo offer comes after the first finished workout. New tiny store `useWorkoutDone` in
  `src/shop/workoutDone.ts` (`bump()` raises `count`). app/session/finish.tsx calls `bump()` when the member leaves the
  summary (on unmount after a saved workout). GymIconOfferHost stops offering on a new gym link; it offers when `count`
  rises, a gym link exists, `canAddGymShortcut(link)`, `shortcutOffered(code)` is false, and no other sheet is up (the
  R-782 verify prompt hold stays). Offered once per gym, as today.
- D8 (F427) One helper `phoneBoxProps()` in `src/components/phoneBox.ts` returns
  `{ keyboardType: 'phone-pad', autoComplete: 'tel', textContentType: 'telephoneNumber', importantForAutofill: 'yes' }`.
  Every phone TextInput spreads it (8 files in the impact map). Name boxes: first `autoComplete="given-name"` +
  `textContentType="givenName"`; last `family-name`/`familyName`; one full-name box `name`/`name`. Email boxes: none in
  the member app today (checked 17 Dec). `mobileInput` keeps the 10-digit rule (L11).
- D9 (F433) The Gym section shows one loading row until its cards are ready. New store `useGymSectionReady` in
  `src/shop/gymSectionReady.ts`: `begin(keys)`, `ready(key)`, `allReady`. Keys: 'membership', 'busy', 'tip', 'offer',
  'friend'. Each of MembershipCard, GymBusyCard, MachineTipCard, OfferCard, BringFriendCard calls `ready(key)` after its
  first answer (shown, hidden or failed). ShopScreen's 'gym' section renders the cards inside a View with
  `opacity: 0` and `pointerEvents="none"` while not ready, and above it one row: spinner + "Loading your gym…"
  (testID gym-section-loading). Ready = all keys ready, or 4,000 ms after `begin`, whichever is first. A pull to refresh
  never hides the cards again. A kept answer (membership kept copy) counts as ready.
- D10 (F437) The no-gym door with a remembered gym shows: PendingGymCard, then a text link "Join a different gym"
  (testID gym-door-other-gym). The JoinGymCard, perks list and "Recommend" show only after that tap (or when no gym is
  remembered). The remembered card's button opens `/j/<code>?from=door` as today; the join screen there resumes a held
  join and its running WhatsApp step (resumeHeld + resumeCheck) and keeps the name (D1, held.first/last).
- D11 (F437, L9) "Used MettleUp before? Bring back your workouts" goes: SIGN_IN.returning and its two uses in
  WelcomeScreen.tsx (the phone view link and the start view item), and 'returning' in welcomeStart.ts's lists.
- D12 (F398) deploy/panel: `JOIN_LINK_PLAY` set to "on" in wrangler.jsonc; every Android visitor (real browser AND
  in-app browser) gets the 302 to `playForGym(code)` for a known code. A wrong code keeps the gym page (404). New Worker
  var `IOS_INVITE_URL` = "https://testflight.apple.com/join/g6kf32E3": an iPhone/iPad visitor gets a 302 to it while
  `APP_STORE_URL` is empty; when `APP_STORE_URL` is set it wins. Bots keep the preview page. A computer keeps the QR page.
  /checkin pages stay as today (out of scope).

## Words (member-words rules; old lines named by file and key)

| Where | Key | New words |
|---|---|---|
| src/onboarding/gymFirst.ts | GYM_FIRST_WORDS.checking | Verifying your number… |
| src/onboarding/gymFirst.ts | verifyWaitingBody | After you send the WhatsApp message, come back here. We verify your number as soon as the message arrives. |
| src/onboarding/gymFirst.ts | verifyError | We could not verify your number. Please try again. |
| src/onboarding/waCheckPhase.ts | WA_CHECK_WORDS.checkingTitle | Verifying your number… |
| src/onboarding/waCheckPhase.ts | WA_CHECK_WORDS.stillChecking | Still waiting for your message… |
| src/onboarding/waCheckPhase.ts | WA_CHECK_WORDS.opening (new) | Opening WhatsApp… |
| src/onboarding/plusWords.ts | verifyTitle, verifyLead (new) | see D3 |
| src/shop/ShopScreen.tsx | Gym section loading (new) | Loading your gym… |
| src/onboarding/pendingGym.ts | otherGym (new) | Join a different gym |
| apps/dashboard/public/join-online.html | waChecking (English) | Verifying your number… This takes a few seconds. |
| apps/dashboard/public/join-online.html | waStillChecking (English) | Still waiting for your message… |
| apps/dashboard/public/join-online.html | PROOF_AGAIN (English) | Please verify your number with WhatsApp again. |
| apps/dashboard/public/join-online.html | waChecking (Hindi) | आपका नंबर वेरिफ़ाई हो रहा है… इसमें बस कुछ सेकंड लगते हैं। |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | the come-back line | Verifying your message… |
| apps/dashboard/src/crm/auth/WhatsAppVerify.tsx | step 3 | 3. Come back here. We verify it in a few seconds. |
| apps/dashboard/src/crm/auth/signin.ts | CHECK_RAN_OUT | This verification has run out. Tap "Verify with WhatsApp" to verify your number again. |
| apps/dashboard/src/crm/auth/signin.ts | PHONE_CHECK_WORDS | We could not verify your mobile number. Ask for a new code on WhatsApp and try again. |
| apps/dashboard/src/crm/auth/signin.ts | the line at 514 (17 Dec) that uses the word for checking about the number | the same line with that word replaced by "verify" |
| apps/dashboard/src/crm/auth/SignInForms.tsx | the two sign-in lines | You sign in with this number. You verify it by sending us one WhatsApp message. It is free. / You sign in with this number. We verify it with a code on WhatsApp. |
| apps/dashboard/src/crm/lang/hinglish.ts | the Hinglish twin of each panel line above | today's Hinglish value with "check kar" replaced by "verify kar" (and the English word for checking by "verify"); nothing else changed |

Lines that stay: PHONE_ACCOUNT_WORDS.saving in Settings backup (D6); every "check in" line (gym visits).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| WaCheckWaiting + waCheckPhase (new 'opening') | Find my gym, Settings phone backup, welcome phone sign-in, verify membership | still works: WhatsApp step on every screen | test/onboarding/waCheckPhase.test.ts; u658 and find-gym flows |
| JoinQuiet heading and lead | welcome join, InviteScreen app join, back mode, verified face | still works: verified join from Find my gym; still works: welcome back | test/onboarding/joinQuiet.test.ts; u1059 and u1061 flows |
| plusWords new fields | MembershipCard, Gym tab door | still works: Plus words on the Gym tab | test/onboarding/plusWords.test.ts |
| useSignInName store | SignFirst, WelcomeScreen setup steps (name step skip) | still works: setup steps skip the name when known | test/onboarding/signInName.test.ts; u1011 flows |
| GymIconOfferHost trigger | Settings Your gym "Add to your home screen", gym unlink notice | still works: logo in Settings; still works: gym unlink notice | test/shop/gymIconOffer.test.ts; r77 flow |
| finish.tsx bump | summary, "Update routine?" question, milestones | still works: finish summary and its questions | test/app/session finish tests |
| phoneBoxProps on 8 phone boxes | find-gym, verify membership, JoinQuiet, WelcomePhone, WelcomeScreen, PhoneBackup, CheckInScreen, StaffDoorCard | still works: 10-digit clean-up on paste and autofill | test/components/phoneBox.test.ts; existing mobileInput tests |
| Gym section ready gate | MembershipCard, GymBusyCard, MachineTipCard, OfferCard, BringFriendCard, pull to refresh | still works: pull to refresh links a number the desk added | test/shop/gymSectionReady.test.ts; u966 flow |
| No-gym door one card | Gym added you card (F239), scan QR, type a code, Find my gym | still works: Gym added you card; still works: join with a typed code | test/shop door tests; u1060 flows |
| SIGN_IN.returning removal | welcome phone view, start view lists (QA builds), Google restore | still works: Google sign-in brings workouts back | test/onboarding/welcomeStart.test.ts; u1061 flows |
| join-online.html words | the join web page (Become a member) | still works: join web page WhatsApp step | dashboard join-online words test; journeys join flow |
| panel auth words + Hinglish | owner, desk and trainer sign-in | still works: panel sign-in with WhatsApp | apps/dashboard/test/crm/auth tests |
| appLink.js / worker.js / wrangler | /j/ links in WhatsApp shares, posters, /app, /checkin | still works: link previews in WhatsApp; still works: computer QR page | deploy/panel/appLink.test.mjs, linkPages.test.mjs |
| help article | help library answers about joining | still works: help answer on joining | deploy/panel/helpArticles.test.mjs |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| New member, gym QR, Android | Play page for MettleUp, then sign-in, then "Verify your gym membership to unlock MettleUp Plus" with the name filled | Join and verify with WhatsApp |
| New member, gym QR, iPhone | TestFlight invite, then sign-in, Find your gym (the code is lost on iPhone) | Verify with WhatsApp |
| Returning member with a gym link | the same heading as a new member, name from Google or Apple | Join and verify with WhatsApp |
| Returning member, no gym link | "Welcome back, {first}" (unchanged) | Verify with WhatsApp |
| Member who left on the join screen | Gym tab: only "Join {gym}" card + "Join a different gym" link | resume the join |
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

iPhone heading and lead use the "every MettleUp feature" words (L8). iPhone links go to TestFlight; Android to Play.
`importantForAutofill` is Android only (ignored on iPhone); `textContentType` is iPhone only.
