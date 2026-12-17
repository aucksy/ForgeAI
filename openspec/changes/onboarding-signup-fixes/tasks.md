# Tasks: onboarding-signup-fixes (1a)

Builder: a fresh chat at high effort (Full lane), given only this folder. Work in a fresh worktree of origin/main.
Nothing heavy on the laptop: tests, type checks and builds run in GitHub Actions. Every word quoted here is final.
Paths in section 1 start at apps/mobile/. A test "fails before" means: written first, pushed, red in CI, then the fix.

## 1. Member app (apps/mobile, shared by Android and iPhone)

- [ ] 1.1 apps/mobile: create `src/onboarding/signInName.ts` with zustand store `useSignInName` holding
  `{ first: string | null; last: string | null; full: string | null }`, `setName(parts)`, `clearName()` (memory only).
  In `src/onboarding/components/WelcomeScreen.tsx`: in SignFirst's `onDone` call `useSignInName.getState().setName(d.name)`
  next to `setGoogleName`; initialise `googleName` state from `useSignInName.getState()` (first/last) and `draft.name`
  from `useSignInName.getState().full` when `welcomeDraft.name` is empty. Call `clearName()` inside `clearJoined()` and
  `forgetGymFirst()` in `src/onboarding/gymFirstApi.ts` and where the welcome finishes (`finishOnGymTab` and
  `stepsAfterJoin` success paths). Scenarios: "Google name fills the join screen (new member, Android)", "... (returning
  member with a gym link, iPhone)", "Apple name fills the join screen (iPhone)", "the gym-colour redraw keeps the name".
  Proof: new `test/onboarding/signInName.test.ts` (set, clear) and a WelcomeScreen render test that sets the store,
  unmounts and mounts the screen again (the redraw) and reads "Sita Sharma" in the Name row; fails before.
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
  `GYM_FIRST_WORDS.checking`. In `src/onboarding/gymFirstApi.ts` `signInWithProof`: when the sign-in answers
  `kind: 'error'` or the 20 s cap passes with `useAccount.getState().account == null`, set a new store flag
  `backupNote: true`; the welcome's `finishOnGymTab` (and InviteScreen's found path) shows `PHONE_ACCOUNT_WORDS.backupOff`
  once with `showLaterNote` when the flag is set, then clears it. Keep `PHONE_ACCOUNT_WORDS.saving` in PhoneBackup.tsx.
  Scenarios: "no saving line (owner's case F421)", "saving failed", "still works: Settings backup line". Proof: a test
  of the flag (error answer sets it; success does not) and a VerifyMembership render test with step 'saving' showing
  "Verifying your number…".
- [ ] 1.6 apps/mobile: create `src/components/phoneBox.ts` exporting `phoneBoxProps()` (design D8). Spread it into the
  phone TextInput of: `src/app/find-gym.tsx`, `src/components/settings/PhoneBackup.tsx`,
  `src/onboarding/components/JoinQuiet.tsx`, `src/onboarding/components/WelcomePhone.tsx`,
  `src/onboarding/components/WelcomeScreen.tsx`, `src/shop/CheckInScreen.tsx`, `src/shop/StaffDoorCard.tsx`,
  `src/shop/VerifyMembership.tsx` (remove their own keyboardType/autoComplete/textContentType lines). Add name hints
  (D8) to the name TextInputs of `src/app/import/index.tsx`, `src/components/settings/CloudCard.tsx`,
  `src/onboarding/components/WelcomeScreen.tsx`, `src/onboarding/components/GymFirstJoin.tsx` (first name boxes
  given-name/givenName, last name family-name/familyName, a single full-name box name/name). Scenarios: "Gym tab phone
  box (owner's case F427)", "autofill pastes +91". Proof: new `test/components/phoneBox.test.ts` that reads each of the
  8 files and fails when a `keyboardType="phone-pad"` TextInput does not spread `phoneBoxProps()`; mobileInput test with
  "+91 98765 43210" -> "9876543210".
- [ ] 1.7 apps/mobile: create `src/shop/gymSectionReady.ts` (design D9: begin, ready, allReady, 4,000 ms cap). In
  `src/shop/ShopScreen.tsx` GymShop 'gym' section: call `begin([...5 keys])` on mount; render the row (ActivityIndicator +
  "Loading your gym…", testID gym-section-loading) while not ready, and the section's cards in a View with
  `style={{ opacity: ready ? 1 : 0 }}` and `pointerEvents={ready ? 'auto' : 'none'}`. Call `ready('membership')` in
  `src/shop/MembershipCard.tsx` after the first answer or kept copy (including "hidden" and failed), and the same in
  GymBusyCard ('busy'), MachineTipCard ('tip'), OfferCard ('offer'), BringFriendCard ('friend') (find each file with
  `grep -rl "export function GymBusyCard\|export function MachineTipCard\|export function OfferCard\|export function BringFriendCard" src`).
  Pull to refresh does not call `begin` again. Scenarios: "no card replaces another (owner's case F433)", "slow
  network", "offline with a kept answer", "still works: pull to refresh links a number the desk added". Proof:
  `test/shop/gymSectionReady.test.ts` (all ready; cap at 4,000 ms; ready never goes back to false) and a ShopScreen
  render test where MembershipCard answers late: "Check in" is not visible (opacity 0) before it answers.
- [ ] 1.8 apps/mobile: `src/onboarding/pendingGym.ts`: add `otherGym: 'Join a different gym'` to the words.
  `src/shop/ShopScreen.tsx` JoinGymDoor: when `remembered` is set, render PendingGymCard and a TextLink
  "Join a different gym" (testID gym-door-other-gym); render notice, GymAddedYouCard, JoinGymCard, perks and Recommend
  only when `!remembered || otherOpen` (local state set by that link). Scenarios: "one card (owner's case F437)",
  "a different gym", "signed out or another account", "still works: Gym added you card", "still works: join with a
  typed code". Proof: a ShopScreen door render test per state; fails before (today both cards render).
  Note: GymAddedYouCard stays visible even with a remembered gym (a gym that added her wins): render it above
  PendingGymCard when it has an answer. This is the one exception to "only one card".
- [ ] 1.9 apps/mobile: resume from the remembered card: in the screen behind `/j/<code>?from=door`
  (`src/shop/InviteScreen.tsx`), call `resumeHeld()` on mount (as WelcomeScreen does) so a held join within 24 h and its
  running step come back with the name. Scenario: "carries on from the step left". Proof: InviteScreen test with a
  saved held join (name "Sita Sharma", number) shows the waiting card or the form with both filled.
- [ ] 1.10 apps/mobile: remove `SIGN_IN.returning` from `src/onboarding/phoneSignIn.ts`, its TextLink and the
  `returningOpen` branch in `src/onboarding/components/WelcomeScreen.tsx` (keep the WelcomeGoogle restore for the
  phone view: render it directly where the link was only when `googleShown && !phoneCameBack`), the
  `has('returning')` link, and 'returning' from both lists in `src/onboarding/welcomeStart.ts` (lines with
  `['joinGymMain', 'returning', ...]`). Update tests and flows that tap "Used MettleUp before?" (grep `welcome-returning`
  and the words). Scenarios: "no returning link", "still works: Google sign-in brings workouts back". Proof: welcomeStart
  test lists without 'returning'; CI green.
- [ ] 1.11 apps/mobile: create `src/shop/workoutDone.ts` (zustand `useWorkoutDone`: `count`, `bump()`). In
  `src/app/session/finish.tsx` call `useWorkoutDone.getState().bump()` in an unmount effect when the summary had a saved
  workout (`data != null`). In `src/shop/GymIconOffer.tsx`: remove `setPending(s.link)` on a new joinCode (keep the
  unlink notice); subscribe to `useWorkoutDone` and on a rise set `pending` to `useGymShop.getState().link` when one
  exists. Everything after `pending` stays (canAddGymShortcut, shortcutOffered, the 500 ms wait, the verify prompt hold).
  Scenarios: "no pop-up during sign-up (owner's case F423)", "after the first finished workout", "still works: logo in
  Settings", "still works: gym unlink notice". Proof: `test/shop/gymIconOffer.test.ts`: a new link sets nothing; a bump
  with a link sets pending; fails before.
- [ ] 1.12 apps/mobile: help article: in `deploy/panel/helpArticles.js` the article about joining a gym from the app
  (grep "Join and verify with WhatsApp") gets: "The join screen says "Verify your gym membership to unlock MettleUp
  Plus". Your name from Google or Apple is already filled in." and "If you leave before verifying, the Gym tab keeps your
  gym's card. Tap "Verify with WhatsApp" to carry on." Proof: helpArticles test green.

## 2. iPhone

- [ ] 2.1 apps/mobile: no iPhone-only code. Run the iPhone flows that cover the join screen, WhatsApp step and Gym tab
  (ios.yml, the flows found with `grep -rl "join-quiet\|wa-check\|gym-door" apps/mobile/qa/ios .maestro`), updated for
  the new words. Scenarios: "iPhone heading never says Plus", "Apple name fills the join screen (iPhone)". Proof:
  ios.yml run id green and its pictures read.

## 3. Join web page and panel sign-in (apps/dashboard)

- [ ] 3.1 apps/dashboard: `public/join-online.html`: the English values waChecking, waStillChecking, PROOF_AGAIN and the
  Hindi waChecking get the words of design "Words". Scenario: "join web page lines (English and Hindi)". Proof: a test in
  apps/dashboard/test that reads join-online.html and finds the new lines.
- [ ] 3.2 apps/dashboard: `src/crm/auth/WhatsAppVerify.tsx`, `src/crm/auth/signin.ts` (CHECK_RAN_OUT,
  PHONE_CHECK_WORDS, the line at 514), `src/crm/auth/SignInForms.tsx` (2 lines) and their Hinglish twins in
  `src/crm/lang/hinglish.ts` (keys must match the new English exactly; Hinglish rule in design "Words"). Update the
  dashboard tests that read these lines. Scenario: "panel sign-in lines (English and Hinglish)". Proof: dashboard CI
  green; the hinglish key test finds every new English key.
- [ ] 3.3 apps/dashboard + apps/mobile: new test `apps/mobile/test/onboarding/numberStepWords.test.ts` that reads the
  files of design "Words" and fails if any line about the number uses the old word for checking (regex
  `/\b[Cc]heck(ing|ed)?\b(?! in)/` limited to the keys listed). Scenario: "no old word left". Proof: red before 1.4 and
  3.1-3.2, green after.

## 4. Panel Worker (deploy/panel)

- [ ] 4.1 deploy/panel: `wrangler.jsonc`: `"JOIN_LINK_PLAY": "on"`; add `"IOS_INVITE_URL":
  "https://testflight.apple.com/join/g6kf32E3"` with a comment line "R-1080 F398: iPhone invite link until the App
  Store listing is live; APP_STORE_URL wins when set". `appLink.js` + `worker.js`: Android in-app browsers also get the
  302 to `playForGym(code)` (remove the in-app browser page branch for a known code); iPhone gets a 302 to
  `env.IOS_INVITE_URL` when `APP_STORE_URL` is empty and `IOS_INVITE_URL` is set. Update the R-579 comment block.
  Scenarios: all of gym-join-link. Proof: appLink.test.mjs and linkPages.test.mjs cases per scenario (Android Chrome UA,
  Android WebView UA "; wv)", Google app UA, iPhone UA with and without APP_STORE_URL, WhatsApp bot UA, desktop UA,
  wrong code); fail before.
- [ ] 4.2 deploy/panel: ADMIN_NEWS is not needed (no panel feature change). After landing, the panel deploys through
  its normal deploy gate with the Gate's owner yes (it changes a live Worker setting). Then read the live setting:
  `curl -sI https://app.mettleup.fit/j/<Crispy Curves code> -A "Mozilla/5.0 (Linux; Android 14; Pixel 8)"` shows
  `Location: https://play.google.com/store/apps/details?id=com.mettleup.app&referrer=gym%3D<code>`, and the same with an
  iPhone UA shows the TestFlight link. Scenario: "the live switch is on". Proof: both curl lines pasted in this file.

## 5. Tests and UAT (Full lane)

- [ ] 5.1 .maestro / apps/mobile/qa: one new Android UAT flow `uat-1a-signup` (qa-device "uat" part) on the owner
  phone profile: sign in (QA Google stand-in that returns "Sita Sharma"), assert the Name row "Sita Sharma" AFTER the
  gym look applied (wait for the gym colours), assert the heading words, tap "Join and verify with WhatsApp" and assert
  `wa-check-waiting-open` is NOT visible within the first 2 seconds while `wa-check-opening` is; press Back on the join
  screen and assert the Gym tab shows `gym-door-pending-verify` and `gym-door-other-gym` and not the join card; open the
  Gym tab of a joined QA gym and assert `gym-section-loading` then the membership card and Check in together. Pictures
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
- [ ] 5.5 docs: gap register rows (D:/Brain/Dev-Framework/gap-register.md): SCREEN-REDRAW-LOSES-INPUT (F397) and
  WORDS-RULE-NOT-SCANNED (F405) with this change id, stage, why, fix and proof (the tests of 1.1 and 3.3). Proof: the rows.

## 6. Preview, landing and proof

- [ ] 6.1 .github: push to `preview/onboarding-signup-fixes` (preview.yml builds MettleUp Preview); send him the link
  with this "what to try" list: scan the Crispy Curves QR on Android (Play opens); sign in with Google (name filled);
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
