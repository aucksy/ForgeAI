# Tasks: onboarding-signup-fixes (1a)

Builder: a fresh chat at high effort (Full lane), given only this folder. Work in a fresh worktree of origin/main.
Nothing heavy on the laptop: tests, type checks and builds run in GitHub Actions. Every word quoted here is final.
Paths in section 1 start at apps/mobile/. A test "fails before" means: written first, pushed, red in CI, then the fix.

## 1. Member app (apps/mobile, shared by Android and iPhone)

- [ ] 1.1 apps/mobile: `src/onboarding/components/JoinQuiet.tsx` takes a name that arrives late (design D1): add refs
  `typedFirst`, `typedLast` (set true in each box's `onChangeText`); add `useEffect(() => {...}, [start.first,
  start.last])` that, when `keep` is null, sets `first` to `start.first` if `first` is empty and `!typedFirst.current`,
  and the same for `last`. Do not change `nameOpen` there. QA "late name" mode (design D1b): in
  `src/onboarding/components/SignFirst.tsx`, when `qa` and `process.env.EXPO_PUBLIC_QA_LATE_NAME === '1'`, the stand-in
  marks the account signed in first and calls `onDone` with the name 1,500 ms later. Scenarios: "Google name fills the
  join screen (new member, Android)", "... (returning member with a gym link, iPhone)", "Apple name fills the join
  screen (iPhone)", "the name arrives after the join screen draws", "the member typed first". Proof: a JoinQuiet render
  test that draws with an empty `start`, then re-renders with `start` "Sita" / "Sharma" and reads both in the boxes
  (fails before); a second test that types "Anu" first and keeps "Anu" after the late name.
- [ ] 1.2 apps/mobile: `src/onboarding/plusWords.ts`: add to `PlusWords` and both objects: `verifyTitle`,
  `verifyLeadPre(gym)`, `verifyLeadPost` with the exact words of design D3. In `src/onboarding/components/JoinQuiet.tsx`
  for the not-verified, not-back face: heading = `plus.verifyTitle`; lead = `plus.verifyLeadPre(gym.gymName)` + accent
  `plus.lead` + `plus.verifyLeadPost`. Verified and back faces unchanged. Scenarios: "Android heading (owner's case
  F399)", "iPhone heading never says Plus", "verified face keeps its heading". Proof: `test/onboarding/plusWords.test.ts`
  (both platforms' words) and a JoinQuiet render test per face; update every test and flow that reads "Join {gym}" as
  the not-verified heading (grep `JOIN_QUIET_WORDS.title` and `Join Crispy` / `Join QA` in test/ and qa/ and .maestro/).
- [ ] 1.3 apps/mobile: `src/onboarding/waCheckPhase.ts`: add `'opening'` to `WaCheckPhase`, `OPENING_MS = 4000`, the
  4th argument `openedAt: number | null` to `waCheckPhase` (rule in design D4), and `WA_CHECK_WORDS.opening = 'Opening
  WhatsApp…'`. `src/onboarding/components/WaCheckWaiting.tsx`: `useWaCheckPhase(active, problem, openedAt)` with one
  timer to openedAt + 4000; draw 'opening' as an ActivityIndicator row with `WA_CHECK_WORDS.opening`
  (testID wa-check-opening) and the GhostButton "Start again". Add `openedAt` to the gymFirst store (set in
  `startChecked` right before `openWhatsApp(r.start)` and in `openWhatsApp` callers' button taps; reset by every START
  reset) and pass it from `src/shop/VerifyMembership.tsx`; give `src/app/find-gym.tsx`,
  `src/components/settings/PhoneBackup.tsx` and `src/onboarding/components/WelcomePhone.tsx` their own `openedAt`
  state set where each calls its own `openWhatsApp` and pass it. Scenarios: "no send view before WhatsApp opens
  (owner's case F422)", "WhatsApp did not open", "back without sending", "save failed keeps the send view", "still works:
  WhatsApp step on every screen". Proof: `test/onboarding/waCheckPhase.test.ts` cases (opening at 0 and 3,999 ms; send at
  4,000 ms; checking after back; send with a problem; send with openedAt null); fails before.
- [ ] 1.4 apps/mobile: words of design "Words" for `src/onboarding/gymFirst.ts` (checking, verifyWaitingBody,
  verifyError) and `src/onboarding/waCheckPhase.ts` (checkingTitle, stillChecking). Update every test and flow that
  reads the old lines (grep the old key values in test/, qa/ and .maestro/ BEFORE editing; the words guard blocks
  writing the old word, so search by key name and by "our number…"). Scenario: "app waiting lines". Proof: CI green
  with the updated tests.
- [ ] 1.5 apps/mobile: `src/shop/VerifyMembership.tsx` line with `busyLine={step === 'saving' ? ...}`: use
  `GYM_FIRST_WORDS.checking` for 'saving' too. `src/onboarding/components/WelcomePhone.tsx` 'saving' step text: use
  `GYM_FIRST_WORDS.checking`. In `src/onboarding/gymFirstApi.ts` `signInWithProof`: when the sign-in promise itself
  resolves with `kind: 'error'` (also when that happens after the 20 s cap), set a new store flag `backupNote: true`;
  passing the cap alone never sets it (design D6, review B1). The welcome's `finishOnGymTab` (and InviteScreen's found
  path) shows `PHONE_ACCOUNT_WORDS.backupOff` once with `showLaterNote` when the flag is set, then clears it. Keep
  `PHONE_ACCOUNT_WORDS.saving` in PhoneBackup.tsx. Scenarios: "no saving line (owner's case F421)", "saving failed",
  "slow sign-in that ends well shows no note", "still works: Settings backup line". Proof: tests of the flag (error
  answer sets it; success after 25 s does not) and a VerifyMembership render test with step 'saving' showing
  "Verifying your number…".
- [ ] 1.6 apps/mobile: create `src/components/phoneBox.ts` exporting `phoneBoxProps()` (design D8). Spread it into the
  phone TextInput of: `src/app/find-gym.tsx`, `src/components/settings/PhoneBackup.tsx`,
  `src/components/settings/ProfileCard.tsx` (line 634), `src/onboarding/components/JoinQuiet.tsx`,
  `src/onboarding/components/WelcomePhone.tsx`, `src/onboarding/components/WelcomeScreen.tsx`,
  `src/shop/CheckInScreen.tsx`, `src/shop/StaffDoorCard.tsx`, `src/shop/VerifyMembership.tsx` (remove their own
  keyboardType/autoComplete/textContentType lines). Add name hints (D8) to the name TextInputs of `src/app/import/index.tsx`,
  `src/components/settings/CloudCard.tsx`, `src/onboarding/components/WelcomeScreen.tsx`,
  `src/onboarding/components/GymFirstJoin.tsx`, `src/onboarding/components/JoinQuiet.tsx`, `src/app/edit-profile.tsx`
  (line 374), `src/shop/InviteScreen.tsx` (line 393), `src/app/find-gym.tsx` (line 338),
  `src/onboarding/components/WelcomePhone.tsx` (line 396) (first name given-name/givenName, last name
  family-name/familyName, a single full-name box name/name). Scenarios: "Gym tab phone box (owner's case F427)",
  "autofill pastes +91". Proof: new `test/components/phoneBox.test.ts` that walks every .tsx under src/ and fails when a
  TextInput with `phone-pad` does not spread `phoneBoxProps()`, or a TextInput whose placeholder or label names a first,
  last or full name has no `autoComplete`; mobileInput test with "+91 98765 43210" -> "9876543210".
- [ ] 1.7 apps/mobile: create `src/shop/gymSectionReady.tsx` (design D9: `GymReadyGate`, `useReportReady`, 8 keys,
  4,000 ms cap, state inside the gate). In `src/shop/ShopScreen.tsx` GymShop 'gym' section: wrap the section's parts in
  `<GymReadyGate key={link.joinCode}>`; the gate draws the row (ActivityIndicator + "Loading your gym…", testID
  gym-section-loading) and hides its children (opacity 0, pointerEvents none, accessibilityElementsHidden,
  importantForAccessibility "no-hide-descendants") until ready. Call `useReportReady(key)` in `src/shop/MembershipCard.tsx`
  ('membership', after the first answer or kept copy, including "hidden" and failed), GymBusyCard ('busy'),
  MachineTipCard ('tip'), OfferCard ('offer'), BringFriendCard ('friend') (find each file with
  `grep -rl "export function GymBusyCard\|export function MachineTipCard\|export function OfferCard\|export function BringFriendCard" src`),
  the opening-hours row ('hours', ShopScreen.tsx:219), "Message your gym" ('message') and the Diet plan row ('diet',
  ShopScreen.tsx:330-364). A part whose server switch is off or that has no read calls it on its first draw. Pull to
  refresh does not reset the gate. Scenarios: "no card replaces another (owner's case F433)", "Shop part opens first",
  "slow network", "offline with a kept answer", "switched-off cards", "still works: pull to refresh links a number the
  desk added". Proof: `test/shop/gymSectionReady.test.tsx` (all ready; cap at 4,000 ms after the gate draws; a new gate
  starts fresh; outside a gate the hook does nothing) and a ShopScreen render test where MembershipCard answers late:
  "Check in" is not visible (opacity 0) before it answers.
- [ ] 1.8 apps/mobile: `src/onboarding/pendingGym.ts`: add `otherGym: 'Join a different gym'` to the words.
  `src/shop/ShopScreen.tsx` JoinGymDoor: when `remembered` is set, render PendingGymCard and a TextLink
  "Join a different gym" (testID gym-door-other-gym); render notice, GymAddedYouCard, JoinGymCard, perks and Recommend
  only when `!remembered || otherOpen` (local state set by that link). Scenarios: "one card (owner's case F437)",
  "a different gym", "signed out or another account", "still works: Gym added you card", "still works: join with a
  typed code". Proof: a ShopScreen door render test per state; fails before (today both cards render).
  Note: GymAddedYouCard stays visible even with a remembered gym (a gym that added her wins): render it above
  PendingGymCard when it has an answer. This is the one exception to "only one card".
- [ ] 1.9 apps/mobile: the remembered card keeps the name (design D10, review A2). `src/onboarding/pendingGym.ts`:
  `PendingGym` gets optional `first?: string` and `last?: string` (trimmed, at most 40 characters each; `parsePendingGym`
  reads them defensively); `savePendingGym` takes them. `src/onboarding/joinVerified.ts` `laterPlan` passes the join
  screen's `first`/`last` into `pending`; the Back path that saves the pending gym does the same. In
  `src/shop/InviteScreen.tsx` with `from=door`, JoinQuiet's `start` = the account's name when it has one, else the
  pending gym's `first`/`last`. The number is never saved. Scenarios: "carries on from the step left" (the join screen
  opens with the name filled, the number box empty), "the name is never lost after Verify later". Proof: pendingGym test
  (save and read with a name; old saved value without a name still reads) and an InviteScreen test with a saved pending
  gym "Sita Sharma" that shows both names.
- [ ] 1.10 apps/mobile: remove `SIGN_IN.returning` from `src/onboarding/phoneSignIn.ts`, its TextLink and the
  `returningOpen` branch in `src/onboarding/components/WelcomeScreen.tsx` (keep the WelcomeGoogle restore for the
  phone view: render it directly where the link was only when `googleShown && !phoneCameBack`), the
  `has('returning')` link, and 'returning' from both lists in `src/onboarding/welcomeStart.ts` (lines with
  `['joinGymMain', 'returning', ...]`). Update tests and flows that tap "Used MettleUp before?" (grep `welcome-returning`
  and the words). Scenarios: "no returning link", "still works: Google sign-in brings workouts back". Proof: welcomeStart
  test lists without 'returning'; CI green.
- [ ] 1.11 apps/mobile: create `src/shop/workoutDone.ts` (design D7: zustand `useWorkoutDone` with `count` and `bump()`,
  and `lastFinishedAt()`). In `src/app/session/finish.tsx` call `useWorkoutDone.getState().bump()` in an unmount effect
  when the summary had a saved workout (`data != null`). In `src/shop/GymIconOffer.tsx`: remove `setPending(s.link)` on a
  new joinCode (keep the unlink notice); save meta `gym_icon_link_seen:<CODE>` the first time a link is seen; look again
  on app-to-front (AppState 'active'), on a `count` rise and on a link change; set `pending` to the link when
  `lastFinishedAt() > linkSeen`. Everything after `pending` stays (canAddGymShortcut, shortcutOffered, the 500 ms wait,
  the verify prompt hold). Scenarios: "no pop-up during sign-up (owner's case F423)", "after the first finished
  workout", "a watch workout", "still works: logo in Settings", "still works: gym unlink notice". Proof:
  `test/shop/gymIconOffer.test.ts`: a new link sets nothing; a workout ended after the link sets pending; a workout
  ended before the link does not; fails before.
- [ ] 1.12 apps/mobile: help article: in `deploy/panel/helpArticles.js` the article about joining a gym from the app
  (grep "Join and verify with WhatsApp") gets: "The join screen asks you to verify your gym membership. If Google or
  Apple shared your name, it is filled in." and "If you leave before verifying, the Gym tab keeps your gym's card. Tap
  "Verify with WhatsApp" to carry on." (no tier name: iPhone members read help too, lock L8). Proof: helpArticles test
  green.

## 2. iPhone

- [ ] 2.1 apps/mobile: no iPhone-only code. Run the iPhone flows that cover the join screen, WhatsApp step and Gym tab
  (ios.yml, the flows found with `grep -rl "join-quiet\|wa-check\|gym-door" apps/mobile/qa/ios .maestro`), updated for
  the new words. Scenarios: "iPhone heading never says Plus", "Apple name fills the join screen (iPhone)". Proof:
  ios.yml run id green and its pictures read.
- [ ] 2.2 iPhone QR path (owner decision 17 Dec 2026): in the same ios.yml run, the flow for an iPhone install with
  the gym code lost (R-1060 D15: sign-in, setup steps, "Find your gym", "Type a gym code" with the Crispy Curves code,
  then "Verify your gym membership" with the name filled). The "Scan the gym's QR again" leg depends on F396 (an
  installed iPhone app opened by a gym link may show the plain sign-in screen): when F396 is not fixed on main, write
  "2.2 QR leg waits for F396" under "Open from build" and run only the "Type a gym code" leg. Scenario: "iPhone member
  finds the gym after install". Proof: run id and pictures read.

## 3. Join web page and panel sign-in (apps/dashboard)

- [ ] 3.1 apps/dashboard: `public/join-online.html`: the English values waChecking, waStillChecking, PROOF_AGAIN,
  verifyWhy (lines 170 and 372), V_OFF (392) and the Hindi waChecking, verifyWhy (483), V_OFF (503) get the words of
  design "Words". Scenario: "join web page lines (English and Hindi)". Proof: the scan test of 3.3.
- [ ] 3.2 apps/dashboard: `src/crm/auth/WhatsAppVerify.tsx` (lines 58, 60, 62, 63, 108, 215, 235, step 3),
  `src/crm/auth/signin.ts` (CHECK_RAN_OUT, PHONE_CHECK_WORDS, the line at 514), `src/crm/auth/SignInForms.tsx` (2 lines),
  `src/crm/auth/ForgotPin.tsx` (270), `src/crm/auth/changeNumber.ts` (21, 28), their Hinglish twins in
  `src/crm/lang/hinglish.ts` (keys = new English exactly; value rule in design "Words"), `deploy/panel/helpArticles.js`
  (237), `docs/legal/privacy.body.html` (183, 188) and `docs/legal/privacy-hi.body.html` (the two matching rows). Update
  the dashboard unit tests and the e2e specs listed in design "Words" in the same commit. Scenario: "panel sign-in lines
  (English and Hinglish)". Proof: dashboard CI green; the hinglish key test finds every new English key; the e2e specs
  run green in their next cloud run.
- [ ] 3.3 apps/dashboard + apps/mobile: new test `apps/mobile/test/onboarding/numberStepWords.test.ts` that reads WHOLE
  files (not listed keys): apps/mobile src/onboarding/*.ts, src/onboarding/components/*.tsx, src/shop/VerifyMembership.tsx,
  src/app/find-gym.tsx, src/components/settings/PhoneBackup.tsx, apps/dashboard/public/join-online.html,
  apps/dashboard/src/crm/auth/*.ts(x), and fails on any string literal that matches
  `/\b[Cc]heck(s|ing|ed)?\b(?! ?in)/` AND contains "number", "WhatsApp", "message" or "code" (check-in lines pass). Any
  hit not in design "Words" is fixed with "verify" in the same commit. Scenario: "no old word left". Proof: red before
  1.4 and 3.1-3.2, green after.
- [ ] 3.4 Privacy notice (TestFlight, owner decision 17 Dec 2026; review P3 again applies). The Apple row of the table
  "who else gets your data", in BOTH `apps/dashboard/public/privacy.html:198` and `docs/legal/privacy.body.html:185`
  (same words in both). "What for" cell: after "…made on iPhone for us" add ". Gives you the iPhone test version of
  MettleUp through Apple's TestFlight app, and sends us any crash reports or feedback you choose to share". "What
  data" cell: after "…the purchase code of a MettleUp Plus purchase" add "; through TestFlight: the crash reports your
  iPhone shares with app makers, and any feedback (text and screenshots) you choose to send, with your iPhone model
  and iOS version. TestFlight does not give us your name or email when you install from our public test link". Words
  passed member-words (Gemini, 17 Dec 2026). The Hindi notice `docs/legal/privacy-hi.body.html:185` (Apple row) gets
  the same two facts in Hindi, in the style of that row. The notice's "last changed" date becomes the panel deploy
  day. Proof: a linkPages or privacy test that finds "TestFlight" in both English files and the Hindi file.

## 4. Panel Worker (deploy/panel)

- [ ] 4.0 Gate (before 4.1 lands; critic SERIOUS): in Play Console (simpleapps108 Chrome window) read the PRODUCTION
  track of com.mettleup.app: status and version. Write both here with the date. Continue to 4.1 only when the status
  is "Available on Google Play" and the version is 0.83.0 or newer. Otherwise leave `JOIN_LINK_PLAY` "off", write
  "4.1 waits: <status, version>" under "Open from build" and continue with section 5 (the rest of the change ships).
- [ ] 4.1 deploy/panel: `wrangler.jsonc`: `"JOIN_LINK_PLAY": "on"`, with the comment line "R-1080 F398: Android Chrome
  QR scans go to Play; production 0.83.0+ read on <date> (task 4.0)". `appLink.js`: no change to the in-app browser
  branch (WhatsApp, Instagram and other in-app browsers keep the page with its Play button). iPhone (design D12, owner
  decision 17 Dec 2026): add `iphoneTestUrl(env)` and `iphoneTarget(env)` exactly as D12 says; `joinRedirect` and
  `handleAppLink` use `iphoneTarget` for 'ios'; `appBoot` unchanged. `wrangler.jsonc`: `"IPHONE_TEST_URL": ""` with the
  comment line "R-1080 F398: iPhone QR scans go to the TestFlight public link; set only by task 4.3". Update the R-579
  comment block (iPhone line) and `appLink.test.mjs:256-259` (the pinned "off" becomes the new rule). Scenarios: all of
  gym-join-link. Proof: appLink.test.mjs and linkPages.test.mjs cases per scenario (Android Chrome UA, Android WebView
  UA "; wv)", Google app UA, iPhone Safari UA and iPhone Instagram UA with IPHONE_TEST_URL empty, set, and set to
  "https://example.com/join/x" (ignored), iPhone with both APP_STORE_URL and IPHONE_TEST_URL (App Store wins), /app on
  iPhone, WhatsApp bot UA, desktop UA, wrong code); fail before where behaviour changes.
- [ ] 4.2 deploy/panel: ADMIN_NEWS is not needed (no panel feature change). After landing, the panel deploys through
  its normal deploy gate with the Gate's owner yes (it changes a live Worker setting). Then read the live setting:
  `curl -sI https://app.mettleup.fit/j/<Crispy Curves code> -A "Mozilla/5.0 (Linux; Android 14; Pixel 8)"` shows
  `Location: https://play.google.com/store/apps/details?id=com.mettleup.app&referrer=gym%3D<code>`, and the same with an
  iPhone UA shows status 200 (the page, while IPHONE_TEST_URL is still ""). Scenario: "the live switch is on". Proof:
  both curl lines pasted in this file.
- [ ] 4.3 Gate for the iPhone link (after his "release" puts an iPhone build with this change, and with the F396 fix,
  on TestFlight; rule 10: never without it). `scripts/ci/asc_beta.py`: (a) in `--read-only` mode also print the group's
  `publicLinkEnabled`, `publicLinkLimit` and `publicLink` (GET /v1/betaGroups/<id>); (b) new option `--link-limit N`
  that PATCHes `publicLinkLimit` to N (with `publicLinkLimitEnabled` true) and reads it back. Run it in the cloud job
  `.github/workflows/ios-beta-review.yml` (workflow_dispatch with read-only), never on this laptop. Continue only when
  the build's Beta App Review state is APPROVED, the public link is on and is https://testflight.apple.com/join/g6kf32E3.
  Tester limit: his answer to owner question 1 (A: run `--link-limit 1000` once; B: leave 5 and write "iPhone link
  limited to 5" under "Open from build"). Then set `"IPHONE_TEST_URL": "https://testflight.apple.com/join/g6kf32E3"`
  in wrangler.jsonc with the comment "approved build <version> read on <date> (task 4.3)" and deploy the panel through
  its normal gate. If any read fails: leave "", write "4.3 waits: <what was read>" and stop this task (no decision).
  Scenarios: "iPhone before the test build is approved", "the TestFlight link has room". Proof: the run id and the
  printed state pasted here.
- [ ] 4.4 After 4.3: `curl -sI https://app.mettleup.fit/j/<Crispy Curves code> -A "Mozilla/5.0 (iPhone; CPU iPhone OS
  18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"` shows
  `Location: https://testflight.apple.com/join/g6kf32E3`; the same for `/app`. Scenario: "iPhone goes to the TestFlight
  link". Proof: both curl lines pasted here.

## 5. Tests and UAT (Full lane)

- [ ] 5.1 .maestro / apps/mobile/qa: one new Android UAT flow `uat-1a-signup` (qa-device "uat" part) on the owner
  phone profile: sign in (QA Google stand-in that returns "Sita Sharma", with EXPO_PUBLIC_QA_LATE_NAME=1 so the name comes 1.5 s after
  the account, like the real Google sign-in), assert the Name row "Sita Sharma" within 5 s, assert the heading words, tap "Join and verify with WhatsApp" and assert
  `wa-check-waiting-open` is NOT visible within the first 2 seconds while `wa-check-opening` is; press Back on the join
  screen and assert the Gym tab shows `gym-door-pending-verify` and `gym-door-other-gym` and not the join card; open the
  Gym tab of a joined QA gym and assert `gym-section-loading` then the membership card and Check in together; on the
  restore screen tap its phone button and assert the phone sign-in opens (old phone-number accounts). Pictures
  at each step. Proof: run id and pictures read.
- [ ] 5.2 Regression: re-run the flows named in the impact map (u658, find-gym, u1011, u1059, u1060, u1061, u966, r77,
  journeys join flow) on Android and their iPhone twins. Proof: run ids green.
- [ ] 5.3 Every UAT type (Full): app killed on the join screen and reopened (scenario "the app is killed on the join
  screen"); offline on the Gym tab (scenario "offline with a kept answer"); install over 0.85.0 with a remembered gym
  saved (the card still shows); a Monday and the 1st of a month are not relevant (no dates) and are skipped with that
  reason. Proof: run ids and pictures.
- [ ] 5.4 Fresh-eyes review (fresh-eyes-screens helper, role member, moment "first two minutes after scanning the gym
  QR"): pictures of the join screen (Android, iPhone), opening WhatsApp, the Gym tab door with a remembered gym, the Gym
  section loading and loaded, with 0.85.0 pictures as "before". Fix every real finding. Proof: the report and fix commits.
- [ ] 5.5 docs: gap register rows (D:/Brain/Dev-Framework/gap-register.md): LATE-DATA-IGNORED (F397: a screen reads
  data once and the data arrives later; the test stand-in delivered it at once) and WORDS-RULE-NOT-SCANNED (F405) with
  this change id, stage, why, fix and proof (the tests of 1.1 and 3.3). Proof: the rows.

## 6. Preview, landing and proof

- [ ] 6.1 .github: push to `preview/onboarding-signup-fixes` (preview.yml builds MettleUp Preview); send him the link
  with this "what to try" list: scan the Crispy Curves QR on Android with the camera (Play opens; only after task 4.0 passed); sign in with Google (name filled);
  read the heading; tap "Join and verify with WhatsApp" (no "Open WhatsApp" flash); press Back on the join screen (one
  card on the Gym tab); finish one workout (logo offer after the summary); open the Gym tab (one loading line). Fix his
  finds on that branch. After his "looks good", a NEW commit writes `Preview yes: "<his words>" (<date time>)` here.
- [ ] 6.2 .github: push that new commit to `land/onboarding-signup-fixes`; read the robot result (CI, phones). Proof: run
  ids and the "landed" line.
- [ ] 6.3 docs: system map: add or update rows in `docs/system-map/features.json` for the join screen (F399 words), the
  WhatsApp opening state, the Gym tab door one-card rule, the Gym section loading gate, the logo offer trigger and the
  /j/ link rule (each row's `wi` = its F number, `sources` = ["openspec/changes/onboarding-signup-fixes"]). Proof: a
  python one-liner counts one row per F number.
- [ ] 6.4 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes verify.md, one row per
  scenario title, with proof and PASS. Proof: verify.md.

## Open from build
