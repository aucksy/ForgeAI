# bring-back-slow-line: true words after a sign-in, and saved workouts that come in on a slow line (card: not made yet; L4, L5)

Status: plan only, after 0.88.0 starts its phone round. Needs first: `small-true-repairs` (R-1343) in the main code, because this change uses its `markSignIn`.

## Owner summary

**Your words (23 Dec 2026, 17:23 IST):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)

**My view:** both are rare and both hit the same person: a returning member on a new phone. This is the moment in which she must trust the app with her history. Nobody reported them; they were found by reading.

| # | Today | After |
|---|---|---|
| 1 | Both phones, never seen: her account opened, then the phone could not write her saved workouts. "Backup and restore" says "Could not sign in with Google. Check your internet and try again." | It says "You are signed in. We could not check for saved workouts yet. Tap “Bring back my workouts” to try again." The line goes away when the workouts have come in by themselves |
| 2 | The same after she signed in with her WhatsApp number, on the number page or when she verified her gym: "Your backup is not on yet. …" | It says "You are signed in. If you have saved workouts, they come in by themselves." |
| 3 | Both phones: more than 500 saved items on very slow internet. One part that does not come in 20 seconds throws away all parts that came before it, and the next try starts from zero | The app goes on from the same place with small parts, in the same try. It ends only when the same part is lost two times in a row |
| 4 | A long read ends while she trains: the app writes her old workouts in the middle of her workout | Nothing is written during a workout; they come in after it |

| Who | Sees | Can do |
|---|---|---|
| Returning member on a new phone | true words; her workouts also on slow internet | "Bring back my workouts", or wait |
| Member who deletes her account while a long read runs | the delete goes on after the part of now | as before |
| Gym desk, owner, HQ | nothing new | as before |

**Questions for you:** none. Two sentences are new (rows 1 and 2). They are marked "member-words: cold read owed".

## Mentor view

- Right problem: yes, but rare. It waits until 0.88.0 has started its phone round.
- Simpler way: only the smaller parts. Not enough: a longer read brings the two new cases of a workout and of "Delete my account" with it.
- Not built: keeping the parts that came for the next try (old data could come in later), and a new "slow internet" line.
- Cost: no money, no server change. It touches the sign-in and saved data, so the lane is Full.

## What changes

Member app, Android and iPhone, shared code. Goes away for users: nothing.

Out of scope: the watches, the gym panel, HQ, the server. `cloud/copyLocal.ts`, `cloud/pack.ts` and `backup/*` do not change, so nothing waits for R-1330.

Real or not: L4 real by reading, never seen. L5 real by reading, never measured.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | After a known sign-in the page never says that it failed | F370 | True words after a sign-in |
| L2 | Nothing goes up before the saved copy is in | R-1132, R-1299 | still works, and "a workout is open when the read ends" |
| L3 | The saved workouts come in by themselves | R-1299 | True words after a sign-in |
| L4 | During a workout nothing is read or sent | copy rule since 24 Oct 2026 | A read never writes during a workout |
| L5 | "Delete my account" stops the copy and waits for it before the delete | Audit S1 | "Delete my account" does not wait for a long read |
| L6 | Another person's workouts on this phone: refused, with its own words | R-1057, R-1132 | still works |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find
- Critic review: fresh goldfish-critic, 27 Dec 2026, on the text while it stood in `small-true-repairs`; each point is answered in review.md. The parts decided after it (design D1 to D4) had no second reader yet: task 1.0
- Preview: yes: a member reads two new sentences, and her workouts come in on a slow line
- No new design: no new screen; two sentences stand where a sentence stands now
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
