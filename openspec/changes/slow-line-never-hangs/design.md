# Design

All paths are under apps/mobile/. Checked 24 Dec 2026 in this folder (build/slow-line) and against origin/main: clipFs.ts, client.ts, address.ts and drive.ts are the same in both; the lines named in gymApi.ts, copyApi.ts, account.ts and CheckInScreen.tsx are in this folder.

## Every outside call

"Safe twice" = what happens when the server did it, the answer was lost, and the member taps again.

| Call | File:line | Limit today | A stalled line today | Safe twice | Work |
|---|---|---|---|---|---|
| Renewal of the sign-in (by the library, before every Supabase call and every 30 s) | src/cloud/client.ts:36 | none | every gym page and check-in of a signed-in member waits for ever, also when the line is back | yes: Supabase gives the active sign-in when the one before it is used | D1, D2 |
| Sign in: Google, Apple, phone proof (3 calls) | src/cloud/account.ts:102, 124, 144; src/cloud/appleSignIn.ts:84 | none (a card after 15 s, the busy flag stays) | no second try until the app is closed | yes: the same account; the phone path makes a new one-time pass | D1 |
| Old gym account calls | src/cloud/session.ts:82, 90, 101, 105, 153 | none | same family | yes: join and delete end in the same state | D1 |
| All gym calls (check-in, join, order, desk, messages) | src/shop/gymApi.ts:70 | 6 to 30 s, but not while the renewal runs or an answer stops half-way | see row 1; wrong word "offline" | check-in: one visit a day; join and order carry an id; see "Safe to repeat" | D2, D3, D4 |
| Cloud copy, restore, account delete | src/cloud/copyApi.ts:24, 29 | 20 to 30 s, same gap | the "running" flag stays, no later copy | yes: the newest edit wins; a second delete finds nothing | D2, D4 |
| Number taken? | src/onboarding/numberTakenApi.ts:21 | 8 s, same gap | the form waits | yes: a read | D2 |
| WhatsApp check start and status | src/shop/findGymApi.ts:29 | 15 s, not while an answer stops half-way | the button waits | yes: a new code | D2 |
| Plus: may use, sign-in read, check, plan day | src/plan/plusServer.ts:40, 58, 96, 121 | yes, a true limit | the page goes on | yes | none |
| Store prices and purchases | src/plan/playBilling.ts:255, src/app/plus.tsx:152 | yes | goes on | the store decides | none |
| Drive: Google's silent sign-in and key, find folder, list, make folder, start upload, delete old | src/cloud/drive.ts:191-194, 206 | none | "Restore from Google Drive" turns for ever (Android; not on iPhone) | yes: the folder is looked for first; an upload start alone makes no file | D2 |
| Drive: file up and down | src/cloud/drive.ts:394, 430 | 60 s without data (Android library) | ends with words | a second upload is one more dated copy | none |
| Exercise clip | src/tracker/clips/clipFs.ts:33 | Android 60 s without data; iPhone none | iPhone: grey box, no drawings, for ever | yes | D5 |
| What's new, new version, help, feedback, replies, member pay | src/lib/appUpdate.ts:101, 184; src/lib/feedback.ts; src/lib/helpHistoryStore.ts:117; src/shop/memberPayApi.ts:14 | 8 to 25 s until the answer starts, none while it comes | rare: waits | as today: help can keep one extra copy | D2 (the helper) |
| Voice feedback | src/lib/feedbackVoice.ts:102 | 45 s | ends | never sent again after a time-out | none |
| Crash report, install referrer, friend link, address test | src/lib/crashReport.ts:110; src/shop/installReferrer.ts:309; src/shop/friendLinkBase.ts:24; src/cloud/address.ts:130 | 4 to 10 s | background | yes | none |
| Hevy link page | src/tracker/components/HevyLinkReader.tsx:15 | 35 s | ends with words | a read | none |
| Google and Apple sign-in sheets | src/cloud/account.ts:72; src/cloud/appleSignIn.ts:66; src/cloud/drive.ts | the phone's own sheet | she can close it | yes | none |
| Pop-up address of the phone | src/shop/pushToken.ts:83 | Google's or Apple's own | nobody waits; it goes on when the line is back | yes | none |
| Pictures (logo, shop, mates) | src/theme/logoPrefetch.ts:18 and picture parts | the picture library's own | an empty picture; nothing waits for it | yes | none |
| Coach | src/ai/providers/anthropic.ts:95, openai.ts:138 | none | switched off | - | none: the coach is off |

Note: no limit is made shorter for a gym write. They keep their 30 seconds, and the app does not repeat them. What changes: a write now ends at its limit in every case.

## Safe to repeat

The app never repeats a write by itself. This is about her second tap after a lost answer.

- `member_join`: yes for 15 minutes, because the phone keeps one join id and the server gives back the same entry (0020:137-151). After that, yes only with the sign-in, because the server finds her entry by it (0151:289-317). So a signed-in member's join never goes out without it (D4).
- `member_place_order`: yes for 15 minutes with the same bag, because the phone keeps one order id and the server gives back the open order (0020:41). The sign-in plays no part. After 15 minutes a tap is a new order, as today.
- `member_check_in`: yes, because the gym keeps one visit a day.
- `member_claim_phone`: no second entry, because it changes only her own entry. But a proof works one time, so the app never sends it again (gymFirstApi.ts:1062) and reads her membership after a lost answer.
- `phone_account_gyms`: yes, because it only looks; each try counts to the limit of 6 a day.
- `phone_account_claim`: yes, because it sets the same number again.
- `member_number_taken`: yes, because it does not use up the proof.
- `member_ask_trainer`, `member_ask_plan_change`: yes while the first is open, because the server refuses a second open one.
- `member_talk_send`, `member_talk_send_to`: yes, because the same words carry one id.
- `member_talk_reply`: no, because it has no id: a second tap can post the line two times. The same happens today after a lost answer; this plan does not change it.

## Decisions

**Facts read in the libraries.** `@supabase/auth-js` 2.110.1: `getSession()` waits for the renewal when the sign-in ends within 90 seconds; a second caller joins the same waiting renewal; the library itself tries again for up to about 30 seconds after a failed try. `@supabase/supabase-js`: every call waits for `getSession()` before it uses the stop signal. React Native's Android network (also used by Expo's `fetch`): all limits are 0 = none. Expo's `fetch` (SDK 56 makes it the app's `fetch`): it answers when the headers are there, before the body; a stopped call says "Fetch request has been canceled" and its name is not AbortError; a stop while the body comes does not always end the wait. For the iPhone the network's own limit is not proven; the same repair covers it.

**D1. A limit for calls that bring none.** `src/cloud/client.ts` gives the library one `fetch`. When the call has its own stop signal, it goes on as today. When it has none, it goes through `fetchWithTimeout`: 15 seconds for the address that contains `/auth/v1/token?grant_type=refresh_token`, 30 seconds for all others. Why 30: a sign-in on a slow line that still moves must be able to finish. The library then tries the renewal one more time: the longest wait is about 30 seconds. After that it keeps the failure for 60 seconds (GoTrueClient.js:4108-4113): in this time no call starts a renewal, and each call goes out at once without the sign-in. So with the line back a check-in works at once, by the gym key, and the first call after the 60 seconds renews the sign-in. D4 names the calls that must not go out in this time.

A call whose signal is already stopped is refused first, before `fetch`: `limitedFetch` throws an error of the name `AbortError`. This is needed because the library still calls `fetch` after a late renewal (supabase-js src/lib/fetch.ts:43, 70).

**D2. The limit holds for the whole call.** `src/lib/fetchTimeout.ts` stays the one shared helper.
- New `orStopped(job, signal)`: gives the answer of `job`, or fails with an error of the name `AbortError` as soon as the signal stops. A late answer or failure of `job` is ignored.
- `fetchWithTimeout` reads the whole body inside the limit and gives back a complete `Response` (same status and headers).
- `gymApi.call`, `copyApi.rpc` and `numberTakenApi` put their call inside `orStopped`. `findGymApi.fetchJson` and Drive's `api()` use `fetchWithTimeout`.
- After the limit nothing leaves the phone any more: the stop signal is set, and `limitedFetch` refuses the call (D1). So a check-in that waited for the renewal is not sent later behind her back.

**D3. True words.** At the limit `gymApi.call` now always ends in its existing `AbortError` branch: kind `timeout`, never `offline`. The words of both kinds exist already. A desk read then says "did not answer" and not "offline", as the F475 rule asks. `src/cloud/address.ts` counts a call as stopped by us also when `init.signal.aborted` is true; without this a quick stop rests our address for 10 minutes.

**D4. A slow renewal is not a lost sign-in.** After a failed renewal the library sends calls without a sign-in for 60 seconds, and the server then says "not signed in". The copy would show "Sign in again". So `copyApi.rpc` asks `getSession()` first for every call. No sign-in AND an error that `isAuthRetryableFetchError` knows: the answer is `offline`, nothing is sent. No sign-in and no such error: as today.

Three gym calls get the same check in `gymApi.call`, because the server uses the sign-in and a call without it does harm: `member_join` (a second entry at the gym) and `phone_account_gyms` (the answer NOT_PHONE_ACCOUNT clears her "A gym added you" card), and `phone_account_claim` (the same refusal ends the later tries of R-1140). With the retryable error nothing is sent and the answer is `timeout`. With a sign-in, the call carries exactly that one in its Authorization header, as in `copyApi.rpc`. All other gym calls go out as today:
- `member_claim_phone` works by the proof, and the server joins her entries by the number (0151:236-251). Her sign-in is kept at the join. Holding the claim back would throw away a proof that works one time, and she would have to verify again.
- `member_number_taken` without a sign-in answers SIGN_IN, which the app reads as "no answer" (numberTaken.ts:35), the same as held back.

`phone_account_claim` came to the three when R-1140 joined (24 Dec 2026): before, the app asked one time only. Now an owed link is tried again, and only "no answer" keeps it owed.

**D5. Clip on iPhone.** `downloadAsync(url, path, { sessionType: FileSystemSessionType.FOREGROUND })`. The default is a background download, which iPhone keeps for days. The foreground kind stops after 60 seconds without data, not after 60 seconds in total. Android does not use this value. The part file is removed and the drawings come (code of today).

iPhone stops a foreground download when the member leaves the app, and the failure would then hide the clip for 5 minutes (clipCache.ts:43, 262). So `download` in `clipFs.ts` watches AppState on iPhone. When the download fails and the app was in `background` during it, it waits until the app is `active`, removes the part file and downloads one more time. A second failure, or a failure with the app in front all the time, ends as today.

**Drive.** Google's `signInSilently()` and `getTokens()` run before the first Drive call and have no limit. `accessToken()` puts both together inside `orStopped` with 15 seconds. At the limit it throws `DriveError(DRIVE_NO_INTERNET)`, never "sign in again".

**D6. The check-in page.** R-835: no fault. A phone-camera scan while the page is open goes to the same page: the router (56.2.21, StackRouter NAVIGATE) uses the open page again and adds none. The scanner in the app replaces itself (`ScanPosterScreen.onRead`), "Start" replaces the page, "Join" replaces it. So there is never a second check-in page under it. But the used page keeps its state. Two repairs:
- Another poster: the page keeps the gym of the first poster in every state, not only "done". With posters of two gyms that are not hers she reads "Check in at A", and "Join this gym" opens B. So `CheckInScreen` becomes a small shell that gives the page `key={code}`. Another code makes a new page: all its state starts fresh, and a late answer for the old code reaches only the old page, which is gone.
- Another day: new rule `checkInIsOld(done, dayOfRun, today)` in `src/shop/checkIn.ts`: true when the page shows "done" and the day is another one. The page then goes back to its start view. It looks when the app comes to the front. The day is the phone's day (`todayISO()`) at the tap that started the check-in. Two check-ins never run together on one page, because "Checking you in..." has no button.

## Impact map

| Touched part | Also used by | Still works check |
|---|---|---|
| src/cloud/client.ts | sign in, renewal | still works: sign in and renewal on a normal line: test/cloud/stalledLine.test.ts, uat-lab-1b-desk |
| src/lib/fetchTimeout.ts | feedback, help replies, what's new, member pay | still works: feedback, help replies, what's new and member pay read their answer: test/lib/fetchTimeout.test.ts, feedbackOnce, helpHistoryStore |
| src/shop/gymApi.ts | check-in, join, shop order | still works: check-in, join and shop order on a slow line that moves: run-conditions C2b, C3a, C3b, C3c |
| src/cloud/copyApi.ts | cloud copy, restore, account delete | still works: cloud copy, restore and account delete: test/cloud/cloudCopy.test.ts, r942SignInOffline.test.ts |
| src/cloud/address.ts | second server address | still works: the second server address after 10 seconds of silence: test/cloud/address.test.ts |
| src/cloud/drive.ts | restore from Drive | still works: restore from Drive: test/cloud/backupSafety.test.ts, test/backup/driveUpload.test.ts |
| src/tracker/clips/clipFs.ts | exercise page, how-to sheet | still works: exercise page and how-to sheet show the clip: gate-clip.yaml, exerciseClips.test.ts |
| src/shop/CheckInScreen.tsx | poster scan, check in after join | still works: poster scan again the same day, and check in after join: xc-2b-checkin-again, checkin-f2b |

## Who sees what

| Who | Stalled line, before | After |
|---|---|---|
| Signed-in member, sign-in older than about an hour | waits for ever | true words in 30 s at most, one tap when the line is back |
| Signed-in member, fresh sign-in; or a member who is not signed in | ends in 30 s, can read "offline" | ends in 30 s, true words |
| Member with no gym | gym join page and sign-in can wait | they end with their words of today |
| New member on the first screen | "Something is down" card after 15 s, the way stays busy | the same card, and in 30 s for each step she can tap again |
| Signed-in member who joins a gym in the minute after a failed renewal | can go in without the sign-in: the gym can list her two times | "The gym didn't answer. Try again in a moment."; in a minute at most the join works, one entry |
| Member in a workout | not touched: the workout is on the phone | the same |
| Member on an older app version | as today | as today, the server does not change |

## Other side

| Action | What the gym sees | How fast, how told |
|---|---|---|
| Check-in stopped by the limit before it left the phone | no visit | nothing; the visit comes when she taps again |
| Check-in done on the server, answer lost | one visit | at once; her second tap says "You were already checked in" |
| Check-in on the next day with the page left open | a new visit (today: none) | at once, as every check-in |
| Join held back after a failed renewal | nothing, then one entry | when her next tap goes through |
| Sign-in, restore, clip | nothing | none: not a gym matter |

## Controls

| Control | Feedback at once | At the limit | Again |
|---|---|---|---|
| Check in | "Checking you in at {gym}..." | the words of `checkInErrorText` for `timeout` | "Check in" reads fresh |
| Sign in buttons | the button turns | the words of today for a failed sign-in | the same button |
| Join (after a failed renewal) | as today | `joinErrorText` for `timeout` | the same button, one entry |
| Restore from Google Drive | the row is busy | `DRIVE_NO_INTERNET` | the same row |
| Refresh on a gym page | as today | as today for `timeout` | reads the server again |

Offline (no bars) stays as it is: such a call fails at once.

## Phone tests for a stalled line

- Android: `fw add OUTPUT` in qa/run-conditions.sh (the emulator's own firewall drops HTTPS). Airplane mode is not a stalled line, because calls fail at once there.
- The proof "nothing is sent later" needs a member whom the gym would let in and who has no visit yet. Before she types her number the server refuses every check-in, and after C2b step 3 she has a visit. So the stalled check-in comes between the desk's yes to her number and her first check-in.
- iPhone: the simulator uses the network of the Mac. `sudo pfctl` drops only the addresses of app.mettleup.fit, forgeai.aakashpahuja.in and release-assets.githubusercontent.com, port 443, for at most 3 minutes, so the runner itself keeps its line. Nothing in the repo does this yet, so it starts in a try-out round.
- The expired sign-in needs a real account and an hour. It is proven with the real library and a silent line in a unit test.
