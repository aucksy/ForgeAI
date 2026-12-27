# Design

Copied on 25 Dec 2026 from openspec/changes/join-one-journey, where this part was planned and read by a critic. The code has changed since then: read each file again before the build, and correct this page first.

<!-- from design-answers.md -->
## D3. F474: ask the server before "Welcome back" (apps/mobile, supabase)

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

Read in code, not seen on a phone. "Kept phone" = the app data is still there (case a or b of D3). "Empty phone" = a new or cleared phone where the person signs in and their saved copy names a gym; the mark `welcome_back` holds it. The empty phone works on Android and iPhone.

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
| fault 6 | We could not save your setup. Nothing is lost. Try again. |
| fault 7, BACK_FIND_WORDS.none | No gym on MettleUp has {number} on its member list. To join your gym, scan the QR code at its front desk. |

Limit: if the server gave no answer on "Welcome back", a person with a deleted account still gets "Sign in as ..." or erase. The next start asks again.
