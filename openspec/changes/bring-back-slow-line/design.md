# Design

Read at 1124d4e97; c899072c9 changed only papers. Paths are under apps/mobile/. The same code runs on Android and iPhone.

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| D1 the words after a sign-in (accountStore, gymFirst, WelcomePhone, WelcomeGoogle) | welcome sign-in page, phone number sign-in, refused account, verify a gym membership, delete for a member under 18 | still works: welcome sign-in page, phone number sign-in and refused account; still works: verify a gym membership; still works: delete for a member under 18 (drawnJoinMore.test.ts, joinBeforeRelease.test.ts, backupNote.test.ts, part `u1011`) |
| D2 the read of the saved copy (copySync pullCopy) | sign-in on a new phone, Bring back my workouts, restore question, first copy after an update | still works: sign-in on a new phone and Bring back my workouts; still works: restore question and first copy after an update (cloudCopy.test.ts, restoreChoice.test.ts) |
| D3 no write during a workout (copySync bringBackCopy) | copy after a workout, Welcome back to a gym, workout that is open | still works: copy after a workout, Welcome back to a gym and workout that is open (slowJobsStop.test.ts, unitsAndGymComeBack.test.ts) |
| D4 the halt flag (copySync haltCopyAndWait) | Delete my account, account that is gone on the server | still works: Delete my account and account that is gone on the server (copyHaltWait.test.ts, deadAccount.test.ts) |

Panel, HQ, watches and website: not touched. No server call has a new name or field.

## Who sees what

| State | Sees |
|---|---|
| Signed in, saving her workouts here failed, "Backup and restore" | "You are signed in. We could not check for saved workouts yet. Tap “Bring back my workouts” to try again." |
| The same, the workouts came in by themselves later | the line is gone |
| The same on the WhatsApp number page | "You are signed in. If you have saved workouts, they come in by themselves." |
| The same after she verified her gym membership | she is in the gym, and the same sentence one time |
| Not signed in, the sign-in itself failed | "Could not sign in with Google. Check your internet and try again.", as before |
| New phone, 501 or more saved items, slow internet | the same waiting page as before; then her workouts |
| A workout is open when the read ends | her workout, with no change; the saved ones come in after it |
| "Bring back my workouts" tapped, and a workout opened before the read ended | "Finish your workout first, then try again." |
| No internet | the same words as before |
| No account, sample data, under 18 | as before |

## Other side

| Act | Who must know | How fast |
|---|---|---|
| Her workouts come in | only the member, on her phone | in the same try |
| "Delete my account" during a long read | our server, as before | after the part of now, at most 20 seconds |

Source of truth: the stored account (`getStoredAccount`), and `MERGE_PENDING_KEY` ("bring back first") for a read that is still owed.

## D1. L4: true words after a known sign-in

The exact order (`src/store/accountStore.ts`, `signIn`): the account is known (line 272); the saved copy comes and goes in (lines 281 to 302); her profile names no gym, so there is no "Welcome back" page (line 311) and `complete()` opens the app (line 325); then the second bring-back (line 328) or `settleBringBack` (line 345) fails in the phone's own database. The `catch` (lines 350 to 353) takes "Could not sign in with Google…" for every fault that is no `AccountError`, and stores it as the line of "Backup and restore". A member with a gym leaves at line 320, before these steps. So this is the returning member with no gym, as suspected.

When is the account known? `signIn` begins with `const tapAt = Date.now();` (directly after the `busy` question). In the `catch`:

1. `const stored = await getStoredAccount()`, with its own catch that logs and gives null.
2. `known` is true when `stored` is there and `stored.since >= tapAt`. An older stored account is never "known": it is the account from before this tap. This also covers a write that fails inside `adoptSignIn` after `setStoredAccount` (`account.ts` lines 191 to 203): there the account is stored, and the store does not know it yet.
3. A member under 18 (the branch of `profileUnder18()`): `known` stays false. A `let young = false;` is set to true at the start of that branch.
4. With `known`, when the account in the store is not this one (`get().account?.since !== stored.since`): `set({ ...accountKnown(stored), configured: true }); watchCloudCopy(); forgetCopyStamp();`. Then `copyAfter = true;` and `await markSignIn(false)` with a catch that logs. The `finally` starts the copy, as today; "bring back first" is stored already, so nothing goes up before it.
5. The words: an `AccountError` keeps its own; else with `known` `ACCOUNT_WORDS.notBackYet`; else `ACCOUNT_WORDS.couldNotSignIn`. The answer says `signedIn: known`. The kind of the answer stays 'error', so `afterSignIn` on the welcome sign-in page does what it does today.

Words, one for each place:

| Place | Words | New |
|---|---|---|
| "Backup and restore" (`note`, and `PhoneBackup.tsx`, which shows `r.words`) | `ACCOUNT_WORDS.notBackYet`: "You are signed in. We could not check for saved workouts yet. Tap “Bring back my workouts” to try again." | yes; member-words: cold read owed |
| WhatsApp number page (`WelcomePhone.tsx`, `backUp`): with `r.signedIn` this line alone, without `PHONE_ACCOUNT_WORDS.backupOff` | `PHONE_ACCOUNT_WORDS.comeLater`: "You are signed in. If you have saved workouts, they come in by themselves." (after `SIGN_FIRST_WORDS.comeByThemselves`) | yes; member-words: cold read owed |
| Gym page after "verify your gym membership" | `PHONE_ACCOUNT_WORDS.comeLater`, one time, where `backupOff` shows today | the same |
| Older Google page (`WelcomeGoogle.tsx`): with `r.signedIn` | `SIGN_FIRST_WORDS.notBack` | no |

The gym page: `src/onboarding/gymFirst.ts`, `watchProofSignIn(signIn, onFail: (signedIn: boolean) => void)`; the answer's type gets `signedIn?: boolean`; an error answer calls `onFail(r.signedIn === true)`, a throw calls `onFail(false)`. `gymFirstApi.ts`: a new state `backupLater: boolean` (false at the start); the call sets `{ backupNote: true, backupLater: signedIn }`; `showBackupNoteOnce` shows `comeLater` when `backupLater` is true, else `backupOff`, and sets both to false.

The line goes away by itself: `accountStore.ts` holds `let waitingNote: string | null = null;`. The three places that say "signed in, but not brought back" (no answer to the read, the first bring-back not good, the `catch` with `known`) write their line there too. New `export function savedWorkoutsCameIn(): void`: when `note` is still `waitingNote`, `note` becomes null; `waitingNote` becomes null. `copySync.ts` `copyOnce` calls it (lazy import, with a catch that logs) when `mergePending` was true, the bring-back is good and `MERGE_PENDING_KEY` is no longer '1'. Another line that came meanwhile stays.

## D2. L5: a slow part does not throw the others away

By reading: `pullCopy` (`src/cloud/copySync.ts` lines 329 to 347) asks for 500 items at a time, `copyApi.ts` ends each question after 20 seconds, and one lost answer returns with nothing: the parts in `all` are gone. The next try begins at the first item.

Repair in `pullCopy`:
- `export const SLOW_PAGE = 50;`, `const GOOD_BEFORE_BIG = 3;` and `const MAX_ROWS = 100_000;` (the same limit as 200 parts of 500 before).
- `let size = PAGE; let lost = 0; let good = 0; let rows = 0;` and a loop `while (rows < MAX_ROWS)`.
- A lost answer with failure 'offline' and `lost` 0: `lost = 1; size = SLOW_PAGE; good = 0;` and the same place is asked again. With `lost` 1, or with another failure: it ends as today (`readOffline` is set only then). So a read ends only when the same place is lost two times in a row.
- A good part: `lost = 0; rows += r.data.rows;`. The end is `r.data.rows < size || !r.data.last`, with the size that this question had. Then, when the size was `SLOW_PAGE`: `good += 1`, and at 3 `size = PAGE; good = 0`.

The server takes each size from 1 to 1000 (`supabase/migrations/0032_member_cloud.sql` line 192). A phone with no internet gets its answer at once, two times. A line that holds the call for its whole 20 seconds takes 40 seconds to say so, not 20; the page shows its "slow" line from 15 seconds on, as before.

Not built: keeping the parts for a later try. Another phone can change an item between the two tries, and the older one would come in.

## D3. Nothing is written during a workout

Today `copyOnce` asks only before the read, and a slow read can take minutes. `bringBackCopy`: a new answer `{ ok: false, failure: 'workout' }`. It asks `useActiveWorkout.getState().active` (lazy import, as `copyOnce` does) two times: after the read and before the exercise library step; and again as the first thing inside the write job, beside the `copySitting()` question. Open = nothing is written, and `MERGE_PENDING_KEY` is not touched. The copy after the workout reads again.

- `copyFailureWords` takes 'workout' and gives `ACCOUNT_WORDS.finishWorkoutFirst`.
- Two places end "bring back first" after a second bring-back without a look at its answer. Both now look: `accountStore.ts` `signIn` (line 328): with `!again.ok`, `profileWaits = true`; `finishRestoreAfterRelaunch`: `settleBringBack` runs only when the second one was good or was not needed. `takeSavedProfile` and `welcomeBackMark.ts` look already.
- `bringBack` in `accountStore.ts` asks before the read, as today, and gives the same words after it.

## D4. "Delete my account" does not wait for a long read

`copySync.ts`: `let halted = false;`. `haltCopyAndWait` sets it to true in its first line; `setCopyPaused` sets it to false, with each value. `pullCopy` reads it before each question: true = `{ ok: false, failure: 'not-ready' }`, and nothing is written. The question that runs now ends by itself, at most 20 seconds later, inside the 60 seconds that `haltCopyAndWait` waits.

## Proof

L4 and L5 are proven by unit tests on the real database (the app's own SQL, in memory: `test/helpers/realDb.ts`). The phones of the cloud test have no account of their own and no slow line, so no phone flow can show them. The phone parts named in the tasks prove only the neighbours.
