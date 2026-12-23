# Design, second part: true answers, landing, welcome back (F475, F477, F474)

Taken over on 23 Dec 2026 from join-answer-fixes (groups B and C; critic of 22 Dec answered there). Changes made here:
- The table of all starts is now in design.md. The table in D2 below stays only for the END of each start.
- D2: every row "Find my gym" and "Remembered gym" now runs in the one engine (design.md B3), so fixes a to d cover it.
- D3, server part: `test_account_resets` and `member_account_state` come with migration 0175 (Admin chat). The app works without it: an old server gives "Welcome back", as now.
- D6 rows 9 and 12 (no gym has the number): the proof is kept (design.md B2), so a scan in the next 15 minutes needs no second WhatsApp.
- D6, iPhone: rows 8 to 15 were read in code only. Task 7.1 walks each of them on an iPhone simulator BEFORE the fixes, because F481 showed that this reading can be wrong.
- D3 and D6 fault 1: the erase runs inside `keepLinksOver` (design.md A2), so the gym of the QR stays (S23).
- D1 "Join again" and D2 fix b use `finishInvite`; the start-up order in _layout.tsx is: verified landing, skip landing, waiting link, check-in link, running verify (/verify-gym), held join (A4), "Find your gym" (A3).

## D1. F475: one result for each kind of failed answer (apps/mobile)

`DeskRead` (shop/membership.ts) becomes `'in' | 'waiting' | 'declined' | 'notSent' | 'offline' | 'noAnswer' | 'gone'`.

| Server call ends with | Result |
|---|---|
| the call never reached a server (error kind `offline` and status 0) | `offline` |
| error kind `BAD_KEY` (relink or membership) | `gone` |
| `timeout`, any other error, or an answer that cannot be read | `noAnswer` |
| no such function | as now (`notSent`) |

`classifyRpcError` also says `offline` for a server error whose text holds "timed out" or "network". Do not change it (many screens use it). These functions look at the status too.

Order in `apiDeskRead`: relink never reached a server -> `offline`; relink timeout -> `noAnswer`, with no second call; relink BAD_KEY -> `gone`, with no second call; any other relink error -> read the membership, as now.

New `apiRelinkRead(key)` returns `'linked' | 'notLinked' | 'offline' | 'noAnswer' | 'gone'` (no such function -> `notLinked`). `apiRelink` stays and returns `(await apiRelinkRead(key)) === 'linked'`.

`AskDeskAnswer` gets the problem `GONE` for BAD_KEY in `apiAskDesk`.

Words (final; clarity pass with Gemini on 22 Dec 2026, facts corrected by hand):

| Key in COME_BACK_WORDS | Text |
|---|---|
| offline (unchanged) | You are offline. Tap “Try again” when you are back online. |
| noAnswer | The gym did not answer. Wait a moment, then tap “Try again”. |
| cardOffline | You are offline. Tap “Refresh” when you are back online. |
| cardNoAnswer | The gym did not answer. Wait a moment, then tap “Refresh”. |
| goneTitle(gym) | This phone is no longer joined to {gym} |
| goneLine | This phone's link to the gym has ended. Join again to connect to the gym. |
| joinAgain | Join again |

The `card...` pair is for each place whose button says "Refresh": the Gym tab, and the "Request sent" view.

A sent request never looks lost: when `left.kind` is `desk`, `offline` and `noAnswer` keep the "Request sent" view, with `cardOffline` or `cardNoAnswer` as its line and "Refresh" as its button. The plain card with "Try again" is only for a member with no sent request.

`gone` in the verify cards: new view `gone` in `notOnListShow`: title, line, main button "Join again", ghost "Skip for now". "Join again" calls new `joinAgain()` in gymFirstApi.ts:
1. stop the poll, drop the left mark, call `gymLetGo()`, then `forgetDeadAccount()`;
2. host `welcome` with a held join: keep code, gym name, names and choices, set `joined: false`, save it, set `joined` to the same gym, step `form`. `welcomeJoinView` then draws the join form with the name filled in;
3. any other host: `clearJoined()`, then the screen opens `/j/<code>` (InviteScreen stays there and becomes a fresh join; verify-gym replaces to it).

`gymLetGo(key)` (shop/gymActions.ts, exported) does nothing when the present link does not hold that key, so a late answer of an old gym never removes a new gym. Every caller passes the key it asked with. In this file "`gymLetGo()`" always means this. It runs the same steps as `lostKey` for BAD_KEY. Those steps already run for BAD_KEY in every other gym call. It never deletes workouts.

`forgetDeadAccount()` (new, cloud/account.ts): ask `apiAccountState` for the stored account (3 second limit); on `reset` or `gone` call `forgetAccountHere()`; on every other answer do nothing. Why: a reset deletes the account, but the phone still stores it. After its sign-in ends, every WhatsApp verify would stop with no answer, and before that the new member would get no backup. The invite page calls it too, before a removed join becomes a fresh join (D2).

verify-gym.tsx: its "no gym" effect goes to `/shop` when the link is gone. New ref `leaving`; "Join again" and "Skip for now" set it to true before `gymLetGo`; the effect returns when it is true.

"Skip for now" on the `gone` view calls `gymLetGo()` first, then goes where it goes now.

A second reader can remove the link while the card is open. So `readComeBack` with a joined hold and no link sets `gone`; it must not return in silence.

Gym tab (MembershipCard): BAD_KEY on a read or on "Refresh" calls `gymLetGo()`. The Gym tab then shows its join screen with the existing line "This phone is no longer joined to the gym. Join again with its code."

`deskAskFront`: `noAnswer` counts as waiting; `gone` calls `gymLetGo()`.

## D2. F477: every start of a join and where it ends (apps/mobile)

Proven: InviteScreen leaves for the Workout tab when `held` is in memory and the step is `found`. So the brief's first theory (no exit at all) is wrong. Four gaps remain in code. None is proven as his case, and the join code in his Preview (5a94e643f) and in 0.86.0 is the same. Task 5.2 reproduces first:
- a. The app closed while the request waited. `held` is only in storage, and only the welcome reads it. The link's page opens with no `held` and draws "You're already in".
- b. `takePendingInvite()` clears the saved code only if it is also in memory. After a restart the old code can open the invite page over the Workout tab.
- c. `deskAskFront` finds the add, asks for the card, and leaves the app on the invite page.
- d. The gym link is in the app data, so an update or phone backup keeps it. After a reset the server knows no such join, but a QR scan still draws "You're already in" and asks the server nothing. This fits a phone that came through "Welcome back".

Every start of a join:

| Start | Screen | End when verified | End when the desk adds later |
|---|---|---|---|
| Welcome: QR, link, Play link, typed code | welcome | Workout + card (now) | Workout + card (now, or by deskAskFront) |
| Welcome back, finds the gym | welcome | Workout + card (now) | same |
| QR, link or typed code in a set-up app | /j/CODE | Workout + card (now) | **Workout + card (fix a, c)** |
| Same, app closed while it waits | /j/CODE | **Workout + card (fix a, b)** | **Workout + card (fix a, b, c)** |
| Switch from another gym | /j/CODE | Workout + card (now) | **same fix** |
| Find my gym | /j/CODE?from=find | Workout + card (now) | **same fix** |
| Remembered gym on the Gym tab | /j/CODE?from=door | Gym tab (now) | **Gym tab** |
| Check-in poster | then=checkin | the check-in (now) | **the check-in** |
| Verify from the Gym tab | /verify-gym?from=gym | Gym tab (now) | Gym tab (now) |
| "Welcome back" on a kept phone, opened by the QR | /j/CODE after the sign-in | **Workout + card (fix a, b, d)** | **same fix** |
| Note tap | any | Workout + card (now) | Workout + card (now) |
| Member scans the QR again, nothing waits | /j/CODE | the "already in" page stays | not applicable |

New pure file `shop/inviteLanding.ts`:
- `inviteAsks({standing, progress, savedJoined, deskAsk})`: true when standing is `same`, no progress card shows, and either a saved held join of this code has `joined: true` or the kept membership answer has `deskAsk`; false when this gym's verified card was already shown.
- `inviteLanding(read)`: `in` -> `verified`; `waiting` -> `gymTab`; `gone` -> `joinAgain`; everything else -> `stay`.

InviteScreen on opening (once for each code, after the gym store is loaded): read the saved hold with new `readSavedHeld(code)` (no change to the store, nothing dropped) and `readKeptMembership`. If `inviteAsks` is true, show the page's existing spinner and call `apiDeskRead` once:
- `verified` -> `toVerified()`;
- `gymTab` -> `clearJoined()`, `requestGymSection('gym')`, replace `/shop`. With `then=checkin` it stays, because a gate visitor needs "Check in now";
- `joinAgain` -> `gymLetGo()`, `forgetDeadAccount()` and `clearJoined()`; the page becomes a fresh join by itself;
- `stay` -> the page as now.

Fix d: standing `same`, `inviteAsks` false, no `then=checkin`: draw the page at once, with no spinner, and call `apiDeskRead` once behind it. Only `gone` changes the page (`gymLetGo()`, a fresh join). Every other answer changes nothing.

Time limit: the opening read stops after 5 seconds in InviteScreen and counts as `stay`. (`apiDeskRead` alone can take 45 seconds.) A late `in` still lands through fix c.

A finished join must not send a later scan away from "Check in now":
- each place that reads `in` (the verify cards, `deskAskFront`, the Gym tab card, InviteScreen) also clears the saved hold with `saveHeld(null)` and saves the new membership answer, which has no `deskAsk`;
- if the verified card of this gym was already shown (new export `verifiedShown(gym)` in shop/verifiedNote.ts, reads `shownThisRun`), `in` counts as `stay`.

Fix c: InviteScreen remembers the verified card's gym name at mount. When that value changes from null to this gym while the page shows "already in", it calls `toVerified()`. A card that was already open at mount moves nothing, so a second scan keeps the page.

Fix b: new `finishInvite(code)` in shop/pendingInvite.ts: wait for `restorePendingLinks()`, drop the invite only if it equals `code`, save. A waiting check-in code stays. InviteScreen (mount) and `joinHeldNow` call it.

A member who waited, was added, and was told nothing yet goes to the Workout tab at the first scan. A second scan checks in. Accepted: the owner's rule is that a finished verify opens Workout.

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

## Impact map of this part

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| apiDeskRead, apiRelink | waiting request on the welcome, verify page, Gym tab card | still works: a waiting request | test/shop/gymApi.test.ts, test/onboarding/gymFirstApi.desk.test.ts (welcome, verify page), test/shop/deskAskCard.test.ts (Gym tab card) |
| comeBack.ts words and views | join form | still works: join form sent | test/shop/r1055ComeBack.test.ts |
| under-18 relink | member under 18 | still works: under 18 verifies again | test/shop/r1055ComeBack.test.ts |
| gymLetGo | workouts on the phone, gym messages, open orders | still works: workouts stay when a gym lets go | test/shop/gymStore.test.ts, test/shop/inbox.test.ts (gym messages), test/shop/c6S3.test.ts (open orders) |
| InviteScreen | scan at the gate, join order | still works: scan the QR again | test/shop/inviteLanding.test.ts (scan at the gate), qa/xj-1-join-order.yaml (join order) |
| InviteScreen, from=door | Gym tab | still works: verify from the Gym tab | test/onboarding/f445Landing.test.ts |
| pendingInvite | check-in link | still works: a waiting check-in link | test/onboarding/f445Landing.test.ts, test/shop/inviteLanding.test.ts |
| verified card | note tap | still works: note tap | test/shop/verifiedNote.test.ts |
| restore gate | Welcome back | still works: Welcome back for a real account | test/onboarding/restoreGate.test.ts, qa/uat-rel-r1054-restore.yaml |
| classify of errors | other gym screens | still works: other gym errors | test/shop/gymApi.test.ts (other gym screens keep their words) |
| forgetAccountHere | delete my account | still works: delete my account keeps workouts | test/onboarding/restoreGate.test.ts, new case for forgetAccountHere |
| WelcomeScreen back mode | verify later, pick your gym | still works: Verify later keeps the saved profile | qa/uat-rel-night-d-comeback.yaml (verify later), test/onboarding/r1061BackNoCode.test.ts (pick your gym) |
| JoinQuiet | join form on the welcome | still works: other ways on the join form | qa/invite-a to invite-e (join form on the welcome) |
