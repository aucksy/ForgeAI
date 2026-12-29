# Fresh review of the plan (24 Dec 2026, 08:50 IST)

A fresh critic read the plan, the code and the libraries at the locked versions. Nothing was run. The main cause is true. Paths start in apps/mobile unless they start with supabase. How a sign-out ends on the phone is a part of card R-1132 and not of this plan.

## Must fix
1. For 60 seconds after a failed renewal, calls go out without the sign-in: D1 says "the next call starts a new one", but the library returns the kept failure (GoTrueClient.js:4108-4113). D4 says gym calls need only the gym key: false for `member_join` (reuses her entry only when signed in, supabase/migrations 0151:293, 339-345) and `member_number_taken` (0171:45). The gym could get her two times. Change: the `getSession()` check of D4 for `member_join`, `member_claim_phone`, `phone_account_gyms`, `phone_account_claim` and `member_number_taken`; with a retryable error send nothing and return `timeout`. Correct D1 and the scenario "the line is back": check-in works at once, the renewal can come a minute later.
2. Test 1.3 would be red for wrong reasons: case 3 expects an immediate renewal; case 2 expects no `member_check_in` request, but the library still calls `fetch` with a stopped signal (supabase-js src/lib/fetch.ts:43,70). Change: `limitedFetch` throws `AbortError` first when `init.signal.aborted`; case 3 expects one check-in, then the renewal after 60 seconds.
3. Existing tests outside the file boundary break: test/cloud/deadAccount.test.ts:30-35 (no `getSession`), test/onboarding/keptProof.test.ts:267 and verifyTapAnswers.test.ts:74 (an answer with no `text()`). Change: add the three to the boundary and to tasks 1.5 and 2.2, with real `Response` fakes.
4. A new poster code resets the check-in page only from "done" (src/shop/CheckInScreen.tsx:211-214, 219): with poster A and then B she reads "Check in at A", and "Join this gym" opens B; a slow answer for A can show on B's page. Change: any code change resets `view`, `look`, `next` and `phone`; number each `run` and ignore late ones; take day and code from that run.

## Should fix
5. The Android check-in proof proves nothing: C2b already checked the member in (qa/run-conditions.sh:486). Change: C2e between steps 2 and 3 of C2b; after the line returns wait 35 seconds and expect `visits-today 0`.
6. Drive restore can hang before the first limited call: `signInSilently()` and `getTokens()` (src/cloud/drive.ts:191-194). Change: `accessToken()` gets 15 seconds and ends in `DRIVE_NO_INTERNET`.
7. iPhone clip: leaving the app ends a foreground download, and the failure is kept for 5 minutes (src/tracker/clips/clipCache.ts:43,262). Change: when the app left the front during the download, retry once when it is active; add a scenario.
8. No phone proof for the next-day page or another gym's poster (task 4.1 tests the pure rule). Change: one Android flow that moves the date, one with a second code.

## Small
9. Guard test 4.2: list file plus count of calls, skip `NetInfo.fetch(`, drop `.rpc(` and `.auth.` (D1 limits them).
10. A renewal limit of 15 seconds breaks "a slow line that still moves must be allowed to finish": state this exception in the proposal.

## Checked and right
Each call waits for `getSession()` before its stop signal counts; this affects only a sign-in that is expired or within 90 seconds of it. A renewal that fails because of the line keeps the stored sign-in. No late check-in. D3 is needed. An `offline` answer keeps changes queued.

## Answers

1. Partly taken. True for `member_join` and `phone_account_gyms`: with a retryable error nothing is sent and the answer is `timeout` (D4, tasks 1.3 and 1.5, new scenario). D1 and "the line is back" are corrected. "Safe to repeat" in design.md has one line for each call; an order does not use the sign-in. Refused for three: `member_claim_phone` works by the proof and joins her by the number (0151:236-251), and holding it back loses a proof that works one time (src/onboarding/gymFirstApi.ts:1062); `member_number_taken` without a sign-in is already read as "no answer" (src/onboarding/numberTaken.ts:35); `phone_account_claim` is refused by the server without a sign-in and is asked one time only (src/shop/gymAddedYouApi.ts:249), so the end is the same.
2. Taken: `limitedFetch` refuses a stopped call first; case 3 expects a check-in at once and the renewal after 60 seconds (D1, tasks 1.3 and 1.4).
3. Taken, and two more tests found that join with no `getSession` in their fake: r1059SwitchOrders and ug1LeaveWithOrders (tasks 1.5 and 2.2, card).
4. Taken, with a smaller repair: the page gets `key={code}`, so another poster makes a new page and late answers reach only the old one. No numbers for each `run`: two never run together on one page, because "working" has no button (src/shop/CheckInScreen.tsx:271). The day comes from the run (D6, task 4.1).
5. Taken, at another place: between steps 2 and 3 the server does not have her number and refuses every check-in (0020:209-210), so `visits-today 0` would prove nothing there. C2e now comes after the desk's yes and before her first check-in (task 5.1).
6. Taken: `accessToken()` ends in 15 seconds with `DRIVE_NO_INTERNET` (D5, task 3.2).
7. Taken: one new try when the app is active again, iPhone only (D5, task 3.1, new scenario).
8. Taken: one Android part, C2g, with another gym's poster, a code of no gym, and the next day (task 5.4).
9. Taken (task 4.2).
10. Taken: the proposal names the renewal and the small Drive calls as the two exceptions.
