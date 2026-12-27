# Design

Copied on 25 Dec 2026 from openspec/changes/join-one-journey, where this part was planned and read by a critic. The code has changed since then: read each file again before the build, and correct this page first.

No new design: no new page; two lines of words, one label and one error line change.

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| A the start question of the gate (restoreGateRun askRestoreGate) | normal start, lost sign-in on this phone, start with no internet | still works: normal start asks the server nothing; lost sign-in on this phone keeps its card; start with no internet shows "Welcome back" |
| A the erase (useOnboarding erase, keepLinksOver) | Erase and start fresh, erase in Settings, delete my account | still works: Erase and start fresh, erase in Settings and delete my account do as before |
| A forgetDeadAccount | join after the gym started her again | still works: join after the gym started her again |
| C fault 4 the link of the join form (JoinQuiet) | join from a gym link, join from the Gym tab | still works: join from a gym link and join from the Gym tab keep "Not your gym? Other ways to start" |
| C fault 5 the join of a found gym (gymFirstApi joinBackGym) | one gym found with the saved name | still works: one gym found with the saved name joins with no form |
| C fault 6 the end of the setup (finishOnGymTab, onFound) | Verify later for a new member, join of a new member | still works: Verify later for a new member and join of a new member ask the 2 setup questions when the save fails |

Panel, HQ, watch and website: no code. The panel's "Start as a new member" is read only.

## Who sees what

| State | Sees |
|---|---|
| Real member, Android, old data came back, account exists | "Welcome back", as now |
| The same, no internet, or the server is slow, wrong or old | "Welcome back"; asked once more when the internet comes back |
| Person of a test gym, started again by the owner, no workout after it | the new member pages; nothing of the old person |
| The same, with a workout after it | the app with all data, then once the sign-in page with "Not now" |
| Member who deleted the account on another phone | the app with all data, then once the sign-in page with "Not now" |
| Under 18 | the app as now: this gate never asks them |
| iPhone | the gate never runs; only the kept "Welcome back, {name}" page asks (fault 1) |
| "Welcome back", another gym found | "Join {gym}" and "Skip for now" |
| "Welcome back", no gym found | the note with the next step: scan the QR code |
| "Welcome back", the save fails | "We could not save your setup. Nothing is lost. Try again." |
| "Welcome back", the proof is too old | the form, with "Too much time has passed. Verify your number with WhatsApp again." |

## Other side

| Act | Who sees it | How fast |
|---|---|---|
| The owner of a test gym taps "Start as a new member" | the phone, at its next start | 3 seconds after the start |
| The member's app asks if the account exists | nobody: nothing is written | - |

## D0. Read against the code of 27 Dec 2026 (this part wins over D3 and D6)

Already there, do not build again:
- Server: migration 0175 holds `test_account_resets`, `member_account_state` and the row that `_test_account_reset` writes. Only a gym with `owner_test_gym` can reset a person (`NOT_TEST_GYM`), so no member of a normal gym can get the answer `reset`.
- App: `apiAccountState(userId, limitMs)` in src/cloud/copyApi.ts (3 seconds, never throws, odd answers are a failure). `forgetAccountHere()` and `forgetDeadAccount()` in src/cloud/account.ts. `keepLinksOver` in src/shop/pendingInvite.ts. Fault 2 of D6 is built. Fault 3 is covered by the new question of the gate.

To build:

**A. The gate asks (Android).** `goneStep({ state, newerWorkouts, open })` in src/onboarding/restoreGate.ts, pure, answers `'erase'`, `'forget'` or `'stay'`: `reset` with 0 newer workouts and no workout in progress = erase; `reset` with 1 or more, with a workout in progress, or with a count or a look that failed = forget; `gone` = forget; `here` and every failure = stay.
`settleGone(account)` in src/onboarding/restoreGateRun.ts asks `apiAccountState(account.userId)`, counts `workout_sessions` with `started_at` after `at`, asks `workoutInProgress()` (onboarding/db/dataActions.ts; a workout in progress stands only in `meta`), and acts. It returns `'left'` (the page is left), `'stay'` (a clear `here`, or the step did not work) or `'noanswer'`.
- Before an erase or a forget: look again that the gate's store holds this account, that `phoneWay` is false and that `useAccount` is not busy; if one is wrong = stay. Then set the view to `checking` with `settling: true`, so no button of "Welcome back" can be tapped in this time.
- erase: `keepLinksOver(() => useOnboarding.getState().erase({ lastTry: true }))`. Only a THROW = back to `signFirst` (nothing was deleted). Each returned list, also one with failed steps, = `openRestoreGate(true)`: the phone is empty then, and `erase` itself finishes the failed steps at the next start.
- forget: `forgetDeadAccount()`. True: clear `UPGRADE_SEEN_KEY`, then `openRestoreGate(true)`. False = back to `signFirst`.
`askRestoreGate`: when the answer is `signFirst`, it writes the account into the store together with view `checking` and `settling: true`, calls `settleGone`, and shows `signFirst` for `'stay'` and `'noanswer'` (`'noanswer'` also sets `askAgain: true`).
Time: the question takes 3 seconds at most. A forget can take 11 seconds more, an erase 8 seconds more. While `settling` is true, app/_layout.tsx draws a spinner (testID `restore-settling`) in place of the empty page. This is only on a phone that would show "Welcome back".

**B. "Welcome back" asks again** when `askAgain` is true: at the moment the internet comes back; or, when the phone was online, when the app comes back to the front. `askGoneAgain` clears `askAgain` and calls `settleGone`, never two at once; with no answer (also a sign-in in between, or a forget that did not work) `askAgain` goes back to true. Only while `phoneWay` is false and `useAccount` is not busy. The page stays usable during the question; A closes it before anything goes.

**C. The faults of D6** (both phones):
- 1: WelcomeScreen, where it reads the mark: `settleBackMark()` in src/onboarding/welcomeBackMark.ts asks for the stored account. Only `erase` acts: `keepLinksOver(erase({ lastTry: true }))`, then `welcomeRound` in the onboarding store goes up by 1. app/_layout.tsx gives it to the welcome as its `key`, so the page starts new: no old count, answers, unit or name stay. All other answers: as now. From the moment the mark is read until this ends, WelcomeScreen draws only the spinner of A, and Android Back waits. `settling` stands in the small store `useBackSettling` (welcomeBackMark.ts), not only in the page: the erase lets the gym go, its colours go, and app/_layout.tsx draws the whole app afresh. The end of the erase clears it, also when the erase throws. The question is asked once in each run of the app; a mark that was written in the same run is not asked about.
- 4: `otherWaysLabel` in onboarding/components/JoinQuiet.tsx, used in all 3 places of the link (offline or failed, gym not found, found). WelcomeScreen passes "Skip for now" from the found-gym page and from the page with no code.
- 5: onboarding/gymFirstApi.ts: `joinBackFound` and `joinBackGym` write the words in `error` in the same `setState` that changes the form.
- 6: `keepWelcomeBack()` in onboarding/phoneSignInApi.ts: when `readWelcomeBack()` holds a mark, it keeps `saveFailed` in the store and answers true. All three ends ask it before the setup questions: `finishOnGymTab` in WelcomeScreen, the catch of `onFound` in gymFirstApi.ts (rows 8 and 9, the main way), and the catch of the found gym in phoneSignInApi.ts. WelcomeScreen then shows the small page `SetupNotSaved` (components/AccountStuck.tsx, the same look as "We couldn't open your account") with one button, "Try again" = `saveSetupAgain()` in gymFirstApi.ts, which goes to the same end once more. Android Back on this page calls `saveSetupAgain()` too, so a verified join keeps its landing. The lock against a second save is `saving` in `useStraightIn`, and the button reads it. `finishStraightIn` clears `saveFailed` each time it ends with 'in' (Android Back saves too), and the erase step `gym-first` clears the whole store. This is better than an error line, because each of these ends leaves the page that would hold the line.
- 7: `BACK_FIND_WORDS.none` in onboarding/welcomeBack.ts. Android cuts a toast to two lines, so a note of more than 80 letters is drawn by LaterNoteHost on Android too, for 1 second for each 15 letters (at least 4.5 seconds).

**Limits, on purpose:**
- Only a workout that started after the reset, or one in progress, stops an erase. A new routine, a photo, a weight, or a workout written for an earlier day does not. An erase can only follow the reset of a person of a TEST gym.
- When the old sign-in still works for some minutes, or cannot be renewed because there is no internet, the gate opens the app and writes its mark, as now. That phone is not asked again.
- An iPhone that was set up from an iCloud backup is not asked. Only the kept "Welcome back, {name}" page asks there.
- Before the build: migration 0175 must be live (task 0.2). Without it every answer is a failure, and all stays as now.

<!-- from design-answers.md -->
## D3. F474: ask the server before "Welcome back" (apps/mobile, supabase)

D0 wins where this part differs.

Proven in code: the screen shows when the phone has a stored account, no install mark and no sign-in. Phone backup keeps the first and drops the other two. The mark is new since 0.85.0. So there are two ways to this screen, and neither is proven as his case:
- (a) 0.84 was on the phone and 0.86.0 was installed over it: a stored account, no mark, and a sign-in that the server refuses because the account is deleted;
- (b) the app was deleted and phone backup put the 0.84 data back.

Task 8.1 tests both. If the old sign-in is less than 1 hour old, case (a) opens the app with no "Welcome back"; the gym link then follows fix d of D2. The fix works for any cause, because it reacts to the stored account and not to how it came back.

Server (in the group A migration):
- table `test_account_resets(user_id uuid primary key, at timestamptz not null default now())`, RLS on, no grants. `_test_account_reset` adds a row. A `keep_rules` row (`age`, `at`, 365, no function, no notice line) deletes it after 1 year. The id belongs to a deleted account.
- `member_account_state(p_user uuid) returns jsonb`, for anon and authenticated: `{"state":"here"}` when the account exists, `{"state":"reset","at":<milliseconds>}` when it is in that table, else `{"state":"gone"}`. It returns nothing else. The ids are random, so they cannot be guessed.

App, in `askRestoreGate`, only after the present check says `signFirst`: call `apiAccountState(userId)` with a 3 second limit. Pure rule `goneStep({state, newerWorkouts})` in onboarding/restoreGate.ts. `newerWorkouts` = `SELECT COUNT(*) FROM workout_sessions WHERE started_at > <at>`, also with unfinished workouts:

| Server answer | On the phone | What happens |
|---|---|---|
| here | any | "Welcome back" (now) |
| offline, timeout, error, old server | any | "Welcome back" (now) |
| reset | no workout after the reset | erase this phone's app data, open the new member screens |
| reset | a workout after the reset | the same as gone |
| gone | any | **never erase**. Keep everything, forget the dead account, open the app |

Why gone never erases: routines, body weight, photos or an unfinished workout can be the only copy of a real member. Only the owner's reset can start an erase. The server lock (D4) allows it for a listed test number, or for a person with no number after the owner types REMOVE. It refuses every person with another number.

Erase uses the existing `useOnboarding.getState().erase({ lastTry: true })`. When it ends and the start status is `welcome`, call `openRestoreGate(true)`. Without that call the gate holds the app again after the set-up. If the erase throws, "Welcome back" shows. The gate stays `checking` (the start screen) until it ends.

"Forget the dead account": the local half of `deleteAccount`, moved into `forgetAccountHere()` in cloud/account.ts and used by both. A later sign-in then works, because no old owner is stored. The gate also clears `UPGRADE_SEEN_KEY`, so the existing one-time sign-in screen (R-1058, with "Not now") opens and the member can back up again. The "not being backed up" card does not show here, because it needs a stored account.

If the phone was offline at the start and comes online on "Welcome back", RestoreSignIn asks once more, only while the phone sign-in step is closed and `useAccount` is not busy. It looks at both again just before an erase.

Accounts reset before this change goes live are not in the table. They count as "gone", so their old data stays. For those test phones, clear the app's storage once.

iPhone: this gate never runs there. A new iPhone install starts on the welcome. The rest of the journey is in D6.

## D6. "Welcome back": the whole journey (apps/mobile)

D0 wins where this part differs. Read in code, not seen on a phone. "Kept phone" = the app data is still there (case a or b of D3). "Empty phone" = a new or cleared phone where the person signs in and their saved copy names a gym; the mark `welcome_back` holds it. The empty phone works on Android and iPhone.

| # | Way in | Button or event | Ends at |
|---|---|---|---|
| 1 | Kept phone | Google, right account | the app as it was |
| 2 | Kept phone | Google, another account | stays, "Sign in as ..." or erase |
| 3 | Kept phone | phone number, then Back | back on "Welcome back" |
| 4 | Kept phone | phone number, signed in | the app as it was |
| 5 | Kept phone | Other ways, "Use without an account" | the app; the "not backed up" card |
| 6 | Kept phone | no internet, "Start a workout" | the app; the next start asks again |
| 7 | Kept phone, opened by the QR | any of 1, 4, 5, 6 | the QR's page, by the table in D2 |
| 8 | Empty phone, gym code known (QR or link) | "Verify with WhatsApp" | on the list: Workout + card. Not on the list: "Ask the desk to add me", then the D2 table |
| 9 | Empty phone, no code | verify, one gym with the saved name | joins it: Workout + card, or the ask card |
| 10 | Empty phone, no code | verify, one other gym | that gym's join form, "Join {gym}" |
| 11 | Empty phone, no code | verify, several gyms | "Pick your gym" |
| 12 | Empty phone, no code | verify, no gym | Workout tab with a note |
| 13 | Empty phone, no code | the number belongs to another account | "Use another number" or "Verify later" |
| 14 | Empty phone | "Verify later" or Android Back | Workout tab with a note, saved profile kept |
| 15 | Empty phone | app closed on this screen | the same screen again |

A real member ends as the table says. A reset member must not get any of it: rows 1 to 7 by D3, row 15 by fault 1 below. Rows 8 to 14 cannot start for a reset member, because the reset deleted the saved copy.

Faults found in the code, and the fix of each:

| # | Fault | Fix |
|---|---|---|
| 1 | Row 15: the account was reset while the app was closed, and "Welcome back, {name}" still opens | WelcomeScreen, where it reads the mark: ask `apiAccountState` (3 second limit). Only `reset` with no workout after it acts: `erase({ lastTry: true })`, then the new member screens. Every other answer: as now. Both phones |
| 2 | Row 7: the kept gym link shows "You're already in" for a join that the gym removed | D2 fix d |
| 3 | Rows 1 and 4: the person deleted their account on another phone and signs in again. The app says that another person's workouts are here | `forgetAccountHere()` of D3 runs before the sign-in shows |
| 4 | Row 10: the link says "Not your gym? Other ways to start" but opens the app | JoinQuiet gets an optional prop `otherWaysLabel`; this place passes "Skip for now" |
| 5 | Row 10: the proof is too old, or the join fails. The form changes and the reason is lost, because the words went to a screen that is gone | `joinBackFound` and `joinBackGym` put the words in the store's `error`, which JoinQuiet already shows |
| 6 | Rows 9, 10, 14: the save of the setup fails. The app then asks the 2 setup questions, and those answers can replace the saved profile | In `finishOnGymTab`, when `readWelcomeBack()` still holds a mark: do not call `stepsAfterJoin()`. Stay, and set the store's `error` to the words below. A second tap tries again |
| 7 | Row 12: the note names no next step | New words below |

Words (final; Gemini pass 22 Dec 2026, shortened by hand):

| Where | Text |
|---|---|
| fault 4, link | Skip for now |
| fault 5, too old | Too much time has passed. Verify your number with WhatsApp again. |
| fault 6 | title: We could not save your setup; line: Nothing is lost. Try again.; button: Try again |
| fault 7, BACK_FIND_WORDS.none | No gym on MettleUp has {number} on its member list. Your gym may have another number for you, or it may not use MettleUp yet. If there is a MettleUp QR code at its front desk, scan it to join. |

Limit: if the server gave no answer on "Welcome back", a person with a deleted account still gets "Sign in as ..." or erase. The next start asks again.

## Which test proves which scenario

| Scenario | Test |
|---|---|
| reset, gone, here, no answer, a workout after the reset, a workout in progress, the erase fails, internet comes back | restoreGateSettle.test.ts; on the phone uat-r1291-account-gone.yaml (gone, reset) and uat-rel-r1054-restore.yaml (no answer) |
| old app updated, old data put back | the same phone flow: `reinstall=1&state=reset` is a phone with the old data, no sign-in and no mark |
| fault 1, 4, 5, 7 | welcomeBackKeeps.test.ts, r1061WelcomeBack.test.ts, r1061BackNoCode.test.ts; on the drawn page: drawnJoin.test.ts |
| the spinner on the kept page, also when the app is drawn afresh; one question in each run; the whole note; the save through Android Back, also after a verified join; one save at a time | drawnJoin.test.ts, laterNoteToast.test.ts, welcomeBackKeeps.test.ts |
| "Welcome back" asks again when the internet or the app comes back | drawnRestore.test.ts (the page), restoreGateSettle.test.ts (the rules) |
| the second question gets no answer too | restoreGateSettle.test.ts |
| nothing stays behind after an erase | r917EraseForgetsGym.test.ts, eraseSavedProfile.test.ts |
| fault 6 | unitsAndGymComeBack.test.ts with a real database; on both phones uat-join-signin-order.yaml and ios-join-signin-order.yaml, STEP pounds |
| each "still works" | the parts u942, u1140 and u1131c, the update proof of the whole round, and the tests that exist now |
