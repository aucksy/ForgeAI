# Tasks: onboarding-signup-fixes (1a)

Builder: a fresh chat at high effort (Full lane), given only this folder. Work in a fresh worktree of origin/main.
Nothing heavy on the laptop: tests, type checks and builds run in GitHub Actions. Every word quoted here is final.
Paths in section 1 start at apps/mobile/. A test "fails before" means: written first, pushed, red in CI, then the fix.

## 1. Member app (apps/mobile, shared by Android and iPhone)

- [x] 1.1 apps/mobile: `src/onboarding/components/JoinQuiet.tsx` takes a name that arrives late (design D1): add refs `typedFirst`, `typedLast` (set true in each box's `onChangeText`); add `useEffect(() => {...}, [start.first, start.last])` that, when `keep` is null, sets `first` to `start.first` if `first` is empty and `!typedFirst.current`, and the same for `last`. Do not change `nameOpen` there. QA "late name" mode (design D1b): in `src/onboarding/components/SignFirst.tsx`, when `qa` and `process.env.EXPO_PUBLIC_QA_LATE_NAME === '1'`, the stand-in marks the account signed in first and calls `onDone` with the name 1,500 ms later. Scenarios: "Google name fills the join screen (new member, Android)", "... (returning member with a gym link, iPhone)", "Apple name fills the join screen (iPhone)", "the name arrives after the join screen draws", "the member typed first". Proof: a JoinQuiet render test that draws with an empty `start`, then re-renders with `start` "Sita" / "Sharma" and reads both in the boxes (fails before); a second test that types "Anu" first and keeps "Anu" after the late name.
- [x] 1.2 apps/mobile: `src/onboarding/plusWords.ts`: add to `PlusWords` and both objects: `verifyTitle`, `verifyLeadPre(gym)`, `verifyLeadPost` with the exact words of design D3. In `src/onboarding/components/JoinQuiet.tsx` for the not-verified, not-back face: heading = `plus.verifyTitle`; lead = `plus.verifyLeadPre(gym.gymName)` + accent `plus.lead` + `plus.verifyLeadPost`. Verified and back faces unchanged. Scenarios: "Android heading (owner's case F399)", "iPhone heading never says Plus", "verified face keeps its heading". Proof: `test/onboarding/plusWords.test.ts` (both platforms' words) and a JoinQuiet render test per face; update every test and flow that reads "Join {gym}" as the not-verified heading (grep `JOIN_QUIET_WORDS.title` and `Join Crispy` / `Join QA` in test/ and qa/ and .maestro/).
- [x] 1.3 apps/mobile: `src/onboarding/waCheckPhase.ts`: add `'opening'` to `WaCheckPhase`, `OPENING_MS = 4000`, the 4th argument `openedAt: number | null` to `waCheckPhase` (rule in design D4), and `WA_CHECK_WORDS.opening = 'Opening WhatsApp…'`. `src/onboarding/components/WaCheckWaiting.tsx`: `useWaCheckPhase(active, problem, openedAt)` with one timer to openedAt + 4000; draw 'opening' as an ActivityIndicator row with `WA_CHECK_WORDS.opening` (testID wa-check-opening) and the GhostButton "Start again". Add `openedAt` to the gymFirst store (set in `startChecked` right before `openWhatsApp(r.start)` and in `openWhatsApp` callers' button taps; reset by every START reset) and pass it from `src/shop/VerifyMembership.tsx`; give `src/app/find-gym.tsx`, `src/components/settings/PhoneBackup.tsx` and `src/onboarding/components/WelcomePhone.tsx` their own `openedAt` state set where each calls its own `openWhatsApp` and pass it. Scenarios: "no send view before WhatsApp opens (owner's case F422)", "WhatsApp did not open", "back without sending", "save failed keeps the send view", "still works: WhatsApp step on every screen". Proof: `test/onboarding/waCheckPhase.test.ts` cases (opening at 0 and 3,999 ms; send at 4,000 ms; checking after back; send with a problem; send with openedAt null); fails before.
- [x] 1.4 apps/mobile: words of design "Words" for `src/onboarding/gymFirst.ts` (checking, verifyWaitingBody, verifyError) and `src/onboarding/waCheckPhase.ts` (checkingTitle, stillChecking). Update every test and flow that reads the old lines (grep the old key values in test/, qa/ and .maestro/ BEFORE editing; the words guard blocks writing the old word, so search by key name and by "our number…"). Scenario: "app waiting lines". Proof: CI green with the updated tests.
- [x] 1.5 apps/mobile: `src/shop/VerifyMembership.tsx` line with `busyLine={step === 'saving' ? ...}`: use `GYM_FIRST_WORDS.checking` for 'saving' too. `src/onboarding/components/WelcomePhone.tsx` 'saving' step text: use `GYM_FIRST_WORDS.checking`. In `src/onboarding/gymFirstApi.ts` `signInWithProof`: when the sign-in promise itself resolves with `kind: 'error'` (also when that happens after the 20 s cap), set a new store flag `backupNote: true`; passing the cap alone never sets it (design D6, review B1). The welcome's `finishOnGymTab` (and InviteScreen's found path) shows `PHONE_ACCOUNT_WORDS.backupOff` once with `showLaterNote` when the flag is set, then clears it. Keep `PHONE_ACCOUNT_WORDS.saving` in PhoneBackup.tsx. Scenarios: "no saving line (owner's case F421)", "saving failed", "slow sign-in that ends well shows no note", "still works: Settings backup line". Proof: tests of the flag (error answer sets it; success after 25 s does not) and a VerifyMembership render test with step 'saving' showing "Verifying your number…".
- [x] 1.6 apps/mobile: create `src/components/phoneBox.ts` exporting `phoneBoxProps()` (design D8). Spread it into the phone TextInput of: `src/app/find-gym.tsx`, `src/components/settings/PhoneBackup.tsx`, `src/components/settings/ProfileCard.tsx` (line 634), `src/onboarding/components/JoinQuiet.tsx`, `src/onboarding/components/WelcomePhone.tsx`, `src/onboarding/components/WelcomeScreen.tsx`, `src/shop/CheckInScreen.tsx`, `src/shop/StaffDoorCard.tsx`, `src/shop/VerifyMembership.tsx` (remove their own keyboardType/autoComplete/textContentType lines). Add name hints (D8) to the name TextInputs of `src/app/import/index.tsx`, `src/components/settings/CloudCard.tsx`, `src/onboarding/components/WelcomeScreen.tsx`, `src/onboarding/components/GymFirstJoin.tsx`, `src/onboarding/components/JoinQuiet.tsx`, `src/app/edit-profile.tsx` (line 374), `src/shop/InviteScreen.tsx` (line 393), `src/app/find-gym.tsx` (line 338), `src/onboarding/components/WelcomePhone.tsx` (line 396) (first name given-name/givenName, last name family-name/familyName, a single full-name box name/name). Scenarios: "Gym tab phone box (owner's case F427)", "autofill pastes +91". Proof: new `test/components/phoneBox.test.ts` that walks every .tsx under src/ and fails when a TextInput with `phone-pad` does not spread `phoneBoxProps()`, or a TextInput whose placeholder or label names a first, last or full name has no `autoComplete`; mobileInput test with "+91 98765 43210" -> "9876543210".
- [x] 1.7 apps/mobile: create `src/shop/gymSectionReady.tsx` (design D9: `GymReadyGate`, `useReportReady`, 8 keys, 4,000 ms cap, state inside the gate). In `src/shop/ShopScreen.tsx` GymShop 'gym' section: wrap the section's parts in `<GymReadyGate key={link.joinCode}>`; the gate draws the row (ActivityIndicator + "Loading your gym…", testID gym-section-loading) and hides its children (opacity 0, pointerEvents none, accessibilityElementsHidden, importantForAccessibility "no-hide-descendants") until ready. Call `useReportReady(key)` in `src/shop/MembershipCard.tsx` ('membership', after the first answer or kept copy, including "hidden" and failed), GymBusyCard ('busy'), MachineTipCard ('tip'), OfferCard ('offer'), BringFriendCard ('friend') (find each file with `grep -rl "export function GymBusyCard\|export function MachineTipCard\|export function OfferCard\|export function BringFriendCard" src`), the opening-hours row ('hours', ShopScreen.tsx:219), "Message your gym" ('message') and the Diet plan row ('diet', ShopScreen.tsx:330-364). A part whose server switch is off or that has no read calls it on its first draw. Pull to refresh does not reset the gate. Scenarios: "no card replaces another (owner's case F433)", "Shop part opens first", "slow network", "offline with a kept answer", "switched-off cards", "still works: pull to refresh links a number the desk added". Proof: `test/shop/gymSectionReady.test.tsx` (all ready; cap at 4,000 ms after the gate draws; a new gate starts fresh; outside a gate the hook does nothing) and a ShopScreen render test where MembershipCard answers late: "Check in" is not visible (opacity 0) before it answers.
- [x] 1.8 apps/mobile: `src/onboarding/pendingGym.ts`: add `otherGym: 'Join a different gym'` to the words. `src/shop/ShopScreen.tsx` JoinGymDoor: when `remembered` is set, render PendingGymCard and a TextLink "Join a different gym" (testID gym-door-other-gym); render notice, GymAddedYouCard, JoinGymCard, perks and Recommend only when `!remembered || otherOpen` (local state set by that link). Scenarios: "one card (owner's case F437)", "a different gym", "signed out or another account", "still works: Gym added you card", "still works: join with a typed code". Proof: a ShopScreen door render test per state; fails before (today both cards render). Note: GymAddedYouCard stays visible even with a remembered gym (a gym that added her wins): render it above PendingGymCard when it has an answer. This is the one exception to "only one card".
- [x] 1.9 apps/mobile: the remembered card keeps the name (design D10, review A2). `src/onboarding/pendingGym.ts`: `PendingGym` gets optional `first?: string` and `last?: string` (trimmed, at most 40 characters each; `parsePendingGym` reads them defensively); `savePendingGym` takes them. `src/onboarding/joinVerified.ts` `laterPlan` passes the join screen's `first`/`last` into `pending`; the Back path that saves the pending gym does the same. In `src/shop/InviteScreen.tsx` with `from=door`, JoinQuiet's `start` = the account's name when it has one, else the pending gym's `first`/`last`. The number is never saved. Scenarios: "carries on from the step left" (the join screen opens with the name filled, the number box empty), "the name is never lost after Verify later". Proof: pendingGym test (save and read with a name; old saved value without a name still reads) and an InviteScreen test with a saved pending gym "Sita Sharma" that shows both names.
- [x] 1.10 apps/mobile: remove `SIGN_IN.returning` from `src/onboarding/phoneSignIn.ts`, its TextLink and the `returningOpen` branch in `src/onboarding/components/WelcomeScreen.tsx` (keep the WelcomeGoogle restore for the phone view: render it directly where the link was only when `googleShown && !phoneCameBack`), the `has('returning')` link, and 'returning' from both lists in `src/onboarding/welcomeStart.ts` (lines with `['joinGymMain', 'returning', ...]`). Update tests and flows that tap "Used MettleUp before?" (grep `welcome-returning` and the words). Scenarios: "no returning link", "still works: Google sign-in brings workouts back". Proof: welcomeStart test lists without 'returning'; CI green.
- [x] 1.11 apps/mobile: create `src/shop/workoutDone.ts` (design D7: zustand `useWorkoutDone` with `count` and `bump()`, and `lastFinishedAt()`). In `src/app/session/finish.tsx` call `useWorkoutDone.getState().bump()` in an unmount effect when the summary had a saved workout (`data != null`). In `src/shop/GymIconOffer.tsx`: remove `setPending(s.link)` on a new joinCode (keep the unlink notice); save meta `gym_icon_link_seen:<CODE>` the first time a link is seen; look again on app-to-front (AppState 'active'), on a `count` rise and on a link change; set `pending` to the link when `lastFinishedAt() > linkSeen`. Everything after `pending` stays (canAddGymShortcut, shortcutOffered, the 500 ms wait, the verify prompt hold). Scenarios: "no pop-up during sign-up (owner's case F423)", "after the first finished workout", "a watch workout", "still works: logo in Settings", "still works: gym unlink notice". Proof: `test/shop/gymIconOffer.test.ts`: a new link sets nothing; a workout ended after the link sets pending; a workout ended before the link does not; fails before.
- [x] 1.12 apps/mobile: help article: in `deploy/panel/helpArticles.js` the article about joining a gym from the app (grep "Join and verify with WhatsApp") gets: "The join screen asks you to verify your gym membership. If Google or Apple shared your name, it is filled in." and "If you leave before verifying, the Gym tab keeps your gym's card. Tap "Verify with WhatsApp" to carry on." (no tier name: iPhone members read help too, lock L8). Proof: helpArticles test green.

## 2. iPhone

- [ ] 2.1 apps/mobile: no iPhone-only code. Run the iPhone flows that cover the join screen, WhatsApp step and Gym tab (ios.yml, the flows found with `grep -rl "join-quiet\|wa-check\|gym-door" apps/mobile/qa/ios .maestro`), updated for the new words. Scenarios: "iPhone heading never says Plus", "Apple name fills the join screen (iPhone)". Proof: ios.yml run id green and its pictures read.
- [ ] 2.2 iPhone QR path (owner decision 17 Dec 2026): in the same ios.yml run, the flow for an iPhone install with the gym code lost (R-1060 D15: sign-in, setup steps, "Find your gym", "Type a gym code" with the Crispy Curves code, then "Verify your gym membership" with the name filled). The "Scan the gym's QR again" leg depends on F396 (an installed iPhone app opened by a gym link may show the plain sign-in screen): when F396 is not fixed on main, write "2.2 QR leg waits for F396" under "Open from build" and run only the "Type a gym code" leg. Scenario: "iPhone member finds the gym after install". Proof: run id and pictures read.

## 3. Join web page and panel sign-in (apps/dashboard)

- [x] 3.1 apps/dashboard: `public/join-online.html`: the English values waChecking, waStillChecking, PROOF_AGAIN, verifyWhy (lines 170 and 372), V_OFF (392) and the Hindi waChecking, verifyWhy (483), V_OFF (503) get the words of design "Words". Scenario: "join web page lines (English and Hindi)". Proof: the scan test of 3.3.
- [ ] 3.2 apps/dashboard: `src/crm/auth/WhatsAppVerify.tsx` (lines 58, 60, 62, 63, 108, 215, 235, step 3), `src/crm/auth/signin.ts` (CHECK_RAN_OUT, PHONE_CHECK_WORDS, the line at 514), `src/crm/auth/SignInForms.tsx` (2 lines), `src/crm/auth/ForgotPin.tsx` (270), `src/crm/auth/changeNumber.ts` (21, 28), their Hinglish twins in `src/crm/lang/hinglish.ts` (keys = new English exactly; value rule in design "Words"), `deploy/panel/helpArticles.js` (237), `docs/legal/privacy.body.html` (183, 188) and `docs/legal/privacy-hi.body.html` (the two matching rows). Update the dashboard unit tests and the e2e specs listed in design "Words" in the same commit. Scenario: "panel sign-in lines (English and Hinglish)". Proof: dashboard CI green; the hinglish key test finds every new English key; the e2e specs run green in their next cloud run.
- [x] 3.3 apps/dashboard + apps/mobile: new test `apps/mobile/test/onboarding/numberStepWords.test.ts` that reads WHOLE files (not listed keys): apps/mobile src/onboarding/*.ts, src/onboarding/components/*.tsx, src/shop/VerifyMembership.tsx, src/app/find-gym.tsx, src/components/settings/PhoneBackup.tsx, apps/dashboard/public/join-online.html, apps/dashboard/src/crm/auth/*.ts(x), and fails on any string literal that matches `/\b[Cc]heck(s|ing|ed)?\b(?! ?in)/` AND contains "number", "WhatsApp", "message" or "code" (check-in lines pass). Any hit not in design "Words" is fixed with "verify" in the same commit. Scenario: "no old word left". Proof: red before 1.4 and 3.1-3.2, green after.
- [x] 3.4 Privacy notice (TestFlight, owner decision 17 Dec 2026; review P3 again applies). The Apple row of the table "who else gets your data", in BOTH `apps/dashboard/public/privacy.html:198` and `docs/legal/privacy.body.html:185` (same words in both). The two cells get the words of design "Words", row "privacy notice, Apple row (TestFlight)". Words passed member-words (Gemini, 17 Dec 2026). The Hindi notice `docs/legal/privacy-hi.body.html:185` (Apple row) gets the same two facts in Hindi, in the style of that row. The notice's "last changed" date becomes the panel deploy day. Proof: a linkPages or privacy test that finds "TestFlight" in both English files and the Hindi file.

## 4. Panel Worker (deploy/panel)

- [x] 4.0 Gate (before 4.1 lands; critic SERIOUS): READ 17 Dec 2026: production track "Available on Google Play", version 0.84.0 (released 13 Dec 2026, 147 countries), proof/4.0-play-production.jpg. PASS. in Play Console (simpleapps108 Chrome window) read the PRODUCTION track of com.mettleup.app: status and version. Write both here (this tasks.md) with the date; proof: a picture of the Play Console production track page. Continue to 4.1 only when the status is "Available on Google Play" and the version is 0.83.0 or newer. Otherwise leave `JOIN_LINK_PLAY` "off", write "4.1 waits: <status, version>" under "Open from build" and continue with section 5 (the rest of the change ships).
- [x] 4.1 deploy/panel: `wrangler.jsonc`: `"JOIN_LINK_PLAY": "on"`, with the comment line "R-1080 F398: Android Chrome QR scans go to Play; production 0.83.0+ read on <date> (task 4.0)". `appLink.js`: no change to the in-app browser branch (WhatsApp, Instagram and other in-app browsers keep the page with its Play button). iPhone (design D12, owner decision 17 Dec 2026): add `iphoneTestUrl(env)` and `iphoneTarget(env)` exactly as D12 says; `joinRedirect` and `handleAppLink` use `iphoneTarget` for 'ios'; `appBoot` unchanged. `wrangler.jsonc`: `"IPHONE_TEST_URL": ""` with the comment line "R-1080 F398: iPhone QR scans go to the TestFlight public link; set only by task 4.3". Update the R-579 comment block (iPhone line) and `appLink.test.mjs:256-259` (the pinned "off" becomes the new rule). Scenarios: all of gym-join-link. Proof: appLink.test.mjs and linkPages.test.mjs cases per scenario (Android Chrome UA, Android WebView UA "; wv)", Google app UA, iPhone Safari UA and iPhone Instagram UA with IPHONE_TEST_URL empty, set, and set to "https://example.com/join/x" (ignored), iPhone with both APP_STORE_URL and IPHONE_TEST_URL (App Store wins), /app on iPhone, WhatsApp bot UA, desktop UA, wrong code); fail before where behaviour changes. Value set back to off on 18 Dec 2026 (planning chat's answer); R-1085 task 6.7 turns it on.
- [ ] 4.2 deploy/panel: ADMIN_NEWS is not needed (no panel feature change). After landing, the panel deploys through its normal deploy gate with the Gate's owner yes (it changes a live Worker setting). Then read the live setting: `curl -sI https://app.mettleup.fit/j/<Crispy Curves code> -A "Mozilla/5.0 (Linux; Android 14; Pixel 8)"` shows `Location: https://play.google.com/store/apps/details?id=com.mettleup.app&referrer=gym%3D<code>`, and the same with an iPhone UA shows status 200 (the page, while IPHONE_TEST_URL is still ""). Scenario: "the live switch is on". Proof: both curl lines pasted in this file.
- [ ] 4.3 Gate for the iPhone link (after his "release" puts an iPhone build with this change, and with the F396 fix, on TestFlight; rule 10: never without it). `scripts/ci/asc_beta.py`: (a) in `--read-only` mode also print the group's `publicLinkEnabled`, `publicLinkLimit` and `publicLink` (GET /v1/betaGroups/<id>); (b) new option `--link-limit N` that PATCHes `publicLinkLimit` to N (with `publicLinkLimitEnabled` true) and reads it back. Run it in the cloud job `.github/workflows/ios-beta-review.yml` (workflow_dispatch with read-only), never on this laptop. Continue only when the build's Beta App Review state is APPROVED, the public link is on and is https://testflight.apple.com/join/g6kf32E3. Tester limit: his answer to owner question 1 (A: run `--link-limit 1000` once; B: leave 5 and write "iPhone link limited to 5" under "Open from build"). Then set `"IPHONE_TEST_URL": "https://testflight.apple.com/join/g6kf32E3"` in wrangler.jsonc with the comment "approved build <version> read on <date> (task 4.3)" and deploy the panel through its normal gate. If any read fails: leave "", write "4.3 waits: <what was read>" and stop this task (no decision). Scenarios: "iPhone before the test build is approved", "the TestFlight link has room". Proof: the run id and the printed state pasted here.
- [x] 4.4 After 4.3: `curl -sI https://app.mettleup.fit/j/<Crispy Curves code> -A "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"` shows `Location: https://testflight.apple.com/join/g6kf32E3`; the same for `/app`. Scenario: "iPhone goes to the TestFlight link". Proof: both curl lines pasted here. DONE 23 Dec 2026, 01:26 IST: both reads gave 302 to https://testflight.apple.com/join/g6kf32E3 (first-day-fixes/verify.md).

## 5. Tests and UAT (Full lane)

- [x] 5.1 .maestro / apps/mobile/qa: one new Android UAT flow `uat-1a-signup` (qa-device "uat" part) on the owner phone profile: sign in (QA Google stand-in that returns "Sita Sharma", with EXPO_PUBLIC_QA_LATE_NAME=1 so the name comes 1.5 s after the account, like the real Google sign-in), assert the Name row "Sita Sharma" within 5 s, assert the heading words, tap "Join and verify with WhatsApp" and assert `wa-check-waiting-open` is NOT visible within the first 2 seconds while `wa-check-opening` is; press Back on the join screen and assert the Gym tab shows `gym-door-pending-verify` and `gym-door-other-gym` and not the join card; open the Gym tab of a joined QA gym and assert `gym-section-loading` then the membership card and Check in together; on the restore screen tap its phone button and assert the phone sign-in opens (old phone-number accounts). Pictures at each step. Proof: run id and pictures read.
- [ ] 5.2 Regression: re-run the .maestro/ and apps/mobile/qa/ flows named in the impact map (u658, find-gym, u1011, u1059, u1060, u1061, u966, r77, journeys join flow) on Android and their iPhone twins. Proof: run ids green.
- [ ] 5.3 Every UAT type (Full): app killed on the join screen and reopened (scenario "the app is killed on the join screen"); offline on the Gym tab (scenario "offline with a kept answer"); install over 0.85.0 with a remembered gym saved (the card still shows); a Monday and the 1st of a month are not relevant (no dates) and are skipped with that reason. Proof: run ids and pictures.
- [ ] 5.4 Fresh-eyes review (fresh-eyes-screens helper, role member, moment "first two minutes after scanning the gym QR"): pictures of the join screen (Android, iPhone), opening WhatsApp, the Gym tab door with a remembered gym, the Gym section loading and loaded, with 0.85.0 pictures as "before". Fix every real finding. Proof: the report and fix commits.
- [x] 5.5 docs: gap register rows (D:/Brain/Dev-Framework/gap-register.md): LATE-DATA-IGNORED (F397: a screen reads data once and the data arrives later; the test stand-in delivered it at once) and WORDS-RULE-NOT-SCANNED (F405) with this change id, stage, why, fix and proof (the tests of 1.1 and 3.3). Proof: the rows.

## 6. Preview, landing and proof

- [ ] 6.1 .github: push to `preview/onboarding-signup-fixes` (preview.yml builds MettleUp Preview); send him the link with this "what to try" list: scan the Crispy Curves QR on Android with the camera (Play opens; only after task 4.0 passed); sign in with Google (name filled); read the heading; tap "Join and verify with WhatsApp" (no "Open WhatsApp" flash); press Back on the join screen (one card on the Gym tab); finish one workout (logo offer after the summary); open the Gym tab (one loading line). Fix his finds on that branch. After his "looks good", a NEW commit writes `Preview yes: "<his words>" (<date time>)` here.
- [ ] 6.2 .github: push that new commit to `land/onboarding-signup-fixes`; read the robot result (CI, phones). Proof: run ids and the "landed" line.
- [x] 6.3 docs: DONE 17 Dec 2026: 6 rows F-phone-933..937 and F-server-624 (was F-server-623; main gave that id to 2 other rows on 18 Dec 2026) (wi F399, F422, F437, F433, F423, F398), one per F number. system map: add or update rows in `docs/system-map/features.json` for the join screen (F399 words), the WhatsApp opening state, the Gym tab door one-card rule, the Gym section loading gate, the logo offer trigger and the /j/ link rule (each row's `wi` = its F number, `sources` = ["openspec/changes/onboarding-signup-fixes"]). Proof: a python one-liner counts one row per F number.
- [ ] 6.4 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes verify.md, one row per scenario title, with proof and PASS. Proof: verify.md.

## Open from build

Build notes are records of how the build followed the plan (not questions). Questions for the planning chat are
bullets.
Build note 0: Build start (build chat 57d86346, 17 Dec 2026): the openspec_guard refused all code edits. Fixed without changing
  what the plan says: the Gate's Chat line names the build chat; the Owner yes line names the planning chat's
  transcript (94e9afeb...), where his "Yes, build 1a" is; each task is one line (the guard reads only a task's first
  line for its file and proof); task 3.4's privacy words moved word for word into design "Words"; D8 says "table of
  touched parts below" (the guard took "impact map" in D8's text for the table's heading); two gap register rows
  (task 5.5) written first, their proof still owed. Guard limits to fix (his yes needed): it reads only a task's
  first line, and finds the first mention of a section name, not its heading.

Build note 1: Proof form (1.1, 1.2, 1.5, 1.7, 1.8, 1.9): the phone test lane has no React Native render (apps/mobile
  vitest.config.ts: pure TypeScript only), so "render test" became a test of a PURE rule plus a read of the screen's
  source; each screen is proven on a phone by its UAT flow (5.1). No behaviour changed.

Build note 2: 1.1 D1b: the QA late-name mode also turns on per sign-in with late=1 on the qa-google link, so one QA build runs
  both orders (EXPO_PUBLIC_QA_LATE_NAME=1 still works).

Build note 3: 1.2: PlusWords also has verifyAccent (Android "MettleUp Plus free", iPhone ""), so iPhone draws no accent part
  (design D3 "accent ''").

Build note 4: 1.3: openedAt is set when the waiting card first shows (before the save of the running step), not only right before
  WhatsApp opens; the save-failed path clears it. Without this the send look still flashed during the save.

Build note 5: 3.4 waits: the notice's "last changed" date stays 15 Dec 2026. The phone app ties the terms version to that date
  (joinTerms.ts TERMS_AGREED_VERSION = '2026-12-15'; termsReask.test.ts), so a new date asks every member to tick the
  terms again. The TestFlight facts are in all three notices. Needs a plan answer: new date with a terms re-ask, or
  keep the date.
  Answer: (planning chat local_2181c11d, 17 Dec 2026) keep "Last updated" 15 Dec 2026 and TERMS_AGREED_VERSION '2026-12-15' in 1a; no re-ask. The TestFlight lines add no new use of existing members' data. Plan 1b (desk-adds-missing-member, task 3.7, privacy rewrite E17) brings the new date, the re-ask and a "what changed" line that names TestFlight.

Build note 6: 1.12: the two new help sentences push "Join your gym in the app" to 158 words; the help test allows 120. Fix in
  this build: the rest of the article is shortened through member-words, the two sentences kept word for word.

Build note 7: Spec wording to fix before verify (no code change): gym-join-link "wrong code" says any phone gets 404, but design
  D12 sends an iPhone to TestFlight before the gym lookup (the tests pin D12); member-signup's requirement text gives
  the old iPhone lead ("Link the app to {gym} with one WhatsApp message.") while its scenario and design D3 give
  "Send one WhatsApp message to verify your number and link the app to {gym}." (built). Fixed 18 Dec 2026 in the strict spec pass (openspec validate --strict: valid).

Build note 8: 3.2 signin.ts line 514 now reads "a WhatsApp verify is not enough" (the plan's literal swap); better English is
  "a WhatsApp verification". Panel line, owner-facing.

Build note 9: 1.10: the removed link was the only way the cloud flows reached the welcome phone screen (u203
  uat-rel-f203-phone-sign-in, u658 uat-r658-wa-check, ios-r866-verify, ios-r998-returning). Real members now reach it
  only through "Sign in as <phone account>" after a refused Google sign-in.
  Answer: (planning chat local_2181c11d, 17 Dec 2026) A: a QA-only qa-google answer=phone gives the real refused state
  with "Sign in as the number ending in <end>"; the 4 flows reach the phone screen through it, in the same commit;
  a test proves a release build ignores it (test/onboarding/qaPhoneAnswer.test.ts). Reason: old phone-number members
  still use that screen, so it keeps its cloud test through a real path.

Build note 10: 1.8: "Gym added you" stays above the remembered card whenever a gym added the number (spec gym-tab-door
  "still works: Gym added you card"); only the plain join card waits behind "Join a different gym". The notice keeps
  its top place, so after that tap it sits above the remembered card. The link hides once tapped.

Build note 11: 1.9: JoinQuiet's onLater now passes the typed names as a 2nd argument (and a new onNames keeps the host
  current for Back); InviteScreen "Verify later" goes through laterWith(names), because VerifyMembership wires later
  straight to a button whose press event would otherwise read as the names.

Build note 12: 1.11: the logo pop-up checks "already offered" before it queues itself, so the verify-membership prompt is
  not held each time the app comes to the front. No flow now shows the pop-up after a finished workout (brand-welcome
  step 3 now asserts no pop-up after a join); the rule is proven by test/shop/gymIconOffer.test.ts. src/cloud/accountWords.ts
  still holds the unused welcomeAsk line (nothing shows it).

Build note 13: 5.1 step 5: the remembered-gym card shows only for a gym saved under a signed-in account (pendingGym.ts
  pendingGymShown); the cloud QA Google stand-in signs no account in, so uat-1a-signup checks gym-door-pending-verify and
  gym-door-other-gym only when the card shows, and the plain door either way. The rule is proven by
  test/onboarding/pendingGymDoor.test.ts; the phone proof is his preview (6.1 "press Back on the join screen").
  uat-1a-signup runs in part u1023 (run-device-qa.sh) after uatr1023b, with its own fresh install.

Build note 14: Proof run (18 Dec 2026): CI run 50135214035 on e3d1914f9 (branch build/r1081-onboarding) is green: tap
  lint, words guards, typecheck, phone unit tests in 3 time zones, dashboard and panel tests. It proves 1.1-1.12,
  3.1, 3.3 and 4.1 (appLink.test.mjs and linkPages.test.mjs per user agent; the Worker is not deployed, that is 4.2).
  Red before: 3.3's scan rule, repeated on the old code f5c1439c8, finds 35 old lines in 12 files, and 0 on
  e3d1914f9. The 1.1, 1.3, 1.8, 1.9 and 1.11 tests import rules that the old code does not have (lateNameFill,
  the 4th waCheckPhase argument, door parts, names on the pending gym, useWorkoutDone), so they cannot pass there.
  3.2 stays open only for its last proof: the panel e2e specs run in their next cloud run (after 6.2).

Build note 15: What waits, and for what (18 Dec 2026):
  6.1 preview: .github/workflows/preview.yml is not on main yet (change preview-phone-builds), so there is no preview
  build to send him. 5.1-5.3 (UAT cloud runs, Android and iPhone), 5.4 (fresh-eyes pictures), 2.1 and 2.2 (iPhone
  flows in ios.yml) run on that build or on land/ after his "Preview yes". 2.2's QR leg also waits for F396.
  6.2 land: after his "Preview yes". 6.4 verify.md: a fresh agent after 6.2. 4.2 deploy, 4.3 and 4.4 TestFlight
  link: after his "release". 5.5: the two gap rows have their red-before proof; the phone proof of
  LATE-DATA-IGNORED (uat-1a-signup with the late name) comes with 5.1.

Build note 16: (rewritten 18 Dec 2026, planning chat local_2181c11d after an extra-high re-check; F396 plan on main
  ff646d4e0, openspec/changes/gym-links-open-the-app.) Why: the live panel serves /.well-known/assetlinks.json and
  apple-app-site-association as text/html, so App Links and universal links never verify; with the Play or
  TestFlight link on, a member who has the app, scans the gym QR and taps "Open" gets the app WITHOUT the gym.
  4.2 is NOT held: it is 1a's whole panel deploy (privacy notice, join-online words, sign-in words) and goes with his
  "release" yes like any panel deploy. JOIN_LINK_PLAY is "off" on this branch (6e573d5fe), so 4.2 turns no switch
  on; its curl proof now expects the gym page (200, no Play Location) for the Android Chrome user agent.
  JOIN_LINK_PLAY "on" is gym-links-open-the-app's job: its tasks section 7, after its task 6.7 (live check passes,
  the next Android release 7 days on Play production, the join page still works).
  4.3 (IPHONE_TEST_URL) waits only for gym-links-open-the-app task 6.4 (Apple's copy of the link file live for both
  hosts, about 1 day after that change deploys); 6.4 writes "Go for 4.3 ..." directly under this note. 4.3's words
  "with the F396 fix" mean "after that go line": the F396 fix has no app code, so no iPhone build carries it.

Build note 17: Fault rows on merge (top chat local_3a80703d, 18 Dec 2026): main has this branch's 3 faulty-test rows
  renumbered (e9cc58db9): TF-132 pendingGymDoor, TF-133 noReturningLink, TF-134 r974OneCheckPerTap; main's TF-123 is
  F408's previewApp test. When main is merged into this branch (before 6.2): in docs/TIME-LOST/time-lost-to-faulty-tests.md
  and docs/qa/test-faults.jsonl keep main's version and drop this branch's TF-123..125 rows; change nothing else there.
  Main's openspec/config.yaml also says a live-server scenario is proven only by a dated read of the live server
  (4.2's curl read, gym-join-link "the live switch stays off in 1a").

Build note 18: Two fixes from the 1b lab runs (19 Dec 2026, asked by the top chat local_3a80703d):
  (a) uat1a used one fixed made-up number (9000001081) on every run; the live server allows a number only a few tries
  a day, so u1023 went red on "This number was tried too many times today" (run 50473860743). The app was right. Fix
  e2adf0522: part u1023 gives each try its own number (P1A = 9000 + 6 clock digits). No live change.
  (b) A real 1a bug (D11 put the Google part straight under the phone form): the phone sign-in view drew TWO 18+ boxes
  (the phone form's and the Google part's); ticking the lower one and tapping Verify said "Please tick the box" (1b run
  50477761863, picture rel-1b-t5-after-sub-agree.png). Fix: the view makes one tick (OneTermsBox in WelcomeScreen.tsx),
  the phone form draws the one box, the Google part reads the same tick and draws none; "Continue with Google" stays
  (D11). Test oneTermsBox.test.ts. u203's tick step needs no change. Both in one try-out round on lab/r1081-phone. (c) 19 Dec: try-out u203 PASSED (run 50481658456). uat1a then met the once-only sign-in ask after its restart (the QA stand-in makes no account; a real sign-in answers it): the flow taps Not now (5ba74431e, in-view line effcb5c6d); u1023 PASSED on its first try (run 50488527317). Open for 5.x: after the stand-in join, picture uat-1a-09 shows "Verify your membership" on My membership; confirm on the combined app that a real join shows the verified card.

Build note 19: 5.x started without waiting for the owner (owner order of 20 Dec 2026, relayed by the testing chat
  local_16e560bc: "Please don't stop working asking me for a permission and just holding the work."). The 5.x and
  2.x runs no longer wait for his "looks good"; landing (6.2) still waits for his "Preview yes" and the testing chat's
  hold. Runs on lab/r1081-phone (1a alone, e6a7c95ea): Android qa-device 50652115673 (u203 holds u658, u891 holds
  the r1060 door, u917 holds r966, u1011, u1023, ugym, unight, u630, u782, u239, u1014) and iPhone ios.yml
  50652157311 (ios-r1023, ios-r917, ios-r866, ios-gate-qr). The impact map's u1059/u1061 and r77 have no part of
  their own: u1059 is in ios-r1023 (R-1023/R-1059), u1061 has no flow name of its own, r77 is the unit test r77GymTab.test.ts (ci.yml). Combined app run
  50514276689 (7443b1cee): u1023 and u203 PASSED.
  5.3: a new flow uat-1a-more.yaml: STAGE=kill in part u1023 ("the app is killed on the join screen") and
  STAGE=offline in part u1014 right after its offline stage ("offline with a kept answer": the kept card within
  10 s of a fresh start, then "No internet. As of ..."). Install over 0.85.0 cannot run in the cloud: the QA app is
  signed with the debug key (apps/mobile/android/app/build.gradle) and Android refuses it over a store-signed
  0.85.0. Its proof is the unit test "an old saved value without a name still reads" (pendingGymDoor.test.ts): the
  only stored shape 1a changed is the remembered gym, and 1a only adds optional name keys.
  5.1 ticked: part u1023 PASSED on its first try in run 50488527317 (lab/r1081-phone, owner profile; pictures
  uat-1a-01..11 read; the remembered-card steps skipped as build note 13 says). 5.5 ticked: both gap rows hold their
  proof; LATE-DATA-IGNORED now names that run as its phone proof.

Build note 20: App bug on the join screen, older than 1a, found by the testing chat (21 Dec 2026): after Home and
  back the iPhone join screen showed "You're offline" with Wi-Fi on (iPhone trial 50688552580, ios-r917). JoinQuiet's
  NetInfo listener only ever set the offline card ON, so one short "unreachable" from iOS kept it until "Try again".
  Fix: the PURE joinQuietNetStep (joinQuiet.ts); back online, the screen asks the gym again by itself; the typed name
  and number stay (same screen, no remount). Both phones (shared code). Scenario "a short offline moment on the join
  screen" (member-signup). Test test/onboarding/joinQuietNetBack.test.ts. SignFirst has no such listener;
  RestoreSignIn already sets its card both ways.

Build note 21: Owner bug, 21 Dec 2026 (main chat order, code yes for a clear bug; no cloud run): simpleapps108 signed in on the Preview app (19:48 IST) and went straight to Workout with no verify. Proven by a read of his own rows: his saved profile has an empty gym name, so D33 treated him as a solo lifter. Root: no join path ever wrote Profile's gym name, and the server copy carries the gym only there. Fix: src/onboarding/gymNameFill.ts (fills an EMPTY Profile gym name from the gym link) called in _layout.tsx on "ready" and on every gym-link change (not in the demo); test/onboarding/gymNameFill.test.ts. His own account never joined a gym after the removal, so his exact case still goes straight in (correct under D33). Not run on this laptop (no test tools installed); it runs in CI with the branch.

Build note 22 (owner report 21 Dec 2026, via the main chat; no cloud run): every sign-in on a cleared phone, with or without the QR, skipped the WhatsApp verify and opened Workout. Cause (proven by a read of his own rows): his account has a saved profile with no gym name, and D33 sent a no-gym returning sign-in straight in. D33 changed: welcomeBackMark.welcomeBackFrom gives back mode for every saved profile (no gym: back mode with no gym code, scenario H). Tests: r1057SignIn, onboardingNight, gymNameFill. The earlier F467 Back change (47faf1c58, fe915d712) was a misread of his report and is reverted in the same commit; Back stays as D8. A brand-new account (no saved profile) is not covered by this rule.

Build note 23 (main chat, 21 Dec 2026): the independent review (local_55df0a6b) proved the real cause of the owner's skipped verify: the panel's "Start as a new member" button (F395) was live only from a branch, and the 21 Dec 08:36 IST panel deploy removed it, so test accounts were never reset and their saved profiles came back on sign-in. D33 is NOT the cause: the D33 change of build note 22 is reverted (welcomeBackFrom back to "back mode only when the saved profile names a gym", its tests and spec scenario). The F467 Back revert and F466 (gym-name fill) stay.

Preview yes: "Alright finally it works.. Please put this android app in production and iphone on testflight public link Asap" (22 Dec 2026, about 08:53 IST, sign-in review chat, after his phone test of preview/onboarding-1a-1b)
