# Design

All paths are under apps/mobile/. Checked 24 Dec 2026 in this folder (build/slow-line) and against origin/main: clipFs.ts, client.ts, address.ts and drive.ts are the same in both; the lines named in gymApi.ts, copyApi.ts, account.ts and CheckInScreen.tsx are in this folder.

## Every outside call

"Safe twice" = what happens when the server did it, the answer was lost, and the member taps again.

| Call | File:line | Limit today | A stalled line today | Safe twice | Work |
|---|---|---|---|---|---|
| Renewal of the sign-in (by the library, before every Supabase call and every 30 s) | src/cloud/client.ts:36 | none | every gym page and check-in of a signed-in member waits for ever, also when the line is back | yes: Supabase gives the active sign-in when the one before it is used | D1, D2 |
| Sign in: Google, Apple, phone proof (3 calls) | src/cloud/account.ts:102, 124, 144; src/cloud/appleSignIn.ts:84 | none (a card after 15 s, the busy flag stays) | no second try until the app is closed | yes: the same account; the phone path makes a new one-time pass | D1 |
| Sign out | src/cloud/account.ts:171, 253; src/cloud/session.ts:136, 167 | none | Settings turns for ever | yes | D1 |
| Old gym account calls | src/cloud/session.ts:82, 90, 101, 105, 153 | none | same family | yes: join and delete end in the same state | D1 |
| All gym calls (check-in, join, order, desk, messages) | src/shop/gymApi.ts:70 | 6 to 30 s, but not while the renewal runs or an answer stops half-way | see row 1; wrong word "offline" | check-in: one visit a day; join and order carry an id; others: see the note under the table | D2, D3 |
| Cloud copy, restore, account delete | src/cloud/copyApi.ts:24, 29 | 20 to 30 s, same gap | the "running" flag stays, no later copy | yes: the newest edit wins; a second delete finds nothing | D2, D4 |
| Number taken? | src/onboarding/numberTakenApi.ts:21 | 8 s, same gap | the form waits | yes: a read | D2 |
| WhatsApp check start and status | src/shop/findGymApi.ts:29 | 15 s, not while an answer stops half-way | the button waits | yes: a new code | D2 |
| Plus: may use, sign-in read, check, plan day | src/plan/plusServer.ts:40, 58, 96, 121 | yes, a true limit | the page goes on | yes | none |
| Store prices and purchases | src/plan/playBilling.ts:255, src/app/plus.tsx:152 | yes | goes on | the store decides | none |
| Drive: find folder, list, make folder, start upload, delete old | src/cloud/drive.ts:206 | none | "Restore from Google Drive" turns for ever (Android; not on iPhone) | yes: the folder is looked for first; an upload start alone makes no file | D2 |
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

## Decisions

**Facts read in the libraries.** `@supabase/auth-js` 2.110.1: `getSession()` waits for the renewal when the sign-in ends within 90 seconds; a second caller joins the same waiting renewal; the library itself tries again for up to about 30 seconds after a failed try. `@supabase/supabase-js`: every call waits for `getSession()` before it uses the stop signal. React Native's Android network (also used by Expo's `fetch`): all limits are 0 = none. Expo's `fetch` (SDK 56 makes it the app's `fetch`): it answers when the headers are there, before the body; a stopped call says "Fetch request has been canceled" and its name is not AbortError; a stop while the body comes does not always end the wait. For the iPhone the network's own limit is not proven; the same repair covers it.

**D1. A limit for calls that bring none.** `src/cloud/client.ts` gives the library one `fetch`. When the call has its own stop signal, it goes on as today. When it has none, it goes through `fetchWithTimeout`: 15 seconds for the address that contains `/auth/v1/token?grant_type=refresh_token`, 30 seconds for all others. Why 30: a sign-in on a slow line that still moves must be able to finish. The library then tries the renewal one more time: the longest wait is about 30 seconds, and then the next call starts a new one.

**D2. The limit holds for the whole call.** `src/lib/fetchTimeout.ts` stays the one shared helper.
- New `orStopped(job, signal)`: gives the answer of `job`, or fails with an error of the name `AbortError` as soon as the signal stops. A late answer or failure of `job` is ignored.
- `fetchWithTimeout` reads the whole body inside the limit and gives back a complete `Response` (same status and headers).
- `gymApi.call`, `copyApi.rpc` and `numberTakenApi` put their call inside `orStopped`. `findGymApi.fetchJson` and Drive's `api()` use `fetchWithTimeout`.
- After the limit nothing leaves the phone any more: the stop signal is set, and `fetch` refuses a call whose signal is set. So a check-in that waited for the renewal is not sent later behind her back.

**D3. True words.** At the limit `gymApi.call` now always ends in its existing `AbortError` branch: kind `timeout`, never `offline`. The words of both kinds exist already. A desk read then says "did not answer" and not "offline", as the F475 rule asks. `src/cloud/address.ts` counts a call as stopped by us also when `init.signal.aborted` is true; without this a quick stop rests our address for 10 minutes.

**D4. A slow renewal is not a lost sign-in.** After a failed renewal the library sends calls without a sign-in for 60 seconds, and the server then says "not signed in". The copy would show "Sign in again". So `copyApi.rpc` asks `getSession()` first for every call. No sign-in AND an error that `isAuthRetryableFetchError` knows: the answer is `offline`, nothing is sent. No sign-in and no such error: as today. Gym calls do not get this rule, because they work with the member's gym key.

**D5. Clip on iPhone.** `downloadAsync(url, path, { sessionType: FileSystemSessionType.FOREGROUND })`. The default is a background download, which iPhone keeps for days. The foreground kind stops after 60 seconds without data, not after 60 seconds in total. Android does not use this value. The part file is removed and the drawings come (code of today).

**D6. The check-in page.** R-835: no fault. A phone-camera scan while the page is open goes to the same page: the router (56.2.21, StackRouter NAVIGATE) uses the open page again and adds none. The scanner in the app replaces itself (`ScanPosterScreen.onRead`), "Start" replaces the page, "Join" replaces it. So there is never a second check-in page under it. But the used page keeps its state. New rule `checkInIsOld(view, dayOfCheckIn, today, codeOfCheckIn, code)` in `src/shop/checkIn.ts`: true when the page shows "done" and the day or the poster code is another one. The page then goes back to its start view. It looks when the app comes to the front and when the code changes. The day is the phone's day (`todayISO()`).

## Impact map

| Touched part | Also used by | Still works check |
|---|---|---|
| src/cloud/client.ts | sign in, sign out, renewal | still works: sign in, sign out and renewal on a normal line: test/cloud/stalledLine.test.ts, uat-lab-1b-desk |
| src/lib/fetchTimeout.ts | feedback, help replies, what's new, member pay | still works: feedback, help replies, what's new and member pay read their answer: test/lib/fetchTimeout.test.ts, feedbackOnce, helpHistoryStore |
| src/shop/gymApi.ts | check-in, join, shop order | still works: check-in, join and shop order on a slow line that moves: run-conditions C2b, C3a, C3b, C3c |
| src/cloud/copyApi.ts | cloud copy, restore, account delete | still works: cloud copy, restore and account delete: test/cloud/cloudCopy.test.ts, r942SignInOffline.test.ts |
| src/cloud/address.ts | second server address | still works: the second server address after 10 seconds of silence: test/cloud/address.test.ts |
| src/cloud/drive.ts | restore from Drive | still works: restore from Drive: test/cloud/backupSafety.test.ts |
| src/tracker/clips/clipFs.ts | exercise page, how-to sheet | still works: exercise page and how-to sheet show the clip: gate-clip.yaml, exerciseClips.test.ts |
| src/shop/CheckInScreen.tsx | poster scan, check in after join | still works: poster scan again the same day, and check in after join: xc-2b-checkin-again, checkin-f2b |

## Who sees what

| Who | Stalled line, before | After |
|---|---|---|
| Signed-in member, sign-in older than about an hour | waits for ever | true words in 30 s at most, one tap when the line is back |
| Signed-in member, fresh sign-in; or a member who is not signed in | ends in 30 s, can read "offline" | ends in 30 s, true words |
| Member with no gym | gym join page and sign-in can wait | they end with their words of today |
| New member on the first screen | "Something is down" card after 15 s, the way stays busy | the same card, and in 30 s for each step she can tap again |
| Member in a workout | not touched: the workout is on the phone | the same |
| Member on an older app version | as today | as today, the server does not change |

## Other side

| Action | What the gym sees | How fast, how told |
|---|---|---|
| Check-in stopped by the limit before it left the phone | no visit | nothing; the visit comes when she taps again |
| Check-in done on the server, answer lost | one visit | at once; her second tap says "You were already checked in" |
| Check-in on the next day with the page left open | a new visit (today: none) | at once, as every check-in |
| Sign-in, restore, clip | nothing | none: not a gym matter |

## Controls

| Control | Feedback at once | At the limit | Again |
|---|---|---|---|
| Check in | "Checking you in at {gym}..." | the words of `checkInErrorText` for `timeout` | "Check in" reads fresh |
| Sign in buttons | the button turns | the words of today for a failed sign-in | the same button |
| Restore from Google Drive | the row is busy | `DRIVE_NO_INTERNET` | the same row |
| Refresh on a gym page | as today | as today for `timeout` | reads the server again |

Offline (no bars) stays as it is: such a call fails at once.

## Phone tests for a stalled line

- Android: `fw add OUTPUT` in qa/run-conditions.sh (the emulator's own firewall drops HTTPS). Airplane mode is not a stalled line, because calls fail at once there.
- iPhone: the simulator uses the network of the Mac. `sudo pfctl` drops only the addresses of app.mettleup.fit, forgeai.aakashpahuja.in and release-assets.githubusercontent.com, port 443, for at most 3 minutes, so the runner itself keeps its line. Nothing in the repo does this yet, so it starts in a try-out round.
- The expired sign-in needs a real account and an hour. It is proven with the real library and a silent line in a unit test.
