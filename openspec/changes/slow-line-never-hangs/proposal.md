# A slow internet line never leaves a member waiting (R-1142: D-64, R-835)

## Owner summary

In a gym the phone often shows full Wi-Fi bars, but no data comes. Most calls of the app stop by themselves after 8 to 30 seconds. Some do not. Then the member waits until she closes the app.

| Moment | Today | After |
|---|---|---|
| She opens the app and taps "Check in" on such a line. She is signed in with her number, Google or Apple. | The app first renews her sign-in, and this step has no time limit. "Checking you in..." can stay for ever. Every other gym page waits behind it. | After at most 30 seconds she reads "We could not reach the gym. Wait a moment, then tap Check in." When the line is back, one tap on "Check in" works at once. |
| The same, not signed in | It stops after 30 seconds, but it can say "Your phone is offline" with full Wi-Fi bars. | It says the true words above. |
| She signs in | The button can turn for ever. | It stops, says that it did not work, and she can tap again. |
| She opens the how-to of an exercise on an iPhone | The grey box can stay, and the drawings do not come. | After 60 seconds without data the drawings come. Android does this already. |
| "Restore from Google Drive" (Android) | The search can turn for ever. | It stops after 15 seconds without an answer and says that there is no internet. |
| She leaves "You're checked in" open and scans the poster on the next day | The app can still show yesterday's "You're checked in at 6:42 pm". The gym gets no visit. | The page asks again: "Check in". |

Cost: no money, no server change, no new screen, no new words on a screen.

**My view:** build it. The check-in comes first, because it happens at the gym door.

## Mentor view

The row asks for a time limit on the exercise clips. That is the smallest part. On Android the clip download already stops after 60 seconds. The real fault is the renewal of the sign-in: all gym calls wait behind it, and their own limit does not help. So this plan repairs that first.

What not to build: a new "slow line" screen, a "try again" that runs by itself, one limit for every call, or a limit on the whole time of a big download. A slow line that still moves must be allowed to finish. Two small exceptions have a limit on the whole time: the renewal of the sign-in (15 seconds) and the small Drive calls (15 seconds). Each moves only a few hundred bytes, and a check-in or a button waits behind them.

R-835 as written is not a fault (design D6). Reading that page showed a different one: it can show the check-in of another day. It is one small rule, so it comes along.

My recommendation: one shared limit helper, used where a member can wait with no way on.

## Root cause

The time limits were added call by call, each time a screen was seen to wait. No one listed the calls that the libraries make by themselves: the sign-in library renews the sign-in before each call, with no limit of its own, and React Native's Android network has no limit either. The limit of our own call starts a stop signal, but the call does not listen to it while it waits for the renewal. Tests used a server that fails at once, never one that says nothing. Stage missed: the plan and its tests. Repair of the stage: `test/cloud/stalledLine.test.ts` uses the real sign-in library with a line that never answers, and `test/lib/everyCallHasALimit.test.ts` fails when a new outside call has no limit.

## Agreed-behaviour lock

- A save that may have reached the server is never sent again by the app itself. The member taps again, and the server keeps one.
- A slow sign-in renewal never signs the member out and never shows "Sign in again".
- Check-in still works for a member who is not signed in.
- A join never goes out without the sign-in when the member has one: the gym would get her two times. For up to a minute after a failed renewal, "Join" says "The gym didn't answer. Try again in a moment."
- All words on screens stay as they are today.
- The database, the server and the watch apps stay as they are.

## Scope

In: the sign-in library's calls, the gym calls, the cloud copy calls, the phone check calls, Google Drive's small calls, the iPhone clip download, the day of the check-in page.

Out: the coach (switched off, no work). The exact table of all calls is in design.md. Watch lane: check the outside calls of the watch apps for the same limit; no plan here.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (audit rows D-64 and R-835, FN-B-run-phone-tracker-engine-a-01)
- Critic review: openspec/changes/slow-line-never-hangs/review.md
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- No new design: no screen, layout or word changes; the pages end in states that they have today
- Preview: no: no new look; the phone flows of task 5 prove it on both phones
