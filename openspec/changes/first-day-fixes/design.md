# Design: first-day-fixes

All paths under apps/mobile are written from `apps/mobile/` (so `src/...`). Code read on origin/main cad85052d
(21 Dec 2026).

## Build order (sequencing with other chats)

| Item | Files | Shared with | Builds |
|---|---|---|---|
| F465 | deploy/panel/phoneCode.js, phoneInbound.js, selfJoin.js and their tests; src/shop/findGym.ts | nobody | Wave 1, now |
| F465 web words | apps/dashboard/public/join-online.html (BUSY_HERE words EN + HI; 'join' switches to BUSY_HERE) | 1a (task 3.1) | Wave 2 |
| R-850 s1 | apps/dashboard/src/crm/logic/feedback.ts, crm/auth/AuthProvider.tsx, crm/ui/screens/Feedback.tsx | nobody | Wave 1, now |
| F420 | src/app/routines/[id].tsx, new src/tracker/lib/routineNew.ts | nobody (F438 edits WorkoutRoutines.tsx, not this file) | Wave 1, now |
| F394 | src/store/accountStore.ts, new src/onboarding/accountWait.ts, src/onboarding/components/WelcomeScreen.tsx | 1a, 1b (WelcomeScreen.tsx) | Wave 2: after 1a AND 1b are on origin/main |
| I22 | new src/components/NumberPadDone.tsx; 7 phone-number screens; 1a's src/components/phoneBox.ts test | 1a (phoneBox, all 7 screens), 1b (VerifyMembership, WelcomeScreen) | Wave 2 |
| G27 | src/onboarding/components/WelcomeScreen.tsx | 1b (same rule, same file) | Wave 2 |

Wave 2 starts from a NEW worktree of origin/main after both `openspec/changes/onboarding-signup-fixes` and
`openspec/changes/desk-adds-missing-member` have their code on main. Check from the repo root after
`git fetch origin`: `git ls-tree origin/main apps/mobile/src/components/phoneBox.ts` prints a line (1a) AND
`git ls-tree origin/main apps/mobile/test/onboarding/r1103LandOnWorkout.test.ts` prints a line (1b). Both must
print; if either is empty, Wave 2 waits. Wave 1 and Wave 2 share one cloud run only if Wave 2 is ready the same day; otherwise Wave 1 runs
alone (the launch needs F465 first). The cloud run order comes from the "Faulty tests" chat.

## F394: the account wait has a 15-second limit

Today: `firstScreen()` (src/onboarding/signFirst.ts) returns 'wait' while `useAccount.ready` is false.
`useAccount.init()` (src/store/accountStore.ts:156) sets `ready: true` only after `getStoredAccount()` answers; if
it throws, `ready` stays false and the welcome draws `welcome-account-wait` (a bare spinner) forever. If it never
answers, the same.

Change:
1. `accountStore.init()`: a module-level `readGen` counter. Each call takes `const gen = ++readGen`. The read is in
   try/catch. On a throw: if `gen === readGen` and `!get().ready`, `set({ failed: true })`; rethrow (callers log).
   On success: if `gen !== readGen` or `get().ready` is already true, ignore the answer (a sign-in or a newer read
   already decided); else `set({ ready: true, failed: false, configured, account })`. `ready` never goes back to
   false. New field `failed: boolean` (start false). A sign-in that writes the account also bumps `readGen` (one
   line in `signIn`'s success path: `readGen++`) so a late read never writes over it. `init()` may be called again.
2. New PURE file `src/onboarding/accountWait.ts`:
   `export const ACCOUNT_WAIT_MS = 15000;`
   `export function accountWaitStuck(i: { ready: boolean; failed: boolean; waitedMs: number }): boolean` returns
   `!i.ready && (i.failed || i.waitedMs >= ACCOUNT_WAIT_MS)`.
   `export const ACCOUNT_WAIT_WORDS = { title: "We couldn't open your account", line: 'Your phone took too long to load it. Try again, or sign in again.', retry: 'Try again', signIn: 'Sign in again' } as const;`
3. WelcomeScreen: a `waitStart` time (set when the view becomes 'wait'), one `setTimeout` of ACCOUNT_WAIT_MS (cleared
   when the view leaves 'wait' or the screen unmounts) that bumps a `waitTick` state, and `accountFailed = useAccount((s) => s.failed)`. When
   `accountWaitStuck(...)` is true, the 'wait' view draws the new component
   `src/onboarding/components/AccountStuck.tsx` (props `onRetry`, `onSignIn`; same centred View, testID
   `welcome-account-stuck`): title (type.heading), line (type.body, inkMuted), PrimaryButton "Try again" (testID
   `welcome-account-retry`), GhostButton "Sign in again" (testID `welcome-account-signin`). A render test presses
   both buttons.
   - "Try again": shows the spinner again at once (reset waitStart, clear stuck), calls `useAccount.getState().init()`
     (a fresh read, never a cached answer), and the 15-second timer starts again.
   - "Sign in again": sets local `accountGaveUp = true`; the `firstScreen` input becomes
     `accountReady: accountReady || accountGaveUp`, so the view becomes 'signFirst' (or 'offline' when offline). The
     sign-in there writes the account again (existing code).
4. Android and iPhone: the same code; no difference.

States: new member (no account) -> normally 'signFirst' within a second; returning member signed in -> 'steps';
read fails -> stuck view at once (failed); read hangs -> stuck view at 15 s; offline -> unaffected ('offline' does
not depend on the read once gave-up); app killed while stuck -> next open reads again from the start.

## I22: a Done bar on every iPhone phone-number pad

`keyboardType="phone-pad"` has no return key on iPhone. JoinQuiet.tsx already draws an InputAccessoryView with
"Done" (`JOIN_VERIFIED_WORDS.done`, src/onboarding/joinVerified.ts:17).

Change:
1. New `src/components/NumberPadDone.tsx`:
   `export function NumberPadDone({ id }: { id: string }): JSX.Element | null` — on iOS returns the same
   InputAccessoryView block as JoinQuiet.tsx:506-513 (nativeID = id, Pressable `Keyboard.dismiss()`, testID
   `${id}-done`, label `JOIN_VERIFIED_WORDS.done`); on Android returns null.
   `export const doneBarId = (screen: string): string => \`done-bar-${screen}\`;`
2. Each phone-pad TextInput gets `inputAccessoryViewID={Platform.OS === 'ios' ? doneBarId('<screen>') : undefined}`
   and its screen renders `<NumberPadDone id={doneBarId('<screen>')} />` once, as the last child of the screen's root
   View. Screens and ids: src/onboarding/components/WelcomePhone.tsx ('welcome-phone'),
   src/shop/VerifyMembership.tsx ('verify-membership'), src/onboarding/components/WelcomeScreen.tsx ('welcome-form'),
   src/app/find-gym.tsx ('find-gym'), src/components/settings/PhoneBackup.tsx ('phone-backup'),
   src/shop/CheckInScreen.tsx ('check-in'), src/shop/StaffDoorCard.tsx ('staff-door'). JoinQuiet.tsx is left as it
   is (its own bar works). ProfileCard.tsx: the builder greps it on the new main; if it holds a phone-pad TextInput
   (1a's phoneBoxProps sets the keyboard), it gets one too with id 'profile-card'.
3. Guard: extend 1a's walk test `test/components/phoneBox.test.ts` (or, if 1a named it differently, the test that
   walks every phone-pad TextInput): every .tsx file that has a TextInput spreading `phoneBoxProps()` or with
   `phone-pad` must contain `inputAccessoryViewID` and either `<NumberPadDone` or `<InputAccessoryView`. It fails
   today on the 7 files.
4. Android: no change (its pad has a return key).

## F420: a new routine shows "Save routine" first

Today the editor (src/app/routines/[id].tsx) saves each change at once (RP-15) and the only main button is "Start
routine" (line 776). A new routine is made by WorkoutRoutines.tsx:347 as `createRoutine({ name: 'New routine', ... })`
then `router.push('/routines/<id>')`.

Change (no edit to WorkoutRoutines.tsx, which F438 changes):
1. New `src/tracker/lib/routineNew.ts`: a module-level `Set<string>` with `markNewRoutine(id)`, `isNewRoutine(id)`,
   `forgetNewRoutine(id)`, and PURE `looksNew(r: { name: string; exercises: readonly unknown[] }): boolean` = name
   is exactly 'New routine' and there are 0 exercises.
2. In the editor, when the routine first loads and `looksNew(routine)`, call `markNewRoutine(id)`. The mark survives
   going to "Add exercise" and back (same app run).
3. When `isNewRoutine(id)`: the bottom block shows PrimaryButton "Save routine" (icon "check", testID
   `routines-save-routine`, disabled while saving and with 0 exercises, like Start) and under it GhostButton "Start
   routine" (icon "dumbbell", testID `routines-start-routine`, disabled with 0 exercises, as today). Otherwise the
   block is as today.
4. Save tracking: a `pending` ref (`Set<Promise<void>>`) and a `lastSaveFailed` ref (boolean). `save(job)` adds the
   job's promise to `pending`, removes it when settled, sets `lastSaveFailed.current = true` on a failure (and the
   existing `saveError` state), and `false` on a success. Errors stay caught as today.
5. "Save routine" (a `saving` state shows the button busy): (a) for every row whose typed note in `notes` differs from
   the saved note, call the same code as the note's onBlur (move that body into a `commitNote(peId)` function used by
   both); (b) `commitName()`; (c) `await Promise.allSettled([...pending.current])`; (d) if `lastSaveFailed.current`,
   stop: the existing "Couldn't save your last change. It is still shown here." block is on screen; (e) else
   `forgetNewRoutine(id)` and `goBack(router, '/workout')`. The Workout tab lists the routine (it reloads on focus).
6. The "new" mark is forgotten in the editor's unmount cleanup (the effect at line ~223 that already saves a pending
   rename), so every way out (header Back, iPhone swipe-back, Android Back, Start) clears it; nothing is lost because
   each change is already saved.
7. A routine still named 'New routine' with 0 exercises that is opened later counts as new again: correct, it is
   still empty. (The empty routine "New routine" makes counts toward Basic's routine limit today; unchanged.)

## G27: "Skip for now" on the older verify path

Today: the non-held verify view (WelcomeScreen.tsx ~954) passes `onLater={verifyLater}`; signed in, `verifyLater`
calls `stepsAfterJoin()` -> the setup questions. 1b's rule (R-1103 #9, section 8.1) makes every way out of the
welcome land on the Workout tab.

Change (Wave 2, on the new main):
1. New PURE function in `src/onboarding/welcomeSteps.ts` (or, if 1a/1b moved `verifyLater`'s rule into another pure
   file, next to it): `export function skipForNowAction(i: { configured: boolean; signedIn: boolean }): 'skipAsk' | 'finish'`
   = `i.configured && !i.signedIn ? 'skipAsk' : 'finish'`. Test first (`test/onboarding/g27SkipForNow.test.ts`):
   signed in -> 'finish'; configured and not signed in -> 'skipAsk'.
2. `verifyLater` uses it: 'skipAsk' -> `setSkipAsk(true)` (today); 'finish' -> `void finishOnGymTab(first,
   joined.gymName)` where `first = quietStartName({ google: googleName, draft: draft.name }).first.trim()` (the same
   fallback `joinLater` uses when no held join exists, WelcomeScreen.tsx:568). Never `joinLater` here: its not-held branch shows
   "Verify your number anytime on the Gym tab to join {gym}" to someone already in that gym and saves a pending gym.
   `finishOnGymTab` lands on the Workout tab under 1b's rule; if it fails it asks the 2 setup questions (today's
   fallback). A source-text test asserts `verifyLater` does not call `joinLater(` or `savePendingGym(`.
3. If 1b already changed `verifyLater` so signed in it finishes without the setup questions, the step-1 test still
   goes in; write "G27 fixed by 1b" on task 5.6 and skip step 2.

## F465: 60 an hour per network for the free WhatsApp verify

Proof (21 Dec 2026, real function): `limitFor({ phoneTimes: [], ipTimes: 10 asks }, now)` ->
`{ error: 'TOO_MANY', why: 'address: 10 an hour' }`; 9 asks -> null. phoneInbound.js:192-197 counts every ask of the
last hour by `CF-Connecting-IP` (gym Wi-Fi = one address).

The inbound start serves 4 purposes (`INBOUND_PURPOSES = ['pin', 'signup', 'member', 'join']`,
phoneInbound.js:58), and while inbound mode is on it is the only path (phoneCode.js:244). Only the member ones move.

Change:
1. phoneCode.js: `LIMITS` gains `perIpHourMembers: 60`. `limitFor({ phoneTimes, ipTimes }, nowMs, opts = {})`:
   `opts.members === true` uses `perIpHourMembers`, else `perIpHour` (10). The address answer is
   `{ error: opts.busyCode ? 'BUSY_HERE' : 'TOO_MANY', why: 'address: <n> an hour' }` (n = the limit used). The
   number limits are unchanged and still checked first.
2. phoneInbound.js start route: `const members = purpose === 'member' || purpose === 'join';`
   `limitFor(..., now, { members, busyCode: purpose === 'member' })`. So: 'pin' and 'signup' (owner PIN reset, gym
   sign-up): 10 an hour, TOO_MANY, exactly as today (phoneInbound.test.mjs:234-235 stays green). 'member' (the app):
   60, BUSY_HERE. 'join' (the "Become a member" web page): 60, TOO_MANY in Wave 1 (the page's own words); Wave 2
   sets `busyCode` for 'join' too and adds the page's BUSY_HERE words (EN: "Many people joined from this network in
   the last hour. Wait a few minutes and try again, or switch to mobile data." HI: "पिछले एक घंटे में इस नेटवर्क से
   बहुत लोग जुड़े हैं। कुछ मिनट रुककर फिर कोशिश करें, या मोबाइल डेटा पर जाएं।") to
   apps/dashboard/public/join-online.html next to `V_TOO_MANY` (lines ~391 and ~502), mapped where the page maps
   V_TOO_MANY.
   Loud log (B7): when a 'member' or 'join' start is allowed and that address already has 30 or more asks in the
   hour, `console.warn('[phone-inbound] busy address: <n> member starts this hour')` (no number, no address).
   Counted apart (code review, 22 Dec 2026): the address key of member starts is made from `members:<address>`, so 10
   member starts never use up the owner's 10 (PIN reset, gym sign-up). No database change.
2b. selfJoin.js (web "Become a member" sends): `PER_DAY` 10 -> 100 per address per day (the same launch-day block,
   B1). Its words ("Too many sign-ups were sent today...") stay.
3. App src/shop/findGym.ts: `CheckProblem` gains 'BUSY_HERE'; `checkProblemFrom` maps `e === 'BUSY_HERE'`;
   `checkProblemWords('BUSY_HERE')` = "Too many people tried to verify on this network in the last hour. Switch to
   mobile data and try again, or wait a few minutes." (member-words + Gemini, 21 Dec 2026: the fastest fix first) Older apps get 'TRY_AGAIN' words for the new code (acceptable).
4. Cost: the inbound path sends no paid message (phoneInbound.js line 198 comment); the paid daily cap is untouched.
5. Accepted risk (B7): from one address a stranger could use up the 5-a-day start count of up to 12 numbers (today 2),
   which blocks those people for the rest of the day. Accepted because the per-number limits stop any one person
   spamming, the loud log shows it, and 0 live users today. Re-check at 100 active users.
6. Real ceiling (C2): one member may use 2-3 starts (phone sign-in, gym verify, "Start again"), so 60 starts is about
   20-30 new members an hour from one Wi-Fi.
7. 24 Dec 2026: 200 instead of 60, because the app and the join page share the count and 60 people in one hour can use
   120 to 180 starts. 200 is about 70-100 members an hour. Risk B7 grows with it: from one address a stranger can use up
   the 3 an hour of about 66 numbers (20 before). Accepted: it costs no money, each number keeps its own limits, the
   loud log starts at 30, and those people can still join at the desk. 'join' sends BUSY_HERE from now on (step 2,
   Wave 2), because its old words ("Too many tries for this number today") blamed the number and sent the person away
   for a day. A join page that was open before the deploy, and an app without the new words (step 3 is not in any app
   yet), show their general words for it ("That did not work. Try again." in the app). The next step has its own limits, not changed here: 100 sends of
   the join page a day for one address and for one gym (0173).

## R-850 slice 1: help questions per gym and person

Today: `HISTORY_KEY = 'mettleup_help_questions'` and `SENDER_KEY = 'mettleup_feedback_sender'` in
apps/dashboard/src/crm/logic/feedback.ts are browser-wide; sign-out (AuthProvider.tsx signOut, lost) never clears them.

Change:
1. feedback.ts: the keys become per person: `helpScope()` reads `readCloudGym()` (apps/dashboard/src/crm/shop/cloudGym.ts):
   signed in -> `<gymId>:<person?.staffId ?? 'owner'>` (`Person` has `staffId`, apps/dashboard/src/crm/auth/signin.ts:18-24;
   a null person is the owner's own key); no cloud gym -> 'local' (a browser-only gym: one person by design,
   apps/dashboard/src/crm/auth/permissions.ts:93-94, so it stays in localStorage and keeps its replies).
   - Keys: localStorage `mettleup_help_questions:<scope>` and `mettleup_feedback_sender:<scope>`.
   - The demo gym (isDemoLocked) uses sessionStorage, so demo questions never mix with a real gym's.
   - The old browser-wide keys (`mettleup_help_questions`, `mettleup_feedback_sender`, exact names) are removed on
     the first read (shown to nobody, since nobody can tell whose they are).
   - New `forgetHelpCopy()`: removes every key starting with `mettleup_help_questions` or `mettleup_feedback_sender`
     from BOTH localStorage and sessionStorage (each in try/catch), and clears the in-memory `helpOpen` map.
   - A multi-branch owner switching branch sees each branch's own list (the gym id differs); switching back shows the
     first list again (C4). A question still being sent keeps the branch it was asked in (code review, 22 Dec 2026).
2. New tested helper `apps/dashboard/src/crm/logic/signOutClean.ts`: `export function cleanOnSignOut(): void` calls
   `forgetHelpCopy()` (one place to add future per-person keys). AuthProvider.tsx: `signOut` and `lost` both call
   `cleanOnSignOut()` right after `forgetOfflineCopy()` (covers Sign out, a dead key, a removed person, and "Sign out
   everywhere", which ends in `signOut`). `git grep -n "clearCloudGym()" apps/dashboard/src`: every other caller gets
   `cleanOnSignOut()` beside it. A source-text test (the pattern of pushKeepAlive.test.ts:197) asserts each
   `clearCloudGym()` call in AuthProvider.tsx has `cleanOnSignOut()` in the same function.
3. Feedback.tsx: reads `readHistory()` as today (the scope is inside feedback.ts); no screen change.
4. The server keeps replies by (sender id + secret); a new sender id after sign-out means old replies are not shown on
   this browser again. That is the privacy goal of slice 1; slice 2 brings them back per person.
5. Guard test: apps/dashboard/test/crm/feedback.test.ts gains: owner and staff on one browser see only their own
   list; two staff of one gym see only their own; another gym sees none; browser-only gym keeps its list in
   localStorage; `forgetHelpCopy` empties both stores; the old keys are removed on first read.
6. Other tabs: the existing `storage` listener reloads other tabs when CLOUD_GYM_KEY changes (unchanged), so they
   re-read with no scope -> 'local' list, which is empty for a cloud gym's browser.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| accountStore.init | _layout start-up (R-1054), Settings account card, restore ask | still works: a signed-in member opens straight to the app; still works: the _layout start-up opens a signed-in member straight to the app | test/store/accountStore* (existing) + new accountWait test; UAT welcome happy path |
| WelcomeScreen 'wait' view | sign-in first (R-1011), offline view | still works: a new member sees "Sign in" within a second; still works: the offline view shows with no internet, as today | qa flows that start on the welcome (welcome-main / signFirst parts) |
| phone-pad TextInputs (7 screens) | 1a's phoneBoxProps, autofill +91 | still works: autofill fills the number; Continue / go key on Android | 1a's phoneBox test; Android UAT on VerifyMembership |
| routines/[id].tsx bottom block | Edit routine from the routine view, today.tsx "Change this routine" | still works: editing an existing routine shows "Start routine" only | new routineNew test; existing routine editor tests; UAT |
| routine auto-save (RP-15) | rename on leave (RP-24) | still works: a rename is kept when leaving by Back | existing RP-24 test |
| verifyLater | test-build "Skip backup?", held join "Verify later" | still works: held join "Verify later" lands on the Workout tab | 1b's r1103LandOnWorkout test |
| limitFor | paid send path (owner PIN reset, gym sign-up) | still works: 11th paid code from one address in an hour is refused with TOO_MANY | phoneCode.test.mjs |
| inbound start route (4 purposes) | owner PIN reset, gym sign-up (pin, signup) | still works: the 11th pin or signup start from one address in an hour is refused with TOO_MANY; still works: owner PIN reset keeps 10 an hour (F465 pin case) | phoneInbound.test.mjs:234-235 (unchanged, green) + new member/join cases |
| inbound 'join' purpose | "Become a member" web page (join-online.html) | still works: the page shows its own too-many words (Wave 1); BUSY_HERE words EN + HI in Wave 2 | page words test in 1a's file; panel UAT |
| selfJoin.js PER_DAY | web "Become a member" send, money step joinPay | still works: the 101st web join from one address in a day is refused with TOO_MANY; still works: a web Become a member send under 100 a day goes through | selfJoin.test.mjs |
| dashboard phoneCode.ts (panel words for start errors) | owner PIN reset, gym sign-up screens | still works: they never get BUSY_HERE (pin/signup keep TOO_MANY); still works: the owner PIN reset screen never gets BUSY_HERE | phoneInbound.test.mjs pin/signup case |
| findGym.ts words | find gym by number, verify membership, Gym tab verify | still works: "This number was tried too many times today" for the number limit; still works: verify membership and the Gym tab verify keep their words | test/shop/findGym* |
| feedback.ts keys | Help and feedback screen, rate "Did this solve it?", replies poll | still works: an owner sees their own question and its reply after a reload; still works: rate "Did this solve it?" and the replies poll use this person's sender id (feedback.test.ts T22, R-319) | feedback.test.ts; panel UAT |
| AuthProvider signOut/lost | other tabs follow sign-out (storage event) | still works: signing out in one tab signs out the others | existing AuthProvider tests |

## Who sees what

| Role / state | Sees | Can do |
|---|---|---|
| Member, account read fails or hangs (new, returning, offline after the read) | after 15 s: "We couldn't open your account" | Try again, Sign in again |
| Member, normal start | unchanged (Sign in, or the app) | as today |
| iPhone member typing a number | "Done" bar above the pad | close the pad, reach the button |
| Member making a new routine | "Save routine" (main), "Start routine" | save and go back, or start |
| Member editing an existing routine | "Start routine" (as today) | as today |
| Member on busy gym Wi-Fi (61st start in an hour, about the 20th-30th member) | "Too many people tried to verify on this network..." | wait, or switch to mobile data and try again |
| Owner / staff on a shared computer | only their own help questions | ask, rate; sign out clears them |
| Not signed in on the panel help page | questions only in this tab | ask |
| New member on the join screen, taps "Verify later" or Android Back (TF-210) | the app opens, as designed; never "Kilograms or pounds?" from a database clash | verify later on the Gym tab |

## Other side

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| Member verifies with WhatsApp (now allowed past the 10th) | gym owner/staff | member list and "joined" news as today | existing panel refresh | as today (seconds, next poll) |
| Member is refused for a busy network | nobody else | none | none | n/a |
| Owner signs out of a shared computer | next person | an empty "Your questions" | none needed | at once |
| Member saves a new routine | nobody else | none (routines are personal) | none | n/a |
| Member taps "Verify later" (TF-210) | nobody else | none (the gym is remembered on this phone only; no join is made) | none | n/a |
| F394, I22, G27 | nobody else | none (one person's own screen) | none | n/a |

## Source of truth and refresh

- Account: phone SQLite meta (`ACCOUNT_KEY`); read at start-up and on "Try again".
- Routine: phone SQLite; the Workout tab reloads on focus.
- Verify limits: D1 `phone_code_asks` (server); the app reads the answer of each start.
- Help questions: browser storage per gym and person (slice 1); replies polled from `/api/help/replies` as today.

## Android vs iPhone

Only I22 differs: the Done bar is iPhone only. Everything else is shared code and looks the same.
