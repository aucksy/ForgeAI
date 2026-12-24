# Design

Code read at main 123b39799. "Proven" means read in code or in a server log. Everything else says so.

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
| goneLine | This phone's link to the gym has ended. Join again to send your name and number to the desk. |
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

## D4. F476: the reset takes the desk request too (supabase, apps/dashboard)

Migration: next free number on origin/main (**0175** on 23 Dec 2026; F467 took 0174). It drops the 4-value `owner_remove_test_member` and makes a 5-value one: `(p_key, p_member, p_app_member, p_enquiry, p_sure boolean default false)`. Old panel calls still work. The rest is copied from 0134.

Added to the enquiry list: a record of this gym, kind enquiry, not deleted, whose `data->'deskAsk'->>'appMember'` is one of this person's app ids, and whose `memberId` is empty or is this list person. Alerts, `removed_test_records` and the counts already follow from that list. A request that belongs to another list person stays.

Lock: new `_test_person(p_gym, p_list, p_apps, p_enquiry) returns text`. It collects every number known for the person: list record, `checkin_phone`, `phone` and `member_pending_phones` of the app rows, and the enquiry. Answers:
- `test`: at least one number, and the coded form of **every** number is in `phone_code_settings.owner_test_codes`;
- `other`: at least one number is not in that list (also when the list is empty or there is no secret);
- `none`: no number at all (a person who joined in the app and skipped the WhatsApp step).

| Person | "Start as a new member" | "Remove test member" |
|---|---|---|
| test | works, nothing extra | works, nothing extra |
| other | `NOT_TEST_PERSON`, always, also with `p_sure` | `NEEDS_SURE` without `p_sure` |
| none | `NEEDS_SURE` without `p_sure` | `NEEDS_SURE` without `p_sure` |

`owner_start_test_member_fresh` gets the same 5th value `p_sure boolean default false`: copy the newest one (0171), drop the 4-value one first, same grants. Its own inner call of `owner_remove_test_member` passes `p_sure => true`, because the lock has already answered. Both refusals come before anything is deleted. When the person is not found, the lock is skipped, so the present "second tap" answer still works.

Live read already on record: the 3 test numbers were set on 22 Dec 2026, 09:13 IST (docs/qa/live-db-changes.txt).

Panel (RemoveTestMember.tsx):
- `NOT_TEST_PERSON` in the "Start as a new member" pop-up: the line below, and the confirm button goes off.
- `NEEDS_SURE` in either pop-up: the warning of that pop-up, a text box with the label "Type REMOVE", and the confirm button ("Remove member" or "Start as new", the names on the screen today) stays off until the box holds REMOVE (any letter case, spaces cut). It then sends `p_sure: true`.
- Success: `RemovedNotice` also opens a pop-up on Members with the same result text and one button "Done". So the result shows at any scroll place. "Done" closes the pop-up; the line under the header stays as now.

Not proven: what he saw. Reading the code, the line draws at the top of Members, and the "Only in the app" row can be far below. Task 1.1 reproduces it first.

Words (final):

| Where | Text |
|---|---|
| NOT_TEST_PERSON | {name} does not use one of your test numbers, so they may be a real member. We did not delete anything. To test as a new member, join with one of your own test numbers. |
| NEEDS_SURE, "Start as a new member" (no number) | {name} has no phone number, so we cannot tell if they are a test person or a real member. Nothing is deleted yet. If you go on, their MettleUp account and their records at this gym are deleted for good. To go on, type REMOVE. |
| NEEDS_SURE, "Remove test member" | {name} does not use one of your test numbers, so they may be a real member. If you remove them, their payments, receipts and visits at this gym are deleted for good. To keep their records, use "Archive member" instead. To remove them, type REMOVE. |
| box label | Type REMOVE |
| pop-up title after success | You removed {name} |
| button | Done |

Hinglish twins: NOT_TEST_PERSON "{name} aapke test numbers mein se koi number use nahi karte, isliye woh asli member ho sakte hain. Humne kuch delete nahi kiya. Naye member ki tarah test karne ke liye apne test number se join karein." NEEDS_SURE for "Start as a new member" "{name} ka phone number nahi hai, isliye hum nahi bata sakte ki woh test person hain ya asli member. Abhi kuch delete nahi hua hai. Aage badhne par unka MettleUp account aur is gym ke unke records hamesha ke liye delete kar diye jayenge. Aage badhne ke liye REMOVE type karein." NEEDS_SURE for "Remove test member" "{name} aapke test numbers mein se koi number use nahi karte, isliye woh asli member ho sakte hain. Remove karne par is gym mein unke payments, receipts aur visits hamesha ke liye delete kar diye jayenge. Record rakhne ke liye \"Archive member\" use karein. Remove karne ke liye REMOVE type karein." Label "REMOVE type karein". Title "Aapne {name} ko remove kar diya". Button "Ho gaya" (the panel's one Hinglish line for "Done").

## D5. F478: a "Needs you" line opens the request (apps/dashboard)

`NeedsLine` gets `one: string | null`: the row id when exactly one item of that kind waits, for the four kinds on Today. Tap:
- `one` set -> `askRow(kind, id)`: the R-1124 lander reads fresh, lands, rings;
- several -> `landOn` and `ringRow` on that section;
- shop orders, questions, messages -> their page, as now.

`AskedRequest` gets an optional `row: {kind, id}`. Pure `findRow(row, facts)` in logic/openRequest.ts returns `open`, or `none` when it no longer waits. The card then says "This request is already finished." with "Open Enquiries" (a join or a desk request) or "Open Members" (a pause, a renewal, a check-in number). Picture review, 23 Dec: "Look for the person in Enquiries" was a false step for a member.

What opens:

| Kind | What opens |
|---|---|
| online join | the form that "See request" opens now (joinOpenStep) |
| desk request, clean | the Add member form (MakeMemberFlow) |
| desk request, not clean | the row with a ring |
| pause or renew, check-in number | the row with a ring |

Clean = `showAdd`, no record with the same name, and online. Pure `deskOpenStep({showAdd, sameName, offline}): 'add' | 'row'`. The form opens only on records read after the tap, never over an open form, never after the desk touched the page. These are the R-1124 rules.

Bell: **yes, the same rule**, for one or for several waiting requests, because "See request" names one person. This changes the R-1124 scenario "Ask the desk opens that person's row" for clean requests. Owner's words: "Maybe it just directly opens the add a member screen." The form saves nothing until the desk taps its button.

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

## D7. F479: the words of the desk alert (supabase, apps/dashboard)

The same migration as D4 replaces `member_ask_desk(text)`: copy it from 0167 and change only the two texts.

| Where | Text |
|---|---|
| alert, not on the list | {name} asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request. |
| alert, old record | {name} asked your gym to add them as a member. Their phone number is on an old record. You can update the record or close the request. |
| needsYou.ts `arrivalLine`, desk-ask | Someone asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request. |

The tap on the push opens the panel, and the bell shows "See request", as now. The server sends English only, as now.

`PERSON_AT_START.desk_ask` in alertInbox.ts becomes `/^(.+?) (?:says they are a member|asked your gym to add them as a member)/` (found 23 Dec: with the new words the bell could not find the person's name any more). `ORDER_ENDINGS` in alertInbox.ts gets two new rules: `/\s+You can add them or close the request\.$/` and `/\s+You can update the record or close the request\.$/`. The old rule stays for alerts already sent.

Siblings that also say "Open Today" (online join, check-in number, "{n} new updates"): not changed. There the desk is told the place for several kinds, or the text belongs to other alerts. Follow-up, not this change.

## D8. F482, desk side: the "someone joined" alert comes at once (supabase, apps/dashboard)

Added 23 Dec 2026 (main manager; text and data from the Mobile chat). Same migration 0175. Applies to rows whose tag starts with `joined:` only. The other use of kind `member_joined` (tag `desk_number:`, 0167) keeps its words and its summary.

**Today (read in code):** the row is made at the join, with urgent = false, so it waits for the summary (default 11:00 the next day).

**1. The row.** `_alert_member_joined()` (copy of 0075): urgent = true. Everything else stays: kind, ref, tag, audience `all`, route `/members/app`, and the first words.

**2. The words.** New pure `_alert_joined_line(p_name text, p_on boolean)`:

| p_on | When | Line |
|---|---|---|
| true | the number is verified and `_r950_on_list(gym, number)` is true | {name} joined your gym in the MettleUp app. Their phone number is on your member list. |
| false | a row in `member_pending_phones`, and `_r950_on_list` is false | {name} joined your gym in the MettleUp app. Their phone number is not on your member list. |
| null | no number yet, under 18 with a number that is not on the list, or the number is on the list but could not be linked | {name} joined your gym in the MettleUp app. See them in Members using the app. |

New `_alert_joined_words(p_member uuid) returns void` works out p_on from the tables above and writes the line to the row with tag `joined:<p_member>` (only when the line is different). It is `security definer set search_path = public set lock_timeout = '1s'`. It never raises: `exception when others` is a warning, as in 0075. So a member's verify waits 1 second at most and never fails because of an alert.

Two trigger functions (each `returns trigger`, `security definer set search_path = public`, `return null`) call it:
- `_alert_joined_on_member()`: `perform public._alert_joined_words(new.member_id)`. Trigger `gym_members_joined_words`, after update of `phone_checked_at`, `checkin_phone` on `gym_members`, for each row, when `new.left_at is null`.
- `_alert_joined_on_pending()`: uses `old.member_id` on delete, else `new.member_id`. Trigger `member_pending_phones_joined_words`, after insert, update or delete on `member_pending_phones`, for each row.

A later change of words sends no second alert, because `sent_at` stays. A new list record alone fires neither trigger (0167 line 429). The line then changes at the first plan sale, at a number fix with an open request, or when the member's app reads again. Part 3 also reads the words again just before the push.

**3. The sending.** Two new helpers and a copy of `hq_panel_push_instant(int)` from 0098. All changes are for rows with tag `joined:` only.

- a. `_alert_joined_hold(p_gym uuid) returns boolean` (sql, stable): true when this gym has 10 or more rows with tag `joined:%`, `sent_how = 'instant'` and `sent_at > now() - interval '1 hour'`, and the newest of them has `sent_at > now() - interval '10 minutes'`. So a busy day, or a prank with the printed code, gives at most one round of alerts each 10 minutes after the first 10.
- b. `_alert_joined_wanted(a public.gym_alerts) returns boolean` (sql, stable): false when one of these is true:
  - no row in `gym_members` with this gym, `member_id::text = a.ref_id` and `left_at is null`;
  - a `desk_ask` alert of this gym with `created_at >= a.created_at`, whose enquiry (`crm_records` kind `enquiry`, id = its `ref_id`) has `data->'deskAsk'->>'appMember' = a.ref_id`;
  - a `phone_link` alert of this gym with `created_at >= a.created_at`, whose `gym_phone_links` row (`link_id::text` = its `ref_id`) has `app_member::text = a.ref_id`.
- c. The row query of the loop gets one more line: `and (x.tag not like 'joined:%' or (x.created_at <= now() - interval '40 seconds' and not public._alert_joined_hold(x.gym_id)))`. The app joins, signs in and claims the number in one go, so 40 seconds are enough. With the run each minute the alert comes in 40 to 110 seconds.
- d. New variables `skip uuid[] := '{}'`, `ids uuid[]`, `b int`. First line of the loop: `if a.alert_id = any(skip) then continue; end if;`.
- e. After the `handled_at` check, for a row with tag `joined:%`:
  1. Not `_alert_joined_wanted(a)`: mark it `none` and `continue`. The bell keeps its rows.
  2. `ids` = the alert ids from a subquery that locks them: this gym, tag `joined:%`, `urgent`, `sent_at is null`, `handled_at is null`, `created_at` between 6 hours and 40 seconds ago, `for update skip locked`; the outer query keeps only `_alert_joined_wanted` rows, in the order `created_at, alert_id`. A second run at the same time cannot take the same rows.
  3. `b` = the number of `gym_web_push` rows of this gym.
  4. When `cardinality(ids) > 3 or (cardinality(ids) > 1 and cardinality(ids) * b > cap)`: ONE push to each browser for which at least one id passes both `_alert_visible` and `_alert_pending_for`. Title as now, body `{n} people joined your gym in the MettleUp app.` with n = `cardinality(ids)`, route `/members/app`, tag `mettleup-joined-` + the first id. `k` = the number of these browsers. Then the same steps as for one row: the same `exit when` line for the cap (nothing is marked then), mark all `ids` `instant` (or `none` when k = 0), add to `res` and `n`, `skip := skip || ids`, `exit when n >= cap`, `continue`.
  5. Else: `perform public._alert_joined_words(a.ref_id::uuid)`, read `line` of this row again into `a.line`, and go on as now with one push for each browser.
- The rule "older than 6 hours is late" stays.

`hq_panel_digest_claim` (copy of 0098) changes in two places: the update to `none` and the select of `ids` get `and not (urgent and tag like 'joined:%')`. So the summary never takes a join that waits for its own alert. A row made before the migration has urgent = false and goes in its summary. No backfill.

**4. A tap opens the person.** `public/sw.js` `pushNotice`: when the route is `/members/app`, the tag is `ONE_ALERT_TAG` and the body matches `/^(.{1,60}?) joined your gym in the MettleUp app/` with a name that does not start with "A " or "An ", the route is `/members/app/find/` + `encodeURIComponent(name)`. New `PERSON_ROUTE = /^\/members\/app\/find\/[A-Za-z0-9%._~!'()*-]{1,400}$/` is accepted next to `ROUTE` (the click reads the route again). A Hindi letter takes 9 characters there, and a name has 40 at most. A name that still does not match opens `/members/app`, never Today. In `NeedsYou.tsx` `ringAlerts`, one fresh `member_joined` alert uses `cardRoute(fresh[0], n.route)`. The bell card does this already. The line on Today (`latest-alert-line`) uses `cardRoute(a, shown.route)` for kind `member_joined`, and `requestRoute` for all others.

**5. Settings words** (`webPush.ts`, and the same facts nowhere else):

| Key | Text |
|---|---|
| urgentOwner | These always come at once: complaints, new shop orders, a member at the check-in poster, anyone who joins in the MettleUp app, a friend who wants to join, and a pause or renew request when the plan is about to end. |
| urgentStaff | These always come at once: new shop orders, a member at the check-in poster, anyone who joins in the app, a friend who wants to join, a pause or renew request when the plan ends soon, and complaints sent to "Gym admin". |
| rest | The rest (questions, messages, feedback, online payments, workout reports): |

Words: member-words with a Gemini pass, 23 Dec 2026; made shorter after it, because `webPush.test.ts` allows 220 characters (214 and 219 now).

**6. Who gets it.** Owner, desk and trainers (audience `all`), as today: the list "Members using the app" is open to all three.

**7. Every alert kind has an agreed speed, and a test holds it.** New part "10. speeds" in `supabase/tests/0075_gym_alerts.sql`. "At once" = urgent true.

| Kind | Agreed speed | Why |
|---|---|---|
| phone_link, shop_order, online_join, desk_ask, member_joined (tag `joined:`), friend_referred, page_question, pin_reset, fee_due | at once | a person waits, or a job for today |
| member_complaint (new, and a reply in one; 0096 line 186) | at once | the owner must know |
| plan_request | at once when the plan ends in 3 days or less, else the summary | R-509 |
| trainer_question, member_question, member_feedback, paid_online, report_sent, member_joined (tag `desk_number:`), ai_credits_low, ai_members_limit | summary | his rule: questions and feedback come as a batch |
| test_alert | at once, to one device | 0095 |

How the test reads the real source (part "10. speeds"):
- The agreed list has the key (function name, kind) and the value `true`, `false` or `depends`.
- For each function of schema public whose `prosrc` contains `public._alert(`: cut `prosrc` with `string_to_array(prosrc, 'public._alert(')`. Each piece after the first is one call.
- Kind = `substring(piece from '^[^,]*,\s*''([a-z_]+)''')`. Speed = `substring(piece from '''(?:all|owner|question|dues)''\s*,\s*([^,]+),')`: `true`, `false`, else `depends`.
- A call with no readable kind or speed fails the test. The one allowed exception is `_alert_talk_line` (kind and audience are variables); "3complaint" in test 0075 proves its speed. `owner_send_test_alert` writes its row itself; "2row" in test 0095 proves it.
- The test also fails when a found (function, kind) is not in the list, when a list row is not found, and when a kind of the check constraint of `gym_alerts` is in neither the list nor the exceptions.

**Limits (accepted).**
- A person who joined before without a number, and verifies later, already gave one alert ("See them in Members using the app"). The later proof changes the bell line only.
- A person who asks the desk, or scans the check-in poster, after the join alert went out gives a second alert. That one is a new job for the desk.
- A person who installs again signed out, and proves the number later than 40 seconds after the join, can give one more alert; the bell line then goes (0151).
- An open panel tab rings at once with the first words. For one alert the phone alert replaces it. For two or more at once both stay, because the open tab uses one common tag.
- Two people with the same first name: the tap opens "Members using the app" and marks nobody, because the alert has only a first name and must not mark the wrong person.
- After 10 join alerts in one hour the next ones come together, one round each 10 minutes.

**Known limit of D8 (found in the build, 23 Dec 2026).** A person who joins, installs the app again AND proves the number before the first alert has gone (40 to 110 seconds; in a busy hour up to 10 minutes more) gives no alert: the old entry counts as "left", and 0151 deletes the row of the new one. The person still stands in "Joined in the app". Accepted: a new install alone takes longer than this window.
**Also from the build:** a person who has left gets no new words in the bell.

## Impact map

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
| owner_remove_test_member | remove from the member page, app members page | still works: remove a test person | supabase/tests/0132_remove_test_member.sql, e2e/start-fresh-uat.spec.mjs (member page, app members page) |
| owner_start_test_member_fresh | second tap, kept accounts | still works: second tap gets the same answer | supabase/tests/0165_start_test_member_fresh.sql (second tap, kept accounts) |
| member_ask_desk | the request itself, one alert in 24 hours | still works: ask the desk sends one alert | supabase/tests/0167_desk_ask.sql (request, alert in 24 hours) |
| ORDER_ENDINGS | old alerts in History | still works: an old alert in History | test/crm/deskAskBell.test.ts (old alerts, History) |
| WelcomeScreen back mode | verify later, pick your gym | still works: Verify later keeps the saved profile | qa/uat-rel-night-d-comeback.yaml (verify later), test/onboarding/r1061BackNoCode.test.ts (pick your gym) |
| JoinQuiet | join form on the welcome | still works: other ways on the join form | qa/invite-a to invite-e (join form on the welcome) |
| RequestLander | See request in the bell, push alert | still works: See request for a join | e2e/r1124-see-request.spec.mjs (bell, push alert) |
| hq_panel_digest_claim | the summary | still works: the summary | supabase/tests/0076_panel_web_push.sql, 0098_alerts_done_and_read.sql (the summary) |
| hq_panel_push_instant | complaint, shop order, friend and test alerts | still works: other alerts go at once | supabase/tests/0076_panel_web_push.sql, 0095_test_alert.sql, 0098_alerts_done_and_read.sql (complaint, shop order, friend, test alerts) |
| gym_members and member_pending_phones triggers | reinstall joins up, desk adds the member | still works: a reinstall makes no second alert | supabase/tests/0151_reinstall_joins_up.sql, 0167_desk_ask.sql (reinstall, desk adds) |
| sw.js pushNotice | request alerts, test alert | still works: a request alert opens its request | test/crm/webPush.test.ts (request alerts, test alert) |
| webPush.ts words | Settings, Alerts | still works: the alert choice saves | e2e/alerts-uat.spec.mjs (Settings, Alerts) |
| DeskAskCard | add as member, update number, close request | still works: desk buttons by hand | e2e/r1082-desk-ask.spec.mjs (add, update number, close) |
| NeedsYou lines | shop orders, questions, messages | still works: other lines open their page | test/crm/needsYou.test.ts (shop orders, questions, messages) |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, desk, trainer when a person joins in the app | one alert in less than 2 minutes that says if the number is on the list; more than 3 in one minute: one alert with the count; after 10 in one hour: one round each 10 minutes | tap: the person in Members |
| Member, request waits, answer fails | the true reason | Refresh or Try again |
| Member, join removed | "no longer joined" card | Join again, Skip for now |
| Member, verified later | Workout tab with the card | See your membership |
| Member with no gym, trainer, HQ | no change | as now |
| Owner of the test gym | result pop-up, lock | reset own test people |
| Owner of any other gym | no reset buttons (now) | as now |
| Desk staff | the person's form, and an alert that says who asks and what they can do | add, or close it |
| Returning member, empty phone | "Welcome back", then the join, or a note with a next step | verify, or Verify later |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Person joins the gym in the app (any way) | owner, desk, trainers | bell row, "Members using the app" | alert on the phone, also with the panel closed and also with "Once a day" | 120 s (10 minutes after 10 joins in one hour); 10 s in an open panel |
| Desk adds the member | member | Workout tab, verified card | app in front, Refresh, or the note | 10 s |
| Owner resets a person | that phone | "no longer joined" card, or the join screen | next read | 10 s after the next open |
| Member joins again and asks | desk | new row and alert | bell and push (now) | 60 s |

## Truth and refresh

Join and request: the server. The phone's copy is only for offline. Each tap on "Refresh" or "Try again" reads the server. Panel rows: read again after each tap (R-1124).

## Android and iPhone

F475 and F477: the same on both. F474: Android only, because that screen exists only there. D6 rows 8 to 15 and faults 1, 4, 5, 6 and 7: the same on both.

States that do not apply: plan expired and paused (they are in the gym already, so no join waits). Second phone: it has its own join, so a reset of the person removes both.
