# Design

Code read at main 123b39799. "Proven" means read in code or in a server log. Everything else says so.

## D1. F475: one result for each kind of failed answer (apps/mobile)

`DeskRead` (shop/membership.ts) becomes `'in' | 'waiting' | 'declined' | 'notSent' | 'offline' | 'noAnswer' | 'gone'`.

| Server call ends with | Result |
|---|---|
| error kind `offline` or `timeout` | `offline` |
| error kind `BAD_KEY` (relink or membership) | `gone` |
| any other error, or an answer that cannot be read | `noAnswer` |
| no such function | as now (`notSent`) |

Order in `apiDeskRead`: relink offline or timeout -> `offline`; relink BAD_KEY -> `gone`, with no second call; any other relink error -> read the membership, as now.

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
| goneLine | The gym removed this phone. Join again to send your name and number to the desk. |
| joinAgain | Join again |

The `card...` pair is for the Gym tab, whose button says "Refresh".

`gone` in the verify cards: new view `gone` in `notOnListShow`: title, line, main button "Join again", ghost "Skip for now". "Join again" calls new `joinAgain()` in gymFirstApi.ts:
1. stop the poll, drop the left mark, call `gymLetGo()`;
2. host `welcome` with a held join: keep code, gym name, names and choices, set `joined: false`, save it, set `joined` to the same gym, step `form`. `welcomeJoinView` then draws the join form with the name filled in;
3. any other host: `clearJoined()`, then the screen opens `/j/<code>` (InviteScreen stays there and becomes a fresh join; verify-gym replaces to it).

`gymLetGo()` (shop/gymActions.ts, exported) runs the same steps as `lostKey` for BAD_KEY. Those steps already run for BAD_KEY in every other gym call. It never deletes workouts.

"Skip for now" on the `gone` view calls `gymLetGo()` first, then goes where it goes now.

A second reader can remove the link while the card is open. So `readComeBack` with a joined hold and no link sets `gone`; it must not return in silence.

Gym tab (MembershipCard): BAD_KEY on a read or on "Refresh" calls `gymLetGo()`. The Gym tab then shows its join screen with the existing line "This phone is no longer joined to the gym. Join again with its code."

`deskAskFront`: `noAnswer` counts as waiting; `gone` calls `gymLetGo()`.

## D2. F477: every start of a join and where it ends (apps/mobile)

Proven: InviteScreen leaves for the Workout tab when `held` is in memory and the step is `found`. So the brief's first theory (no exit at all) is wrong. Three gaps remain in code. None is proven as his case:
- a. The app closed while the request waited. `held` is only in storage, and only the welcome reads it. The link's page opens with no `held` and draws "You're already in".
- b. `takePendingInvite()` clears the saved code only if it is also in memory. After a restart the old code can open the invite page over the Workout tab.
- c. `deskAskFront` finds the add, asks for the card, and leaves the app on the invite page.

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
| Note tap | any | Workout + card (now) | Workout + card (now) |
| Member scans the QR again, nothing waits | /j/CODE | the "already in" page stays | not applicable |

New pure file `shop/inviteLanding.ts`:
- `inviteAsks({standing, progress, savedJoined, deskAsk})`: true when standing is `same`, no progress card shows, and either a saved held join of this code has `joined: true` or the kept membership answer has `deskAsk`.
- `inviteLanding(read)`: `in` -> `verified`; `waiting` -> `gymTab`; `gone` -> `joinAgain`; everything else -> `stay`.

InviteScreen on opening (once for each code, after the gym store is loaded): read the saved hold with new `readSavedHeld(code)` (no change to the store, nothing dropped) and `readKeptMembership`. If `inviteAsks` is true, show the page's existing spinner and call `apiDeskRead` once:
- `verified` -> `toVerified()`;
- `gymTab` -> `clearJoined()`, `requestGymSection('gym')`, replace `/shop`. With `then=checkin` it stays, because a gate visitor needs "Check in now";
- `joinAgain` -> `gymLetGo()` and `clearJoined()`; the page becomes a fresh join by itself;
- `stay` -> the page as now.

Limit: `apiDeskRead` has its own time limits, so the spinner always ends.

Fix c: InviteScreen remembers the verified card's gym name at mount. When that value changes from null to this gym while the page shows "already in", it calls `toVerified()`. A card that was already open at mount moves nothing, so a second scan keeps the page.

Fix b: new `finishInvite(code)` in shop/pendingInvite.ts: wait for `restorePendingLinks()`, drop the invite only if it equals `code`, save. A waiting check-in code stays. InviteScreen (mount) and `joinHeldNow` call it.

A member who waits and scans the QR to check in goes to the Workout tab the first time; a second scan checks in. Accepted: the owner's rule is that a finished verify opens Workout.

## D3. F474: ask the server before "Welcome back" (apps/mobile, supabase)

Proven in code: the screen shows when the phone has a stored account, no install mark and no sign-in. Phone backup keeps the first and drops the other two. Not proven: that this happened on his mother's phone. The fix works for any cause, because it reacts to the stored account and not to how it came back.

Server (in the group A migration):
- table `test_account_resets(user_id uuid primary key, at timestamptz not null default now())`, RLS on, no grants. `_test_account_reset` adds a row; rows older than 1 year go at the same time. The id belongs to a deleted account.
- `member_account_state(p_user uuid) returns jsonb`, for anon and authenticated: `{"state":"here"}` when the account exists, `{"state":"reset"}` when it is in that table, else `{"state":"gone"}`. It returns nothing else. The ids are random, so they cannot be guessed.

App, in `askRestoreGate`, only after the present check says `signFirst`: call `apiAccountState(userId)` with a 3 second limit. Pure rule `goneStep({state, workouts, gymLink})` in onboarding/restoreGate.ts:

| Server answer | On the phone | What happens |
|---|---|---|
| here | any | "Welcome back" (now) |
| offline, timeout, error, old server | any | "Welcome back" (now) |
| reset | any | erase this phone's app data, open the new member screens |
| gone | no workouts and no gym | the same as reset |
| gone | workouts or a gym | keep everything, forget the dead account, open the app. The existing card says that workouts are not backed up |

Difference from the request: "gone" alone does not always open the new member screens. Real members who deleted their account keep their workouts on the phone, and those must never be lost.

Erase uses the existing `useOnboarding.getState().erase({ lastTry: true })`. If it throws, "Welcome back" shows. The gate stays `checking` (the start screen) until it ends.

"Forget the dead account": the local half of `deleteAccount`, moved into `forgetAccountHere()` in cloud/account.ts and used by both. A later sign-in then works, because no old owner is stored.

If the phone was offline at the start and comes online on "Welcome back", RestoreSignIn asks once more, only while the phone sign-in step is closed.

Accounts reset before this change goes live are not in the table. They count as "gone". For those test phones, clear the app's storage once.

iPhone: this gate never runs there, so nothing changes. A new iPhone install starts on the welcome.

## D4. F476: the reset takes the desk request too (supabase, apps/dashboard)

Migration: next free number after 0173 (**0174** at the time of writing). It drops the 4-value `owner_remove_test_member` and makes a 5-value one: `(p_key, p_member, p_app_member, p_enquiry, p_sure boolean default false)`. Old panel calls still work. The rest is copied from 0134.

Added to the enquiry list: a record of this gym, kind enquiry, not deleted, whose `data->'deskAsk'->>'appMember'` is one of this person's app ids, and whose `memberId` is empty or is this list person. Alerts, `removed_test_records` and the counts already follow from that list. A request that belongs to another list person stays.

Lock: new `_test_person(p_gym, p_list, p_apps, p_enquiry) returns boolean`. It collects every number known for the person: list record, `checkin_phone`, `phone` and `member_pending_phones` of the app rows, and the enquiry. True only when there is at least one number, and the coded form of **every** number is in `phone_code_settings.owner_test_codes`. No secret or an empty list -> false.
- `owner_remove_test_member`: false and `p_sure` not true -> `NEEDS_SURE`.
- `owner_start_test_member_fresh`: false -> `NOT_TEST_PERSON`, before anything is deleted. When the person is not found, the lock is skipped, so the present "second tap" answer still works.

Live read already on record: the 3 test numbers were set on 22 Dec 2026, 09:13 IST (docs/qa/live-db-changes.txt).

Panel (RemoveTestMember.tsx):
- `NOT_TEST_PERSON` in the "Start as a new member" pop-up: the line below, and the confirm button goes off.
- `NEEDS_SURE` in the "Remove test member" pop-up: the warning, a text box with the label "Type REMOVE", and "Remove member" stays off until the box holds REMOVE (any letter case, spaces cut). It then sends `p_sure: true`.
- Success: `RemovedNotice` also opens a pop-up on Members with the same result text and one button "Done". So the result shows at any scroll place. "Done" closes the pop-up; the line under the header stays as now.

Not proven: what he saw. Reading the code, the line draws at the top of Members, and the "Only in the app" row can be far below. Task 1.1 reproduces it first.

Words (final):

| Where | Text |
|---|---|
| NOT_TEST_PERSON | {name} does not use one of your test numbers, so they may be a real member. We did not delete anything. To test as a new member, join with one of your own test numbers. |
| NEEDS_SURE | {name} does not use one of your test numbers, so they may be a real member. If you remove them, their payments, receipts and visits at this gym are deleted for good. To keep their records, use "Archive member" instead. To remove them, type REMOVE. |
| box label | Type REMOVE |
| pop-up title after success | You removed {name} |
| button | Done |

Hinglish twins: NOT_TEST_PERSON "{name} aapke test numbers mein se koi number use nahi karte, isliye woh asli member ho sakte hain. Humne kuch delete nahi kiya. Naye member ki tarah test karne ke liye apne test number se join karein." NEEDS_SURE "{name} aapke test numbers mein se koi number use nahi karte, isliye woh asli member ho sakte hain. Remove karne par is gym mein unke payments, receipts aur visits hamesha ke liye delete ho jayenge. Record rakhne ke liye \"Archive member\" use karein. Remove karne ke liye REMOVE type karein." Label "REMOVE type karein". Title "Aapne {name} ko remove kar diya". Button "Theek hai".

## D5. F478: a "Needs you" line opens the request (apps/dashboard)

`NeedsLine` gets `one: string | null`: the row id when exactly one item of that kind waits, for the four kinds on Today. Tap:
- `one` set -> `askRow(kind, id)`: the R-1124 lander reads fresh, lands, rings;
- several -> `landOn` and `ringRow` on that section;
- shop orders, questions, messages -> their page, as now.

`AskedRequest` gets an optional `row: {kind, id}`. Pure `findRow(row, facts)` in logic/openRequest.ts returns `open`, or `none` when it no longer waits. The existing "could not find this request" card then shows, with its next step.

What opens:

| Kind | What opens |
|---|---|
| online join | the form that "See request" opens now (joinOpenStep) |
| desk request, clean | the Add member form (MakeMemberFlow) |
| desk request, not clean | the row with a ring |
| pause or renew, check-in number | the row with a ring |

Clean = `showAdd`, no record with the same name, and online. Pure `deskOpenStep({showAdd, sameName, offline}): 'add' | 'row'`. The form opens only on records read after the tap, never over an open form, never after the desk touched the page. These are the R-1124 rules.

Bell: **yes, the same rule**, for one or for several waiting requests, because "See request" names one person. This changes the R-1124 scenario "Ask the desk opens that person's row" for clean requests. Owner's words: "Maybe it just directly opens the add a member screen." The form saves nothing until the desk taps its button.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| apiDeskRead, apiRelink | welcome cards, verify screen, Gym tab card | still works: a waiting request | test/shop/gymApi.test.ts |
| comeBack.ts words and views | join page come-back | still works: join form sent | test/shop/r1055ComeBack.test.ts |
| under-18 relink | under-18 member at the desk | still works: under 18 verifies again | test/shop/r1055ComeBack.test.ts |
| gymLetGo | leave the gym, orders, inbox | still works: workouts stay when a gym lets go | test/shop/gymStore.test.ts |
| InviteScreen | gate QR check-in | still works: scan the QR again | new test/shop/inviteLanding.test.ts |
| InviteScreen, from=door | remembered gym card | still works: verify from the Gym tab | test/onboarding/f445Landing.test.ts |
| pendingInvite | check-in poster before set-up | still works: a waiting check-in link | test/onboarding/f445Landing.test.ts |
| verified card | note tap, Workout tab | still works: note tap | test/shop/verifiedNote.test.ts |
| restore gate | real member, new phone | still works: Welcome back for a real account | test/onboarding/restoreGate.test.ts, qa/uat-rel-r1054-restore.yaml |
| deleteAccount local half | Settings, Delete my account | still works: delete my account keeps workouts | test/cloud account tests |
| owner_remove_test_member | member page, app members page | still works: remove a test person | supabase/tests/0132_remove_test_member.sql |
| owner_start_test_member_fresh | repeat tap, kept accounts | still works: second tap gets the same answer | supabase/tests/0165_start_test_member_fresh.sql |
| RequestLander | bell, push alert | still works: See request for a join | e2e/r1124-see-request.spec.mjs |
| DeskAskCard | add, update number, close | still works: desk buttons by hand | e2e/r1082-desk-ask.spec.mjs |
| NeedsYou lines | shop, questions, messages | still works: other lines open their page | test/crm/needsYou.test.ts |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member, request waits, answer fails | the true reason | Refresh or Try again |
| Member, join removed | "no longer joined" card | Join again, Skip for now |
| Member, verified later | Workout tab with the card | See your membership |
| Member with no gym, trainer, HQ | no change | as now |
| Owner of the test gym | result pop-up, lock | reset own test people |
| Owner of any other gym | no reset buttons (now) | as now |
| Desk staff | the person's form | add, or close it |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Desk adds the member | member | Workout tab, verified card | app in front, Refresh, or the note | 10 s |
| Owner resets a person | that phone | "no longer joined" card, or the join screen | next read | 10 s after the next open |
| Member joins again and asks | desk | new row and alert | bell and push (now) | 60 s |

## Truth and refresh

Join and request: the server. The phone's copy is only for offline. Each tap on "Refresh" or "Try again" reads the server. Panel rows: read again after each tap (R-1124).

## Android and iPhone

F475 and F477: the same on both. F474: Android only, because the screen exists only there.

States that do not apply: plan expired and paused (they are in the gym already, so no join waits). Second phone: it has its own join, so a reset of the person removes both.
